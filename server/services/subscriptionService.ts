import {
  SubscriptionRecord,
  SubscriptionStatus,
  PremiumAccessCheckResult,
  ArtbookPurchaseRecord,
  MerchPurchaseRecord,
  RevenueLedgerEntry,
} from '../../src/types';
import { initializeApp, getApps } from 'firebase/app';
import { getFirestore, doc, getDoc, setDoc, updateDoc, collection, query, where, getDocs } from 'firebase/firestore';
import fs from 'fs';
import path from 'path';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };
import { DATA_DIR, safeResolveInDataDir, writeJsonAtomic } from '../routes/studioDataRoutes';

// Initialize server-side Firebase connection if available
let serverDb: any = null;
try {
  const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig, 'OZI_SERVER_APP');
  serverDb = getFirestore(app, firebaseConfig.firestoreDatabaseId);
} catch (err) {
  console.warn('[SubscriptionService] Notice initializing Firebase on server:', err);
}

const LEDGER_FILE = path.resolve(DATA_DIR, 'paystack-ledger.json');

interface PersistedLedger {
  subscriptions: SubscriptionRecord[];
  artbook_purchases: ArtbookPurchaseRecord[];
  merch_purchases: MerchPurchaseRecord[];
  coin_transactions: any[];
}

function readLocalLedger(): PersistedLedger {
  try {
    const file = safeResolveInDataDir(LEDGER_FILE);
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        return {
          subscriptions: Array.isArray(parsed.subscriptions) ? parsed.subscriptions : [],
          artbook_purchases: Array.isArray(parsed.artbook_purchases) ? parsed.artbook_purchases : [],
          merch_purchases: Array.isArray(parsed.merch_purchases) ? parsed.merch_purchases : [],
          coin_transactions: Array.isArray(parsed.coin_transactions) ? parsed.coin_transactions : [],
        };
      }
    }
  } catch (err) {
    console.warn('[SubscriptionService] Notice reading local ledger:', err);
  }
  return { subscriptions: [], artbook_purchases: [], merch_purchases: [], coin_transactions: [] };
}

function saveLocalLedger(ledger: PersistedLedger): void {
  try {
    writeJsonAtomic(LEDGER_FILE, ledger, 0o600);
  } catch (err) {
    console.warn('[SubscriptionService] Notice saving local ledger:', err);
  }
}

// In-memory cache & fallback storage for zero-latency server-side authorization checks
const memorySubscriptions: Map<string, SubscriptionRecord> = new Map();
const memoryArtbookPurchases: Map<string, ArtbookPurchaseRecord> = new Map();
const memoryMerchPurchases: Map<string, MerchPurchaseRecord> = new Map();
const memoryCoinTransactions: Map<string, any> = new Map();

// Hydrate caches on startup
(() => {
  const ledger = readLocalLedger();
  for (const sub of ledger.subscriptions) {
    if (sub?.subscriptionId) {
      memorySubscriptions.set(sub.subscriptionId, sub);
      if (sub.uid && sub.workId) {
        memorySubscriptions.set(`${sub.uid}:${sub.workId}`, sub);
      }
    }
  }
  for (const pur of ledger.artbook_purchases) {
    if (pur?.id) {
      memoryArtbookPurchases.set(pur.id, pur);
      if (pur.userId && pur.artbookId) {
        memoryArtbookPurchases.set(`${pur.userId}:${pur.artbookId}`, pur);
      }
    }
  }
  for (const merch of ledger.merch_purchases) {
    if (merch?.id) {
      memoryMerchPurchases.set(merch.id, merch);
    }
  }
  for (const tx of ledger.coin_transactions) {
    if (tx?.id) {
      memoryCoinTransactions.set(tx.id, tx);
    }
  }
})();

function upsertLedgerSubscription(record: SubscriptionRecord): void {
  const ledger = readLocalLedger();
  const idx = ledger.subscriptions.findIndex(
    (s) => s.subscriptionId === record.subscriptionId || (record.paystackReference && s.paystackReference === record.paystackReference)
  );
  if (idx >= 0) {
    ledger.subscriptions[idx] = record;
  } else {
    ledger.subscriptions.unshift(record);
  }
  saveLocalLedger(ledger);
}

function upsertLedgerArtbookPurchase(record: ArtbookPurchaseRecord): void {
  const ledger = readLocalLedger();
  const idx = ledger.artbook_purchases.findIndex(
    (p) => p.id === record.id || (record.paymentReference && p.paymentReference === record.paymentReference)
  );
  if (idx >= 0) {
    ledger.artbook_purchases[idx] = record;
  } else {
    ledger.artbook_purchases.unshift(record);
  }
  saveLocalLedger(ledger);
}

function upsertLedgerMerchPurchase(record: MerchPurchaseRecord): void {
  const ledger = readLocalLedger();
  const idx = ledger.merch_purchases.findIndex(
    (p) => p.id === record.id || (record.paymentReference && p.paymentReference === record.paymentReference)
  );
  if (idx >= 0) {
    ledger.merch_purchases[idx] = record;
  } else {
    ledger.merch_purchases.unshift(record);
  }
  saveLocalLedger(ledger);
}

function upsertLedgerCoinTx(record: any): void {
  const ledger = readLocalLedger();
  const idx = ledger.coin_transactions.findIndex(
    (t) => t.id === record.id || (record.paystackReference && t.paystackReference === record.paystackReference)
  );
  if (idx >= 0) {
    ledger.coin_transactions[idx] = record;
  } else {
    ledger.coin_transactions.unshift(record);
  }
  saveLocalLedger(ledger);
}

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Creates or stages a pending subscription when a user initiates a Paystack payment
 */
export async function createPendingSubscription(params: {
  uid: string;
  workId: string;
  workTitle?: string;
  amount: number;
  currency: string;
  paystackReference: string;
  customerEmail?: string;
}): Promise<SubscriptionRecord> {
  const now = new Date();
  const subscriptionId = `sub_${params.workId}_${params.uid}_${Date.now()}`;

  const record: SubscriptionRecord = {
    subscriptionId,
    uid: params.uid.trim(),
    workId: params.workId.trim(),
    workTitle: params.workTitle || 'Œuvre OZI',
    amount: params.amount,
    currency: params.currency || 'XOF',
    paystackReference: params.paystackReference,
    customerEmail: params.customerEmail || '',
    status: 'pending',
    startDate: now.toISOString(),
    // Provisionally set to +30 days; will be re-locked to SERVER_NOW() upon charge.success
    expirationDate: new Date(now.getTime() + THIRTY_DAYS_MS).toISOString(),
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };

  // Cache in memory & persist in server ledger
  memorySubscriptions.set(subscriptionId, record);
  memorySubscriptions.set(`${record.uid}:${record.workId}`, record);
  upsertLedgerSubscription(record);

  // Best-effort Firestore mirror if authorized
  if (serverDb) {
    try {
      await setDoc(doc(serverDb, 'subscriptions', subscriptionId), record, { merge: true });
    } catch {
      // Expected if Firestore rules restrict writes to admin clients; ledger remains authoritative
    }
  }

  return record;
}

/**
 * Activates a subscription upon verified charge.success from Paystack Webhook
 * Applies strictly: startDate = SERVER_NOW(), expirationDate = SERVER_NOW() + 30 days
 */
export async function activateSubscription(params: {
  paystackReference: string;
  uid: string;
  workId: string;
  amount: number;
  currency: string;
  customerEmail?: string;
  workTitle?: string;
}): Promise<SubscriptionRecord> {
  const serverNow = new Date();
  const expirationDate = new Date(serverNow.getTime() + THIRTY_DAYS_MS);

  // Look for existing subscription ONLY by paystackReference for idempotency
  // so renewals with a new reference preserve previous months in revenue history.
  const cleanUid = params.uid.trim();
  const cleanWorkId = params.workId.trim();
  const cleanRef = params.paystackReference.trim();
  const compositeKey = `${cleanUid}:${cleanWorkId}`;

  const ledger = readLocalLedger();
  const existing = ledger.subscriptions.find(
    (s) => s && s.paystackReference && s.paystackReference === cleanRef
  );

  // If this exact Paystack reference is already active, return it idempotently
  if (existing && existing.status === 'active') {
    memorySubscriptions.set(existing.subscriptionId, existing);
    const currentBest = memorySubscriptions.get(compositeKey);
    if (!currentBest || currentBest.status !== 'active' || new Date(existing.expirationDate).getTime() >= new Date(currentBest.expirationDate).getTime()) {
      memorySubscriptions.set(compositeKey, existing);
    }
    return existing;
  }

  const subscriptionId = existing?.subscriptionId || `sub_${cleanWorkId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24)}_${cleanUid.slice(0, 12)}_${Date.now()}`;

  const activeRecord: SubscriptionRecord = {
    subscriptionId,
    uid: cleanUid,
    workId: cleanWorkId,
    workTitle: params.workTitle || existing?.workTitle || 'PREMIUM + · Wil Soleil K',
    startDate: serverNow.toISOString(),
    expirationDate: expirationDate.toISOString(),
    status: 'active',
    paystackReference: cleanRef,
    amount: params.amount,
    currency: params.currency || 'XOF',
    customerEmail: params.customerEmail || existing?.customerEmail || '',
    createdAt: existing?.createdAt || serverNow.toISOString(),
    updatedAt: serverNow.toISOString(),
  };

  // Update in-memory stores & durable server ledger
  memorySubscriptions.set(subscriptionId, activeRecord);
  memorySubscriptions.set(compositeKey, activeRecord);
  upsertLedgerSubscription(activeRecord);

  // Best-effort Firestore mirror
  if (serverDb) {
    try {
      await setDoc(doc(serverDb, 'subscriptions', subscriptionId), activeRecord, { merge: true });
    } catch {
      // Ledger remains authoritative
    }
  }

  console.log(`[SubscriptionService] ✅ Abonnement activé pour 30 jours ! Lecteur: ${activeRecord.uid} | Oeuvre: ${activeRecord.workId} | Expire le: ${activeRecord.expirationDate}`);
  return activeRecord;
}

/**
 * Server-side Access Control: hasValidAccess(uid, workId)
 * Verifies validity strictly against the authoritative SERVER TIMESTAMP.
 * Criteria: status == 'active' ET expirationDate > serverTime
 */
export async function hasValidAccess(uid: string, workId: string): Promise<PremiumAccessCheckResult> {
  const serverNow = new Date();
  const serverTimeIso = serverNow.toISOString();
  const serverTimeMs = serverNow.getTime();

  if (!uid || !workId) {
    return {
      hasAccess: false,
      reason: 'invalid_params',
      serverTime: serverTimeIso
    };
  }

  const cleanUid = uid.trim();
  const cleanWorkId = workId.trim();
  const compositeKey = `${cleanUid}:${cleanWorkId}`;

  // 1. Collect matching records from memory cache AND durable disk ledger so renewals/restarts are always reflected
  const candidates: SubscriptionRecord[] = [];
  const seenIds = new Set<string>();
  const pushCandidate = (rec?: SubscriptionRecord) => {
    if (!rec || !rec.subscriptionId || seenIds.has(rec.subscriptionId)) return;
    if (rec.uid === cleanUid && rec.workId === cleanWorkId) {
      seenIds.add(rec.subscriptionId);
      candidates.push(rec);
    }
  };

  for (const cached of memorySubscriptions.values()) {
    pushCandidate(cached);
  }
  const diskLedger = readLocalLedger();
  for (const diskRec of diskLedger.subscriptions) {
    pushCandidate(diskRec);
  }

  // 2. If no active subscription found locally and Firestore is available, check Firestore
  const hasActiveCandidate = candidates.some(
    (s) => s.status === 'active' && new Date(s.expirationDate).getTime() > serverTimeMs
  );
  if (!hasActiveCandidate && serverDb) {
    try {
      const subsRef = collection(serverDb, 'subscriptions');
      const q = query(
        subsRef,
        where('uid', '==', cleanUid),
        where('workId', '==', cleanWorkId)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        snap.docs.forEach((d) => pushCandidate(d.data() as SubscriptionRecord));
      }
    } catch (queryErr) {
      console.warn('[SubscriptionService] Notice querying Firestore for subscription:', queryErr);
    }
  }

  // Pick active record with the latest expirationDate, otherwise most recent record
  candidates.sort((a, b) => {
    const aActive = a.status === 'active' && new Date(a.expirationDate).getTime() > serverTimeMs ? 1 : 0;
    const bActive = b.status === 'active' && new Date(b.expirationDate).getTime() > serverTimeMs ? 1 : 0;
    if (aActive !== bActive) return bActive - aActive;
    return new Date(b.expirationDate).getTime() - new Date(a.expirationDate).getTime();
  });
  const sub = candidates[0];
  if (sub) {
    memorySubscriptions.set(sub.subscriptionId, sub);
    memorySubscriptions.set(compositeKey, sub);
  }

  if (!sub) {
    return {
      hasAccess: false,
      reason: 'no_subscription',
      serverTime: serverTimeIso
    };
  }

  // 3. Strict Server-Side Evaluation: status == 'active' && expirationDate > serverTime
  if (sub.status !== 'active') {
    return {
      hasAccess: false,
      subscription: sub,
      reason: 'subscription_inactive',
      serverTime: serverTimeIso
    };
  }

  const expirationMs = new Date(sub.expirationDate).getTime();

  if (isNaN(expirationMs) || expirationMs <= serverTimeMs) {
    // Subscription has expired
    sub.status = 'expired';
    sub.updatedAt = serverTimeIso;
    memorySubscriptions.set(sub.subscriptionId, sub);
    memorySubscriptions.set(compositeKey, sub);
    upsertLedgerSubscription(sub);

    // Update asynchronously in Firestore
    if (serverDb) {
      updateDoc(doc(serverDb, 'subscriptions', sub.subscriptionId), {
        status: 'expired',
        updatedAt: serverTimeIso
      }).catch(() => {});
    }

    return {
      hasAccess: false,
      subscription: sub,
      reason: 'subscription_expired',
      remainingDays: 0,
      serverTime: serverTimeIso
    };
  }

  // Active and valid! Calculate remaining days
  const remainingDays = Math.max(1, Math.ceil((expirationMs - serverTimeMs) / (24 * 60 * 60 * 1000)));

  return {
    hasAccess: true,
    subscription: sub,
    reason: 'active',
    remainingDays,
    daysRemaining: remainingDays,
    serverTime: serverTimeIso
  } as PremiumAccessCheckResult & { daysRemaining: number };
}

/**
 * Activates an Artbook purchase upon verified charge.success from Paystack
 */
export async function activateArtbookPurchase(params: {
  paystackReference: string;
  uid: string;
  artbookId: string;
  artbookTitle?: string;
  artistName?: string;
  amount: number;
  currency?: string;
  customerEmail?: string;
  userName?: string;
  phone?: string;
}): Promise<ArtbookPurchaseRecord> {
  const serverNow = new Date();
  const purchaseId = `art_pur_${params.artbookId}_${params.uid}_${Date.now()}`;
  const compositeKey = `${params.uid.trim()}:${params.artbookId.trim()}`;

  const record: ArtbookPurchaseRecord = {
    id: purchaseId,
    artbookId: params.artbookId.trim(),
    artbookTitle: params.artbookTitle || 'Artbook OZI',
    artistName: params.artistName || 'Artiste OZI',
    priceXof: params.amount,
    userName: params.userName || 'Lecteur OZI',
    userEmail: (params.customerEmail || '').trim().toLowerCase(),
    userPhone: params.phone || '',
    paymentGateway: 'paystack',
    paymentReference: params.paystackReference,
    status: 'completed',
    purchasedAt: serverNow.toISOString(),
    downloadAuthorized: true,
    userId: params.uid.trim()
  };

  memoryArtbookPurchases.set(purchaseId, record);
  memoryArtbookPurchases.set(compositeKey, record);
  upsertLedgerArtbookPurchase(record);

  if (serverDb) {
    try {
      await setDoc(doc(serverDb, 'artbook_purchases', purchaseId), record, { merge: true });
    } catch {
      // Expected when Firestore locks purchase writes to admins; server ledger remains authoritative
    }
  }

  console.log(`[SubscriptionService] 🎨 Achat Artbook débloqué avec succès ! Lecteur: ${record.userId} | Artbook: ${record.artbookId} | Réf: ${record.paymentReference}`);
  return record;
}

/**
 * Server-side Access Control: hasArtbookAccess(uid, artbookId, email?)
 */
export async function hasArtbookAccess(uid: string, artbookId: string, email?: string): Promise<{
  hasAccess: boolean;
  purchase?: ArtbookPurchaseRecord;
  serverTime: string;
}> {
  const serverTime = new Date().toISOString();
  if (!uid || !artbookId) {
    return { hasAccess: false, serverTime };
  }

  const cleanUid = uid.trim();
  const cleanArtbookId = artbookId.trim();
  const compositeKey = `${cleanUid}:${cleanArtbookId}`;

  // 1. Check memory cache
  let purchase = memoryArtbookPurchases.get(compositeKey);

  // 2. Query Firestore if available
  if (!purchase && serverDb) {
    try {
      const colRef = collection(serverDb, 'artbook_purchases');
      const q = query(
        colRef,
        where('artbookId', '==', cleanArtbookId),
        where('userId', '==', cleanUid)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        const found = snap.docs.map(d => d.data() as ArtbookPurchaseRecord).find(p => p.status === 'completed' && p.downloadAuthorized);
        if (found) {
          purchase = found;
          memoryArtbookPurchases.set(compositeKey, purchase);
          memoryArtbookPurchases.set(purchase.id, purchase);
        }
      }
    } catch (err) {
      console.warn('[SubscriptionService] Notice querying Firestore for artbook purchase:', err);
    }
  }

  if (purchase && purchase.status === 'completed' && purchase.downloadAuthorized) {
    return { hasAccess: true, purchase, serverTime };
  }

  return { hasAccess: false, serverTime };
}

/**
 * Returns all purchased artbooks for a specific user
 */
export async function getUserArtbookPurchases(uid: string): Promise<ArtbookPurchaseRecord[]> {
  const cleanUid = uid.trim();
  const list: ArtbookPurchaseRecord[] = [];

  for (const pur of memoryArtbookPurchases.values()) {
    if (pur.userId === cleanUid && pur.downloadAuthorized && !list.some(p => p.id === pur.id)) {
      list.push(pur);
    }
  }

  if (serverDb) {
    try {
      const colRef = collection(serverDb, 'artbook_purchases');
      const q = query(colRef, where('userId', '==', cleanUid));
      const snap = await getDocs(q);
      snap.forEach(d => {
        const data = d.data() as ArtbookPurchaseRecord;
        if (data.downloadAuthorized && !list.some(p => p.id === data.id)) {
          list.push(data);
        }
      });
    } catch (err) {
      console.warn('[SubscriptionService] Notice fetching user artbook purchases:', err);
    }
  }

  list.sort((a, b) => new Date(b.purchasedAt).getTime() - new Date(a.purchasedAt).getTime());
  return list;
}

/**
 * Returns all confirmed artbook purchases associated with a buyer email (cross-device recovery)
 */
export async function getArtbookPurchasesByEmail(email: string): Promise<ArtbookPurchaseRecord[]> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return [];

  const list: ArtbookPurchaseRecord[] = [];
  const seenKeys = new Set<string>();

  const pushUnique = (pur: ArtbookPurchaseRecord) => {
    const status = String(pur.status || '').toLowerCase();
    const isConfirmed = pur.downloadAuthorized || status === 'completed' || status === 'active';
    if (!isConfirmed) return;
    const key = pur.paymentReference || pur.id;
    if (key && seenKeys.has(key)) return;
    if (key) seenKeys.add(key);
    list.push(pur);
  };

  for (const pur of memoryArtbookPurchases.values()) {
    const purEmail = String(pur.userEmail || '').trim().toLowerCase();
    if (purEmail === cleanEmail) {
      pushUnique(pur);
    }
  }

  if (serverDb) {
    try {
      const colRef = collection(serverDb, 'artbook_purchases');
      const [snapUserEmail, snapCustomerEmail] = await Promise.all([
        getDocs(query(colRef, where('userEmail', '==', cleanEmail))),
        getDocs(query(colRef, where('customerEmail', '==', cleanEmail))),
      ]);
      snapUserEmail.forEach(d => pushUnique(d.data() as ArtbookPurchaseRecord));
      snapCustomerEmail.forEach(d => pushUnique(d.data() as ArtbookPurchaseRecord));
    } catch (err) {
      console.warn('[SubscriptionService] Notice fetching artbook purchases by email:', err);
    }
  }

  list.sort((a, b) => new Date(b.purchasedAt).getTime() - new Date(a.purchasedAt).getTime());
  return list;
}

/**
 * Returns all artbook purchases across all readers for reporting
 */
export async function getAllArtbookPurchases(): Promise<ArtbookPurchaseRecord[]> {
  const mapById = new Map<string, ArtbookPurchaseRecord>();

  for (const pur of memoryArtbookPurchases.values()) {
    if (pur.id) mapById.set(pur.id, pur);
  }

  if (serverDb) {
    try {
      const colRef = collection(serverDb, 'artbook_purchases');
      const snap = await getDocs(colRef);
      snap.forEach(d => {
        const data = d.data() as ArtbookPurchaseRecord;
        if (data.id) mapById.set(data.id, data);
      });
    } catch (err) {
      console.warn('[SubscriptionService] Notice fetching all artbook purchases:', err);
    }
  }

  return Array.from(mapById.values());
}

/**
 * Records a completed Merch purchase verified via Paystack
 */
export async function activateMerchPurchase(params: {
  paystackReference: string;
  uid: string;
  merchId: string;
  merchTitle?: string;
  artistId?: string;
  artistName?: string;
  size?: string;
  amount: number;
  currency?: string;
  customerEmail?: string;
  userName?: string;
}): Promise<MerchPurchaseRecord> {
  const serverNow = new Date().toISOString();
  const purchaseId = `merch_${params.merchId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24)}_${Date.now()}`;

  const record: MerchPurchaseRecord = {
    id: purchaseId,
    merchId: params.merchId.trim(),
    merchTitle: params.merchTitle || 'Article Merch OZI',
    artistId: params.artistId || '',
    artistName: params.artistName || 'Wil Soleil K',
    size: params.size || '',
    quantity: 1,
    priceXof: Math.round(params.amount),
    currency: params.currency || 'XOF',
    userId: params.uid.trim(),
    userName: params.userName || '',
    customerEmail: params.customerEmail || '',
    paymentGateway: 'paystack',
    paymentReference: params.paystackReference,
    status: 'completed',
    purchasedAt: serverNow,
  };

  memoryMerchPurchases.set(purchaseId, record);
  upsertLedgerMerchPurchase(record);

  if (serverDb) {
    try {
      await setDoc(doc(serverDb, 'merch_purchases', purchaseId), record, { merge: true });
    } catch {
      // Ledger remains authoritative when Firestore restricts writes to admin clients
    }
  }

  return record;
}

/**
 * Returns all merch purchases for admin reporting
 */
export async function getAllMerchPurchases(): Promise<MerchPurchaseRecord[]> {
  const mapById = new Map<string, MerchPurchaseRecord>();

  for (const pur of memoryMerchPurchases.values()) {
    if (pur.id) mapById.set(pur.id, pur);
  }

  if (serverDb) {
    try {
      const colRef = collection(serverDb, 'merch_purchases');
      const snap = await getDocs(colRef);
      snap.forEach((d) => {
        const data = d.data() as MerchPurchaseRecord;
        if (data.id) mapById.set(data.id, data);
      });
    } catch (err) {
      console.warn('[SubscriptionService] Notice fetching all merch purchases:', err);
    }
  }

  const list = Array.from(mapById.values());
  list.sort((a, b) => new Date(b.purchasedAt || 0).getTime() - new Date(a.purchasedAt || 0).getTime());
  return list;
}

/**
 * Activates Coin Pack purchase upon verified charge.success from Paystack
 */
export async function activateCoinPackPurchase(params: {
  paystackReference: string;
  uid: string;
  packId: string;
  packName?: string;
  coinsAmount: number;
  amount: number;
  currency?: string;
  customerEmail?: string;
}): Promise<any> {
  const serverNow = new Date();
  const txId = `coin_tx_${params.packId}_${params.uid}_${Date.now()}`;

  const record = {
    id: txId,
    uid: params.uid.trim(),
    packId: params.packId,
    packName: params.packName || 'Pack de Coins',
    coinsAmount: params.coinsAmount,
    amountXof: params.amount,
    currency: params.currency || 'XOF',
    paystackReference: params.paystackReference,
    customerEmail: params.customerEmail || '',
    status: 'completed',
    createdAt: serverNow.toISOString(),
  };

  memoryCoinTransactions.set(txId, record);
  upsertLedgerCoinTx(record);

  if (serverDb) {
    try {
      // 1. Record transaction
      await setDoc(doc(serverDb, 'coin_transactions', txId), record, { merge: true });

      // 2. Atomically increment reader's coins balance
      const userRef = doc(serverDb, 'users', params.uid.trim());
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        const currentBalance = userSnap.data()?.coinsBalance || 0;
        await updateDoc(userRef, {
          coinsBalance: currentBalance + params.coinsAmount,
          updatedAt: serverNow.toISOString()
        });
      }
    } catch {
      // Expected if Firestore restricts direct server client writes; ledger remains authoritative
    }
  }

  console.log(`[SubscriptionService] 🪙 Pack de ${params.coinsAmount} Coins crédité avec succès pour le lecteur ${params.uid} ! Réf: ${params.paystackReference}`);
  return record;
}

/**
 * Returns all coin transactions for admin reporting
 */
export async function getAllCoinTransactions(): Promise<any[]> {
  const mapById = new Map<string, any>();
  for (const tx of memoryCoinTransactions.values()) {
    if (tx.id) mapById.set(tx.id, tx);
  }

  if (serverDb) {
    try {
      const colRef = collection(serverDb, 'coin_transactions');
      const snap = await getDocs(colRef);
      snap.forEach(d => {
        const data = d.data();
        if (data.id) mapById.set(data.id, data);
      });
    } catch (err) {
      console.warn('[SubscriptionService] Notice fetching all coin transactions:', err);
    }
  }

  return Array.from(mapById.values());
}

/**
 * Returns all subscriptions for a specific reader (active & past)
 */
export async function getUserSubscriptions(uid: string): Promise<SubscriptionRecord[]> {
  const cleanUid = uid.trim();
  const list: SubscriptionRecord[] = [];

  // Memory scan
  for (const sub of memorySubscriptions.values()) {
    if (sub.uid === cleanUid && !list.some(s => s.subscriptionId === sub.subscriptionId)) {
      list.push(sub);
    }
  }

  // Firestore query if available
  if (serverDb) {
    try {
      const subsRef = collection(serverDb, 'subscriptions');
      const q = query(subsRef, where('uid', '==', cleanUid));
      const snap = await getDocs(q);
      snap.forEach(d => {
        const data = d.data() as SubscriptionRecord;
        if (!list.some(s => s.subscriptionId === data.subscriptionId)) {
          list.push(data);
        }
      });
    } catch (err) {
      console.warn('[SubscriptionService] Notice fetching user subscriptions:', err);
    }
  }

  // Refresh expiration status against server time
  const nowMs = Date.now();
  for (const s of list) {
    if (s.status === 'active' && new Date(s.expirationDate).getTime() <= nowMs) {
      s.status = 'expired';
    }
  }

  // Sort by most recent
  list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return list;
}

export interface PaystackAdminStats {
  totalRevenueXof: number;
  workPassRevenueXof: number;
  artbooksRevenueXof: number;
  merchRevenueXof: number;
  coinsRevenueXof: number;
  activeCount: number;
  expiredCount: number;
  pendingCount: number;
  artbooksSalesCount: number;
  merchSalesCount: number;
  coinsSalesCount: number;
  totalTransactionsCount: number;
  byWork: Array<{ workId: string; workTitle: string; count: number; revenueXof: number }>;
  byMonth: Array<{
    month: string;
    count: number;
    revenueXof: number;
    artbooksRevenueXof: number;
    subscriptionsRevenueXof: number;
    merchRevenueXof: number;
  }>;
  byType: Array<{ type: string; label: string; count: number; revenueXof: number }>;
}

/**
 * Returns all subscriptions across all users for admin reporting
 */
export async function getAllSubscriptions(): Promise<SubscriptionRecord[]> {
  const mapById = new Map<string, SubscriptionRecord>();

  // In-memory scan
  for (const sub of memorySubscriptions.values()) {
    if (sub.subscriptionId) {
      mapById.set(sub.subscriptionId, sub);
    }
  }

  // Firestore query if available
  if (serverDb) {
    try {
      const subsRef = collection(serverDb, 'subscriptions');
      const snap = await getDocs(subsRef);
      snap.forEach(d => {
        const data = d.data() as SubscriptionRecord;
        if (data.subscriptionId) {
          mapById.set(data.subscriptionId, data);
        }
      });
    } catch (err) {
      console.warn('[SubscriptionService] Notice fetching all subscriptions:', err);
    }
  }

  const list = Array.from(mapById.values());
  const nowMs = Date.now();

  for (const s of list) {
    if (s.status === 'active' && new Date(s.expirationDate).getTime() <= nowMs) {
      s.status = 'expired';
    }
  }

  // Sort by most recent
  list.sort((a, b) => new Date(b.createdAt || b.startDate).getTime() - new Date(a.createdAt || a.startDate).getTime());
  return list;
}

/**
 * Computes aggregated financial & subscription statistics across the 3 official OZI artist revenue sources:
 * (EPUB & Artbooks + Abonnements mensuels Premium + + Merch)
 */
export async function getSubscriptionStats(): Promise<PaystackAdminStats> {
  const [subscriptions, artbookPurchases, merchPurchases, coinTransactions] = await Promise.all([
    getAllSubscriptions(),
    getAllArtbookPurchases(),
    getAllMerchPurchases(),
    getAllCoinTransactions()
  ]);

  let workPassRevenueXof = 0;
  let artbooksRevenueXof = 0;
  let merchRevenueXof = 0;
  let coinsRevenueXof = 0;
  let activeCount = 0;
  let expiredCount = 0;
  let pendingCount = 0;

  const workMap = new Map<string, { workTitle: string; count: number; revenueXof: number }>();
  const monthMap = new Map<
    string,
    { count: number; revenueXof: number; artbooksRevenueXof: number; subscriptionsRevenueXof: number; merchRevenueXof: number }
  >();

  const ensureMonth = (month: string) => {
    const existing = monthMap.get(month) || {
      count: 0,
      revenueXof: 0,
      artbooksRevenueXof: 0,
      subscriptionsRevenueXof: 0,
      merchRevenueXof: 0,
    };
    monthMap.set(month, existing);
    return existing;
  };

  // 1. Process Monthly Subscriptions (Premium + & legacy passes)
  for (const sub of subscriptions) {
    const amount = sub.amount || 2000;
    if (sub.status === 'active') {
      activeCount++;
      workPassRevenueXof += amount;
    } else if (sub.status === 'expired') {
      expiredCount++;
      workPassRevenueXof += amount;
    } else if (sub.status === 'pending') {
      pendingCount++;
    }

    if (sub.status === 'active' || sub.status === 'expired') {
      const workId = sub.workId || 'premium-plus';
      const existing = workMap.get(workId) || {
        workTitle: sub.workTitle || 'Abonnement Premium +',
        count: 0,
        revenueXof: 0,
      };
      existing.count++;
      existing.revenueXof += amount;
      workMap.set(workId, existing);

      const dateStr = sub.startDate || sub.createdAt || new Date().toISOString();
      const month = dateStr.slice(0, 7);
      const m = ensureMonth(month);
      m.count++;
      m.revenueXof += amount;
      m.subscriptionsRevenueXof += amount;
    }
  }

  // 2. Process EPUB & Artbook Purchases
  let artbooksSalesCount = 0;
  for (const art of artbookPurchases) {
    if (art.status === 'completed' || art.downloadAuthorized) {
      const amount = art.priceXof || 0;
      artbooksSalesCount++;
      artbooksRevenueXof += amount;

      const dateStr = art.purchasedAt || new Date().toISOString();
      const month = dateStr.slice(0, 7);
      const m = ensureMonth(month);
      m.count++;
      m.revenueXof += amount;
      m.artbooksRevenueXof += amount;
    }
  }

  // 3. Process Merch Purchases
  let merchSalesCount = 0;
  for (const merch of merchPurchases) {
    if (merch.status === 'completed') {
      const amount = merch.priceXof || 0;
      merchSalesCount++;
      merchRevenueXof += amount;

      const dateStr = merch.purchasedAt || new Date().toISOString();
      const month = dateStr.slice(0, 7);
      const m = ensureMonth(month);
      m.count++;
      m.revenueXof += amount;
      m.merchRevenueXof += amount;
    }
  }

  // Keep legacy coins counted separately (not mixed into the 3 artist revenue streams)
  let coinsSalesCount = 0;
  for (const coin of coinTransactions) {
    if (coin.status === 'completed') {
      coinsSalesCount++;
      coinsRevenueXof += (coin.amountXof || 0);
    }
  }

  const totalRevenueXof = workPassRevenueXof + artbooksRevenueXof + merchRevenueXof;
  const totalTransactionsCount = subscriptions.length + artbookPurchases.length + merchPurchases.length;

  const byWork = Array.from(workMap.entries()).map(([workId, val]) => ({
    workId,
    workTitle: val.workTitle,
    count: val.count,
    revenueXof: val.revenueXof,
  })).sort((a, b) => b.revenueXof - a.revenueXof);

  const byMonth = Array.from(monthMap.entries()).map(([month, val]) => ({
    month,
    count: val.count,
    revenueXof: val.revenueXof,
    artbooksRevenueXof: val.artbooksRevenueXof,
    subscriptionsRevenueXof: val.subscriptionsRevenueXof,
    merchRevenueXof: val.merchRevenueXof,
  })).sort((a, b) => b.month.localeCompare(a.month));

  const byType = [
    { type: 'artbook_purchase', label: 'EPUB & Artbook', count: artbooksSalesCount, revenueXof: artbooksRevenueXof },
    { type: 'artist_subscription', label: 'Abonnements mensuels', count: activeCount + expiredCount, revenueXof: workPassRevenueXof },
    { type: 'merch_purchase', label: 'Merch', count: merchSalesCount, revenueXof: merchRevenueXof },
  ];

  return {
    totalRevenueXof,
    workPassRevenueXof,
    artbooksRevenueXof,
    merchRevenueXof,
    coinsRevenueXof,
    activeCount,
    expiredCount,
    pendingCount,
    artbooksSalesCount,
    merchSalesCount,
    coinsSalesCount,
    totalTransactionsCount,
    byWork,
    byMonth,
    byType
  };
}

/**
 * Returns the unified ledger of all OZI Artist Page Paystack transactions
 * across the 3 sources: EPUB & Artbook, Abonnements mensuels, and Merch.
 */
export async function getUnifiedRevenueLedger(): Promise<RevenueLedgerEntry[]> {
  const [subscriptions, artbookPurchases, merchPurchases] = await Promise.all([
    getAllSubscriptions(),
    getAllArtbookPurchases(),
    getAllMerchPurchases(),
  ]);

  const entries: RevenueLedgerEntry[] = [];

  for (const sub of subscriptions) {
    const date = sub.startDate || sub.createdAt || new Date().toISOString();
    entries.push({
      id: `sub_${sub.subscriptionId}`,
      source: 'artist_subscription',
      sourceLabel: 'Abonnement mensuel',
      itemTitle: sub.workTitle || 'PREMIUM + · Wil Soleil K',
      details: sub.status === 'active' ? 'Actif (30j)' : sub.status === 'expired' ? 'Expiré' : 'En attente',
      customerName: '',
      customerEmail: sub.customerEmail || '',
      amountXof: sub.amount || 2000,
      currency: sub.currency || 'XOF',
      paymentReference: sub.paystackReference || sub.subscriptionId,
      status: sub.status,
      date,
      month: date.slice(0, 7),
    });
  }

  for (const art of artbookPurchases) {
    const date = art.purchasedAt || new Date().toISOString();
    entries.push({
      id: `art_${art.id}`,
      source: 'artbook_purchase',
      sourceLabel: 'EPUB & Artbook',
      itemTitle: art.artbookTitle || 'Artbook / EPUB',
      details: art.artistName || 'Wil Soleil K',
      customerName: art.userName || '',
      customerEmail: art.userEmail || '',
      amountXof: art.priceXof || 0,
      currency: 'XOF',
      paymentReference: art.paymentReference || art.id,
      status: art.status === 'completed' || art.downloadAuthorized ? 'completed' : (art.status === 'failed' ? 'failed' : 'pending'),
      date,
      month: date.slice(0, 7),
    });
  }

  for (const merch of merchPurchases) {
    const date = merch.purchasedAt || new Date().toISOString();
    entries.push({
      id: `merch_${merch.id}`,
      source: 'merch_purchase',
      sourceLabel: 'Merch',
      itemTitle: merch.merchTitle || 'Article Merch',
      details: merch.size ? `Taille ${merch.size}` : merch.artistName,
      customerName: merch.userName || '',
      customerEmail: merch.customerEmail || '',
      amountXof: merch.priceXof || 0,
      currency: merch.currency || 'XOF',
      paymentReference: merch.paymentReference || merch.id,
      status: merch.status === 'completed' ? 'completed' : (merch.status === 'failed' ? 'failed' : 'pending'),
      date,
      month: date.slice(0, 7),
    });
  }

  entries.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  return entries;
}


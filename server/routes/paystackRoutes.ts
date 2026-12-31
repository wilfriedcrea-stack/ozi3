import { Router, Request, Response } from 'express';
import {
  initializePaystackTransaction,
  verifyPaystackSignature,
  verifyPaystackTransaction,
  getPaystackConfigSummary,
  savePaystackConfig,
  isValidPaystackReferenceFormat,
} from '../services/paystackServerService';
import {
  createPendingSubscription,
  activateSubscription,
  hasValidAccess,
  getUserSubscriptions,
  getAllSubscriptions,
  getSubscriptionStats,
  activateArtbookPurchase,
  activateMerchPurchase,
  hasArtbookAccess,
  getUserArtbookPurchases,
  getArtbookPurchasesByEmail,
  activateCoinPackPurchase,
  getUnifiedRevenueLedger,
} from '../services/subscriptionService';
import {
  getClientIp,
  isAdminAuthorized,
  readStudioDataFile,
  verifyFirebaseBearerToken,
} from './studioDataRoutes';

export const paystackRouter = Router();

const emailRecoveryLimiter = new Map<string, { count: number; windowStart: number }>();

function checkEmailRecoveryLimit(ip: string): boolean {
  const now = Date.now();
  const entry = emailRecoveryLimiter.get(ip);
  if (!entry || now - entry.windowStart > 5 * 60 * 1000) {
    emailRecoveryLimiter.set(ip, { count: 1, windowStart: now });
    return true;
  }
  if (entry.count >= 12) {
    return false;
  }
  entry.count += 1;
  return true;
}

function getRequestOrigin(req: Request): string {
  const rawProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim().toLowerCase();
  const proto = rawProto === 'http' || rawProto === 'https' ? rawProto : 'https';
  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000').split(',')[0].trim();
  const safeHost = /^[a-z0-9.-]+(:\d+)?$/i.test(rawHost) ? rawHost : 'localhost:3000';
  return `${proto}://${safeHost}`;
}

function resolveAuthoritativePrice(paymentType: string, targetId: string, fallbackAmount: number): number | null {
  const studioData = readStudioDataFile();

  if (paymentType === 'artbook_purchase') {
    const artbooks = Array.isArray(studioData.artbooks) ? (studioData.artbooks as any[]) : [];
    const found = artbooks.find((a) => a && (a.id === targetId || a.slug === targetId));
    if (found) {
      if (found.isFree || typeof found.price !== 'number' || !Number.isFinite(found.price) || found.price <= 0) {
        return null;
      }
      return Math.round(found.price);
    }
  } else if (paymentType === 'artist_subscription') {
    const artists = Array.isArray(studioData.artists) ? (studioData.artists as any[]) : [];
    const found = artists.find((a) => a && (a.id === targetId || a.slug === targetId)) || artists[0];
    const configuredPrice = Number(found?.premiumConfig?.priceCfa);
    if (Number.isFinite(configuredPrice) && configuredPrice >= 100) {
      return Math.round(configuredPrice);
    }
    return 2000;
  } else if (paymentType === 'merch_purchase') {
    const artists = Array.isArray(studioData.artists) ? (studioData.artists as any[]) : [];
    for (const artist of artists) {
      const items = Array.isArray(artist?.merchItems) ? artist.merchItems : [];
      const found = items.find((m: any) => m && m.id === targetId);
      if (found) {
        if (!found.isAvailable || typeof found.priceCfa !== 'number' || !Number.isFinite(found.priceCfa) || found.priceCfa <= 0) {
          return null;
        }
        return Math.round(found.priceCfa);
      }
    }
  }

  if (!Number.isFinite(fallbackAmount) || fallbackAmount < 100 || fallbackAmount > 10_000_000) {
    return null;
  }
  return Math.round(fallbackAmount);
}

/**
 * GET /api/paystack/admin/config
 * Admin-only: returns masked Paystack status & public key (never raw secret key)
 */
paystackRouter.get('/admin/config', (req: Request, res: Response) => {
  if (!isAdminAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Session administrateur requise.' });
  }
  return res.status(200).json({
    success: true,
    config: getPaystackConfigSummary(getRequestOrigin(req)),
  });
});

/**
 * POST /api/paystack/admin/config
 * Admin-only: saves Paystack secret/public keys securely on server
 */
paystackRouter.post('/admin/config', (req: Request, res: Response) => {
  if (!isAdminAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Session administrateur requise.' });
  }

  const secretKey = typeof req.body?.secretKey === 'string' ? req.body.secretKey : undefined;
  const publicKey = typeof req.body?.publicKey === 'string' ? req.body.publicKey : undefined;
  const clearSecret = Boolean(req.body?.clearSecret);

  const result = savePaystackConfig({ secretKey, publicKey, clearSecret });
  if (!result.success) {
    return res.status(400).json({ success: false, error: result.error });
  }

  return res.status(200).json({
    success: true,
    config: getPaystackConfigSummary(getRequestOrigin(req)),
  });
});

/**
 * POST /api/paystack/initialize
 * Initiates a Paystack transaction for Artbook Purchase ('artbook_purchase').
 * Work passes (30-day pass) and coin packs are disabled.
 */
paystackRouter.post('/initialize', async (req: Request, res: Response) => {
  try {
    const {
      uid,
      paymentType: rawPaymentType,
      targetId: rawTargetId,
      artbookId,
      artbookTitle,
      artistId,
      artistName,
      merchId,
      merchTitle,
      merchSize,
      title,
      email,
      name,
      customerName,
      amount,
      currency,
      callbackUrl,
    } = req.body;

    const paymentType = rawPaymentType || (artbookId ? 'artbook_purchase' : (merchId ? 'merch_purchase' : (artistId ? 'artist_subscription' : '')));
    const targetId = rawTargetId || artbookId || merchId || artistId;

    const allowedTypes = new Set(['artbook_purchase', 'artist_subscription', 'merch_purchase']);
    if (!allowedTypes.has(paymentType)) {
      return res.status(400).json({
        success: false,
        message: 'Seuls les artbooks/EPUB, les abonnements mensuels artiste et le merch sont disponibles via Paystack.',
      });
    }

    if (!uid || !targetId) {
      return res.status(400).json({
        success: false,
        message: 'Identifiant utilisateur (uid) et identifiant produit obligatoires.',
      });
    }

    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({
        success: false,
        message: 'Une adresse e-mail valide est requise pour recevoir votre reçu Paystack.',
      });
    }
    const numericAmount = resolveAuthoritativePrice(paymentType, String(targetId), Number(amount));
    if (numericAmount === null) {
      return res.status(400).json({
        success: false,
        message: 'Montant invalide ou article non éligible au paiement.',
      });
    }
    const validCurrency = (currency || 'XOF').toUpperCase();
    if (validCurrency !== 'XOF') {
      return res.status(400).json({
        success: false,
        message: 'Seule la devise FCFA (XOF) est acceptée.',
      });
    }

    const initResult = await initializePaystackTransaction({
      email: cleanEmail,
      amount: numericAmount,
      currency: validCurrency,
      uid: String(uid),
      paymentType: paymentType as 'artbook_purchase' | 'artist_subscription' | 'merch_purchase',
      targetId: String(targetId),
      title: typeof title === 'string' ? title : undefined,
      artbookId,
      artbookTitle,
      artistId: artistId || (paymentType === 'artist_subscription' ? String(targetId) : undefined),
      artistName,
      merchId: merchId || (paymentType === 'merch_purchase' ? String(targetId) : undefined),
      merchTitle,
      merchSize: typeof merchSize === 'string' ? merchSize : undefined,
      workTitle: paymentType === 'artist_subscription' ? (title || `PREMIUM + · ${artistName || 'Wil Soleil K'}`) : undefined,
      customerName: typeof customerName === 'string' ? customerName : (typeof name === 'string' ? name : ''),
      callbackUrl,
      originUrl: getRequestOrigin(req),
    });

    if (!initResult.success || !initResult.reference) {
      return res.status(400).json(initResult);
    }

    if (paymentType === 'artist_subscription') {
      await createPendingSubscription({
        uid: String(uid),
        workId: String(artistId || targetId),
        workTitle: typeof title === 'string' && title.trim() ? title.trim() : `PREMIUM + · ${artistName || 'Wil Soleil K'}`,
        amount: numericAmount,
        currency: validCurrency,
        paystackReference: initResult.reference,
        customerEmail: cleanEmail,
      });
    }

    return res.status(200).json(initResult);
  } catch (err: any) {
    console.error('[paystackRouter] Error in /initialize:', err);
    return res.status(500).json({
      success: false,
      message: err.message || 'Erreur lors de l\'initialisation du paiement Paystack.',
    });
  }
});

/**
 * POST /api/paystack/webhook
 * Validates x-paystack-signature using HMAC SHA512, parses event, and activates purchase
 */
paystackRouter.post('/webhook', async (req: Request, res: Response) => {
  try {
    const signature = req.headers['x-paystack-signature'] as string;

    const rawBody = (req as any).rawBody || (Buffer.isBuffer(req.body)
      ? req.body
      : (typeof req.body === 'string' ? Buffer.from(req.body) : Buffer.from(JSON.stringify(req.body || {}))));

    const isValid = verifyPaystackSignature(rawBody, signature);
    if (!isValid) {
      console.warn('[paystackRouter] Invalid Paystack Webhook signature received');
      return res.status(401).json({ status: 'error', message: 'Signature Paystack invalide' });
    }

    let eventPayload: any;
    try {
      eventPayload = JSON.parse(rawBody.toString('utf8'));
    } catch {
      eventPayload = req.body;
    }

    const eventName = eventPayload?.event;

    if (eventName === 'charge.success') {
      const data = eventPayload.data;
      const metadata = data?.metadata || {};

      const uid = metadata.uid;
      const paymentType = metadata.paymentType || (metadata.artbookId ? 'artbook_purchase' : (metadata.merchId ? 'merch_purchase' : (metadata.artistId ? 'artist_subscription' : (metadata.packId ? 'coin_pack' : 'work_pass'))));
      const reference = data?.reference;
      const rawAmount = data?.amount || 0;
      const amount = Math.round(rawAmount / 100);
      const currency = String(data?.currency || 'XOF').toUpperCase();
      const customerEmail = data?.customer?.email || metadata.email || '';

      const targetIdForPrice =
        paymentType === 'artbook_purchase'
          ? (metadata.artbookId || metadata.targetId)
          : paymentType === 'merch_purchase'
          ? (metadata.merchId || metadata.targetId)
          : (metadata.artistId || metadata.workId || metadata.targetId);

      if (currency !== 'XOF') {
        console.warn('[paystackRouter] Webhook rejected: unexpected currency', currency, reference);
        return res.status(200).json({ status: 'ignored', reason: 'invalid_currency' });
      }

      if (targetIdForPrice && ['artbook_purchase', 'merch_purchase', 'artist_subscription', 'work_pass'].includes(paymentType)) {
        const expectedPrice = resolveAuthoritativePrice(paymentType, String(targetIdForPrice), Number(metadata.expectedAmount) || 0);
        if (expectedPrice === null || amount < expectedPrice) {
          console.warn('[paystackRouter] Webhook rejected: insufficient amount', { paymentType, amount, expectedPrice, reference });
          return res.status(200).json({ status: 'ignored', reason: 'insufficient_amount' });
        }
      }

      if (paymentType === 'artbook_purchase') {
        const artbookId = metadata.artbookId || metadata.targetId;
        if (uid && artbookId) {
          await activateArtbookPurchase({
            paystackReference: reference || `art_ref_${Date.now()}`,
            uid,
            artbookId,
            artbookTitle: metadata.artbookTitle || metadata.title,
            artistName: metadata.artistName,
            amount,
            currency,
            customerEmail,
            userName: metadata.customerName || '',
          });
        }
      } else if (paymentType === 'merch_purchase') {
        const merchId = metadata.merchId || metadata.targetId;
        if (uid && merchId) {
          await activateMerchPurchase({
            paystackReference: reference || `merch_ref_${Date.now()}`,
            uid,
            merchId,
            merchTitle: metadata.merchTitle || metadata.title,
            artistId: metadata.artistId || '',
            artistName: metadata.artistName || 'Wil Soleil K',
            size: metadata.merchSize || '',
            amount,
            currency,
            customerEmail,
            userName: metadata.customerName || '',
          });
        }
      } else if (paymentType === 'artist_subscription' || paymentType === 'work_pass') {
        const targetId = metadata.artistId || metadata.workId || metadata.targetId;
        if (uid && targetId) {
          await activateSubscription({
            paystackReference: reference || `ref_${Date.now()}`,
            uid,
            workId: targetId,
            amount,
            currency,
            customerEmail,
            workTitle: metadata.workTitle || metadata.title || `PREMIUM + · ${metadata.artistName || 'Wil Soleil K'}`,
          });
        }
      }
    }

    return res.status(200).json({ status: 'success' });
  } catch (err: any) {
    console.error('[paystackRouter] Webhook handling error:', err);
    return res.status(500).json({ status: 'error', message: err.message });
  }
});

/**
 * GET /api/paystack/verify/:reference
 * Verifies a transaction reference strictly against Paystack API and activates purchase
 */
paystackRouter.get('/verify/:reference', async (req: Request, res: Response) => {
  try {
    const reference = String(req.params.reference || '');
    const queryUid = (req.query.uid as string) || (req.headers['x-reader-uid'] as string);

    if (!isValidPaystackReferenceFormat(reference)) {
      return res.status(400).json({ success: false, verified: false, message: 'Référence Paystack invalide.' });
    }

    const verifyResult = await verifyPaystackTransaction(reference);

    if (!verifyResult.success) {
      return res.status(200).json({
        success: false,
        verified: false,
        status: verifyResult.status,
        message: verifyResult.status === 'unconfigured'
          ? 'Passerelle Paystack non configurée.'
          : 'Paiement non encore validé ou en attente.',
      });
    }

    const uid = verifyResult.uid;
    const paymentType = verifyResult.paymentType;
    const targetId = verifyResult.targetId || verifyResult.workId || verifyResult.artbookId || verifyResult.packId;

    if (!uid || !targetId || !paymentType) {
      return res.status(400).json({
        success: false,
        verified: false,
        message: 'Métadonnées de transaction signées incomplètes.',
      });
    }

    if (queryUid && queryUid !== uid && !isAdminAuthorized(req)) {
      return res.status(403).json({
        success: false,
        verified: false,
        message: 'Référence non associée à cet utilisateur.',
      });
    }

    const paidCurrency = String(verifyResult.currency || 'XOF').toUpperCase();
    if (paidCurrency !== 'XOF') {
      return res.status(400).json({
        success: false,
        verified: false,
        message: 'Devise de transaction invalide (XOF attendu).',
      });
    }

    const expectedPrice = resolveAuthoritativePrice(paymentType, targetId, verifyResult.expectedAmount || verifyResult.amount || 0);
    if (expectedPrice === null || (verifyResult.amount || 0) < expectedPrice) {
      return res.status(400).json({
        success: false,
        verified: false,
        message: 'Montant réglé insuffisant pour cet article.',
      });
    }

    if (paymentType === 'artbook_purchase') {
      const purchase = await activateArtbookPurchase({
        paystackReference: reference,
        uid,
        artbookId: targetId,
        artbookTitle: verifyResult.artbookTitle,
        artistName: verifyResult.artistName,
        amount: verifyResult.amount || expectedPrice,
        currency: verifyResult.currency || 'XOF',
        customerEmail: verifyResult.customerEmail || '',
        userName: verifyResult.customerName || '',
      });
      return res.status(200).json({
        success: true,
        verified: true,
        paymentType: 'artbook_purchase',
        purchase,
        message: 'Artbook débloqué avec succès !',
      });
    } else if (paymentType === 'merch_purchase') {
      const purchase = await activateMerchPurchase({
        paystackReference: reference,
        uid,
        merchId: targetId,
        merchTitle: verifyResult.merchTitle,
        artistId: verifyResult.artistId,
        artistName: verifyResult.artistName,
        size: verifyResult.merchSize,
        amount: verifyResult.amount || expectedPrice,
        currency: verifyResult.currency || 'XOF',
        customerEmail: verifyResult.customerEmail || '',
        userName: verifyResult.customerName || '',
      });
      return res.status(200).json({
        success: true,
        verified: true,
        paymentType: 'merch_purchase',
        purchase,
        message: 'Commande Merch confirmée avec succès !',
      });
    } else if (paymentType === 'coin_pack') {
      const coinTx = await activateCoinPackPurchase({
        paystackReference: reference,
        uid,
        packId: targetId,
        packName: verifyResult.workTitle,
        coinsAmount: verifyResult.coinsAmount || 50,
        amount: verifyResult.amount || 1000,
        currency: verifyResult.currency || 'XOF',
        customerEmail: verifyResult.customerEmail || '',
      });
      return res.status(200).json({
        success: true,
        verified: true,
        paymentType: 'coin_pack',
        coinTx,
        message: 'Pack de Coins crédité avec succès !',
      });
    } else {
      const activeSub = await activateSubscription({
        paystackReference: reference,
        uid,
        workId: targetId,
        amount: verifyResult.amount || expectedPrice || 2000,
        currency: verifyResult.currency || 'XOF',
        customerEmail: verifyResult.customerEmail || '',
        workTitle: verifyResult.workTitle || `PREMIUM + · ${verifyResult.artistName || 'Wil Soleil K'}`,
      });

      return res.status(200).json({
        success: true,
        verified: true,
        paymentType: paymentType === 'artist_subscription' ? 'artist_subscription' : 'work_pass',
        subscription: activeSub,
        message: 'Abonnement mensuel Premium + confirmé et actif !',
      });
    }
  } catch (err: any) {
    console.error('[paystackRouter] Error in /verify/:reference:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * GET /api/artbooks/check-access & /api/paystack/artbooks/check-access
 */
paystackRouter.get(['/artbooks/check-access', '/check-access'], async (req: Request, res: Response) => {
  try {
    const uid = (req.query.uid as string) || (req.headers['x-reader-uid'] as string);
    const artbookId = req.query.artbookId as string;
    const workId = req.query.workId as string;

    if (!uid) {
      return res.status(400).json({ hasAccess: false, message: 'Paramètre uid requis.' });
    }

    const OWNER_VIP_EMAIL = 'wilfriedcrea@gmail.com';
    let fbUser: { uid: string; email: string; emailVerified: boolean } | null = null;
    const isAdmin = isAdminAuthorized(req);
    if (!isAdmin) {
      fbUser = await verifyFirebaseBearerToken(req);
      if (!fbUser) {
        return res.status(401).json({ hasAccess: false, message: 'Authentification requise.' });
      }
      if (fbUser.uid !== uid) {
        return res.status(403).json({ hasAccess: false, message: 'Accès non autorisé.' });
      }
    }

    if (workId) {
      const isOwnerEmail =
        Boolean(fbUser?.email) &&
        fbUser?.emailVerified === true &&
        String(fbUser?.email || '').trim().toLowerCase() === OWNER_VIP_EMAIL;
      if (isAdmin || isOwnerEmail) {
        return res.status(200).json({
          hasAccess: true,
          reason: 'active',
          remainingDays: 365,
          daysRemaining: 365,
          serverTime: new Date().toISOString(),
        });
      }
      const workRes = await hasValidAccess(uid, workId);
      return res.status(200).json(workRes);
    }

    if (!artbookId) {
      return res.status(400).json({
        hasAccess: false,
        message: 'Paramètres uid et artbookId requis.',
      });
    }

    const result = await hasArtbookAccess(uid, artbookId);
    return res.status(200).json(result);
  } catch (err: any) {
    console.error('[paystackRouter] Error in /artbooks/check-access:', err);
    return res.status(500).json({ hasAccess: false, error: err.message });
  }
});

/**
 * GET /api/artbooks/user-purchases/:uid & /api/paystack/artbooks/user-purchases/:uid
 */
paystackRouter.get(['/artbooks/user-purchases/:uid', '/user-purchases/:uid'], async (req: Request, res: Response) => {
  try {
    const uid = String(req.params.uid || '');
    if (!uid) return res.status(400).json({ error: 'UID manquant' });

    if (!isAdminAuthorized(req)) {
      const fbUser = await verifyFirebaseBearerToken(req);
      if (!fbUser) {
        return res.status(401).json({ success: false, error: 'Authentification requise.' });
      }
      if (fbUser.uid !== uid) {
        return res.status(403).json({ success: false, error: 'Accès refusé.' });
      }
    }

    const purchases = await getUserArtbookPurchases(uid);
    return res.status(200).json({ success: true, purchases });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/artbooks/purchases-by-email & /api/paystack/artbooks/purchases-by-email & /api/paystack/purchases-by-email
 */
paystackRouter.get(['/artbooks/purchases-by-email', '/purchases-by-email'], async (req: Request, res: Response) => {
  try {
    const ip = getClientIp(req);
    if (!checkEmailRecoveryLimit(ip)) {
      return res.status(429).json({
        success: false,
        message: 'Trop de recherches effectuées. Veuillez patienter quelques minutes.',
        purchases: [],
      });
    }

    const rawEmail = String(req.query.email || '').trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!rawEmail || !emailRegex.test(rawEmail)) {
      return res.status(400).json({
        success: false,
        message: 'Veuillez saisir une adresse e-mail valide.',
        purchases: [],
      });
    }

    const isAdmin = isAdminAuthorized(req);
    const fbUser = isAdmin ? null : await verifyFirebaseBearerToken(req);
    const isOwner = Boolean(fbUser && fbUser.emailVerified && fbUser.email.toLowerCase() === rawEmail);

    const purchases = await getArtbookPurchasesByEmail(rawEmail);
    const responsePurchases = (isAdmin || isOwner)
      ? purchases
      : purchases.map((p) => ({
          id: p.id,
          artbookId: p.artbookId,
          artbookTitle: p.artbookTitle,
          artistName: p.artistName,
          priceXof: p.priceXof,
          status: p.status,
          purchasedAt: p.purchasedAt,
          downloadAuthorized: p.downloadAuthorized,
          paymentReference: p.paymentReference,
        }));

    return res.status(200).json({
      success: true,
      purchases: responsePurchases,
      count: responsePurchases.length,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message, purchases: [] });
  }
});

/**
 * GET /api/premium/user-subscriptions/:uid
 */
paystackRouter.get('/user-subscriptions/:uid', async (req: Request, res: Response) => {
  try {
    const uid = String(req.params.uid || '');
    if (!uid) {
      return res.status(400).json({ error: 'UID manquant' });
    }

    if (!isAdminAuthorized(req)) {
      const fbUser = await verifyFirebaseBearerToken(req);
      if (!fbUser) {
        return res.status(401).json({ success: false, error: 'Authentification requise.' });
      }
      if (fbUser.uid !== uid) {
        return res.status(403).json({ success: false, error: 'Accès refusé.' });
      }
    }

    const subscriptions = await getUserSubscriptions(uid);
    return res.status(200).json({
      success: true,
      subscriptions,
      serverTime: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error('[paystackRouter] Error in /user-subscriptions:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/paystack/simulate-success
 * Admin-only sandbox helper to test a 30-day subscription entry in dashboard
 */
paystackRouter.post('/simulate-success', async (req: Request, res: Response) => {
  if (!isAdminAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Action réservée à l\'administrateur connecté.' });
  }

  try {
    const { uid, workId, workTitle, amount } = req.body;
    if (!uid || !workId) {
      return res.status(400).json({ error: 'uid and workId are required' });
    }

    const reference = `sim_${Date.now()}`;
    const sub = await activateSubscription({
      paystackReference: reference,
      uid,
      workId,
      amount: Number(amount) || 2000,
      currency: 'XOF',
      workTitle: workTitle || 'Œuvre OZI',
    });

    return res.status(200).json({
      success: true,
      subscription: sub,
      message: 'Abonnement test activé côté admin.',
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/paystack/admin/subscriptions
 * Admin-only: returns all subscription records across the platform
 */
paystackRouter.get('/admin/subscriptions', async (req: Request, res: Response) => {
  if (!isAdminAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Session administrateur requise.' });
  }
  try {
    const subscriptions = await getAllSubscriptions();
    return res.status(200).json({
      success: true,
      subscriptions,
      count: subscriptions.length,
      serverTime: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error('[paystackRouter] Error in /admin/subscriptions:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/paystack/admin/stats
 * Admin-only: returns aggregated financial stats
 */
paystackRouter.get('/admin/stats', async (req: Request, res: Response) => {
  if (!isAdminAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Session administrateur requise.' });
  }
  try {
    const stats = await getSubscriptionStats();
    return res.status(200).json({
      success: true,
      stats,
      serverTime: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error('[paystackRouter] Error in /admin/stats:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/paystack/admin/revenue-ledger
 * Admin-only: unified monthly ledger of the 3 official OZI revenue sources
 * (EPUB & Artbook, Abonnements mensuels, Merch)
 */
paystackRouter.get('/admin/revenue-ledger', async (req: Request, res: Response) => {
  if (!isAdminAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Session administrateur requise.' });
  }
  try {
    const [stats, entries] = await Promise.all([
      getSubscriptionStats(),
      getUnifiedRevenueLedger(),
    ]);
    return res.status(200).json({
      success: true,
      stats,
      entries,
      serverTime: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error('[paystackRouter] Error in /admin/revenue-ledger:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

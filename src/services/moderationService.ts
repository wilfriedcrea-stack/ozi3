import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  Unsubscribe,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { BlockedEmailRecord } from '../types';
import { buildStudioAuthHeaders } from './studioSyncService';

const BLOCKED_EMAILS_COLLECTION = 'blocked_emails';
const BLOCKED_EMAILS_STORAGE_KEY = 'ozi_blocked_emails_v1';

export const BLOCKED_EMAIL_ERROR_MESSAGE =
  "Votre adresse e-mail a été bloquée par l'administration. Vous ne pouvez plus écrire sur le site.";

export function normalizeBlockedEmail(email?: string | null): string {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

export function isValidBlockedEmailFormat(email: string): boolean {
  return /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email);
}

export function readCachedBlockedEmails(): BlockedEmailRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(BLOCKED_EMAILS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is BlockedEmailRecord =>
        Boolean(item && typeof item.email === 'string' && item.email.trim().length > 0)
    );
  } catch {
    return [];
  }
}

export function writeCachedBlockedEmails(records: BlockedEmailRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(BLOCKED_EMAILS_STORAGE_KEY, JSON.stringify(records));
  } catch {}
}

export function isEmailInLocalBlockCache(email?: string | null): boolean {
  const normalized = normalizeBlockedEmail(email);
  if (!normalized || normalized === 'wilfriedcrea@gmail.com') return false;
  return readCachedBlockedEmails().some((item) => normalizeBlockedEmail(item.email) === normalized);
}

export async function fetchBlockedEmailsFromServer(): Promise<BlockedEmailRecord[] | null> {
  try {
    const resp = await fetch('/api/admin/blocked-emails', {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      headers: buildStudioAuthHeaders(),
    });
    if (!resp.ok) return null;
    const json = await resp.json().catch(() => null);
    if (json?.success && Array.isArray(json.blockedEmails)) {
      writeCachedBlockedEmails(json.blockedEmails);
      return json.blockedEmails as BlockedEmailRecord[];
    }
    return null;
  } catch {
    return null;
  }
}

export async function checkIsEmailBlocked(email?: string | null): Promise<boolean> {
  const normalized = normalizeBlockedEmail(email);
  if (!normalized || normalized === 'wilfriedcrea@gmail.com') return false;

  if (isEmailInLocalBlockCache(normalized)) {
    return true;
  }

  try {
    const resp = await fetch(
      `/api/blocked-emails/check?email=${encodeURIComponent(normalized)}`,
      {
        method: 'GET',
        cache: 'no-store',
      }
    );
    if (resp.ok) {
      const json = await resp.json().catch(() => null);
      if (json?.success && json?.blocked === true) {
        return true;
      }
    }
  } catch {}

  try {
    const snap = await getDoc(doc(db, BLOCKED_EMAILS_COLLECTION, normalized));
    if (snap.exists()) {
      return true;
    }
  } catch {
    // Expected when non-admin/unauthenticated reads another email doc
  }

  return false;
}

export function subscribeToBlockedEmails(
  onChange: (records: BlockedEmailRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const cached = readCachedBlockedEmails();
  if (cached.length > 0) {
    onChange(cached);
  }

  fetchBlockedEmailsFromServer().then((srv) => {
    if (srv) onChange(srv);
  });

  return onSnapshot(
    collection(db, BLOCKED_EMAILS_COLLECTION),
    (snapshot) => {
      const docs = snapshot.docs.map((d) => d.data() as BlockedEmailRecord);
      docs.sort((a, b) => Date.parse(b.blockedAt || '') - Date.parse(a.blockedAt || ''));
      writeCachedBlockedEmails(docs);
      onChange(docs);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export function subscribeToCurrentEmailBlockStatus(
  email: string | undefined | null,
  onStatusChange: (blocked: boolean) => void
): Unsubscribe {
  const normalized = normalizeBlockedEmail(email);
  if (!normalized || normalized === 'wilfriedcrea@gmail.com') {
    onStatusChange(false);
    return () => {};
  }

  checkIsEmailBlocked(normalized).then((blocked) => {
    onStatusChange(blocked);
  });

  return onSnapshot(
    doc(db, BLOCKED_EMAILS_COLLECTION, normalized),
    (snap) => {
      onStatusChange(snap.exists());
    },
    () => {
      // Fallback already handled via checkIsEmailBlocked
    }
  );
}

export async function blockEmailEverywhere(params: {
  email: string;
  reason?: string;
  blockedBy?: string;
}): Promise<{ success: boolean; record?: BlockedEmailRecord; error?: string }> {
  const normalized = normalizeBlockedEmail(params.email);
  if (!normalized || !isValidBlockedEmailFormat(normalized)) {
    return { success: false, error: 'Adresse e-mail invalide.' };
  }
  if (normalized === 'wilfriedcrea@gmail.com') {
    return { success: false, error: 'Impossible de bloquer le compte fondateur.' };
  }

  const record: BlockedEmailRecord = {
    id: normalized,
    email: normalized,
    ...(params.reason?.trim() ? { reason: params.reason.trim().slice(0, 300) } : {}),
    ...(params.blockedBy?.trim() ? { blockedBy: params.blockedBy.trim().slice(0, 160) } : {}),
    blockedAt: new Date().toISOString(),
  };

  let firestoreOk = false;
  let serverOk = false;

  try {
    await setDoc(doc(db, BLOCKED_EMAILS_COLLECTION, normalized), record);
    firestoreOk = true;
  } catch (err) {
    console.warn('[Moderation] Firestore block write failed:', err);
  }

  try {
    const resp = await fetch('/api/admin/blocked-emails/block', {
      method: 'POST',
      credentials: 'include',
      headers: buildStudioAuthHeaders(),
      body: JSON.stringify({
        email: normalized,
        reason: record.reason,
        blockedBy: record.blockedBy,
      }),
    });
    if (resp.ok) {
      serverOk = true;
    }
  } catch (err) {
    console.warn('[Moderation] Server block write failed:', err);
  }

  const existing = readCachedBlockedEmails().filter(
    (item) => normalizeBlockedEmail(item.email) !== normalized
  );
  writeCachedBlockedEmails([record, ...existing]);

  if (!firestoreOk && !serverOk) {
    return {
      success: true,
      record,
      error: "Blocage enregistré localement (synchronisation distante en attente).",
    };
  }

  return { success: true, record };
}

export async function unblockEmailEverywhere(email: string): Promise<{ success: boolean; error?: string }> {
  const normalized = normalizeBlockedEmail(email);
  if (!normalized) {
    return { success: false, error: 'Adresse e-mail manquante.' };
  }

  try {
    await deleteDoc(doc(db, BLOCKED_EMAILS_COLLECTION, normalized));
  } catch (err) {
    console.warn('[Moderation] Firestore unblock failed:', err);
  }

  try {
    await fetch('/api/admin/blocked-emails/unblock', {
      method: 'POST',
      credentials: 'include',
      headers: buildStudioAuthHeaders(),
      body: JSON.stringify({ email: normalized }),
    });
  } catch (err) {
    console.warn('[Moderation] Server unblock failed:', err);
  }

  const existing = readCachedBlockedEmails().filter(
    (item) => normalizeBlockedEmail(item.email) !== normalized
  );
  writeCachedBlockedEmails(existing);

  return { success: true };
}

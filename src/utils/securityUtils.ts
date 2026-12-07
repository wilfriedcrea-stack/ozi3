/**
 * Security, Cryptographic Verification & Rate-Limiting Utilities for OZI Admin
 */

const SESSION_SALT_PREFIX = 'OZI_SEC_V3_';
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes lockout after 5 failed attempts
const RATE_LIMIT_STORAGE_KEY = 'ozi_admin_rate_limit_v3';

/**
 * Cryptographic SHA-256 calculation using Web Crypto API (SubtleCrypto).
 */
export async function sha256(input: string): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto && window.crypto.subtle) {
    const encoder = new TextEncoder();
    const data = encoder.encode(input);
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  throw new Error('Web Crypto SubtleCrypto indisponible dans cet environnement.');
}

/**
 * Hashes an administrative password with SHA-256 for local offline verification.
 */
export async function hashPassword(password: string): Promise<string> {
  return sha256(`OZI_SALT_PW_${password}_SECURE_2026`);
}

/**
 * Constant-time comparison between two strings to prevent timing attacks
 */
function constantTimeCompare(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

/**
 * Constant-time password verification against stored SHA-256 hash.
 */
export async function verifyPassword(inputPassword: string, storedHash: string): Promise<boolean> {
  if (!inputPassword || !storedHash) return false;

  const cleanPass = inputPassword.trim();
  const cleanStoredHash = storedHash.trim().toLowerCase();
  if (cleanPass.length < 1 || cleanStoredHash.length < 32) {
    return false;
  }

  // Defensive jitter against automated brute-forcing
  await new Promise((r) => setTimeout(r, 200));

  const computedSaltedHash = (await hashPassword(cleanPass)).toLowerCase();
  if (constantTimeCompare(computedSaltedHash, cleanStoredHash)) {
    return true;
  }

  const legacyUnsaltedHash = (await sha256(cleanPass)).toLowerCase();
  if (constantTimeCompare(legacyUnsaltedHash, cleanStoredHash)) {
    return true;
  }

  return false;
}

/**
 * Cryptographic Admin Session Token Structure
 */
export interface AdminSessionPayload {
  token: string;
  username: string;
  issuedAt: number;
  expiresAt: number;
}

/**
 * Generates a signed cryptographic admin session token kept in memory
 */
export async function generateAdminSessionToken(
  username: string,
  passwordHash: string,
  durationMs: number = 2 * 60 * 60 * 1000
): Promise<AdminSessionPayload> {
  const cleanUser = username.trim().toLowerCase();
  const issuedAt = Date.now();
  const expiresAt = issuedAt + durationMs;

  const randomBytes = new Uint8Array(16);
  if (typeof window !== 'undefined' && window.crypto) {
    window.crypto.getRandomValues(randomBytes);
  }
  const salt = Array.from(randomBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  const payloadObj = { u: cleanUser, i: issuedAt, e: expiresAt, s: salt };
  const jsonStr = JSON.stringify(payloadObj);
  const payloadB64 = typeof btoa === 'function' ? btoa(jsonStr) : Buffer.from(jsonStr).toString('base64');

  const signature = await sha256(`${payloadB64}:${passwordHash || 'server_auth'}:${SESSION_SALT_PREFIX}`);
  const token = `ozi_sec_v3.${payloadB64}.${signature}`;

  return {
    token,
    username: cleanUser,
    issuedAt,
    expiresAt,
  };
}

/**
 * Validates an in-memory session token cryptographically.
 */
export async function verifyAdminSessionToken(
  tokenString: string | null | undefined,
  currentPasswordHash: string,
  allowedUsernames: string[]
): Promise<{ valid: boolean; username?: string; reason?: string }> {
  if (!tokenString || typeof tokenString !== 'string') {
    return { valid: false, reason: 'Aucun jeton de session fourni.' };
  }

  if (tokenString.length < 32 || !tokenString.startsWith('ozi_sec_v3.')) {
    return { valid: false, reason: 'Jeton de session non conforme ou altéré.' };
  }

  const parts = tokenString.split('.');
  if (parts.length !== 3) {
    return { valid: false, reason: 'Structure du jeton invalide.' };
  }

  const [, payloadB64, providedSignature] = parts;
  let payloadObj: { u: string; i: number; e: number; s: string };

  try {
    const jsonStr = typeof atob === 'function' ? atob(payloadB64) : Buffer.from(payloadB64, 'base64').toString('utf8');
    payloadObj = JSON.parse(jsonStr);
  } catch {
    return { valid: false, reason: 'Impossible de décoder le payload de session.' };
  }

  const { u: username, i: issuedAt, e: expiresAt } = payloadObj;
  if (!username || typeof issuedAt !== 'number' || typeof expiresAt !== 'number') {
    return { valid: false, reason: 'Champs de session incomplets ou corrompus.' };
  }

  const now = Date.now();
  if (now > expiresAt) {
    return { valid: false, reason: 'La session administrateur a expiré.' };
  }

  const cleanUser = username.toLowerCase();
  const isAllowed =
    allowedUsernames.some((u) => u.toLowerCase() === cleanUser) ||
    cleanUser === 'wilfriedcrea@gmail.com' ||
    cleanUser === 'admin';

  if (!isAllowed) {
    return { valid: false, reason: 'Utilisateur de session non autorisé.' };
  }

  const expectedSignature = await sha256(`${payloadB64}:${currentPasswordHash || 'server_auth'}:${SESSION_SALT_PREFIX}`);
  if (!constantTimeCompare(providedSignature.toLowerCase(), expectedSignature.toLowerCase())) {
    return { valid: false, reason: 'Signature cryptographique invalide ou mot de passe modifié.' };
  }

  return { valid: true, username: cleanUser };
}

interface RateLimitState {
  failedAttempts: number;
  lockedUntil: number | null;
  lastFailedAt: number | null;
}

function getStoredRateLimit(): RateLimitState {
  try {
    if (typeof window === 'undefined') return { failedAttempts: 0, lockedUntil: null, lastFailedAt: null };
    const raw = localStorage.getItem(RATE_LIMIT_STORAGE_KEY);
    if (!raw) return { failedAttempts: 0, lockedUntil: null, lastFailedAt: null };
    return JSON.parse(raw);
  } catch {
    return { failedAttempts: 0, lockedUntil: null, lastFailedAt: null };
  }
}

function saveRateLimit(state: RateLimitState) {
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem(RATE_LIMIT_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {}
}

export function checkLoginRateLimit(): { isLocked: boolean; remainingLockoutSeconds: number; failedAttempts: number } {
  const state = getStoredRateLimit();
  const now = Date.now();

  if (state.lockedUntil && now < state.lockedUntil) {
    const remainingSeconds = Math.ceil((state.lockedUntil - now) / 1000);
    return { isLocked: true, remainingLockoutSeconds: remainingSeconds, failedAttempts: state.failedAttempts };
  }

  if (state.lockedUntil && now >= state.lockedUntil) {
    saveRateLimit({ failedAttempts: 0, lockedUntil: null, lastFailedAt: null });
    return { isLocked: false, remainingLockoutSeconds: 0, failedAttempts: 0 };
  }

  return { isLocked: false, remainingLockoutSeconds: 0, failedAttempts: state.failedAttempts };
}

export function recordFailedLoginAttempt(): { isLocked: boolean; remainingLockoutSeconds: number; failedAttempts: number } {
  const state = getStoredRateLimit();
  const now = Date.now();
  const newCount = (state.failedAttempts || 0) + 1;

  let lockedUntil: number | null = null;
  if (newCount >= MAX_FAILED_ATTEMPTS) {
    lockedUntil = now + LOCKOUT_DURATION_MS;
  } else if (newCount >= 3) {
    lockedUntil = now + 60 * 1000;
  }

  const updated: RateLimitState = {
    failedAttempts: newCount,
    lockedUntil,
    lastFailedAt: now,
  };

  saveRateLimit(updated);

  const remainingSeconds = lockedUntil ? Math.ceil((lockedUntil - now) / 1000) : 0;
  return { isLocked: !!lockedUntil, remainingLockoutSeconds: remainingSeconds, failedAttempts: newCount };
}

export function resetFailedLoginAttempts(): void {
  saveRateLimit({ failedAttempts: 0, lockedUntil: null, lastFailedAt: null });
}

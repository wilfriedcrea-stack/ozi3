import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const DATA_DIR = path.resolve(__dirname, '..', 'data');
const DATA_FILE = path.resolve(DATA_DIR, 'studio-data.json');
const AUTH_FILE = path.resolve(DATA_DIR, 'studio-auth.json');
const BLOCKED_EMAILS_FILE = path.resolve(DATA_DIR, 'blocked-emails.json');

const DEFAULT_ALLOWED_USERNAMES = ['admin', 'wilfriedcrea@gmail.com'];
const IN_MEMORY_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

function resolveSigningSecret(): string {
  const fromEnv = (process.env.STUDIO_SESSION_SECRET || '').trim();
  return fromEnv.length >= 32 ? fromEnv : IN_MEMORY_SESSION_SECRET;
}

const SESSION_SECRET = resolveSigningSecret();

const ALLOWED_KEYS = [
  'artists',
  'deletedArtistIds',
  'artbooks',
  'deletedArtbookIds',
  'series',
  'deletedSeriesIds',
  'heroSlides',
  'articles',
  'teasers',
  'pressReleases',
  'siteBannerUrl',
  'appVersion',
] as const;

// Per-IP server-side rate limiting for admin authentication endpoints
interface IpRateLimitEntry {
  failedAttempts: number;
  lockedUntil: number;
}
const authRateLimiter = new Map<string, IpRateLimitEntry>();
const MAX_AUTH_FAILURES = 5;
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;

export function getClientIp(req: Request): string {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return forwarded || req.ip || req.socket?.remoteAddress || 'unknown';
}

function checkAuthRateLimit(ip: string): { limited: boolean; retryAfterSeconds: number } {
  const entry = authRateLimiter.get(ip);
  if (!entry) return { limited: false, retryAfterSeconds: 0 };
  const now = Date.now();
  if (entry.lockedUntil > now) {
    return { limited: true, retryAfterSeconds: Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000)) };
  }
  if (entry.lockedUntil > 0 && now >= entry.lockedUntil) {
    authRateLimiter.delete(ip);
  }
  return { limited: false, retryAfterSeconds: 0 };
}

function recordAuthFailure(ip: string): { locked: boolean; retryAfterSeconds: number; remaining: number } {
  const existing = authRateLimiter.get(ip) || { failedAttempts: 0, lockedUntil: 0 };
  const nextCount = existing.failedAttempts + 1;
  let lockedUntil = 0;
  if (nextCount >= MAX_AUTH_FAILURES) {
    lockedUntil = Date.now() + LOCKOUT_WINDOW_MS;
  } else if (nextCount >= 3) {
    lockedUntil = Date.now() + 60 * 1000;
  }
  authRateLimiter.set(ip, { failedAttempts: nextCount, lockedUntil });
  return {
    locked: lockedUntil > 0,
    retryAfterSeconds: lockedUntil > 0 ? Math.ceil((lockedUntil - Date.now()) / 1000) : 0,
    remaining: Math.max(0, MAX_AUTH_FAILURES - nextCount),
  };
}

function resetAuthFailure(ip: string): void {
  authRateLimiter.delete(ip);
}

export function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function safeResolveInDataDir(targetPath: string): string {
  const resolved = path.resolve(targetPath);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid storage path boundary');
  }
  return resolved;
}

export function writeJsonAtomic(filePath: string, data: unknown, mode = 0o600): void {
  ensureDataDir();
  const target = safeResolveInDataDir(filePath);
  const nonce = crypto.randomBytes(6).toString('hex');
  const tempFile = safeResolveInDataDir(path.join(DATA_DIR, `${path.basename(target)}.${Date.now()}.${nonce}.tmp.json`));
  fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), { encoding: 'utf8', mode });
  fs.renameSync(tempFile, target);
}

function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

function constantTimeEqualHex(a: string, b: string): boolean {
  const cleanA = a.trim().toLowerCase();
  const cleanB = b.trim().toLowerCase();
  if (cleanA.length !== cleanB.length) return false;
  return crypto.timingSafeEqual(Buffer.from(cleanA, 'utf8'), Buffer.from(cleanB, 'utf8'));
}

export function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPasswordScrypt(password: string, storedScrypt: string): boolean {
  const parts = storedScrypt.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, storedHex] = parts;
  if (!/^[a-f0-9]{16,64}$/i.test(salt) || !/^[a-f0-9]{128}$/i.test(storedHex)) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(storedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

interface StoredAuthConfig {
  scryptHash: string;
  passwordHash: string;
  allowedUsernames: string[];
}

function readAuthConfig(): StoredAuthConfig {
  try {
    const file = safeResolveInDataDir(AUTH_FILE);
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        const scryptHash = typeof parsed.scryptHash === 'string' ? parsed.scryptHash.trim() : '';
        const passwordHash = typeof parsed.passwordHash === 'string' ? parsed.passwordHash.trim().toLowerCase() : '';
        const allowedUsernames = Array.isArray(parsed.allowedUsernames)
          ? Array.from(
              new Set([
                ...DEFAULT_ALLOWED_USERNAMES,
                ...parsed.allowedUsernames
                  .filter((u: unknown): u is string => typeof u === 'string')
                  .map((u: string) => u.trim().toLowerCase())
                  .filter(Boolean),
              ])
            )
          : DEFAULT_ALLOWED_USERNAMES;
        return { scryptHash, passwordHash, allowedUsernames };
      }
    }
  } catch (err) {
    console.warn('[StudioData] Unable to read auth config:', err);
  }
  return {
    scryptHash: '',
    passwordHash: '',
    allowedUsernames: DEFAULT_ALLOWED_USERNAMES,
  };
}

function isAdminPasscodeConfigured(authCfg: StoredAuthConfig): boolean {
  const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
  if (envPasscode.length > 0) return true;
  if (authCfg.scryptHash.startsWith('scrypt$')) return true;
  if (/^[a-f0-9]{64}$/.test(authCfg.passwordHash)) return true;
  return false;
}

function verifyAdminPassword(password: string, authCfg: StoredAuthConfig): { valid: boolean; needsUpgradeToScrypt: boolean } {
  const cleanPass = password.trim();
  if (!cleanPass) return { valid: false, needsUpgradeToScrypt: false };

  const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
  if (envPasscode) {
    return {
      valid: constantTimeEqualHex(sha256Hex(cleanPass), sha256Hex(envPasscode)),
      needsUpgradeToScrypt: false,
    };
  }

  if (authCfg.scryptHash) {
    return {
      valid: verifyPasswordScrypt(cleanPass, authCfg.scryptHash),
      needsUpgradeToScrypt: false,
    };
  }

  if (/^[a-f0-9]{64}$/.test(authCfg.passwordHash)) {
    const saltedHash = sha256Hex(`OZI_SALT_PW_${cleanPass}_SECURE_2026`);
    if (constantTimeEqualHex(saltedHash, authCfg.passwordHash)) {
      return { valid: true, needsUpgradeToScrypt: true };
    }
    const legacyHash = sha256Hex(cleanPass);
    if (constantTimeEqualHex(legacyHash, authCfg.passwordHash)) {
      return { valid: true, needsUpgradeToScrypt: true };
    }
  }

  return { valid: false, needsUpgradeToScrypt: false };
}

function issueSignedSessionToken(username: string, ttlMs = 24 * 60 * 60 * 1000): string {
  const now = Date.now();
  const payload = {
    u: username.trim().toLowerCase(),
    i: now,
    e: now + ttlMs,
    n: crypto.randomBytes(8).toString('hex'),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('hex');
  return `ozi_srv_v1.${payloadB64}.${sig}`;
}

function verifySignedSessionToken(token: string | undefined | null): boolean {
  if (!token || typeof token !== 'string' || !token.startsWith('ozi_srv_v1.')) return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [, payloadB64, providedSig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('hex');
  if (!constantTimeEqualHex(providedSig, expectedSig)) return false;

  try {
    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!decoded || typeof decoded.e !== 'number') return false;
    return Date.now() <= decoded.e;
  } catch {
    return false;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  for (const pair of cookieHeader.split(';')) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const k = pair.slice(0, idx).trim();
    const v = pair.slice(idx + 1).trim();
    if (k) {
      try {
        cookies[k] = decodeURIComponent(v);
      } catch {
        cookies[k] = v;
      }
    }
  }
  return cookies;
}

function isRequestHttps(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return req.secure || proto === 'https';
}

function isSameOriginValid(req: Request): boolean {
  const xrw = String(req.headers['x-requested-with'] || '');
  if (xrw.toLowerCase() !== 'ozistudio') return false;
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
    if (!expectedHost) return true;
    return originHost === expectedHost;
  } catch {
    return false;
  }
}

function setAdminSessionCookie(req: Request, res: Response, token: string): void {
  const https = isRequestHttps(req);
  const cookieParts = [
    `ozi_studio_session=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${24 * 60 * 60}`,
    'HttpOnly',
    https ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (https) {
    cookieParts.push('Secure', 'Partitioned');
  }
  res.setHeader('Set-Cookie', cookieParts.join('; '));
}

export function isAdminAuthorized(req: Request): boolean {
  const studioHeader = String(req.headers['x-studio-auth'] || '').trim();
  if (studioHeader && verifySignedSessionToken(studioHeader)) {
    return true;
  }
  const authHeader = String(req.headers.authorization || '');
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const bearerToken = authHeader.slice(7).trim();
    if (verifySignedSessionToken(bearerToken)) {
      return true;
    }
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies['ozi_studio_session'];
  if (cookieToken && verifySignedSessionToken(cookieToken) && isSameOriginValid(req)) {
    return true;
  }
  return false;
}

export function readStudioDataFile(): Record<string, unknown> {
  try {
    const file = safeResolveInDataDir(DATA_FILE);
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        return parsed as Record<string, unknown>;
      }
    }
  } catch (err) {
    console.warn('[StudioData] Failed reading studio-data.json:', err);
  }
  return {};
}

function writeStudioDataFile(data: Record<string, unknown>): void {
  ensureDataDir();
  const file = safeResolveInDataDir(DATA_FILE);
  const nonce = crypto.randomBytes(6).toString('hex');
  const tempFile = safeResolveInDataDir(path.join(DATA_DIR, `studio-data.${Date.now()}.${nonce}.tmp.json`));
  fs.writeFileSync(tempFile, JSON.stringify(data), 'utf8');
  fs.renameSync(tempFile, file);
}

interface BlockedEmailServerRecord {
  id: string;
  email: string;
  reason?: string;
  blockedBy?: string;
  blockedAt: string;
}

function normalizeEmailAddress(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

function isValidEmailSyntax(email: string): boolean {
  return /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email);
}

function readBlockedEmailsFile(): BlockedEmailServerRecord[] {
  try {
    const file = safeResolveInDataDir(BLOCKED_EMAILS_FILE);
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (item): item is BlockedEmailServerRecord =>
            Boolean(item && typeof item.email === 'string' && item.email.trim().length > 0)
        );
      }
    }
  } catch (err) {
    console.warn('[StudioData] Failed reading blocked-emails.json:', err);
  }
  return [];
}

function writeBlockedEmailsFile(records: BlockedEmailServerRecord[]): void {
  writeJsonAtomic(BLOCKED_EMAILS_FILE, records, 0o600);
}

interface StudioMetricsStore {
  seriesReads: Record<string, number>;
  seriesLikes: Record<string, number>;
  chapterLikes: Record<string, number>;
  apkDownloads: number;
}

function ensureMetricsBucket(data: Record<string, unknown>): StudioMetricsStore {
  const existing = (data.metrics && typeof data.metrics === 'object' ? data.metrics : {}) as Record<string, unknown>;
  const seriesReads: Record<string, number> =
    existing.seriesReads && typeof existing.seriesReads === 'object'
      ? { ...(existing.seriesReads as Record<string, number>) }
      : {};
  const seriesLikes: Record<string, number> =
    existing.seriesLikes && typeof existing.seriesLikes === 'object'
      ? { ...(existing.seriesLikes as Record<string, number>) }
      : {};
  const chapterLikes: Record<string, number> =
    existing.chapterLikes && typeof existing.chapterLikes === 'object'
      ? { ...(existing.chapterLikes as Record<string, number>) }
      : {};
  const apkDownloads =
    typeof existing.apkDownloads === 'number' && Number.isFinite(existing.apkDownloads)
      ? Math.max(0, Math.floor(existing.apkDownloads))
      : 0;
  return { seriesReads, seriesLikes, chapterLikes, apkDownloads };
}

function readFirebaseConfigJson(): { apiKey: string; projectId: string; databaseId: string } | null {
  try {
    const cfgPath = path.resolve(__dirname, '..', '..', 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
      if (parsed && typeof parsed.apiKey === 'string' && parsed.apiKey.trim()) {
        return {
          apiKey: parsed.apiKey.trim(),
          projectId: typeof parsed.projectId === 'string' ? parsed.projectId.trim() : '',
          databaseId: typeof parsed.firestoreDatabaseId === 'string' ? parsed.firestoreDatabaseId.trim() : '(default)',
        };
      }
    }
  } catch {}
  return null;
}

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

export async function verifyFirebaseIdTokenString(idToken: string): Promise<VerifiedFirebaseUser | null> {
  const cleanToken = idToken.trim();
  if (!cleanToken || cleanToken.length < 20 || cleanToken.length > 8192) return null;
  if (cleanToken.startsWith('ozi_srv_v1.')) return null;

  const fbCfg = readFirebaseConfigJson();
  if (!fbCfg?.apiKey) return null;

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fbCfg.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: cleanToken }),
      }
    );
    if (!resp.ok) return null;
    const verifyJson = (await resp.json().catch(() => null)) as any;
    const userRecord = Array.isArray(verifyJson?.users) ? verifyJson.users[0] : null;
    const uid = typeof userRecord?.localId === 'string' ? userRecord.localId.trim() : '';
    const email = typeof userRecord?.email === 'string' ? userRecord.email.trim().toLowerCase() : '';
    const emailVerified = Boolean(userRecord?.emailVerified);
    if (!uid) return null;
    return { uid, email, emailVerified };
  } catch {
    return null;
  }
}

export async function verifyFirebaseBearerToken(req: Request): Promise<VerifiedFirebaseUser | null> {
  const authHeader = String(req.headers.authorization || '');
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token && !token.startsWith('ozi_srv_v1.')) {
      return verifyFirebaseIdTokenString(token);
    }
  }
  const fallbackToken = String(req.headers['x-firebase-token'] || '').trim();
  if (fallbackToken && !fallbackToken.startsWith('ozi_srv_v1.')) {
    return verifyFirebaseIdTokenString(fallbackToken);
  }
  return null;
}

async function isActiveStaffAccountInFirestore(email: string, idToken: string): Promise<boolean> {
  const fbCfg = readFirebaseConfigJson();
  if (!fbCfg?.projectId || !email) return false;
  try {
    const dbName = fbCfg.databaseId || '(default)';
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(fbCfg.projectId)}/databases/${encodeURIComponent(dbName)}/documents/admin_accounts/${encodeURIComponent(email)}`;
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!resp.ok) return false;
    const json = (await resp.json().catch(() => null)) as any;
    const status = json?.fields?.status?.stringValue;
    const role = json?.fields?.role?.stringValue;
    return status === 'active' && ['w.s.k', 'super_admin', 'admin'].includes(String(role || ''));
  } catch {
    return false;
  }
}

const ALLOWED_UPLOAD_CATEGORIES = new Set(['covers', 'banners', 'chapters', 'audio', 'articles', 'authors', 'shop']);
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');

export const studioDataRouter = Router();

studioDataRouter.get('/admin/bootstrap-status', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const authCfg = readAuthConfig();
  const configured = isAdminPasscodeConfigured(authCfg);
  return res.status(200).json({
    success: true,
    configured,
    needsBootstrap: !configured,
  });
});

studioDataRouter.post('/admin/bootstrap-claim', (req: Request, res: Response) => {
  const ip = getClientIp(req);
  const limit = checkAuthRateLimit(ip);
  if (limit.limited) {
    return res.status(429).json({
      success: false,
      retryAfterSeconds: limit.retryAfterSeconds,
      error: `Trop de tentatives. Réessayez dans ${limit.retryAfterSeconds}s.`,
    });
  }

  const authCfg = readAuthConfig();
  if (isAdminPasscodeConfigured(authCfg)) {
    return res.status(409).json({
      success: false,
      error: 'Un mot de passe administrateur est déjà configuré. Connectez-vous avec vos identifiants.',
    });
  }

  const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : 'admin';
  const username = rawUsername || 'admin';
  if (!/^[a-z0-9._%+-@]{3,160}$/.test(username)) {
    recordAuthFailure(ip);
    return res.status(400).json({ success: false, error: 'Identifiant administrateur invalide.' });
  }

  const cleanPassword = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
  if (cleanPassword.length < 8 || cleanPassword.length > 128) {
    recordAuthFailure(ip);
    return res.status(400).json({
      success: false,
      error: 'Le mot de passe initial doit comporter entre 8 et 128 caractères.',
    });
  }

  const allowedUsernames = Array.from(new Set([...DEFAULT_ALLOWED_USERNAMES, username]));
  const nextCfg = {
    scryptHash: hashPasswordScrypt(cleanPassword),
    allowedUsernames,
    claimedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  try {
    ensureDataDir();
    const authFilePath = safeResolveInDataDir(AUTH_FILE);
    if (!fs.existsSync(authFilePath)) {
      fs.writeFileSync(authFilePath, JSON.stringify(nextCfg, null, 2), { encoding: 'utf8', mode: 0o600, flag: 'wx' });
    } else {
      // File exists without passwordHash/scryptHash: re-verify before atomic write
      if (isAdminPasscodeConfigured(readAuthConfig())) {
        return res.status(409).json({ success: false, error: 'Un mot de passe administrateur est déjà configuré.' });
      }
      writeJsonAtomic(AUTH_FILE, nextCfg, 0o600);
    }
  } catch (err: any) {
    if (err?.code === 'EEXIST') {
      return res.status(409).json({ success: false, error: 'Un mot de passe administrateur est déjà configuré.' });
    }
    return res.status(500).json({ success: false, error: 'Impossible de configurer le compte administrateur.' });
  }

  resetAuthFailure(ip);
  const token = issueSignedSessionToken(username);
  setAdminSessionCookie(req, res, token);
  return res.status(200).json({ success: true, token });
});

studioDataRouter.post('/admin/login', (req: Request, res: Response) => {
  const ip = getClientIp(req);
  const rate = checkAuthRateLimit(ip);
  if (rate.limited) {
    return res.status(429).json({
      success: false,
      retryAfterSeconds: rate.retryAfterSeconds,
      error: `Console verrouillée temporairement. Réessayez dans ${rate.retryAfterSeconds}s.`,
    });
  }

  const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
  const cleanPassword = typeof req.body?.password === 'string' ? req.body.password : '';
  const authCfg = readAuthConfig();

  if (!isAdminPasscodeConfigured(authCfg)) {
    return res.status(403).json({
      success: false,
      needsBootstrap: true,
      error: 'Premier accès : veuillez définir le mot de passe administrateur initial.',
    });
  }

  const usernameAllowed = authCfg.allowedUsernames.some((u) => u.toLowerCase() === username);
  const pwCheck = usernameAllowed ? verifyAdminPassword(cleanPassword, authCfg) : { valid: false, needsUpgradeToScrypt: false };

  if (!usernameAllowed || !pwCheck.valid) {
    const failure = recordAuthFailure(ip);
    return res.status(failure.locked ? 429 : 401).json({
      success: false,
      retryAfterSeconds: failure.retryAfterSeconds,
      error: failure.locked
        ? `Trop de tentatives. Réessayez dans ${failure.retryAfterSeconds}s.`
        : 'Identifiants Studio invalides.',
    });
  }

  if (pwCheck.needsUpgradeToScrypt) {
    try {
      writeJsonAtomic(AUTH_FILE, {
        scryptHash: hashPasswordScrypt(cleanPassword.trim()),
        allowedUsernames: authCfg.allowedUsernames,
        updatedAt: new Date().toISOString(),
      }, 0o600);
    } catch {}
  }

  resetAuthFailure(ip);
  const token = issueSignedSessionToken(username);
  setAdminSessionCookie(req, res, token);

  return res.status(200).json({ success: true, token });
});

studioDataRouter.post('/admin/google-login', async (req: Request, res: Response) => {
  const ip = getClientIp(req);
  const rate = checkAuthRateLimit(ip);
  if (rate.limited) {
    return res.status(429).json({
      success: false,
      retryAfterSeconds: rate.retryAfterSeconds,
      error: `Trop de tentatives. Réessayez dans ${rate.retryAfterSeconds}s.`,
    });
  }

  const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
  if (!idToken) {
    return res.status(400).json({ success: false, error: 'Jeton Google manquant.' });
  }

  const fbCfg = readFirebaseConfigJson();
  if (!fbCfg?.apiKey) {
    return res.status(500).json({ success: false, error: 'Configuration Firebase introuvable.' });
  }

  try {
    const verifiedUser = await verifyFirebaseIdTokenString(idToken);
    if (!verifiedUser || !verifiedUser.emailVerified || !verifiedUser.email) {
      recordAuthFailure(ip);
      return res.status(401).json({ success: false, error: 'Compte Google non vérifié ou invalide.' });
    }

    const authCfg = readAuthConfig();
    const verifiedEmail = verifiedUser.email.toLowerCase();
    const isDirectlyAllowed =
      verifiedEmail === 'wilfriedcrea@gmail.com' ||
      authCfg.allowedUsernames.some((u) => u.toLowerCase() === verifiedEmail);

    const isFirestoreStaff = isDirectlyAllowed
      ? true
      : await isActiveStaffAccountInFirestore(verifiedEmail, idToken);

    if (!isFirestoreStaff) {
      recordAuthFailure(ip);
      return res.status(401).json({ success: false, error: 'Compte Google non autorisé.' });
    }

    resetAuthFailure(ip);
    const token = issueSignedSessionToken(verifiedEmail);
    setAdminSessionCookie(req, res, token);

    return res.status(200).json({ success: true, token });
  } catch (err) {
    console.warn('[StudioData] Google login verification error:', err);
    return res.status(500).json({ success: false, error: 'Erreur de vérification Google.' });
  }
});

studioDataRouter.post('/studio-upload', (req: Request, res: Response) => {
  if (!isAdminAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Session administrateur requise pour téléverser un fichier.' });
  }

  const rawCategory = typeof req.body?.category === 'string' ? req.body.category.trim().toLowerCase() : 'authors';
  const category = ALLOWED_UPLOAD_CATEGORIES.has(rawCategory) ? rawCategory : 'authors';
  const rawName = typeof req.body?.fileName === 'string' ? req.body.fileName.trim() : `upload_${Date.now()}.webp`;
  const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';

  const match = dataUrl.match(/^data:image\/(webp|png|jpeg|jpg|gif);base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) {
    return res.status(400).json({ success: false, error: 'Format image invalide.' });
  }

  const extFromMime = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > 10 * 1024 * 1024) {
    return res.status(400).json({ success: false, error: 'Image vide ou supérieure à 10 Mo.' });
  }

  try {
    const baseName = path.basename(rawName, path.extname(rawName)).replace(/[^a-zA-Z0-9_-]/g, '_') || 'media';
    const finalFileName = `${baseName}_${Date.now()}.${extFromMime}`;
    const targetDir = safeResolveInDataDir(path.join(UPLOADS_DIR, category));
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }
    const targetFile = safeResolveInDataDir(path.join(targetDir, finalFileName));
    fs.writeFileSync(targetFile, buffer);

    const publicUrl = `/uploads/${category}/${finalFileName}`;
    return res.status(200).json({
      success: true,
      url: publicUrl,
      path: `server/data/uploads/${category}/${finalFileName}`,
      size: buffer.length,
    });
  } catch (err) {
    console.error('[StudioUpload] Save failed:', err);
    return res.status(500).json({ success: false, error: 'Échec de sauvegarde du média sur le serveur.' });
  }
});

studioDataRouter.get('/admin/session', (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({ success: true, authenticated: isAdminAuthorized(req) });
});

studioDataRouter.post('/admin/logout', (req: Request, res: Response) => {
  const https = isRequestHttps(req);
  const cookieParts = [
    'ozi_studio_session=',
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    https ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (https) {
    cookieParts.push('Secure', 'Partitioned');
  }
  res.setHeader('Set-Cookie', cookieParts.join('; '));
  return res.status(200).json({ success: true });
});

studioDataRouter.post('/admin/change-password', (req: Request, res: Response) => {
  if (!isAdminAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Session administrateur requise.' });
  }

  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword.trim() : '';
  if (newPassword.length < 8 || newPassword.length > 128) {
    return res.status(400).json({
      success: false,
      error: 'Le nouveau mot de passe doit comporter entre 8 et 128 caractères.',
    });
  }

  const cfg = readAuthConfig();
  const nextCfg = {
    scryptHash: hashPasswordScrypt(newPassword),
    allowedUsernames: cfg.allowedUsernames,
    updatedAt: new Date().toISOString(),
  };
  writeJsonAtomic(AUTH_FILE, nextCfg, 0o600);
  return res.status(200).json({ success: true });
});

studioDataRouter.post('/admin/allowed-emails', (req: Request, res: Response) => {
  if (!isAdminAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Session administrateur requise.' });
  }
  const rawList = Array.isArray(req.body?.allowedUsernames) ? req.body.allowedUsernames : [];
  const normalized = Array.from(
    new Set<string>([
      ...DEFAULT_ALLOWED_USERNAMES,
      ...rawList
        .filter((item: unknown): item is string => typeof item === 'string')
        .map((item) => item.trim().toLowerCase())
        .filter((item) => item.length > 0 && item.length <= 160 && isValidEmailSyntax(item)),
    ])
  ).slice(0, 100);

  const cfg = readAuthConfig();
  const nextCfg = {
    ...(cfg.scryptHash ? { scryptHash: cfg.scryptHash } : {}),
    ...(cfg.passwordHash ? { passwordHash: cfg.passwordHash } : {}),
    allowedUsernames: normalized,
    updatedAt: new Date().toISOString(),
  };
  writeJsonAtomic(AUTH_FILE, nextCfg, 0o600);
  return res.status(200).json({ success: true, allowedUsernames: normalized });
});

studioDataRouter.get('/studio-data', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const data = readStudioDataFile();
  return res.status(200).json({ success: true, data });
});

studioDataRouter.post('/studio-data', (req: Request, res: Response) => {
  if (!isAdminAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Session administrateur expirée ou non valide.' });
  }
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ success: false, error: 'Payload JSON invalide.' });
  }

  const current = readStudioDataFile();
  const metrics = ensureMetricsBucket(current);

  for (const key of ALLOWED_KEYS) {
    if (Object.prototype.hasOwnProperty.call(req.body, key)) {
      current[key] = req.body[key];
    }
  }

  // Keep cumulative real counters monotonic across admin catalog pushes
  if (Array.isArray(current.series)) {
    current.series = current.series.map((s: any) => {
      if (!s || typeof s !== 'object' || !s.id) return s;
      const sid = String(s.id);
      const reads = Math.max(Number(s.totalReads) || 0, Number(metrics.seriesReads[sid]) || 0);
      const likes = Math.max(Number(s.totalLikes) || 0, Number(metrics.seriesLikes[sid]) || 0);
      metrics.seriesReads[sid] = reads;
      metrics.seriesLikes[sid] = likes;
      const chapters = Array.isArray(s.chapters)
        ? s.chapters.map((ch: any) => {
            if (!ch || typeof ch !== 'object' || !ch.id) return ch;
            const chLikes = Math.max(Number(ch.likesCount) || 0, Number(metrics.chapterLikes[ch.id]) || 0);
            metrics.chapterLikes[ch.id] = chLikes;
            return { ...ch, likesCount: chLikes };
          })
        : s.chapters;
      return { ...s, totalReads: reads, totalLikes: likes, ...(chapters ? { chapters } : {}) };
    });
  }

  if (current.appVersion && typeof current.appVersion === 'object') {
    const appVer = current.appVersion as Record<string, unknown>;
    const mergedApkDownloads = Math.max(Number(appVer.downloadsCount) || 0, metrics.apkDownloads);
    metrics.apkDownloads = mergedApkDownloads;
    current.appVersion = { ...appVer, downloadsCount: mergedApkDownloads };
  }

  current.metrics = metrics;
  const updatedAt = new Date().toISOString();
  current.updatedAt = updatedAt;

  writeStudioDataFile(current);
  return res.status(200).json({ success: true, updatedAt });
});

// ============================================================================
// COMPTEURS RÉELS PERSISTANTS (LECTURES, LIKES, TÉLÉCHARGEMENTS APK)
// ============================================================================

studioDataRouter.post('/metrics/read', (req: Request, res: Response) => {
  const seriesId = typeof req.body?.seriesId === 'string' ? req.body.seriesId.trim() : '';
  if (!seriesId || seriesId.length > 128 || !/^[a-zA-Z0-9_-]+$/.test(seriesId)) {
    return res.status(400).json({ success: false, error: 'seriesId invalide.' });
  }

  const current = readStudioDataFile();
  const metrics = ensureMetricsBucket(current);
  let baseReads = Number(metrics.seriesReads[seriesId]) || 0;

  if (Array.isArray(current.series)) {
    const matched = current.series.find((s: any) => s && s.id === seriesId) as any;
    if (matched) {
      baseReads = Math.max(baseReads, Number(matched.totalReads) || 0);
    }
  }

  const nextReads = baseReads + 1;
  metrics.seriesReads[seriesId] = nextReads;
  const nowIso = new Date().toISOString();

  if (Array.isArray(current.series)) {
    current.series = current.series.map((s: any) =>
      s && s.id === seriesId ? { ...s, totalReads: nextReads, updatedAt: nowIso } : s
    );
  }

  current.metrics = metrics;
  current.updatedAt = nowIso;
  writeStudioDataFile(current);

  return res.status(200).json({ success: true, seriesId, totalReads: nextReads, metrics });
});

studioDataRouter.post('/metrics/like', (req: Request, res: Response) => {
  const seriesId = typeof req.body?.seriesId === 'string' ? req.body.seriesId.trim() : '';
  const chapterId = typeof req.body?.chapterId === 'string' ? req.body.chapterId.trim() : '';
  if (!seriesId || seriesId.length > 128 || !/^[a-zA-Z0-9_-]+$/.test(seriesId)) {
    return res.status(400).json({ success: false, error: 'seriesId invalide.' });
  }
  if (chapterId && (chapterId.length > 128 || !/^[a-zA-Z0-9_-]+$/.test(chapterId))) {
    return res.status(400).json({ success: false, error: 'chapterId invalide.' });
  }

  const current = readStudioDataFile();
  const metrics = ensureMetricsBucket(current);
  let baseLikes = Number(metrics.seriesLikes[seriesId]) || 0;
  let baseChapterLikes = chapterId ? Number(metrics.chapterLikes[chapterId]) || 0 : 0;

  if (Array.isArray(current.series)) {
    const matched = current.series.find((s: any) => s && s.id === seriesId) as any;
    if (matched) {
      baseLikes = Math.max(baseLikes, Number(matched.totalLikes) || 0);
      if (chapterId && Array.isArray(matched.chapters)) {
        const ch = matched.chapters.find((c: any) => c && c.id === chapterId);
        if (ch) {
          baseChapterLikes = Math.max(baseChapterLikes, Number(ch.likesCount) || 0);
        }
      }
    }
  }

  const nextLikes = baseLikes + 1;
  const nextChapterLikes = chapterId ? baseChapterLikes + 1 : undefined;
  metrics.seriesLikes[seriesId] = nextLikes;
  if (chapterId && typeof nextChapterLikes === 'number') {
    metrics.chapterLikes[chapterId] = nextChapterLikes;
  }

  const nowIso = new Date().toISOString();
  if (Array.isArray(current.series)) {
    current.series = current.series.map((s: any) => {
      if (!s || s.id !== seriesId) return s;
      const chapters =
        chapterId && Array.isArray(s.chapters)
          ? s.chapters.map((c: any) =>
              c && c.id === chapterId ? { ...c, likesCount: nextChapterLikes } : c
            )
          : s.chapters;
      return { ...s, totalLikes: nextLikes, ...(chapters ? { chapters } : {}), updatedAt: nowIso };
    });
  }

  current.metrics = metrics;
  current.updatedAt = nowIso;
  writeStudioDataFile(current);

  return res.status(200).json({
    success: true,
    seriesId,
    totalLikes: nextLikes,
    chapterId: chapterId || undefined,
    chapterLikes: nextChapterLikes,
    metrics,
  });
});

studioDataRouter.post('/metrics/apk-download', (_req: Request, res: Response) => {
  const current = readStudioDataFile();
  const metrics = ensureMetricsBucket(current);
  const existingAppVer =
    current.appVersion && typeof current.appVersion === 'object'
      ? (current.appVersion as Record<string, unknown>)
      : null;
  const baseDownloads = Math.max(
    metrics.apkDownloads,
    existingAppVer ? Number(existingAppVer.downloadsCount) || 0 : 0
  );
  const nextDownloads = baseDownloads + 1;
  metrics.apkDownloads = nextDownloads;

  if (existingAppVer) {
    current.appVersion = { ...existingAppVer, downloadsCount: nextDownloads };
  }
  current.metrics = metrics;
  current.updatedAt = new Date().toISOString();
  writeStudioDataFile(current);

  return res.status(200).json({ success: true, downloadsCount: nextDownloads, metrics });
});

// ============================================================================
// BLOCAGE D'ADRESSES E-MAIL PAR L'ADMINISTRATION
// ============================================================================

studioDataRouter.get('/blocked-emails/check', (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const email = normalizeEmailAddress(req.query?.email);
  if (!email) {
    return res.status(200).json({ success: true, blocked: false });
  }
  if (email === 'wilfriedcrea@gmail.com') {
    return res.status(200).json({ success: true, blocked: false });
  }
  const records = readBlockedEmailsFile();
  const found = records.find((r) => r.email.toLowerCase() === email);
  return res.status(200).json({
    success: true,
    blocked: Boolean(found),
    reason: found?.reason || undefined,
  });
});

studioDataRouter.get('/admin/blocked-emails', (req: Request, res: Response) => {
  if (!isAdminAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Session administrateur requise.' });
  }
  res.setHeader('Cache-Control', 'no-store');
  const blockedEmails = readBlockedEmailsFile();
  return res.status(200).json({ success: true, blockedEmails });
});

studioDataRouter.post('/admin/blocked-emails/block', (req: Request, res: Response) => {
  if (!isAdminAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Session administrateur requise.' });
  }
  const email = normalizeEmailAddress(req.body?.email);
  if (!email || !isValidEmailSyntax(email)) {
    return res.status(400).json({ success: false, error: 'Adresse e-mail invalide.' });
  }
  if (email === 'wilfriedcrea@gmail.com') {
    return res.status(400).json({ success: false, error: 'Impossible de bloquer le compte fondateur.' });
  }

  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 300) : '';
  const blockedBy = typeof req.body?.blockedBy === 'string' ? req.body.blockedBy.trim().slice(0, 160) : 'admin';
  const records = readBlockedEmailsFile().filter((r) => r.email.toLowerCase() !== email);
  const record: BlockedEmailServerRecord = {
    id: email,
    email,
    ...(reason ? { reason } : {}),
    ...(blockedBy ? { blockedBy } : {}),
    blockedAt: new Date().toISOString(),
  };
  const next = [record, ...records];
  writeBlockedEmailsFile(next);
  return res.status(200).json({ success: true, record, blockedEmails: next });
});

studioDataRouter.post('/admin/blocked-emails/unblock', (req: Request, res: Response) => {
  if (!isAdminAuthorized(req)) {
    return res.status(401).json({ success: false, error: 'Session administrateur requise.' });
  }
  const email = normalizeEmailAddress(req.body?.email);
  if (!email) {
    return res.status(400).json({ success: false, error: 'Adresse e-mail manquante.' });
  }
  const next = readBlockedEmailsFile().filter((r) => r.email.toLowerCase() !== email);
  writeBlockedEmailsFile(next);
  return res.status(200).json({ success: true, blockedEmails: next });
});

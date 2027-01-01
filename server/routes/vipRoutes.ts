import { Router, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { ArtistVipContentItem, ArtistVipQuestion, ArtistVipSection } from '../../src/types';
import {
  DATA_DIR,
  isAdminAuthorized,
  readStudioDataFile,
  safeResolveInDataDir,
  verifyFirebaseBearerToken,
  VerifiedFirebaseUser,
  writeJsonAtomic,
} from './studioDataRoutes';
import { hasValidAccess } from '../services/subscriptionService';

export const vipRouter = Router();

const VIP_OWNER_EMAIL = 'wilfriedcrea@gmail.com';
const VIP_STORE_FILE = path.resolve(DATA_DIR, 'vip-store.json');

interface VipStoreData {
  content: ArtistVipContentItem[];
  questions: ArtistVipQuestion[];
}

function readVipStore(): VipStoreData {
  try {
    const file = safeResolveInDataDir(VIP_STORE_FILE);
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        return {
          content: Array.isArray(parsed.content) ? parsed.content : [],
          questions: Array.isArray(parsed.questions) ? parsed.questions : [],
        };
      }
    }
  } catch (err) {
    console.warn('[vipRouter] Failed reading vip-store.json:', err);
  }
  return { content: [], questions: [] };
}

function saveVipStore(store: VipStoreData): void {
  writeJsonAtomic(VIP_STORE_FILE, store, 0o600);
}

function sanitizeSlug(raw?: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 160);
}

function sanitizeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
}

function isSafeImageUrl(url: string): boolean {
  if (!url) return true;
  if (url.length > 900_000) return false;
  return /^(https:\/\/|\/|data:image\/(webp|png|jpeg|jpg|gif);base64,)/i.test(url);
}

function isAllowedVideoUrl(rawUrl: string): boolean {
  const url = rawUrl.trim();
  if (!url || !/^https:\/\//i.test(url)) return false;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    const isYouTube =
      (host === 'youtube.com' || host === 'www.youtube.com' || host === 'm.youtube.com' || host === 'youtu.be') &&
      /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,20})/.test(url);
    const isVimeo =
      (host === 'vimeo.com' || host === 'www.vimeo.com' || host === 'player.vimeo.com') &&
      /vimeo\.com\/(?:video\/)?(\d{6,14})/.test(url);
    const isDirectVideo = /\.(mp4|webm|ogg)(\?.*)?$/i.test(parsed.pathname);
    return isYouTube || isVimeo || isDirectVideo;
  } catch {
    return false;
  }
}

function resolveArtistIdsForSlug(artistSlug: string, explicitArtistId?: string): string[] {
  const ids = new Set<string>();
  const cleanSlug = sanitizeSlug(artistSlug);
  if (explicitArtistId && explicitArtistId.trim()) ids.add(explicitArtistId.trim());
  if (cleanSlug) ids.add(cleanSlug);

  try {
    const studioData = readStudioDataFile();
    const artists = Array.isArray(studioData.artists) ? (studioData.artists as any[]) : [];
    for (const a of artists) {
      if (!a) continue;
      const aSlug = sanitizeSlug(a.slug || a.name);
      if (aSlug === cleanSlug || a.id === explicitArtistId) {
        if (a.id) ids.add(String(a.id));
        if (a.slug) ids.add(String(a.slug));
      }
    }
  } catch {}
  return Array.from(ids);
}

interface VipAuthContext {
  isAdmin: boolean;
  isOwner: boolean;
  fbUser: VerifiedFirebaseUser | null;
}

async function resolveVipAuth(req: Request): Promise<VipAuthContext | null> {
  const isAdmin = isAdminAuthorized(req);
  const fbUser = await verifyFirebaseBearerToken(req);
  const isOwner = Boolean(
    fbUser && fbUser.emailVerified === true && fbUser.email.toLowerCase() === VIP_OWNER_EMAIL
  );
  if (!isAdmin && !fbUser) return null;
  return { isAdmin, isOwner, fbUser };
}

async function hasVipMemberAccess(auth: VipAuthContext, artistSlug: string, artistId?: string): Promise<boolean> {
  if (auth.isAdmin || auth.isOwner) return true;
  if (!auth.fbUser) return false;
  const candidateIds = resolveArtistIdsForSlug(artistSlug, artistId);
  for (const cid of candidateIds) {
    const check = await hasValidAccess(auth.fbUser.uid, cid);
    if (check.hasAccess) return true;
  }
  return false;
}

/**
 * GET /api/vip/content?artistSlug=...&artistId=...
 * Server-verified VIP exclusive content list (stories, gallery, videos).
 */
vipRouter.get('/content', async (req: Request, res: Response) => {
  try {
    const auth = await resolveVipAuth(req);
    if (!auth) {
      return res.status(401).json({ success: false, error: 'Authentification requise.' });
    }
    const artistSlug = sanitizeSlug(String(req.query.artistSlug || 'wil-soleil-k'));
    const artistId = typeof req.query.artistId === 'string' ? req.query.artistId : undefined;
    const allowed = await hasVipMemberAccess(auth, artistSlug, artistId);
    if (!allowed) {
      return res.status(403).json({ success: false, error: 'Abonnement Premium + actif requis.' });
    }

    const store = readVipStore();
    const items = store.content
      .filter((item) => item && sanitizeSlug(item.artistSlug) === artistSlug)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return res.status(200).json({ success: true, items });
  } catch (err: any) {
    console.error('[vipRouter] GET /content error:', err);
    return res.status(500).json({ success: false, error: 'Erreur serveur VIP.' });
  }
});

/**
 * POST /api/vip/content
 * Owner/Admin only: publish exclusive story, gallery image, or video.
 */
vipRouter.post('/content', async (req: Request, res: Response) => {
  try {
    const auth = await resolveVipAuth(req);
    if (!auth) {
      return res.status(401).json({ success: false, error: 'Authentification requise.' });
    }
    if (!auth.isAdmin && !auth.isOwner) {
      return res.status(403).json({ success: false, error: "Action réservée à l'auteur." });
    }

    const section = String(req.body?.section || '') as ArtistVipSection;
    if (!['story', 'gallery', 'video', 'note'].includes(section)) {
      return res.status(400).json({ success: false, error: 'Section VIP invalide.' });
    }

    const title = String(req.body?.title || '').trim().slice(0, 160);
    if (!title) {
      return res.status(400).json({ success: false, error: 'Le titre est obligatoire.' });
    }

    const coverUrl = String(req.body?.coverUrl || '').trim();
    const mediaUrl = String(req.body?.mediaUrl || '').trim();
    if (!isSafeImageUrl(coverUrl)) {
      return res.status(400).json({ success: false, error: "Format d'image de couverture non autorisé." });
    }
    if (section === 'video') {
      if (!isAllowedVideoUrl(mediaUrl)) {
        return res.status(400).json({
          success: false,
          error: 'Lien vidéo non supporté. Utilisez YouTube, Vimeo ou un lien HTTPS .mp4 / .webm / .ogg.',
        });
      }
    } else if (!isSafeImageUrl(mediaUrl)) {
      return res.status(400).json({ success: false, error: "Format d'image non autorisé." });
    }

    const artistSlug = sanitizeSlug(req.body?.artistSlug || 'wil-soleil-k');
    const artistId = String(req.body?.artistId || artistSlug).trim().slice(0, 128);
    const now = new Date().toISOString();
    const item: ArtistVipContentItem = {
      id: sanitizeId(`vip-${section}`),
      artistId,
      artistSlug,
      section,
      title,
      description: String(req.body?.description || '').trim().slice(0, 1200),
      coverUrl,
      mediaUrl,
      contentText:
        section === 'note'
          ? String(req.body?.contentText || '').trim().slice(0, 100000)
          : section === 'story'
          ? String(req.body?.contentText || '').trim().slice(0, 40000)
          : '',
      tag: String(req.body?.tag || '').trim().slice(0, 60),
      authorUid: auth.fbUser?.uid || 'admin',
      createdAt: now,
      updatedAt: now,
    };

    const store = readVipStore();
    store.content.unshift(item);
    saveVipStore(store);

    return res.status(201).json({ success: true, item });
  } catch (err: any) {
    console.error('[vipRouter] POST /content error:', err);
    return res.status(500).json({ success: false, error: 'Publication impossible.' });
  }
});

/**
 * PUT /api/vip/content/:itemId
 * Owner/Admin only: edit an existing VIP content item (e.g. expand a deep note).
 */
vipRouter.put('/content/:itemId', async (req: Request, res: Response) => {
  try {
    const auth = await resolveVipAuth(req);
    if (!auth) {
      return res.status(401).json({ success: false, error: 'Authentification requise.' });
    }
    if (!auth.isAdmin && !auth.isOwner) {
      return res.status(403).json({ success: false, error: "Action réservée à l'auteur." });
    }
    const itemId = String(req.params.itemId || '').trim();
    const store = readVipStore();
    const found = store.content.find((item) => item?.id === itemId);
    if (!found) {
      return res.status(404).json({ success: false, error: 'Contenu introuvable.' });
    }

    const title = String(req.body?.title ?? found.title).trim().slice(0, 160);
    if (!title) {
      return res.status(400).json({ success: false, error: 'Le titre est obligatoire.' });
    }

    const coverUrl = req.body?.coverUrl !== undefined ? String(req.body.coverUrl || '').trim() : found.coverUrl || '';
    const mediaUrl = req.body?.mediaUrl !== undefined ? String(req.body.mediaUrl || '').trim() : found.mediaUrl || '';
    if (!isSafeImageUrl(coverUrl)) {
      return res.status(400).json({ success: false, error: "Format d'image de couverture non autorisé." });
    }
    if (found.section === 'video') {
      if (!isAllowedVideoUrl(mediaUrl)) {
        return res.status(400).json({
          success: false,
          error: 'Lien vidéo non supporté. Utilisez YouTube, Vimeo ou un lien HTTPS .mp4 / .webm / .ogg.',
        });
      }
    } else if (!isSafeImageUrl(mediaUrl)) {
      return res.status(400).json({ success: false, error: "Format d'image non autorisé." });
    }

    found.title = title;
    if (req.body?.description !== undefined) {
      found.description = String(req.body.description || '').trim().slice(0, 1200);
    }
    if (req.body?.tag !== undefined) {
      found.tag = String(req.body.tag || '').trim().slice(0, 60);
    }
    found.coverUrl = coverUrl;
    found.mediaUrl = mediaUrl;
    if (req.body?.contentText !== undefined) {
      found.contentText =
        found.section === 'note'
          ? String(req.body.contentText || '').trim().slice(0, 100000)
          : found.section === 'story'
          ? String(req.body.contentText || '').trim().slice(0, 40000)
          : '';
    }
    found.updatedAt = new Date().toISOString();
    saveVipStore(store);

    return res.status(200).json({ success: true, item: found });
  } catch (err: any) {
    console.error('[vipRouter] PUT /content error:', err);
    return res.status(500).json({ success: false, error: 'Mise à jour impossible.' });
  }
});

/**
 * DELETE /api/vip/content/:itemId
 * Owner/Admin only.
 */
vipRouter.delete('/content/:itemId', async (req: Request, res: Response) => {
  try {
    const auth = await resolveVipAuth(req);
    if (!auth) {
      return res.status(401).json({ success: false, error: 'Authentification requise.' });
    }
    if (!auth.isAdmin && !auth.isOwner) {
      return res.status(403).json({ success: false, error: "Action réservée à l'auteur." });
    }
    const itemId = String(req.params.itemId || '').trim();
    const store = readVipStore();
    const next = store.content.filter((item) => item?.id !== itemId);
    if (next.length === store.content.length) {
      return res.status(404).json({ success: false, error: 'Contenu introuvable.' });
    }
    store.content = next;
    saveVipStore(store);
    return res.status(200).json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: 'Suppression impossible.' });
  }
});

/**
 * GET /api/vip/questions?artistSlug=...&artistId=...
 * Server-verified VIP community Q&A list.
 */
vipRouter.get('/questions', async (req: Request, res: Response) => {
  try {
    const auth = await resolveVipAuth(req);
    if (!auth) {
      return res.status(401).json({ success: false, error: 'Authentification requise.' });
    }
    const artistSlug = sanitizeSlug(String(req.query.artistSlug || 'wil-soleil-k'));
    const artistId = typeof req.query.artistId === 'string' ? req.query.artistId : undefined;
    const allowed = await hasVipMemberAccess(auth, artistSlug, artistId);
    if (!allowed) {
      return res.status(403).json({ success: false, error: 'Abonnement Premium + actif requis.' });
    }

    const store = readVipStore();
    const items = store.questions
      .filter((q) => q && sanitizeSlug(q.artistSlug) === artistSlug)
      .sort((a, b) => {
        if (Boolean(a.isPinned) !== Boolean(b.isPinned)) return a.isPinned ? -1 : 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });

    return res.status(200).json({ success: true, items });
  } catch (err: any) {
    console.error('[vipRouter] GET /questions error:', err);
    return res.status(500).json({ success: false, error: 'Erreur serveur Q&A.' });
  }
});

/**
 * POST /api/vip/questions
 * Active VIP member or Owner/Admin: submit a question.
 */
vipRouter.post('/questions', async (req: Request, res: Response) => {
  try {
    const auth = await resolveVipAuth(req);
    if (!auth) {
      return res.status(401).json({ success: false, error: 'Authentification requise.' });
    }
    const artistSlug = sanitizeSlug(req.body?.artistSlug || 'wil-soleil-k');
    const artistId = String(req.body?.artistId || artistSlug).trim().slice(0, 128);
    const allowed = await hasVipMemberAccess(auth, artistSlug, artistId);
    if (!allowed) {
      return res.status(403).json({ success: false, error: 'Abonnement Premium + actif requis.' });
    }

    const questionText = String(req.body?.questionText || '').trim().slice(0, 1500);
    if (questionText.length < 2) {
      return res.status(400).json({ success: false, error: "Veuillez écrire une question d'au moins 2 caractères." });
    }

    const rawPhoto = String(req.body?.authorPhotoUrl || '').trim();
    const authorPhotoUrl = isSafeImageUrl(rawPhoto) && rawPhoto.length <= 120_000 ? rawPhoto : '';
    const now = new Date().toISOString();
    const question: ArtistVipQuestion = {
      id: sanitizeId('vipq'),
      artistId,
      artistSlug,
      authorUid: auth.fbUser?.uid || 'admin',
      authorName: String(req.body?.authorName || 'Membre VIP').trim().slice(0, 80) || 'Membre VIP',
      authorPhotoUrl,
      questionText,
      createdAt: now,
      updatedAt: now,
    };

    const store = readVipStore();
    store.questions.unshift(question);
    saveVipStore(store);

    return res.status(201).json({ success: true, question });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: 'Envoi impossible.' });
  }
});

/**
 * POST /api/vip/questions/:questionId/answer
 * Owner/Admin only.
 */
vipRouter.post('/questions/:questionId/answer', async (req: Request, res: Response) => {
  try {
    const auth = await resolveVipAuth(req);
    if (!auth) {
      return res.status(401).json({ success: false, error: 'Authentification requise.' });
    }
    if (!auth.isAdmin && !auth.isOwner) {
      return res.status(403).json({ success: false, error: "Seul l'auteur peut répondre officiellement." });
    }
    const questionId = String(req.params.questionId || '').trim();
    const answerText = String(req.body?.answerText || '').trim().slice(0, 3000);
    if (!answerText) {
      return res.status(400).json({ success: false, error: 'Veuillez écrire une réponse.' });
    }

    const store = readVipStore();
    const found = store.questions.find((q) => q?.id === questionId);
    if (!found) {
      return res.status(404).json({ success: false, error: 'Question introuvable.' });
    }
    const now = new Date().toISOString();
    found.answerText = answerText;
    found.answeredAt = now;
    found.answeredByName = String(req.body?.answeredByName || 'Wil Soleil K').trim().slice(0, 80);
    found.updatedAt = now;
    saveVipStore(store);

    return res.status(200).json({ success: true, question: found });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: 'Réponse impossible.' });
  }
});

/**
 * POST /api/vip/questions/:questionId/pin
 * Owner/Admin only.
 */
vipRouter.post('/questions/:questionId/pin', async (req: Request, res: Response) => {
  try {
    const auth = await resolveVipAuth(req);
    if (!auth) {
      return res.status(401).json({ success: false, error: 'Authentification requise.' });
    }
    if (!auth.isAdmin && !auth.isOwner) {
      return res.status(403).json({ success: false, error: "Action réservée à l'auteur." });
    }
    const questionId = String(req.params.questionId || '').trim();
    const store = readVipStore();
    const found = store.questions.find((q) => q?.id === questionId);
    if (!found) {
      return res.status(404).json({ success: false, error: 'Question introuvable.' });
    }
    found.isPinned = Boolean(req.body?.isPinned);
    found.updatedAt = new Date().toISOString();
    saveVipStore(store);
    return res.status(200).json({ success: true, question: found });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: 'Action impossible.' });
  }
});

/**
 * DELETE /api/vip/questions/:questionId
 * Owner/Admin or question author.
 */
vipRouter.delete('/questions/:questionId', async (req: Request, res: Response) => {
  try {
    const auth = await resolveVipAuth(req);
    if (!auth) {
      return res.status(401).json({ success: false, error: 'Authentification requise.' });
    }
    const questionId = String(req.params.questionId || '').trim();
    const store = readVipStore();
    const idx = store.questions.findIndex((q) => q?.id === questionId);
    if (idx < 0) {
      return res.status(404).json({ success: false, error: 'Question introuvable.' });
    }
    const target = store.questions[idx];
    const isAuthor = Boolean(auth.fbUser && target.authorUid === auth.fbUser.uid);
    if (!auth.isAdmin && !auth.isOwner && !isAuthor) {
      return res.status(403).json({ success: false, error: 'Accès refusé.' });
    }
    store.questions.splice(idx, 1);
    saveVipStore(store);
    return res.status(200).json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: 'Suppression impossible.' });
  }
});

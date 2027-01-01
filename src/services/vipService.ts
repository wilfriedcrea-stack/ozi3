import { auth } from '../lib/firebase';
import { ArtistVipContentItem, ArtistVipQuestion, ArtistVipSection } from '../types';
import { buildStudioAuthHeaders, getStudioSessionToken } from './studioSyncService';

export const VIP_OWNER_EMAIL = 'wilfriedcrea@gmail.com';
export const VIP_CONTENT_COLLECTION = 'artist_vip_content';
export const VIP_QUESTIONS_COLLECTION = 'artist_vip_questions';

export function isVipOwnerEmail(email?: string | null): boolean {
  if (!email || typeof email !== 'string') return false;
  return email.trim().toLowerCase() === VIP_OWNER_EMAIL;
}

export function sanitizeVipId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
}

/**
 * Normalizes ONLY allowlisted YouTube, Vimeo, or direct HTTPS MP4/WebM/OGG video URLs.
 * Rejects arbitrary third-party iframe URLs.
 */
export function parseVideoEmbed(rawUrl?: string): { type: 'iframe' | 'video' | 'none'; src: string } {
  const url = (rawUrl || '').trim();
  if (!url || !/^https:\/\//i.test(url)) return { type: 'none', src: '' };

  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();

    if (
      host === 'youtube.com' ||
      host === 'www.youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'youtu.be'
    ) {
      const ytMatch = url.match(
        /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,20})/
      );
      if (ytMatch && ytMatch[1]) {
        return { type: 'iframe', src: `https://www.youtube.com/embed/${ytMatch[1]}?rel=0` };
      }
      return { type: 'none', src: '' };
    }

    if (host === 'vimeo.com' || host === 'www.vimeo.com' || host === 'player.vimeo.com') {
      const vimeoMatch = url.match(/vimeo\.com\/(?:video\/)?(\d{6,14})/);
      if (vimeoMatch && vimeoMatch[1]) {
        return { type: 'iframe', src: `https://player.vimeo.com/video/${vimeoMatch[1]}` };
      }
      return { type: 'none', src: '' };
    }

    if (/\.(mp4|webm|ogg)$/i.test(parsed.pathname)) {
      return { type: 'video', src: url };
    }
  } catch {
    return { type: 'none', src: '' };
  }

  return { type: 'none', src: '' };
}

let detectedVipMode: 'node' | 'php' | null = null;

function isLikelyPhpHost(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.hostname.toLowerCase().includes('ozibd.net');
}

function getPreferredVipMode(): 'node' | 'php' {
  if (detectedVipMode) return detectedVipMode;
  return isLikelyPhpHost() ? 'php' : 'node';
}

async function fetchVipWithFallback(
  urls: { node: string; php: string },
  init: RequestInit = {}
): Promise<{ ok: boolean; status: number; json: any; error?: string }> {
  const firstMode = getPreferredVipMode();
  const secondMode: 'node' | 'php' = firstMode === 'node' ? 'php' : 'node';

  const attempt = async (mode: 'node' | 'php') => {
    const headers: Record<string, string> = {
      ...buildStudioAuthHeaders(),
      'Content-Type': 'application/json',
      'X-Requested-With': 'OziStudio',
    };
    const studioToken = getStudioSessionToken();
    if (studioToken) {
      headers['X-Studio-Auth'] = studioToken;
    }
    try {
      const fbToken = await auth.currentUser?.getIdToken(false);
      if (fbToken) {
        headers['Authorization'] = `Bearer ${fbToken}`;
        headers['X-Firebase-Token'] = fbToken;
      }
    } catch {}

    const resp = await fetch(urls[mode], {
      ...init,
      credentials: 'include',
      cache: 'no-store',
      headers: {
        ...headers,
        ...(init.headers as Record<string, string> | undefined),
      },
    });

    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    const isJson = contentType.includes('application/json');
    if (resp.status === 404 || (!isJson && resp.status !== 401 && resp.status !== 403)) {
      return { tryOther: true, ok: false, status: resp.status, json: null };
    }
    const json = await resp.json().catch(() => null);
    detectedVipMode = mode;
    return { tryOther: false, ok: resp.ok, status: resp.status, json };
  };

  try {
    const first = await attempt(firstMode);
    if (!first.tryOther) {
      return { ok: first.ok, status: first.status, json: first.json };
    }
    const second = await attempt(secondMode);
    return { ok: second.ok, status: second.status, json: second.json };
  } catch (err: any) {
    return { ok: false, status: 0, json: null, error: err?.message || 'Réseau indisponible.' };
  }
}

export async function fetchArtistVipContent(
  artistSlug: string,
  artistId?: string
): Promise<{ success: boolean; items: ArtistVipContentItem[]; status: number; error?: string }> {
  const qs = `artistSlug=${encodeURIComponent(artistSlug.trim().toLowerCase())}${
    artistId ? `&artistId=${encodeURIComponent(artistId)}` : ''
  }`;
  const res = await fetchVipWithFallback({
    node: `/api/vip/content?${qs}`,
    php: `/api/paystack.php?action=vip-content&${qs}`,
  });
  if (res.ok && res.json?.success) {
    return {
      success: true,
      items: Array.isArray(res.json.items) ? (res.json.items as ArtistVipContentItem[]) : [],
      status: res.status,
    };
  }
  return {
    success: false,
    items: [],
    status: res.status,
    error: res.json?.error || res.error || 'Accès VIP refusé.',
  };
}

export async function fetchArtistVipQuestions(
  artistSlug: string,
  artistId?: string
): Promise<{ success: boolean; items: ArtistVipQuestion[]; status: number; error?: string }> {
  const qs = `artistSlug=${encodeURIComponent(artistSlug.trim().toLowerCase())}${
    artistId ? `&artistId=${encodeURIComponent(artistId)}` : ''
  }`;
  const res = await fetchVipWithFallback({
    node: `/api/vip/questions?${qs}`,
    php: `/api/paystack.php?action=vip-questions&${qs}`,
  });
  if (res.ok && res.json?.success) {
    return {
      success: true,
      items: Array.isArray(res.json.items) ? (res.json.items as ArtistVipQuestion[]) : [],
      status: res.status,
    };
  }
  return {
    success: false,
    items: [],
    status: res.status,
    error: res.json?.error || res.error || 'Accès VIP refusé.',
  };
}

/**
 * Polling subscription wrapper for server-verified VIP content.
 */
export function subscribeArtistVipContent(
  artistSlug: string,
  onUpdate: (items: ArtistVipContentItem[]) => void,
  onError?: (err: unknown) => void,
  artistId?: string
): () => void {
  let active = true;
  const load = async () => {
    const res = await fetchArtistVipContent(artistSlug, artistId);
    if (!active) return;
    if (res.success) {
      onUpdate(res.items);
    } else if (onError) {
      onError(new Error(res.error || 'Impossible de charger les contenus VIP.'));
    }
  };
  load();
  const timer = window.setInterval(load, 20000);
  return () => {
    active = false;
    window.clearInterval(timer);
  };
}

/**
 * Polling subscription wrapper for server-verified VIP community Q&A.
 */
export function subscribeArtistVipQuestions(
  artistSlug: string,
  onUpdate: (items: ArtistVipQuestion[]) => void,
  onError?: (err: unknown) => void,
  artistId?: string
): () => void {
  let active = true;
  const load = async () => {
    const res = await fetchArtistVipQuestions(artistSlug, artistId);
    if (!active) return;
    if (res.success) {
      onUpdate(res.items);
    } else if (onError) {
      onError(new Error(res.error || 'Impossible de charger les questions VIP.'));
    }
  };
  load();
  const timer = window.setInterval(load, 15000);
  return () => {
    active = false;
    window.clearInterval(timer);
  };
}

export async function createVipContentItem(payload: {
  artistId: string;
  artistSlug: string;
  section: ArtistVipSection;
  title: string;
  description?: string;
  coverUrl?: string;
  mediaUrl?: string;
  contentText?: string;
  tag?: string;
  authorUid?: string;
}): Promise<{ success: boolean; item?: ArtistVipContentItem; error?: string }> {
  if (payload.section === 'video') {
    const parsed = parseVideoEmbed(payload.mediaUrl);
    if (parsed.type === 'none') {
      return {
        success: false,
        error: 'Lien vidéo non supporté. Utilisez YouTube, Vimeo ou une URL HTTPS .mp4 / .webm / .ogg.',
      };
    }
  }

  const res = await fetchVipWithFallback(
    {
      node: '/api/vip/content',
      php: '/api/paystack.php?action=vip-content-create',
    },
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  if (res.ok && res.json?.success && res.json?.item) {
    return { success: true, item: res.json.item as ArtistVipContentItem };
  }
  return { success: false, error: res.json?.error || res.error || 'Publication impossible.' };
}

export async function updateVipContentItem(
  itemId: string,
  payload: {
    title?: string;
    description?: string;
    coverUrl?: string;
    mediaUrl?: string;
    contentText?: string;
    tag?: string;
  }
): Promise<{ success: boolean; item?: ArtistVipContentItem; error?: string }> {
  const res = await fetchVipWithFallback(
    {
      node: `/api/vip/content/${encodeURIComponent(itemId)}`,
      php: `/api/paystack.php?action=vip-content-update&id=${encodeURIComponent(itemId)}`,
    },
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    }
  );
  if (res.ok && res.json?.success && res.json?.item) {
    return { success: true, item: res.json.item as ArtistVipContentItem };
  }
  return { success: false, error: res.json?.error || res.error || 'Mise à jour impossible.' };
}

export async function deleteVipContentItem(
  itemId: string
): Promise<{ success: boolean; error?: string }> {
  const res = await fetchVipWithFallback(
    {
      node: `/api/vip/content/${encodeURIComponent(itemId)}`,
      php: `/api/paystack.php?action=vip-content-delete&id=${encodeURIComponent(itemId)}`,
    },
    { method: 'DELETE' }
  );
  if (res.ok && res.json?.success) {
    return { success: true };
  }
  return { success: false, error: res.json?.error || res.error || 'Suppression impossible.' };
}

export async function createVipQuestion(payload: {
  artistId: string;
  artistSlug: string;
  authorUid?: string;
  authorName: string;
  authorPhotoUrl?: string;
  questionText: string;
}): Promise<{ success: boolean; question?: ArtistVipQuestion; error?: string }> {
  const cleanQuestion = payload.questionText.trim().slice(0, 1500);
  if (cleanQuestion.length < 2) {
    return { success: false, error: 'Veuillez écrire une question d’au moins 2 caractères.' };
  }
  const res = await fetchVipWithFallback(
    {
      node: '/api/vip/questions',
      php: '/api/paystack.php?action=vip-question-create',
    },
    {
      method: 'POST',
      body: JSON.stringify({ ...payload, questionText: cleanQuestion }),
    }
  );
  if (res.ok && res.json?.success && res.json?.question) {
    return { success: true, question: res.json.question as ArtistVipQuestion };
  }
  return { success: false, error: res.json?.error || res.error || 'Envoi impossible.' };
}

export async function answerVipQuestion(
  questionId: string,
  answerText: string,
  answeredByName: string
): Promise<{ success: boolean; error?: string }> {
  const cleanAnswer = answerText.trim().slice(0, 3000);
  if (!cleanAnswer) {
    return { success: false, error: 'Veuillez écrire une réponse.' };
  }
  const res = await fetchVipWithFallback(
    {
      node: `/api/vip/questions/${encodeURIComponent(questionId)}/answer`,
      php: `/api/paystack.php?action=vip-question-answer&id=${encodeURIComponent(questionId)}`,
    },
    {
      method: 'POST',
      body: JSON.stringify({ answerText: cleanAnswer, answeredByName }),
    }
  );
  if (res.ok && res.json?.success) {
    return { success: true };
  }
  return { success: false, error: res.json?.error || res.error || 'Réponse impossible.' };
}

export async function togglePinVipQuestion(
  questionId: string,
  nextPinned: boolean
): Promise<{ success: boolean; error?: string }> {
  const res = await fetchVipWithFallback(
    {
      node: `/api/vip/questions/${encodeURIComponent(questionId)}/pin`,
      php: `/api/paystack.php?action=vip-question-pin&id=${encodeURIComponent(questionId)}`,
    },
    {
      method: 'POST',
      body: JSON.stringify({ isPinned: nextPinned }),
    }
  );
  if (res.ok && res.json?.success) {
    return { success: true };
  }
  return { success: false, error: res.json?.error || res.error || 'Action impossible.' };
}

export async function deleteVipQuestion(
  questionId: string
): Promise<{ success: boolean; error?: string }> {
  const res = await fetchVipWithFallback(
    {
      node: `/api/vip/questions/${encodeURIComponent(questionId)}`,
      php: `/api/paystack.php?action=vip-question-delete&id=${encodeURIComponent(questionId)}`,
    },
    { method: 'DELETE' }
  );
  if (res.ok && res.json?.success) {
    return { success: true };
  }
  return { success: false, error: res.json?.error || res.error || 'Suppression impossible.' };
}

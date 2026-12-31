import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  onSnapshot,
  Unsubscribe,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { ArtistVipContentItem, ArtistVipQuestion, ArtistVipSection } from '../types';
import { handleFirestoreError, OperationType } from './firebaseService';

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
 * Normalizes a YouTube, Vimeo, or direct MP4 URL into an embeddable player descriptor.
 */
export function parseVideoEmbed(rawUrl?: string): { type: 'iframe' | 'video' | 'none'; src: string } {
  const url = (rawUrl || '').trim();
  if (!url || !/^https:\/\//i.test(url)) return { type: 'none', src: '' };

  const ytMatch = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,20})/
  );
  if (ytMatch && ytMatch[1]) {
    return { type: 'iframe', src: `https://www.youtube.com/embed/${ytMatch[1]}?rel=0` };
  }

  const vimeoMatch = url.match(/vimeo\.com\/(?:video\/)?(\d{6,14})/);
  if (vimeoMatch && vimeoMatch[1]) {
    return { type: 'iframe', src: `https://player.vimeo.com/video/${vimeoMatch[1]}` };
  }

  if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(url)) {
    return { type: 'video', src: url };
  }

  return { type: 'iframe', src: url };
}

export function subscribeArtistVipContent(
  artistSlug: string,
  onUpdate: (items: ArtistVipContentItem[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const safeSlug = artistSlug.trim().toLowerCase();
  const q = query(
    collection(db, VIP_CONTENT_COLLECTION),
    where('artistSlug', '==', safeSlug),
    limit(100)
  );

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as ArtistVipContentItem)
        .filter((item) => item && item.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onUpdate(items);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, VIP_CONTENT_COLLECTION);
      if (onError) onError(err);
    }
  );
}

export function subscribeArtistVipQuestions(
  artistSlug: string,
  onUpdate: (items: ArtistVipQuestion[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const safeSlug = artistSlug.trim().toLowerCase();
  const q = query(
    collection(db, VIP_QUESTIONS_COLLECTION),
    where('artistSlug', '==', safeSlug),
    limit(100)
  );

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as ArtistVipQuestion)
        .filter((item) => item && item.id)
        .sort((a, b) => {
          if (Boolean(a.isPinned) !== Boolean(b.isPinned)) {
            return a.isPinned ? -1 : 1;
          }
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        });
      onUpdate(items);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, VIP_QUESTIONS_COLLECTION);
      if (onError) onError(err);
    }
  );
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
  authorUid: string;
}): Promise<{ success: boolean; item?: ArtistVipContentItem; error?: string }> {
  const id = sanitizeVipId(`vip-${payload.section}`);
  const now = new Date().toISOString();
  const item: ArtistVipContentItem = {
    id,
    artistId: payload.artistId.trim().slice(0, 128),
    artistSlug: payload.artistSlug.trim().toLowerCase().slice(0, 160),
    section: payload.section,
    title: payload.title.trim().slice(0, 160),
    description: (payload.description || '').trim().slice(0, 1200),
    coverUrl: (payload.coverUrl || '').trim().slice(0, 900000),
    mediaUrl: (payload.mediaUrl || '').trim().slice(0, 900000),
    contentText: (payload.contentText || '').trim().slice(0, 40000),
    tag: (payload.tag || '').trim().slice(0, 60),
    authorUid: payload.authorUid.trim().slice(0, 128),
    createdAt: now,
    updatedAt: now,
  };

  if (!item.title) {
    return { success: false, error: 'Le titre est obligatoire.' };
  }

  try {
    await setDoc(doc(db, VIP_CONTENT_COLLECTION, id), item);
    return { success: true, item };
  } catch (err: any) {
    const info = handleFirestoreError(err, OperationType.CREATE, `${VIP_CONTENT_COLLECTION}/${id}`);
    return { success: false, error: info.friendlyMessage || err?.message || 'Publication impossible.' };
  }
}

export async function deleteVipContentItem(
  itemId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await deleteDoc(doc(db, VIP_CONTENT_COLLECTION, itemId));
    return { success: true };
  } catch (err: any) {
    const info = handleFirestoreError(err, OperationType.DELETE, `${VIP_CONTENT_COLLECTION}/${itemId}`);
    return { success: false, error: info.friendlyMessage || err?.message || 'Suppression impossible.' };
  }
}

export async function createVipQuestion(payload: {
  artistId: string;
  artistSlug: string;
  authorUid: string;
  authorName: string;
  authorPhotoUrl?: string;
  questionText: string;
}): Promise<{ success: boolean; question?: ArtistVipQuestion; error?: string }> {
  const cleanQuestion = payload.questionText.trim().slice(0, 1500);
  if (cleanQuestion.length < 2) {
    return { success: false, error: 'Veuillez écrire une question d’au moins 2 caractères.' };
  }

  const id = sanitizeVipId('vipq');
  const now = new Date().toISOString();
  const question: ArtistVipQuestion = {
    id,
    artistId: payload.artistId.trim().slice(0, 128),
    artistSlug: payload.artistSlug.trim().toLowerCase().slice(0, 160),
    authorUid: payload.authorUid.trim().slice(0, 128),
    authorName: (payload.authorName || 'Membre VIP').trim().slice(0, 80),
    authorPhotoUrl: (payload.authorPhotoUrl || '').trim().slice(0, 120000),
    questionText: cleanQuestion,
    createdAt: now,
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, VIP_QUESTIONS_COLLECTION, id), question);
    return { success: true, question };
  } catch (err: any) {
    const info = handleFirestoreError(err, OperationType.CREATE, `${VIP_QUESTIONS_COLLECTION}/${id}`);
    return { success: false, error: info.friendlyMessage || err?.message || 'Envoi impossible.' };
  }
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
  const now = new Date().toISOString();
  try {
    await updateDoc(doc(db, VIP_QUESTIONS_COLLECTION, questionId), {
      answerText: cleanAnswer,
      answeredAt: now,
      answeredByName: (answeredByName || 'Wil Soleil K').trim().slice(0, 80),
      updatedAt: now,
    });
    return { success: true };
  } catch (err: any) {
    const info = handleFirestoreError(err, OperationType.UPDATE, `${VIP_QUESTIONS_COLLECTION}/${questionId}`);
    return { success: false, error: info.friendlyMessage || err?.message || 'Réponse impossible.' };
  }
}

export async function togglePinVipQuestion(
  questionId: string,
  nextPinned: boolean
): Promise<{ success: boolean; error?: string }> {
  try {
    await updateDoc(doc(db, VIP_QUESTIONS_COLLECTION, questionId), {
      isPinned: nextPinned,
      updatedAt: new Date().toISOString(),
    });
    return { success: true };
  } catch (err: any) {
    const info = handleFirestoreError(err, OperationType.UPDATE, `${VIP_QUESTIONS_COLLECTION}/${questionId}`);
    return { success: false, error: info.friendlyMessage || err?.message || 'Action impossible.' };
  }
}

export async function deleteVipQuestion(
  questionId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await deleteDoc(doc(db, VIP_QUESTIONS_COLLECTION, questionId));
    return { success: true };
  } catch (err: any) {
    const info = handleFirestoreError(err, OperationType.DELETE, `${VIP_QUESTIONS_COLLECTION}/${questionId}`);
    return { success: false, error: info.friendlyMessage || err?.message || 'Suppression impossible.' };
  }
}

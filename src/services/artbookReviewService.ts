import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  onSnapshot
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { ArtbookReview, ReportedComment } from '../types';
import { getOrCreateGuestCommentVisitor } from './reviewService';
import { BLOCKED_EMAIL_ERROR_MESSAGE, checkIsEmailBlocked } from './moderationService';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
}

function handleArtbookReviewFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
) {
  console.warn('[ArtbookReviewService]', operationType, path, error);
}

const STORAGE_PREFIX = 'ozi_artbook_reviews_v1_';

function readCachedReviews(artbookId: string): ArtbookReview[] {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${artbookId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCachedReviews(artbookId: string, reviews: ArtbookReview[]) {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${artbookId}`, JSON.stringify(reviews));
  } catch {
    // Ignore storage quota errors
  }
}

function sanitizeIdSegment(val: string, maxLen = 40): string {
  const cleaned = (val || '').replace(/[^a-zA-Z0-9_-]/g, '_');
  return (cleaned || 'id').slice(0, maxLen);
}

export function subscribeToArtbookReviews(
  artbookId: string,
  callback: (reviews: ArtbookReview[]) => void
): () => void {
  const cached = readCachedReviews(artbookId);
  if (cached.length > 0) {
    callback(cached);
  }

  try {
    const reviewsRef = collection(db, 'artbook_reviews');
    const q = query(reviewsRef, where('artbookId', '==', artbookId));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: ArtbookReview[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as ArtbookReview;
          if (data.status !== 'hidden') {
            list.push({ ...data, id: docSnap.id });
          }
        });
        list.sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        writeCachedReviews(artbookId, list);
        callback(list);
      },
      (error) => {
        handleArtbookReviewFirestoreError(
          error,
          OperationType.LIST,
          `artbook_reviews?artbookId=${artbookId}`
        );
        callback(readCachedReviews(artbookId));
      }
    );

    return unsubscribe;
  } catch (err) {
    handleArtbookReviewFirestoreError(
      err,
      OperationType.LIST,
      `artbook_reviews?artbookId=${artbookId}`
    );
    callback(readCachedReviews(artbookId));
    return () => {};
  }
}

export async function submitArtbookReview(params: {
  artbookId: string;
  artbookTitle?: string;
  parentReviewId?: string;
  uid: string;
  isGuest?: boolean;
  guestSessionId?: string;
  userName: string;
  userAvatar?: string;
  userEmail?: string;
  rating: number; // 1..5
  commentText: string;
}): Promise<{ success: boolean; review?: ArtbookReview; error?: string }> {
  const cleanComment = params.commentText.trim();
  if (!cleanComment) {
    return { success: false, error: 'Le commentaire ne peut pas être vide.' };
  }
  if (cleanComment.length > 2000) {
    return { success: false, error: 'Le commentaire ne peut pas dépasser 2000 caractères.' };
  }

  const emailToCheck = params.userEmail || auth.currentUser?.email || '';
  if (emailToCheck && (await checkIsEmailBlocked(emailToCheck))) {
    return { success: false, error: BLOCKED_EMAIL_ERROR_MESSAGE };
  }

  const isGuest = Boolean(params.isGuest);
  const guestProfile = isGuest ? getOrCreateGuestCommentVisitor() : null;
  const actorUid = isGuest ? (params.guestSessionId || guestProfile!.guestId) : (auth.currentUser?.uid || params.uid);
  const safeArtbook = sanitizeIdSegment(params.artbookId, 40);
  const safeActor = sanitizeIdSegment(actorUid, 40);
  const reviewId = `abrev_${safeArtbook}_${safeActor}_${Date.now()}`;

  const safeRating = Math.max(1, Math.min(5, Math.round(params.rating || 5)));

  const newReview: ArtbookReview = {
    id: reviewId,
    artbookId: params.artbookId,
    artbookTitle: (params.artbookTitle || 'Artbook OZI').slice(0, 200),
    ...(params.parentReviewId ? { parentReviewId: params.parentReviewId } : {}),
    uid: actorUid,
    userId: isGuest ? null : actorUid,
    ...(isGuest ? { guestSessionId: actorUid } : {}),
    isGuest,
    userName: isGuest
      ? (params.userName || guestProfile!.visitorName).slice(0, 100)
      : (params.userName || 'Lecteur OZI').slice(0, 100),
    userAvatar: isGuest ? '' : (params.userAvatar || '').slice(0, 1000),
    userEmail: isGuest ? '' : (params.userEmail || '').slice(0, 160),
    rating: safeRating,
    commentText: cleanComment.slice(0, 2000),
    likesCount: 0,
    likedBy: [],
    createdAt: new Date().toISOString(),
    status: 'approved',
  };

  try {
    await setDoc(doc(db, 'artbook_reviews', reviewId), newReview);
    const updatedCache = [
      newReview,
      ...readCachedReviews(params.artbookId).filter((r) => r.id !== reviewId),
    ];
    writeCachedReviews(params.artbookId, updatedCache);
  } catch (err: any) {
    const msg = String(err?.message || err?.code || '').toLowerCase();
    if (msg.includes('permission') && emailToCheck && (await checkIsEmailBlocked(emailToCheck))) {
      return { success: false, error: BLOCKED_EMAIL_ERROR_MESSAGE };
    }
    const updatedCache = [
      newReview,
      ...readCachedReviews(params.artbookId).filter((r) => r.id !== reviewId),
    ];
    writeCachedReviews(params.artbookId, updatedCache);
    handleArtbookReviewFirestoreError(
      err,
      OperationType.CREATE,
      `artbook_reviews/${reviewId}`
    );
  }

  return { success: true, review: newReview };
}

export async function toggleArtbookReviewLike(
  review: ArtbookReview,
  actorId: string
): Promise<{ likesCount: number; isLiked: boolean }> {
  const likedBy = Array.isArray(review.likedBy) ? review.likedBy : [];
  const isCurrentlyLiked = likedBy.includes(actorId);
  const newLikedBy = isCurrentlyLiked
    ? likedBy.filter((id) => id !== actorId)
    : [...likedBy, actorId].slice(0, 500);
  const newLikesCount = isCurrentlyLiked
    ? Math.max(0, (review.likesCount || 1) - 1)
    : (review.likesCount || 0) + 1;

  const cached = readCachedReviews(review.artbookId).map((item) =>
    item.id === review.id
      ? { ...item, likedBy: newLikedBy, likesCount: newLikesCount }
      : item
  );
  writeCachedReviews(review.artbookId, cached);

  try {
    await updateDoc(doc(db, 'artbook_reviews', review.id), {
      likesCount: newLikesCount,
      likedBy: newLikedBy,
    });
  } catch (err) {
    handleArtbookReviewFirestoreError(
      err,
      OperationType.UPDATE,
      `artbook_reviews/${review.id}`
    );
  }

  return { likesCount: newLikesCount, isLiked: !isCurrentlyLiked };
}

export async function deleteArtbookReview(
  review: ArtbookReview
): Promise<boolean> {
  const remaining = readCachedReviews(review.artbookId).filter(
    (r) => r.id !== review.id
  );
  writeCachedReviews(review.artbookId, remaining);

  try {
    await deleteDoc(doc(db, 'artbook_reviews', review.id));
    return true;
  } catch (err) {
    handleArtbookReviewFirestoreError(
      err,
      OperationType.DELETE,
      `artbook_reviews/${review.id}`
    );
    return false;
  }
}

export async function reportArtbookReviewToAdmin(params: {
  review: ArtbookReview;
  reason: 'spam' | 'inappropriate' | 'spoiler' | 'hate_speech' | 'copyright' | 'harassment';
  reporterEmail?: string;
}): Promise<boolean> {
  try {
    const reportId = `rep_${Date.now()}`;
    const actorRef = params.review.uid || params.review.userId || params.review.guestSessionId || 'visiteur';
    const reportRecord: ReportedComment = {
      id: reportId,
      seriesId: params.review.artbookId,
      seriesTitle: (params.review.artbookTitle || 'Artbook OZI').slice(0, 200),
      userEmail: params.review.userEmail || `${actorRef}@reader.ozibd.net`,
      userName: params.review.userName,
      userAvatar: params.review.userAvatar || '',
      commentText: params.review.commentText.slice(0, 2000),
      reportedReason: params.reason,
      reportCount: 1,
      status: 'pending',
      createdAt: new Date().toISOString()
    };

    try {
      await setDoc(doc(db, 'reported_comments', reportId), reportRecord);
    } catch (err) {
      handleArtbookReviewFirestoreError(
        err,
        OperationType.CREATE,
        `reported_comments/${reportId}`
      );
    }

    return true;
  } catch {
    return false;
  }
}

import { 
  collection, 
  doc, 
  getDocs, 
  setDoc, 
  updateDoc, 
  deleteDoc,
  query, 
  where, 
  orderBy, 
  onSnapshot, 
  serverTimestamp 
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { ChapterReview, ReportedComment } from '../types';
import { BLOCKED_EMAIL_ERROR_MESSAGE, checkIsEmailBlocked } from './moderationService';

const INITIAL_DEMO_REVIEWS: ChapterReview[] = [];

// In-memory fallback (real session reviews only)
let localReviews: ChapterReview[] = [];

/**
 * Subscribes in real-time to reviews for a series or specific chapter
 */
export function subscribeToReviews(
  seriesId: string,
  chapterId: string | undefined,
  callback: (reviews: ChapterReview[]) => void
): () => void {
  try {
    const reviewsRef = collection(db, 'reviews');
    let q = query(
      reviewsRef,
      where('seriesId', '==', seriesId)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        if (!snapshot.empty) {
          const list: ChapterReview[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data() as ChapterReview;
            if (data.status !== 'hidden') {
              if (!chapterId || data.chapterId === chapterId || !data.chapterId) {
                list.push({ ...data, id: docSnap.id });
              }
            }
          });

          list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          callback(list.length > 0 ? list : getFallbackReviews(seriesId, chapterId));
        } else {
          callback(getFallbackReviews(seriesId, chapterId));
        }
      },
      (error) => {
        console.warn('[ReviewService] Snapshot error, using fallback:', error);
        callback(getFallbackReviews(seriesId, chapterId));
      }
    );

    return unsubscribe;
  } catch (err) {
    console.warn('[ReviewService] Could not establish Firestore listener:', err);
    callback(getFallbackReviews(seriesId, chapterId));
    return () => {};
  }
}

function getFallbackReviews(seriesId: string, chapterId?: string): ChapterReview[] {
  return localReviews
    .filter((r) => r.seriesId === seriesId && r.status !== 'hidden')
    .filter((r) => !chapterId || r.chapterId === chapterId || !r.chapterId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

const GUEST_VISITOR_STORAGE_KEY = 'ozi_guest_comment_visitor_v1';

export interface GuestCommentVisitor {
  guestId: string;
  visitorName: string;
}

export function getOrCreateGuestCommentVisitor(): GuestCommentVisitor {
  try {
    const raw = localStorage.getItem(GUEST_VISITOR_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GuestCommentVisitor>;
      if (
        parsed &&
        typeof parsed.guestId === 'string' &&
        /^[a-zA-Z0-9_-]{6,64}$/.test(parsed.guestId) &&
        typeof parsed.visitorName === 'string' &&
        /^visiteur\d{4,10}$/i.test(parsed.visitorName)
      ) {
        return {
          guestId: parsed.guestId,
          visitorName: parsed.visitorName
        };
      }
    }
  } catch {
    // ignore storage read errors
  }

  const randomDigits = String(Math.floor(100000 + Math.random() * 900000));
  const created: GuestCommentVisitor = {
    guestId: `guest_${randomDigits}_${Date.now().toString(36)}`,
    visitorName: `visiteur${randomDigits}`
  };

  try {
    localStorage.setItem(GUEST_VISITOR_STORAGE_KEY, JSON.stringify(created));
  } catch {
    // ignore storage write errors
  }

  return created;
}

function sanitizeIdSegment(val: string, maxLen = 40): string {
  const cleaned = (val || '').replace(/[^a-zA-Z0-9_-]/g, '_');
  return (cleaned || 'id').slice(0, maxLen);
}

/**
 * Posts a new review / rating for a series or chapter (authenticated or guest visitor)
 */
export async function submitReaderReview(params: {
  seriesId: string;
  seriesTitle?: string;
  chapterId?: string;
  chapterNumber?: number;
  parentReviewId?: string;
  uid: string;
  isGuest?: boolean;
  guestSessionId?: string;
  userName: string;
  userAvatar?: string;
  userEmail?: string;
  rating: number; // 1 to 5
  commentText: string;
}): Promise<{ success: boolean; review?: ChapterReview; error?: string }> {
  try {
    const cleanComment = params.commentText.trim();
    if (!cleanComment) {
      return { success: false, error: 'Le commentaire ne peut pas être vide.' };
    }

    const emailToCheck = params.userEmail || auth.currentUser?.email || '';
    if (emailToCheck && (await checkIsEmailBlocked(emailToCheck))) {
      return { success: false, error: BLOCKED_EMAIL_ERROR_MESSAGE };
    }

    const isGuest = Boolean(params.isGuest);
    const guestProfile = isGuest ? getOrCreateGuestCommentVisitor() : null;
    const actorUid = isGuest ? (params.guestSessionId || guestProfile!.guestId) : params.uid;
    const safeSeries = sanitizeIdSegment(params.seriesId, 40);
    const safeActor = sanitizeIdSegment(actorUid, 40);
    const reviewId = `rev_${safeSeries}_${safeActor}_${Date.now()}`;

    const newReview: ChapterReview = {
      id: reviewId,
      seriesId: params.seriesId,
      seriesTitle: (params.seriesTitle || 'Œuvre OZI').slice(0, 200),
      ...(params.chapterId ? { chapterId: params.chapterId } : {}),
      ...(params.chapterNumber !== undefined ? { chapterNumber: params.chapterNumber } : {}),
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
      rating: Math.max(1, Math.min(5, Math.round(params.rating || 5))),
      commentText: cleanComment.slice(0, 2000),
      likesCount: 0,
      likedBy: [],
      createdAt: new Date().toISOString(),
      status: 'approved'
    };

    // Persist to Firestore first when possible so security blocks are respected
    try {
      await setDoc(doc(db, 'reviews', reviewId), newReview);
      localReviews.unshift(newReview);
    } catch (firestoreErr: any) {
      const msg = String(firestoreErr?.message || firestoreErr?.code || '').toLowerCase();
      if (msg.includes('permission') && emailToCheck && (await checkIsEmailBlocked(emailToCheck))) {
        return { success: false, error: BLOCKED_EMAIL_ERROR_MESSAGE };
      }
      localReviews.unshift(newReview);
      console.warn('[ReviewService] Firestore write warning (persisted in local state):', firestoreErr);
    }

    return { success: true, review: newReview };
  } catch (err: any) {
    console.error('[ReviewService] Submit review error:', err);
    return { success: false, error: err.message || 'Impossible de publier votre avis.' };
  }
}

/**
 * Toggles a like on a review (authenticated UID or guestSessionId)
 */
export async function toggleReviewLike(
  review: ChapterReview,
  actorId: string
): Promise<{ likesCount: number; isLiked: boolean }> {
  const likedBy = review.likedBy || [];
  const isCurrentlyLiked = likedBy.includes(actorId);

  let newLikedBy: string[];
  let newLikesCount: number;

  if (isCurrentlyLiked) {
    newLikedBy = likedBy.filter((id) => id !== actorId);
    newLikesCount = Math.max(0, (review.likesCount || 1) - 1);
  } else {
    newLikedBy = [...likedBy, actorId];
    newLikesCount = (review.likesCount || 0) + 1;
  }

  const localMatch = localReviews.find((r) => r.id === review.id);
  if (localMatch) {
    localMatch.likedBy = newLikedBy;
    localMatch.likesCount = newLikesCount;
  }

  // Update in Firestore
  try {
    await updateDoc(doc(db, 'reviews', review.id), {
      likesCount: newLikesCount,
      likedBy: newLikedBy
    });
  } catch (err) {
    console.warn('[ReviewService] Could not sync like to Firestore:', err);
  }

  return { likesCount: newLikesCount, isLiked: !isCurrentlyLiked };
}

/**
 * Deletes a comment/review
 */
export async function deleteReaderReview(reviewId: string): Promise<boolean> {
  localReviews = localReviews.filter((r) => r.id !== reviewId);
  try {
    await deleteDoc(doc(db, 'reviews', reviewId));
    return true;
  } catch (err) {
    console.warn('[ReviewService] Could not delete review from Firestore:', err);
    return false;
  }
}

/**
 * Reports a review to the moderation system
 */
export async function reportReviewToAdmin(params: {
  review: ChapterReview;
  reason: 'spam' | 'inappropriate' | 'spoiler' | 'hate_speech' | 'copyright' | 'harassment';
  reporterEmail?: string;
}): Promise<boolean> {
  try {
    const reportId = `rep_${Date.now()}`;
    const reportRecord: ReportedComment = {
      id: reportId,
      seriesId: params.review.seriesId,
      seriesTitle: (params.review.seriesTitle || 'Œuvre OZI').slice(0, 200),
      ...(params.review.chapterNumber !== undefined ? { chapterNumber: params.review.chapterNumber } : {}),
      userEmail: params.review.userEmail || `${params.review.uid}@reader.ozibd.net`,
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
      console.warn('[ReviewService] Could not persist report to Firestore:', err);
    }

    return true;
  } catch {
    return false;
  }
}

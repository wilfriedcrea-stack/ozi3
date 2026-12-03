import React, { useState, useEffect, useMemo } from 'react';
import {
  Star,
  ThumbsUp,
  ThumbsDown,
  ListFilter,
  MoreVertical,
  Flag,
  Trash2,
  ChevronDown,
  ChevronUp,
  Check
} from 'lucide-react';
import { useData } from '../../context/DataContext';
import { BLOCKED_EMAIL_ERROR_MESSAGE } from '../../services/moderationService';
import { ArtbookReview } from '../../types';
import {
  subscribeToArtbookReviews,
  submitArtbookReview,
  toggleArtbookReviewLike,
  deleteArtbookReview,
  reportArtbookReviewToAdmin
} from '../../services/artbookReviewService';
import { getOrCreateGuestCommentVisitor } from '../../services/reviewService';

interface ArtbookReviewsSectionProps {
  artbookId: string;
  artbookTitle: string;
  onStatsChange?: (stats: { averageRating: number | null; ratedCount: number; totalCount: number }) => void;
}

type SortMode = 'recent' | 'popular' | 'rating';

function formatRelativeTimeFr(isoString: string): string {
  const date = new Date(isoString);
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (isNaN(diffSec) || diffSec < 60) return "à l'instant";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `il y a ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `il y a ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `il y a ${days} j`;
  const months = Math.floor(days / 30);
  if (months < 12) return `il y a ${months} mois`;
  const years = Math.floor(months / 12);
  return `il y a ${years} an${years > 1 ? 's' : ''}`;
}

export const ArtbookReviewsSection: React.FC<ArtbookReviewsSectionProps> = ({
  artbookId,
  artbookTitle,
  onStatsChange
}) => {
  const { currentUser, readerProfile, adminAuth, isCurrentUserBlocked } = useData();
  const guestVisitor = useMemo(() => getOrCreateGuestCommentVisitor(), []);

  const [reviews, setReviews] = useState<ArtbookReview[]>([]);
  const [sortMode, setSortMode] = useState<SortMode>('recent');
  const [showSortMenu, setShowSortMenu] = useState<boolean>(false);

  // Artbook rating & new comment state
  const [selectedStars, setSelectedStars] = useState<number>(5);
  const [hoverStars, setHoverStars] = useState<number | null>(null);
  const [commentText, setCommentText] = useState<string>('');
  const [isInputFocused, setIsInputFocused] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Disliked IDs in session + reply state
  const [dislikedIds, setDislikedIds] = useState<Record<string, boolean>>({});
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState<string>('');
  const [replyError, setReplyError] = useState<string | null>(null);
  const [isSubmittingReply, setIsSubmittingReply] = useState<boolean>(false);
  const [expandedReplies, setExpandedReplies] = useState<Record<string, boolean>>({});

  // Context menu & Reporting modal
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [reportingReviewId, setReportingReviewId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState<'spam' | 'inappropriate' | 'spoiler' | 'hate_speech'>('inappropriate');
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeToArtbookReviews(artbookId, (fetched) => {
      setReviews(fetched);
    });
    return () => unsubscribe();
  }, [artbookId]);

  const { topLevelComments, repliesByParent, averageRating, ratingsCount } = useMemo(() => {
    const top: ArtbookReview[] = [];
    const repliesMap: Record<string, ArtbookReview[]> = {};

    for (const r of reviews) {
      if (r.parentReviewId) {
        if (!repliesMap[r.parentReviewId]) repliesMap[r.parentReviewId] = [];
        repliesMap[r.parentReviewId].push(r);
      } else {
        top.push(r);
      }
    }

    Object.values(repliesMap).forEach((arr) =>
      arr.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
    );

    const rated = top.filter((r) => typeof r.rating === 'number' && r.rating >= 1 && r.rating <= 5);
    const sum = rated.reduce((acc, r) => acc + r.rating, 0);
    const avg = rated.length > 0 ? Math.round((sum / rated.length) * 10) / 10 : null;

    return {
      topLevelComments: top,
      repliesByParent: repliesMap,
      averageRating: avg,
      ratingsCount: rated.length
    };
  }, [reviews]);

  useEffect(() => {
    if (onStatsChange) {
      onStatsChange({
        averageRating,
        ratedCount: ratingsCount,
        totalCount: topLevelComments.length
      });
    }
  }, [averageRating, ratingsCount, topLevelComments.length, onStatsChange]);

  const sortedComments = useMemo(() => {
    const list = [...topLevelComments];
    if (sortMode === 'popular') {
      return list.sort((a, b) => (b.likesCount || 0) - (a.likesCount || 0));
    }
    if (sortMode === 'rating') {
      return list.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    }
    return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [topLevelComments, sortMode]);

  const currentUserAvatar = readerProfile?.photoURL || currentUser?.photoURL || '';
  const currentUserName = readerProfile?.displayName || currentUser?.displayName || 'Lecteur OZI';
  const activeActorId = currentUser ? currentUser.uid : guestVisitor.guestId;
  const activeActorName = currentUser ? currentUserName : guestVisitor.visitorName;

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    if (isCurrentUserBlocked) {
      setErrorMessage(BLOCKED_EMAIL_ERROR_MESSAGE);
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    const isGuest = !currentUser;
    const res = await submitArtbookReview({
      artbookId,
      artbookTitle,
      uid: activeActorId,
      isGuest,
      guestSessionId: isGuest ? guestVisitor.guestId : undefined,
      userName: activeActorName,
      userAvatar: currentUser ? (currentUserAvatar || undefined) : '',
      userEmail: currentUser?.email || readerProfile?.email || undefined,
      rating: selectedStars,
      commentText
    });

    setIsSubmitting(false);

    if (res.success) {
      if (res.review) {
        setReviews((prev) =>
          prev.some((r) => r.id === res.review!.id) ? prev : [res.review!, ...prev]
        );
      }
      setCommentText('');
      setIsInputFocused(false);
    } else {
      setErrorMessage(res.error || 'Impossible de publier votre commentaire.');
    }
  };

  const handleSubmitReply = async (parentComment: ArtbookReview) => {
    if (!replyText.trim()) return;
    if (isCurrentUserBlocked) {
      setReplyError(BLOCKED_EMAIL_ERROR_MESSAGE);
      return;
    }

    setReplyError(null);
    setIsSubmittingReply(true);
    const isGuest = !currentUser;
    const res = await submitArtbookReview({
      artbookId,
      artbookTitle,
      parentReviewId: parentComment.id,
      uid: activeActorId,
      isGuest,
      guestSessionId: isGuest ? guestVisitor.guestId : undefined,
      userName: activeActorName,
      userAvatar: currentUser ? (currentUserAvatar || undefined) : '',
      userEmail: currentUser?.email || readerProfile?.email || undefined,
      rating: 5,
      commentText: replyText
    });
    setIsSubmittingReply(false);

    if (res.success) {
      if (res.review) {
        setReviews((prev) =>
          prev.some((r) => r.id === res.review!.id) ? prev : [res.review!, ...prev]
        );
      }
      setReplyText('');
      setReplyingToId(null);
      setReplyError(null);
      setExpandedReplies((prev) => ({ ...prev, [parentComment.id]: true }));
    } else {
      setReplyError(res.error || 'Impossible de publier votre réponse.');
    }
  };

  const handleLike = async (rev: ArtbookReview) => {
    setDislikedIds((prev) => ({ ...prev, [rev.id]: false }));
    const likedBy = rev.likedBy || [];
    const alreadyLiked = likedBy.includes(activeActorId);
    const optimisticLikedBy = alreadyLiked
      ? likedBy.filter((id) => id !== activeActorId)
      : [...likedBy, activeActorId];
    const optimisticLikesCount = alreadyLiked
      ? Math.max(0, (rev.likesCount || 1) - 1)
      : (rev.likesCount || 0) + 1;

    setReviews((prev) =>
      prev.map((item) =>
        item.id === rev.id
          ? { ...item, likedBy: optimisticLikedBy, likesCount: optimisticLikesCount }
          : item
      )
    );

    await toggleArtbookReviewLike(rev, activeActorId);
  };

  const handleDislike = (revId: string) => {
    setDislikedIds((prev) => ({ ...prev, [revId]: !prev[revId] }));
  };

  const handleDeleteComment = async (rev: ArtbookReview) => {
    setOpenMenuId(null);
    setReviews((prev) => prev.filter((r) => r.id !== rev.id));
    await deleteArtbookReview(rev);
  };

  const handleConfirmReport = async () => {
    if (!reportingReviewId) return;
    const rev = reviews.find((r) => r.id === reportingReviewId);
    if (rev) {
      await reportArtbookReviewToAdmin({
        review: rev,
        reason: reportReason,
        reporterEmail: currentUser?.email || undefined
      });
      setFeedbackNotice('Signalement envoyé.');
      setReportingReviewId(null);
      setTimeout(() => setFeedbackNotice(null), 3000);
    }
  };

  const activeStarPreview = hoverStars ?? selectedStars;

  return (
    <section
      id="artbook-reviews"
      aria-label="Commentaires et note de l'artbook"
      className="w-full text-zinc-900 mb-14"
    >
      {/* 1. Compact "Noter cet artbook" section at top */}
      <div className="pb-4 mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-bold text-zinc-700">
            Noter cet artbook :
          </span>

          <div className="flex items-center gap-1" role="radiogroup" aria-label="Note sur 5 étoiles">
            {[1, 2, 3, 4, 5].map((star) => {
              const filled = star <= activeStarPreview;
              return (
                <button
                  key={star}
                  type="button"
                  onMouseEnter={() => setHoverStars(star)}
                  onMouseLeave={() => setHoverStars(null)}
                  onClick={() => setSelectedStars(star)}
                  aria-label={`${star} étoile${star > 1 ? 's' : ''}`}
                  className="p-0.5 transition-transform hover:scale-110 cursor-pointer"
                >
                  <Star
                    className={`w-4 h-4 transition-colors ${
                      filled ? 'fill-amber-400 text-amber-400' : 'text-zinc-300'
                    }`}
                  />
                </button>
              );
            })}
            <span className="ml-1.5 text-xs font-semibold text-amber-600 tabular-nums">
              {activeStarPreview}/5
            </span>
          </div>
        </div>

        {ratingsCount > 0 && averageRating !== null && (
          <div className="flex items-center gap-1.5 text-xs text-zinc-500 tabular-nums">
            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
            <span className="font-semibold text-zinc-800">{averageRating.toFixed(1)}</span>
            <span aria-hidden="true">·</span>
            <span>{ratingsCount} note{ratingsCount > 1 ? 's' : ''}</span>
          </div>
        )}
      </div>

      <div className="h-px w-full bg-zinc-200 mb-5" />

      {/* 2. YouTube-style Header: Count + Sort */}
      <div className="flex items-center gap-6 mb-5 relative">
        <h3 className="text-lg sm:text-xl font-bold text-zinc-950 tabular-nums">
          {topLevelComments.length} commentaire{topLevelComments.length > 1 ? 's' : ''}
        </h3>

        <div className="relative">
          <button
            type="button"
            onClick={() => setShowSortMenu((prev) => !prev)}
            className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-zinc-700 hover:text-zinc-950 cursor-pointer py-1"
          >
            <ListFilter className="w-4 h-4" />
            <span>Trier par</span>
          </button>

          {showSortMenu && (
            <div className="absolute left-0 top-8 z-30 w-44 rounded-xl bg-white py-1.5 shadow-xl">
              {([
                { id: 'recent', label: 'Les plus récents' },
                { id: 'popular', label: 'Les plus populaires' },
                { id: 'rating', label: 'Meilleures notes' }
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setSortMode(opt.id);
                    setShowSortMenu(false);
                  }}
                  className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between cursor-pointer transition-colors ${
                    sortMode === opt.id
                      ? 'bg-zinc-100 text-zinc-950 font-semibold'
                      : 'text-zinc-700 hover:bg-zinc-50'
                  }`}
                >
                  <span>{opt.label}</span>
                  {sortMode === opt.id && <Check className="w-3.5 h-3.5 text-zinc-950" />}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {feedbackNotice && (
        <div className="mb-4 text-xs font-semibold text-amber-600">
          {feedbackNotice}
        </div>
      )}

      {/* 3. YouTube-style Comment Input Row */}
      {isCurrentUserBlocked ? (
        <div className="mb-7 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-700">
          {BLOCKED_EMAIL_ERROR_MESSAGE}
        </div>
      ) : (
        <form onSubmit={handleSubmitComment} className="flex items-start gap-3.5 mb-7">
          {currentUser && currentUserAvatar ? (
            <img
              src={currentUserAvatar}
              alt={currentUserName}
              className="w-9 h-9 rounded-full object-cover shrink-0 mt-0.5"
              referrerPolicy="no-referrer"
            />
          ) : (
            <img
              src="/assets/aistudio/pp_visiteur_54e9cff8.png"
              alt="Visiteur"
              className="w-9 h-9 rounded-full object-cover shrink-0 mt-0.5"
            />
          )}

          <div className="flex-1 min-w-0 group">
            <input
              type="text"
              value={commentText}
              onFocus={() => setIsInputFocused(true)}
              onChange={(e) => {
                setCommentText(e.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              maxLength={2000}
              placeholder="Ajoutez un commentaire"
              className="w-full bg-transparent py-1.5 text-sm text-zinc-950 placeholder-zinc-500 focus:outline-none"
            />
            <div
              className={`h-[1px] w-full transition-colors ${
                isInputFocused ? 'bg-zinc-950' : 'bg-zinc-300'
              }`}
            />

            {errorMessage && (
              <p className="mt-2 text-xs text-rose-600">{errorMessage}</p>
            )}

            {(isInputFocused || commentText.trim().length > 0) && (
              <div className="mt-3 flex items-center justify-between gap-3">
                <span className="text-[11px] text-zinc-500 flex items-center gap-1">
                  <span>Note attribuée :</span>
                  <span className="text-amber-600 font-semibold tabular-nums">{selectedStars}/5 ★</span>
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCommentText('');
                      setIsInputFocused(false);
                      setErrorMessage(null);
                    }}
                    className="px-3.5 py-1.5 rounded-full text-xs font-semibold text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting || !commentText.trim()}
                    className="px-4 py-1.5 rounded-full bg-[#065fd4] hover:bg-[#0553ba] disabled:bg-zinc-200 disabled:text-zinc-500 text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    {isSubmitting ? 'Envoi...' : 'Commenter'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </form>
      )}

      {/* 4. YouTube-style Comments List */}
      <div className="space-y-5">
        {sortedComments.length === 0 ? (
          <p className="py-6 text-center text-xs text-zinc-500">
            Aucun commentaire pour le moment. Soyez le premier à donner votre avis.
          </p>
        ) : (
          sortedComments.map((rev) => {
            const isLiked = (rev.likedBy || []).includes(activeActorId);
            const isDisliked = Boolean(dislikedIds[rev.id]);
            const replies = repliesByParent[rev.id] || [];
            const isRepliesOpen = Boolean(expandedReplies[rev.id]);
            const isOwner = Boolean(
              adminAuth?.isAuthenticated ||
                (currentUser && !rev.isGuest && (currentUser.uid === rev.uid || currentUser.uid === rev.userId))
            );
            const hasRating = typeof rev.rating === 'number' && rev.rating >= 1;
            const ratingVal = hasRating ? Math.max(1, Math.min(5, Math.round(rev.rating))) : 0;
            const isGuestComment = Boolean(rev.isGuest || /^visiteur\d+$/i.test(rev.userName));
            const displayHandle = isGuestComment
              ? rev.userName
              : `@${rev.userName.replace(/\s+/g, '')}`;

            return (
              <div key={rev.id} className="flex items-start gap-3.5 relative group">
                <img
                  src={!isGuestComment && rev.userAvatar ? rev.userAvatar : '/assets/aistudio/pp_visiteur_54e9cff8.png'}
                  alt={rev.userName}
                  className="w-9 h-9 rounded-full object-cover shrink-0 mt-0.5 bg-zinc-200"
                  referrerPolicy="no-referrer"
                />

                <div className="flex-1 min-w-0">
                  {/* Author & Timestamp */}
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-zinc-950">
                      {displayHandle}
                    </span>
                    <span className="text-zinc-500">
                      {formatRelativeTimeFr(rev.createdAt)}
                    </span>
                  </div>

                  {/* Rating directly above the comment */}
                  {hasRating && (
                    <div className="mt-1 flex items-center gap-1" aria-label={`Note ${ratingVal} sur 5`}>
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`w-3 h-3 ${
                            s <= ratingVal ? 'fill-amber-400 text-amber-400' : 'text-zinc-300'
                          }`}
                        />
                      ))}
                      <span className="ml-1 text-[11px] font-medium text-amber-600 tabular-nums">
                        {ratingVal}/5
                      </span>
                    </div>
                  )}

                  {/* Comment Text */}
                  <p className="mt-1 text-sm text-zinc-900 leading-relaxed whitespace-pre-line break-words">
                    {rev.commentText}
                  </p>

                  {/* Action Row: Like, Dislike, Répondre */}
                  <div className="mt-1.5 flex items-center gap-1 text-xs text-zinc-600">
                    <button
                      type="button"
                      onClick={() => handleLike(rev)}
                      className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-full hover:bg-zinc-100 transition-colors cursor-pointer ${
                        isLiked ? 'text-zinc-950 font-semibold' : 'text-zinc-600'
                      }`}
                      aria-label="J'aime"
                    >
                      <ThumbsUp className={`w-3.5 h-3.5 ${isLiked ? 'fill-zinc-950 text-zinc-950' : ''}`} />
                      {rev.likesCount > 0 && (
                        <span className="tabular-nums text-[11px]">{rev.likesCount}</span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDislike(rev.id)}
                      className={`p-1.5 rounded-full hover:bg-zinc-100 transition-colors cursor-pointer ${
                        isDisliked ? 'text-zinc-950' : 'text-zinc-600'
                      }`}
                      aria-label="Je n'aime pas"
                    >
                      <ThumbsDown className={`w-3.5 h-3.5 ${isDisliked ? 'fill-zinc-950 text-zinc-950' : ''}`} />
                    </button>

                    <button
                      type="button"
                      disabled={isCurrentUserBlocked}
                      onClick={() => {
                        setReplyingToId((prev) => (prev === rev.id ? null : rev.id));
                        setReplyText('');
                        setReplyError(null);
                      }}
                      className="px-3 py-1 rounded-full hover:bg-zinc-100 text-zinc-900 font-semibold text-xs transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Répondre
                    </button>
                  </div>

                  {/* Inline Reply Form */}
                  {replyingToId === rev.id && (
                    <div className="mt-3 flex items-start gap-2.5">
                      {currentUser && currentUserAvatar ? (
                        <img
                          src={currentUserAvatar}
                          alt={currentUserName}
                          className="w-6 h-6 rounded-full object-cover shrink-0 mt-1"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <img
                          src="/assets/aistudio/pp_visiteur_54e9cff8.png"
                          alt="Visiteur"
                          className="w-6 h-6 rounded-full object-cover shrink-0 mt-1"
                        />
                      )}
                      <div className="flex-1">
                        <input
                          type="text"
                          autoFocus
                          value={replyText}
                          onChange={(e) => {
                            setReplyText(e.target.value);
                            if (replyError) setReplyError(null);
                          }}
                          maxLength={1000}
                          placeholder="Ajoutez une réponse..."
                          className="w-full bg-transparent py-1 text-xs sm:text-sm text-zinc-950 placeholder-zinc-500 focus:outline-none"
                        />
                        <div className="h-[1px] w-full bg-zinc-400" />
                        {replyError && (
                          <p className="mt-1.5 text-xs text-rose-600">{replyError}</p>
                        )}
                        <div className="mt-2 flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setReplyingToId(null);
                              setReplyText('');
                              setReplyError(null);
                            }}
                            className="px-3 py-1 rounded-full text-xs font-semibold text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                          >
                            Annuler
                          </button>
                          <button
                            type="button"
                            disabled={isSubmittingReply || !replyText.trim() || isCurrentUserBlocked}
                            onClick={() => handleSubmitReply(rev)}
                            className="px-3.5 py-1 rounded-full bg-[#065fd4] hover:bg-[#0553ba] disabled:bg-zinc-200 disabled:text-zinc-500 text-white text-xs font-bold cursor-pointer"
                          >
                            {isSubmittingReply ? 'Envoi...' : 'Répondre'}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Collapsible Replies */}
                  {replies.length > 0 && (
                    <div className="mt-2">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedReplies((prev) => ({ ...prev, [rev.id]: !prev[rev.id] }))
                        }
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full hover:bg-[#065fd4]/10 text-[#065fd4] text-xs font-bold cursor-pointer"
                      >
                        {isRepliesOpen ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {replies.length} réponse{replies.length > 1 ? 's' : ''}
                        </span>
                      </button>

                      {isRepliesOpen && (
                        <div className="mt-2.5 space-y-3 pl-2">
                          {replies.map((rep) => {
                            const repLiked = (rep.likedBy || []).includes(activeActorId);
                            const repDisliked = Boolean(dislikedIds[rep.id]);
                            const repOwner = Boolean(
                              adminAuth?.isAuthenticated ||
                                (currentUser && !rep.isGuest && (currentUser.uid === rep.uid || currentUser.uid === rep.userId))
                            );
                            const isGuestReply = Boolean(rep.isGuest || /^visiteur\d+$/i.test(rep.userName));
                            const repDisplayHandle = isGuestReply
                              ? rep.userName
                              : `@${rep.userName.replace(/\s+/g, '')}`;
                            return (
                              <div key={rep.id} className="flex items-start gap-2.5">
                                <img
                                  src={!isGuestReply && rep.userAvatar ? rep.userAvatar : '/assets/aistudio/pp_visiteur_54e9cff8.png'}
                                  alt={rep.userName}
                                  className="w-6 h-6 rounded-full object-cover shrink-0 mt-0.5 bg-zinc-200"
                                  referrerPolicy="no-referrer"
                                />
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 text-xs">
                                    <span className="font-semibold text-zinc-950">
                                      {repDisplayHandle}
                                    </span>
                                    <span className="text-zinc-500">
                                      {formatRelativeTimeFr(rep.createdAt)}
                                    </span>
                                  </div>
                                  <p className="mt-0.5 text-xs sm:text-sm text-zinc-800 whitespace-pre-line break-words">
                                    {rep.commentText}
                                  </p>
                                  <div className="mt-1 flex items-center gap-1.5 text-xs text-zinc-600">
                                    <button
                                      type="button"
                                      onClick={() => handleLike(rep)}
                                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full hover:bg-zinc-100 cursor-pointer ${
                                        repLiked ? 'text-zinc-950 font-semibold' : ''
                                      }`}
                                      aria-label="J'aime"
                                    >
                                      <ThumbsUp className={`w-3 h-3 ${repLiked ? 'fill-zinc-950 text-zinc-950' : ''}`} />
                                      {rep.likesCount > 0 && (
                                        <span className="tabular-nums text-[11px]">{rep.likesCount}</span>
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDislike(rep.id)}
                                      className={`p-1 rounded-full hover:bg-zinc-100 cursor-pointer ${
                                        repDisliked ? 'text-zinc-950' : 'text-zinc-600'
                                      }`}
                                      aria-label="Je n'aime pas"
                                    >
                                      <ThumbsDown className={`w-3 h-3 ${repDisliked ? 'fill-zinc-950 text-zinc-950' : ''}`} />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isCurrentUserBlocked}
                                      onClick={() => {
                                        setReplyingToId((prev) => (prev === rep.id ? null : rep.id));
                                        setReplyText(`${repDisplayHandle} `);
                                        setReplyError(null);
                                      }}
                                      className="px-2.5 py-0.5 rounded-full hover:bg-zinc-100 text-zinc-900 font-semibold text-[11px] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                    >
                                      Répondre
                                    </button>
                                    {repOwner && (
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteComment(rep)}
                                        className="text-[11px] text-zinc-500 hover:text-rose-600 cursor-pointer"
                                      >
                                        Supprimer
                                      </button>
                                    )}
                                  </div>

                                  {replyingToId === rep.id && (
                                    <div className="mt-2.5 flex items-start gap-2.5">
                                      {currentUser && currentUserAvatar ? (
                                        <img
                                          src={currentUserAvatar}
                                          alt={currentUserName}
                                          className="w-6 h-6 rounded-full object-cover shrink-0 mt-1"
                                          referrerPolicy="no-referrer"
                                        />
                                      ) : (
                                        <img
                                          src="/assets/aistudio/pp_visiteur_54e9cff8.png"
                                          alt="Visiteur"
                                          className="w-6 h-6 rounded-full object-cover shrink-0 mt-1"
                                        />
                                      )}
                                      <div className="flex-1">
                                        <input
                                          type="text"
                                          autoFocus
                                          value={replyText}
                                          onChange={(e) => {
                                            setReplyText(e.target.value);
                                            if (replyError) setReplyError(null);
                                          }}
                                          maxLength={1000}
                                          placeholder={`Répondre à ${repDisplayHandle}...`}
                                          className="w-full bg-transparent py-1 text-xs sm:text-sm text-zinc-950 placeholder-zinc-500 focus:outline-none"
                                        />
                                        <div className="h-[1px] w-full bg-zinc-400" />
                                        {replyError && (
                                          <p className="mt-1.5 text-xs text-rose-600">{replyError}</p>
                                        )}
                                        <div className="mt-2 flex items-center justify-end gap-2">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setReplyingToId(null);
                                              setReplyText('');
                                              setReplyError(null);
                                            }}
                                            className="px-3 py-1 rounded-full text-xs font-semibold text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                                          >
                                            Annuler
                                          </button>
                                          <button
                                            type="button"
                                            disabled={isSubmittingReply || !replyText.trim() || isCurrentUserBlocked}
                                            onClick={() => handleSubmitReply(rev)}
                                            className="px-3.5 py-1 rounded-full bg-[#065fd4] hover:bg-[#0553ba] disabled:bg-zinc-200 disabled:text-zinc-500 text-white text-xs font-bold cursor-pointer"
                                          >
                                            {isSubmittingReply ? 'Envoi...' : 'Répondre'}
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Rightmost 3-dots menu */}
                <div className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setOpenMenuId((prev) => (prev === rev.id ? null : rev.id))}
                    className="p-1.5 rounded-full text-zinc-500 hover:text-zinc-950 hover:bg-zinc-100 transition-colors cursor-pointer"
                    aria-label="Plus d'options"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>

                  {openMenuId === rev.id && (
                    <div className="absolute right-0 top-8 z-30 w-36 rounded-xl bg-white py-1 shadow-xl">
                      {isOwner && (
                        <button
                          type="button"
                          onClick={() => handleDeleteComment(rev)}
                          className="w-full px-3 py-2 text-left text-xs text-rose-600 hover:bg-zinc-50 flex items-center gap-2 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Supprimer</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuId(null);
                          setReportingReviewId(rev.id);
                        }}
                        className="w-full px-3 py-2 text-left text-xs text-zinc-700 hover:bg-zinc-50 flex items-center gap-2 cursor-pointer"
                      >
                        <Flag className="w-3.5 h-3.5" />
                        <span>Signaler</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Reporting Modal */}
      {reportingReviewId && (
        <div className="fixed inset-0 z-[9999] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl">
            <h4 className="text-base font-bold text-zinc-950 mb-2">
              Signaler ce commentaire
            </h4>
            <p className="text-xs text-zinc-600 mb-4">
              Veuillez indiquer le motif du signalement :
            </p>

            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value as any)}
              className="w-full p-2.5 rounded-xl bg-zinc-100 text-xs text-zinc-900 mb-5 focus:outline-none font-semibold"
            >
              <option value="inappropriate">Contenu inapproprié ou offensant</option>
              <option value="spoiler">Divulgâchis (Spoiler) non masqué</option>
              <option value="spam">Spam ou publicité non sollicitée</option>
              <option value="hate_speech">Propos haineux ou harcèlement</option>
            </select>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportingReviewId(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-zinc-600 hover:text-zinc-950 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleConfirmReport}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
              >
                Signaler
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

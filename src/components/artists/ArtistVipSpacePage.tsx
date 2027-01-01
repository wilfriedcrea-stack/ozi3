import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  Crown,
  Image as ImageIcon,
  Loader2,
  Lock,
  MessageCircle,
  Pin,
  Play,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Video,
  X,
  ChevronLeft,
  ChevronRight,
  Check,
  Clock,
  Eye,
  FileText,
  Pencil,
  RefreshCw,
  Reply,
} from 'lucide-react';
import { useData } from '../../context/DataContext';
import {
  Artist,
  ArtistVipContentItem,
  ArtistVipQuestion,
  ArtistVipSection,
} from '../../types';
import {
  checkWorkPremiumAccess,
  initiateArtistSubscription,
} from '../../services/paystackClientService';
import {
  answerVipQuestion,
  createVipContentItem,
  createVipQuestion,
  deleteVipContentItem,
  deleteVipQuestion,
  fetchArtistVipQuestions,
  isVipOwnerEmail,
  parseVideoEmbed,
  subscribeArtistVipContent,
  subscribeArtistVipQuestions,
  togglePinVipQuestion,
  updateVipContentItem,
} from '../../services/vipService';
import { compressImageToWebP, uploadToLWS } from '../../services/lwsUploadService';
import { normalizeImageUrl } from '../../utils/imageUtils';
import { showAppToast } from '../common/AppToast';

type VipTab = 'stories' | 'community' | 'gallery' | 'videos' | 'notes';

const countWords = (text?: string): number => {
  const cleaned = (text || '').trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
};

const estimateReadingMinutes = (text?: string): number => {
  const words = countWords(text);
  if (words === 0) return 1;
  return Math.max(1, Math.ceil(words / 200));
};

const normalizeSlug = (val?: string) =>
  (val || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export const ArtistVipSpacePage: React.FC = () => {
  const {
    artists,
    selectedArtistId,
    isCatalogHydrated,
    currentUser,
    readerProfile,
    adminAuth,
    openAuthModal,
    openArtistPage,
    setViewMode,
    isVerifyingPaystackCallback,
    vipAccessRefreshKey,
  } = useData();

  const currentArtist = useMemo<Artist | undefined>(() => {
    if (!artists.length) return undefined;
    if (!selectedArtistId) return artists[0];
    const q = selectedArtistId.toLowerCase();
    return (
      artists.find(
        (a) =>
          a.id === selectedArtistId ||
          a.slug?.toLowerCase() === q ||
          normalizeSlug(a.name) === q
      ) || artists.find((a) => normalizeSlug(a.slug) === 'wil-soleil-k') || undefined
    );
  }, [artists, selectedArtistId]);

  const artistSlug = useMemo(
    () => (currentArtist?.slug || normalizeSlug(currentArtist?.name) || 'wil-soleil-k').toLowerCase(),
    [currentArtist]
  );

  const isOwnerUser = Boolean(
    adminAuth.isAuthenticated ||
      (isVipOwnerEmail(currentUser?.email) && currentUser?.emailVerified === true)
  );

  const [accessState, setAccessState] = useState<'checking' | 'granted' | 'denied' | 'login'>('checking');
  const [remainingDays, setRemainingDays] = useState<number | null>(null);
  const [isStartingSubPaystack, setIsStartingSubPaystack] = useState(false);

  const [activeTab, setActiveTab] = useState<VipTab>('stories');
  const [vipItems, setVipItems] = useState<ArtistVipContentItem[]>([]);
  const [questions, setQuestions] = useState<ArtistVipQuestion[]>([]);
  const [isLoadingContent, setIsLoadingContent] = useState(true);
  const [isRefreshingQuestions, setIsRefreshingQuestions] = useState(false);
  const [questionFilter, setQuestionFilter] = useState<'all' | 'answered' | 'pending'>('all');

  // Reader / Lightbox / Video modals
  const [readingStory, setReadingStory] = useState<ArtistVipContentItem | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [playingVideo, setPlayingVideo] = useState<ArtistVipContentItem | null>(null);

  // Community Q&A state
  const [newQuestionText, setNewQuestionText] = useState('');
  const [isPostingQuestion, setIsPostingQuestion] = useState(false);
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [isSavingReply, setIsSavingReply] = useState(false);

  // Author content creation / edit modal
  const [createSection, setCreateSection] = useState<ArtistVipSection | null>(null);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formTag, setFormTag] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formCoverUrl, setFormCoverUrl] = useState('');
  const [formMediaUrl, setFormMediaUrl] = useState('');
  const [formContentText, setFormContentText] = useState('');
  const [isUploadingAsset, setIsUploadingAsset] = useState(false);
  const [isPublishingItem, setIsPublishingItem] = useState(false);

  // Check VIP Access (Direct access for wilfriedcrea@gmail.com / admin, else Paystack server check)
  useEffect(() => {
    let active = true;
    if (!currentArtist) return;

    if (isOwnerUser) {
      setAccessState('granted');
      setRemainingDays(null);
      return;
    }

    // Avoid flashing "Accès refusé" while Paystack callback verification is still in flight
    if (isVerifyingPaystackCallback) {
      setAccessState('checking');
      return;
    }

    if (!currentUser) {
      setAccessState('login');
      setRemainingDays(null);
      return;
    }

    setAccessState('checking');
    checkWorkPremiumAccess(currentUser.uid, currentArtist.id)
      .then((res) => {
        if (!active) return;
        if (res.hasAccess) {
          setAccessState('granted');
          const days = typeof res.remainingDays === 'number'
            ? res.remainingDays
            : (typeof res.daysRemaining === 'number' ? res.daysRemaining : null);
          setRemainingDays(days);
        } else {
          setAccessState('denied');
          setRemainingDays(null);
        }
      })
      .catch(() => {
        if (!active) return;
        setAccessState('denied');
      });

    return () => {
      active = false;
    };
  }, [currentArtist, currentUser, isOwnerUser, isVerifyingPaystackCallback, vipAccessRefreshKey]);

  // Subscribe to server-verified VIP content and Q&A once access is granted
  useEffect(() => {
    if (accessState !== 'granted' || !artistSlug || !currentArtist) return;
    setIsLoadingContent(true);
    let contentLoaded = false;
    let questionsLoaded = false;
    const markReady = () => {
      if (contentLoaded && questionsLoaded) setIsLoadingContent(false);
    };

    const unsubContent = subscribeArtistVipContent(
      artistSlug,
      (items) => {
        setVipItems(items);
        contentLoaded = true;
        markReady();
      },
      () => {
        contentLoaded = true;
        markReady();
      },
      currentArtist.id
    );

    const unsubQuestions = subscribeArtistVipQuestions(
      artistSlug,
      (items) => {
        setQuestions(items);
        questionsLoaded = true;
        markReady();
      },
      () => {
        questionsLoaded = true;
        markReady();
      },
      currentArtist.id
    );

    return () => {
      unsubContent();
      unsubQuestions();
    };
  }, [accessState, artistSlug, currentArtist]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [artistSlug]);

  const stories = useMemo(() => vipItems.filter((i) => i.section === 'story'), [vipItems]);
  const galleryItems = useMemo(() => vipItems.filter((i) => i.section === 'gallery'), [vipItems]);
  const videoItems = useMemo(() => vipItems.filter((i) => i.section === 'video'), [vipItems]);
  const notes = useMemo(() => vipItems.filter((i) => i.section === 'note'), [vipItems]);

  const answeredQuestionsCount = useMemo(
    () => questions.filter((q) => Boolean(q.answerText?.trim())).length,
    [questions]
  );
  const pendingQuestionsCount = useMemo(
    () => questions.filter((q) => !q.answerText?.trim()).length,
    [questions]
  );

  const filteredQuestions = useMemo(() => {
    if (questionFilter === 'answered') return questions.filter((q) => Boolean(q.answerText?.trim()));
    if (questionFilter === 'pending') return questions.filter((q) => !q.answerText?.trim());
    return questions;
  }, [questions, questionFilter]);

  const premiumPriceCfa = currentArtist?.premiumConfig?.priceCfa ?? 2000;
  const premiumPriceEur = currentArtist?.premiumConfig?.priceEur ?? 3.05;
  const premiumPriceEurFormatted = `${premiumPriceEur.toLocaleString('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} €`;
  const premiumPriceCfaFormatted = `${Math.round(premiumPriceCfa).toLocaleString('fr-FR')} FCFA`;
  const characterImage =
    currentArtist?.premiumConfig?.characterImageUrl || '/assets/aistudio/wsk5_1569b75f.png';

  const handleSubscribe = async () => {
    if (!currentArtist) return;
    if (!currentUser) {
      openAuthModal('login');
      showAppToast("Connectez-vous pour rejoindre l'espace membre VIP.", 'info');
      return;
    }
    const buyerEmail = (currentUser.email || '').trim();
    if (!buyerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)) {
      showAppToast('Votre compte doit disposer d’une adresse e-mail valide pour recevoir votre reçu Paystack.', 'error');
      return;
    }

    setIsStartingSubPaystack(true);
    try {
      try {
        localStorage.setItem(
          'ozi_pending_paystack_artist_sub',
          JSON.stringify({
            artistId: currentArtist.id,
            artistSlug: currentArtist.slug || artistSlug,
            artistName: currentArtist.name,
            uid: currentUser.uid,
          })
        );
      } catch {}

      const callbackUrl = `${window.location.origin}/paystack/callback?type=artist_subscription&target=${encodeURIComponent(
        currentArtist.id
      )}&slug=${encodeURIComponent(currentArtist.slug || artistSlug)}`;

      const res = await initiateArtistSubscription({
        uid: currentUser.uid,
        artistId: currentArtist.id,
        artistName: currentArtist.name,
        email: currentUser.email || '',
        name: currentUser.displayName || '',
        amount: premiumPriceCfa,
        callbackUrl,
      });
      if (res.success && res.authorizationUrl) {
        window.location.href = res.authorizationUrl;
        return;
      }
      showAppToast(
        res.message || "Le paiement Paystack n'est pas encore activé.",
        'error'
      );
    } catch {
      showAppToast('Impossible de démarrer le paiement Paystack.', 'error');
    } finally {
      setIsStartingSubPaystack(false);
    }
  };

  const openCreateModal = (section: ArtistVipSection) => {
    if (!isOwnerUser) return;
    setEditingItemId(null);
    setCreateSection(section);
    setFormTitle('');
    setFormTag(
      section === 'story'
        ? 'Histoire inédite'
        : section === 'gallery'
        ? 'Croquis HD'
        : section === 'note'
        ? 'Note approfondie'
        : 'Vidéo exclu'
    );
    setFormDescription('');
    setFormCoverUrl('');
    setFormMediaUrl('');
    setFormContentText('');
  };

  const openEditNoteModal = (item: ArtistVipContentItem) => {
    if (!isOwnerUser) return;
    setReadingStory(null);
    setEditingItemId(item.id);
    setCreateSection(item.section);
    setFormTitle(item.title || '');
    setFormTag(item.tag || 'Note approfondie');
    setFormDescription(item.description || '');
    setFormCoverUrl(item.coverUrl || '');
    setFormMediaUrl(item.mediaUrl || '');
    setFormContentText(item.contentText || '');
  };

  const handleUploadImage = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'cover' | 'media'
  ) => {
    if (!isOwnerUser) return;
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingAsset(true);
    try {
      const compressed = await compressImageToWebP(file, 1400, 0.88);
      let finalUrl = compressed.dataUrl;
      try {
        const uploaded = await uploadToLWS(compressed.file, `vip-${Date.now()}.webp`, 'authors');
        if (uploaded?.url) finalUrl = uploaded.url;
      } catch {
        // Fallback to compressed dataUrl if LWS is unreachable
      }
      if (target === 'cover') setFormCoverUrl(finalUrl);
      else setFormMediaUrl(finalUrl);
      showAppToast('Image ajoutée avec succès.', 'success');
    } catch {
      showAppToast("Impossible d'importer cette image.", 'error');
    } finally {
      setIsUploadingAsset(false);
      e.target.value = '';
    }
  };

  const handlePublishItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwnerUser || !createSection || !currentArtist || !currentUser) return;
    if (!formTitle.trim()) {
      showAppToast('Veuillez renseigner un titre.', 'error');
      return;
    }
    if (createSection === 'gallery' && !formMediaUrl.trim() && !formCoverUrl.trim()) {
      showAppToast('Ajoutez une image pour la galerie privée.', 'error');
      return;
    }
    if (createSection === 'video') {
      if (!formMediaUrl.trim()) {
        showAppToast('Ajoutez le lien de la vidéo (YouTube, Vimeo ou MP4).', 'error');
        return;
      }
      if (parseVideoEmbed(formMediaUrl).type === 'none') {
        showAppToast('Lien vidéo non supporté. Utilisez YouTube, Vimeo ou une URL HTTPS .mp4 / .webm / .ogg.', 'error');
        return;
      }
    }

    setIsPublishingItem(true);
    if (editingItemId) {
      const res = await updateVipContentItem(editingItemId, {
        title: formTitle,
        tag: formTag,
        description: formDescription,
        coverUrl: formCoverUrl || (createSection === 'gallery' ? formMediaUrl : ''),
        mediaUrl: formMediaUrl || (createSection === 'gallery' ? formCoverUrl : ''),
        contentText: createSection === 'story' || createSection === 'note' ? formContentText : '',
      });
      setIsPublishingItem(false);
      if (res.success && res.item) {
        setVipItems((prev) => prev.map((i) => (i.id === res.item!.id ? res.item! : i)));
        showAppToast(createSection === 'note' ? 'Note mise à jour.' : 'Contenu mis à jour.', 'success');
        setCreateSection(null);
        setEditingItemId(null);
      } else {
        showAppToast(res.error || 'Erreur lors de la mise à jour.', 'error');
      }
      return;
    }

    const res = await createVipContentItem({
      artistId: currentArtist.id,
      artistSlug,
      section: createSection,
      title: formTitle,
      tag: formTag,
      description: formDescription,
      coverUrl: formCoverUrl || (createSection === 'gallery' ? formMediaUrl : ''),
      mediaUrl: formMediaUrl || (createSection === 'gallery' ? formCoverUrl : ''),
      contentText: createSection === 'story' || createSection === 'note' ? formContentText : '',
      authorUid: currentUser.uid,
    });
    setIsPublishingItem(false);

    if (res.success && res.item) {
      setVipItems((prev) => [res.item!, ...prev.filter((i) => i.id !== res.item!.id)]);
      showAppToast(
        createSection === 'note'
          ? 'Note publiée dans votre espace VIP.'
          : 'Contenu publié dans votre espace VIP.',
        'success'
      );
      setCreateSection(null);
    } else {
      showAppToast(res.error || 'Erreur lors de la publication.', 'error');
    }
  };

  const handleDeleteItem = async (item: ArtistVipContentItem) => {
    if (!isOwnerUser) return;
    const res = await deleteVipContentItem(item.id);
    if (res.success) {
      setVipItems((prev) => prev.filter((i) => i.id !== item.id));
      showAppToast('Contenu supprimé.', 'success');
      if (readingStory?.id === item.id) setReadingStory(null);
      if (playingVideo?.id === item.id) setPlayingVideo(null);
      setLightboxIndex(null);
    } else {
      showAppToast(res.error || 'Suppression impossible.', 'error');
    }
  };

  const handleRefreshQuestions = async () => {
    if (!currentArtist || isRefreshingQuestions) return;
    setIsRefreshingQuestions(true);
    const res = await fetchArtistVipQuestions(artistSlug, currentArtist.id);
    setIsRefreshingQuestions(false);
    if (res.success) {
      setQuestions(res.items);
      showAppToast('Salon actualisé.', 'info');
    } else {
      showAppToast(res.error || 'Impossible d’actualiser le salon.', 'error');
    }
  };

  const handlePostQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !currentArtist || !newQuestionText.trim()) return;
    setIsPostingQuestion(true);
    const displayName =
      readerProfile?.displayName || currentUser.displayName || currentUser.email?.split('@')[0] || 'Membre VIP';
    const photoUrl = readerProfile?.photoURL || currentUser.photoURL || '';
    const res = await createVipQuestion({
      artistId: currentArtist.id,
      artistSlug,
      authorUid: currentUser.uid,
      authorName: displayName,
      authorPhotoUrl: photoUrl,
      questionText: newQuestionText,
    });
    setIsPostingQuestion(false);
    if (res.success && res.question) {
      setQuestions((prev) => [res.question!, ...prev.filter((q) => q.id !== res.question!.id)]);
      setNewQuestionText('');
      showAppToast('Votre question a bien été publiée dans le salon.', 'success');
    } else {
      showAppToast(res.error || 'Impossible d’envoyer la question.', 'error');
    }
  };

  const handleSaveReply = async (questionId: string) => {
    if (!isOwnerUser || !replyDraft.trim() || !currentArtist) return;
    setIsSavingReply(true);
    const cleanReply = replyDraft.trim();
    const res = await answerVipQuestion(questionId, cleanReply, currentArtist.name);
    setIsSavingReply(false);
    if (res.success) {
      const now = new Date().toISOString();
      setQuestions((prev) =>
        prev.map((q) =>
          q.id === questionId
            ? { ...q, answerText: cleanReply, answeredAt: now, answeredByName: currentArtist.name, updatedAt: now }
            : q
        )
      );
      setReplyingToId(null);
      setReplyDraft('');
      showAppToast('Réponse officielle publiée.', 'success');
    } else {
      showAppToast(res.error || 'Impossible de publier la réponse.', 'error');
    }
  };

  const handleTogglePin = async (q: ArtistVipQuestion) => {
    if (!isOwnerUser) return;
    const nextPinned = !q.isPinned;
    const res = await togglePinVipQuestion(q.id, nextPinned);
    if (res.success) {
      setQuestions((prev) => {
        const updated = prev.map((item) => (item.id === q.id ? { ...item, isPinned: nextPinned } : item));
        return [...updated].sort((a, b) => {
          if (Boolean(a.isPinned) !== Boolean(b.isPinned)) return a.isPinned ? -1 : 1;
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        });
      });
      showAppToast(nextPinned ? 'Question épinglée.' : 'Question désépinglée.', 'info');
    }
  };

  const handleDeleteQuestion = async (questionId: string) => {
    const res = await deleteVipQuestion(questionId);
    if (res.success) {
      setQuestions((prev) => prev.filter((q) => q.id !== questionId));
      showAppToast('Question supprimée.', 'success');
    }
  };

  // Loading artist metadata
  if (!currentArtist) {
    if (!isCatalogHydrated) {
      return (
        <div className="min-h-screen bg-white text-black flex flex-col items-center justify-center p-6">
          <Loader2 className="w-8 h-8 animate-spin text-[#4f4be6] mb-3" />
          <p className="text-sm text-zinc-500">Chargement de l&apos;espace membre VIP…</p>
        </div>
      );
    }
    return (
      <div className="min-h-screen bg-white text-black flex flex-col items-center justify-center p-6 text-center">
        <h2 className="text-2xl font-bold font-almodobar mb-3">Artiste introuvable</h2>
        <button
          onClick={() => setViewMode('artistes')}
          className="px-6 py-2.5 bg-black text-white font-semibold cursor-pointer"
        >
          Retour aux artistes
        </button>
      </div>
    );
  }

  const avatarImage = normalizeImageUrl(
    currentArtist.bannerAvatarUrl || currentArtist.photoUrl,
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=600&q=80'
  );
  const bannerImage = currentArtist.bannerUrl ? normalizeImageUrl(currentArtist.bannerUrl) : '';

  // Checking subscription status or validating Paystack callback
  if (accessState === 'checking' || isVerifyingPaystackCallback) {
    return (
      <div className="min-h-[75vh] bg-white text-black flex flex-col items-center justify-center p-6">
        <Loader2 className="w-9 h-9 animate-spin text-[#4f4be6] mb-4" />
        <p className="text-sm font-semibold text-zinc-600">
          {isVerifyingPaystackCallback
            ? 'Validation de votre paiement Paystack en cours…'
            : `Vérification de votre accès VIP à ${currentArtist.name}…`}
        </p>
      </div>
    );
  }

  // Locked Paywall / Login Gate
  if (accessState === 'login' || accessState === 'denied') {
    return (
      <div className="min-h-[82vh] bg-zinc-50 text-black py-10 sm:py-16 px-4">
        <div className="max-w-[700px] mx-auto">
          <button
            type="button"
            onClick={() => openArtistPage(currentArtist.slug || currentArtist.id)}
            className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-600 hover:text-black mb-6 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Retour à la page de {currentArtist.name}</span>
          </button>

          <div className="bg-white shadow-2xl overflow-hidden relative min-h-[420px] sm:min-h-[465px]">
            <div className="pointer-events-none select-none absolute left-0 top-0 bottom-0 w-[44%] sm:w-[42%] flex items-start justify-center overflow-hidden z-0">
              <img
                src={characterImage}
                alt={currentArtist.name}
                className="max-w-none w-auto h-[500px] sm:h-[600px] -mt-3 sm:-mt-5 object-contain object-top"
              />
            </div>

            <div className="relative z-10 ml-[40%] sm:ml-[39%] pt-8 sm:pt-12 pr-5 sm:pr-8 pb-24 h-full">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-[#4f4be6] mb-2">
                <Lock className="w-3.5 h-3.5" />
                <span>Espace Membre Réservé</span>
              </div>
              <div className="font-body text-[28px] sm:text-[42px] font-black uppercase tracking-tight leading-none text-[#4f4be6] mb-3">
                PREMIUM
              </div>
              <p className="font-body text-xs sm:text-[15px] text-zinc-600 leading-snug mb-5">
                {accessState === 'login'
                  ? `Connectez-vous pour accéder à l'espace VIP de ${currentArtist.name} :`
                  : `Cet espace est réservé aux abonnés mensuels de ${currentArtist.name} :`}
              </p>

              <ul className="space-y-2.5 sm:space-y-3.5">
                {['Histoire inédite', 'Communauté Privée', 'Galerie Privée', 'Vidéos exclu'].map((label) => (
                  <li
                    key={label}
                    className="flex items-center gap-2.5 font-body text-[13px] sm:text-[15px] font-semibold text-zinc-900"
                  >
                    <span className="w-6 h-6 rounded-full bg-[#4f4be6]/10 text-[#4f4be6] flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                    </span>
                    <span>{label}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="absolute left-3 right-3 sm:left-5 sm:right-5 bottom-4 sm:bottom-6 z-20">
              {accessState === 'login' ? (
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="w-full py-3 bg-[#4f4be6] hover:bg-[#403cd1] text-white font-body font-bold text-xs sm:text-[15px] shadow-lg transition-colors cursor-pointer"
                >
                  Se connecter pour vérifier mon accès VIP
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isStartingSubPaystack}
                  onClick={handleSubscribe}
                  className="w-full py-3 bg-[#4f4be6] hover:bg-[#403cd1] text-white font-body font-bold text-xs sm:text-[15px] shadow-lg transition-colors cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
                >
                  {isStartingSubPaystack && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    S&apos;abonner via Paystack · {premiumPriceEurFormatted} / mois{' '}
                    <span className="text-[11px] font-medium text-white/85">
                      ({premiumPriceCfaFormatted})
                    </span>
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // GRANTED : FULL VIP MEMBER SPACE
  // =========================================================================
  const formatShortDate = (iso?: string) => {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleDateString('fr-FR', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return '';
    }
  };

  const formatFullDate = (iso?: string) => {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleDateString('fr-FR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    } catch {
      return '';
    }
  };

  return (
    <div className="min-h-screen bg-white text-black">
      {/* 1) VIP HERO HEADER */}
      <section className="relative w-full overflow-hidden bg-[#b5bd00] text-white">
        {bannerImage && (
          <img
            src={bannerImage}
            alt={`Bannière VIP ${currentArtist.name}`}
            className="absolute inset-0 w-full h-full object-cover opacity-85"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#1c1b3a]/90 via-[#4f4be6]/75 to-black/55" />

        <div className="relative z-10 max-w-[1160px] mx-auto px-5 sm:px-8 lg:px-10 pt-5 pb-8 sm:pt-6 sm:pb-10">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <button
              type="button"
              onClick={() => openArtistPage(currentArtist.slug || currentArtist.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-black/50 hover:bg-black/70 text-white text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Page de {currentArtist.name}</span>
            </button>

            <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white/15 backdrop-blur-sm text-white text-[11px] font-bold uppercase tracking-wider">
              <Crown className="w-3.5 h-3.5 text-[#ffe169]" />
              <span>
                {isOwnerUser
                  ? 'Accès Auteur · Propriétaire VIP'
                  : remainingDays !== null
                  ? `Membre VIP · ${remainingDays} j restants`
                  : 'Membre VIP Actif'}
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center sm:items-center gap-5 sm:gap-7 text-center sm:text-left">
            <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden shrink-0 shadow-2xl bg-black/30">
              <img
                src={avatarImage}
                alt={currentArtist.name}
                className="w-full h-full object-cover"
              />
            </div>

            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-[#ffe169] mb-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Espace Membre Privé</span>
              </div>
              <h1 className="text-3xl sm:text-5xl font-black uppercase tracking-tight leading-none font-almodobar">
                {currentArtist.name} · VIP
              </h1>
              <p className="font-body text-xs sm:text-sm text-white/85 mt-2 max-w-2xl">
                Retrouvez toutes vos exclusivités : histoires inédites, questions-réponses privées
                avec l&apos;auteur, galerie de croquis HD, vidéos coulisses et notes approfondies.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 2) STICKY VIP NAVIGATION TABS */}
      <div className="sticky top-16 z-30 bg-white/95 backdrop-blur-md shadow-sm">
        <div className="max-w-[1160px] mx-auto px-4 sm:px-8 lg:px-10">
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto py-3">
            {[
              { id: 'stories' as VipTab, label: 'Histoires inédites', icon: BookOpen, count: stories.length },
              { id: 'community' as VipTab, label: 'Communauté privée', icon: MessageCircle, count: questions.length },
              { id: 'gallery' as VipTab, label: 'Galerie privée', icon: ImageIcon, count: galleryItems.length },
              { id: 'videos' as VipTab, label: 'Vidéos exclu', icon: Video, count: videoItems.length },
              { id: 'notes' as VipTab, label: 'Mes notes', icon: FileText, count: notes.length },
            ].map(({ id, label, icon: Icon, count }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`shrink-0 inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#4f4be6] text-white'
                      : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{label}</span>
                  <span
                    className={`text-[11px] font-extrabold px-1.5 py-0.5 tabular-nums ${
                      isActive ? 'bg-white/20 text-white' : 'bg-white text-zinc-600'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3) ACTIVE SECTION CONTENT */}
      <div className="max-w-[1160px] mx-auto px-5 sm:px-8 lg:px-10 py-10 sm:py-12 pb-24">
        {isLoadingContent ? (
          <div className="py-20 flex flex-col items-center justify-center">
            <Loader2 className="w-8 h-8 animate-spin text-[#4f4be6] mb-3" />
            <p className="text-sm text-zinc-500">Chargement des contenus exclusifs…</p>
          </div>
        ) : (
          <>
            {/* ------------------------------------------------------------- */}
            {/* TAB 1 : HISTOIRES INÉDITES                                    */}
            {/* ------------------------------------------------------------- */}
            {activeTab === 'stories' && (
              <section aria-label="Histoires inédites">
                <div className="flex flex-wrap items-end justify-between gap-4 mb-2">
                  <div>
                    <h2 className="text-xl sm:text-2xl font-black uppercase tracking-wide text-[#4f4be6]">
                      Histoires inédites
                    </h2>
                    <p className="text-xs sm:text-sm text-zinc-500 font-body mt-0.5">
                      Récits courts, bonus scénaristiques et avant-premières réservés aux membres VIP.
                    </p>
                  </div>
                  {isOwnerUser ? (
                    <button
                      type="button"
                      onClick={() => openCreateModal('story')}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#4f4be6] hover:bg-[#403cd1] text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Publier une histoire</span>
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-500 bg-zinc-100 px-3 py-1.5">
                      <Eye className="w-3.5 h-3.5" />
                      <span>Lecture seule</span>
                    </span>
                  )}
                </div>
                <div className="w-full h-[1.5px] bg-[#4f4be6] mb-8" />

                {stories.length === 0 ? (
                  <div className="bg-zinc-50 p-10 sm:p-14 text-center">
                    <BookOpen className="w-10 h-10 text-[#4f4be6]/50 mx-auto mb-3" />
                    <h3 className="text-lg font-bold text-black mb-1">
                      Aucune histoire inédite publiée pour le moment
                    </h3>
                    <p className="text-sm text-zinc-500 font-body max-w-md mx-auto mb-5">
                      {isOwnerUser
                        ? 'Publiez votre premier récit exclusif ou chapitre bonus pour vos abonnés.'
                        : `${currentArtist.name} prépare de nouvelles histoires réservées à ses membres VIP.`}
                    </p>
                    {isOwnerUser && (
                      <button
                        type="button"
                        onClick={() => openCreateModal('story')}
                        className="px-5 py-2.5 bg-[#4f4be6] text-white text-xs font-bold cursor-pointer"
                      >
                        Ajouter une histoire inédite
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {stories.map((story) => (
                      <article
                        key={story.id}
                        className="bg-zinc-50 flex flex-col justify-between group overflow-hidden shadow-sm hover:shadow-md transition-shadow"
                      >
                        <div>
                          <button
                            type="button"
                            onClick={() => setReadingStory(story)}
                            className="w-full aspect-[16/10] bg-zinc-200 overflow-hidden block cursor-pointer"
                          >
                            {story.coverUrl ? (
                              <img
                                src={normalizeImageUrl(story.coverUrl)}
                                alt={story.title}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-[#4f4be6]/10 text-[#4f4be6]">
                                <BookOpen className="w-10 h-10" />
                              </div>
                            )}
                          </button>

                          <div className="p-5">
                            <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-[#4f4be6] mb-1.5">
                              <span>{story.tag || 'Inédit'}</span>
                              <span className="text-zinc-400 font-normal">
                                {formatShortDate(story.createdAt)}
                              </span>
                            </div>
                            <h3 className="text-lg font-bold text-black leading-snug mb-2">
                              {story.title}
                            </h3>
                            {story.description && (
                              <p className="text-xs sm:text-sm text-zinc-600 font-body line-clamp-3 leading-relaxed">
                                {story.description}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="px-5 pb-5 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setReadingStory(story)}
                            className="flex-1 py-2.5 bg-[#4f4be6] hover:bg-[#403cd1] text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
                          >
                            Lire
                          </button>
                          {isOwnerUser && (
                            <button
                              type="button"
                              onClick={() => handleDeleteItem(story)}
                              aria-label="Supprimer"
                              className="p-2.5 bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* ------------------------------------------------------------- */}
            {/* TAB 2 : COMMUNAUTÉ PRIVÉE (Q&A AVEC L'AUTEUR)                 */}
            {/* ------------------------------------------------------------- */}
            {activeTab === 'community' && (
              <section aria-label="Communauté privée">
                <div className="flex flex-wrap items-end justify-between gap-4 mb-2">
                  <div>
                    <h2 className="text-xl sm:text-2xl font-black uppercase tracking-wide text-[#4f4be6]">
                      Communauté privée
                    </h2>
                    <p className="text-xs sm:text-sm text-zinc-500 font-body mt-0.5">
                      Posez vos questions à {currentArtist.name}, consultez ses réponses et parcourez toutes les questions et réponses du salon.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { id: 'all' as const, label: `Toutes (${questions.length})` },
                      { id: 'answered' as const, label: `Répondues (${answeredQuestionsCount})` },
                      { id: 'pending' as const, label: `En attente (${pendingQuestionsCount})` },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setQuestionFilter(f.id)}
                        className={`px-3 py-1.5 text-xs font-bold cursor-pointer ${
                          questionFilter === f.id
                            ? 'bg-black text-white'
                            : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={handleRefreshQuestions}
                      disabled={isRefreshingQuestions}
                      title="Actualiser les questions et réponses"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-zinc-100 text-zinc-700 hover:bg-zinc-200 disabled:opacity-60 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingQuestions ? 'animate-spin' : ''}`} />
                      <span className="hidden sm:inline">Actualiser</span>
                    </button>
                  </div>
                </div>
                <div className="w-full h-[1.5px] bg-[#4f4be6] mb-8" />

                {/* Ask a question composer */}
                <form
                  onSubmit={handlePostQuestion}
                  className="bg-[#4f4be6]/6 p-5 sm:p-6 mb-8"
                >
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#4f4be6] mb-2">
                    Poser une question à {currentArtist.name}
                  </label>
                  <textarea
                    rows={3}
                    value={newQuestionText}
                    onChange={(e) => setNewQuestionText(e.target.value)}
                    maxLength={1500}
                    placeholder="Une question sur le scénario, un personnage, le dessin ou les prochains projets ?"
                    className="w-full p-3.5 bg-white text-sm text-zinc-900 placeholder:text-zinc-400 font-body resize-none"
                  />
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-[11px] text-zinc-500 font-body">
                      {newQuestionText.length}/1500 caractères · Visible par tous les membres VIP du salon
                    </span>
                    <button
                      type="submit"
                      disabled={isPostingQuestion || newQuestionText.trim().length < 2}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#4f4be6] hover:bg-[#403cd1] text-white text-xs font-bold uppercase tracking-wider disabled:opacity-50 cursor-pointer"
                    >
                      {isPostingQuestion ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>Envoyer ma question</span>
                    </button>
                  </div>
                </form>

                {filteredQuestions.length === 0 ? (
                  <div className="bg-zinc-50 p-10 text-center">
                    <MessageCircle className="w-10 h-10 text-[#4f4be6]/50 mx-auto mb-3" />
                    <h3 className="text-lg font-bold text-black mb-1">
                      {questionFilter === 'all'
                        ? 'Aucune question pour le moment'
                        : 'Aucune question dans ce filtre'}
                    </h3>
                    <p className="text-sm text-zinc-500 font-body">
                      {questionFilter === 'all'
                        ? `Soyez le premier membre VIP à lancer la discussion avec ${currentArtist.name}.`
                        : 'Essayez un autre filtre pour consulter l’ensemble des échanges du salon.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 font-body">
                      <span>
                        {filteredQuestions.length}{' '}
                        {filteredQuestions.length > 1 ? 'échanges affichés' : 'échange affiché'} dans le salon privé
                      </span>
                      <span>Lecture ouverte à tous les membres VIP</span>
                    </div>
                    {filteredQuestions.map((q) => {
                      const isOwnQuestion = q.authorUid === currentUser?.uid;
                      const canDelete = isOwnerUser || isOwnQuestion;
                      const isReplying = replyingToId === q.id;
                      return (
                        <div
                          key={q.id}
                          className={`p-5 sm:p-6 ${
                            q.isPinned ? 'bg-[#4f4be6]/6' : 'bg-zinc-50'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3 mb-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-9 h-9 rounded-full bg-[#4f4be6] text-white font-bold text-xs flex items-center justify-center overflow-hidden shrink-0">
                                {q.authorPhotoUrl ? (
                                  <img
                                    src={normalizeImageUrl(q.authorPhotoUrl)}
                                    alt={q.authorName}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  q.authorName.slice(0, 1).toUpperCase()
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-bold text-black truncate">
                                    {q.authorName}
                                  </span>
                                  {isOwnQuestion && (
                                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 bg-zinc-200 text-zinc-700">
                                      Vous
                                    </span>
                                  )}
                                  {q.isPinned && (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 bg-[#4f4be6] text-white">
                                      <Pin className="w-2.5 h-2.5" />
                                      Épinglée
                                    </span>
                                  )}
                                </div>
                                <span className="text-[11px] text-zinc-500">
                                  {formatShortDate(q.createdAt)}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {isOwnerUser && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleTogglePin(q)}
                                    title={q.isPinned ? 'Désépingler' : 'Épingler'}
                                    className="p-2 text-zinc-500 hover:text-[#4f4be6] cursor-pointer"
                                  >
                                    <Pin className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReplyingToId(isReplying ? null : q.id);
                                      setReplyDraft(q.answerText || '');
                                    }}
                                    title="Répondre en tant qu'auteur"
                                    className="p-2 text-[#4f4be6] hover:bg-[#4f4be6]/10 cursor-pointer"
                                  >
                                    <Reply className="w-4 h-4" />
                                  </button>
                                </>
                              )}
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteQuestion(q.id)}
                                  title="Supprimer"
                                  className="p-2 text-zinc-400 hover:text-rose-600 cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </div>

                          <p className="text-sm sm:text-[15px] text-zinc-900 font-body whitespace-pre-wrap leading-relaxed">
                            {q.questionText}
                          </p>

                          {/* Official Author Reply */}
                          {q.answerText && !isReplying && (
                            <div className="mt-4 bg-white p-4 sm:p-5 border-l-4 border-[#4f4be6] shadow-xs">
                              <div className="flex items-center gap-2 mb-1.5">
                                <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase tracking-wider text-[#4f4be6]">
                                  <Crown className="w-3.5 h-3.5" />
                                  Réponse de {q.answeredByName || currentArtist.name}
                                </span>
                                {q.answeredAt && (
                                  <span className="text-[11px] text-zinc-400">
                                    · {formatShortDate(q.answeredAt)}
                                  </span>
                                )}
                              </div>
                              <p className="text-sm text-zinc-800 font-body whitespace-pre-wrap leading-relaxed">
                                {q.answerText}
                              </p>
                            </div>
                          )}

                          {!q.answerText && !isReplying && (
                            <p className="mt-3 text-[11px] font-body text-zinc-500 italic">
                              En attente de réponse de {currentArtist.name}…
                            </p>
                          )}

                          {/* Author Reply Form */}
                          {isOwnerUser && isReplying && (
                            <div className="mt-4 bg-white p-4 shadow-sm">
                              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4f4be6] mb-2">
                                Votre réponse officielle ({currentArtist.name})
                              </label>
                              <textarea
                                rows={3}
                                value={replyDraft}
                                onChange={(e) => setReplyDraft(e.target.value)}
                                maxLength={3000}
                                placeholder="Écrivez votre réponse au membre VIP..."
                                className="w-full p-3 bg-zinc-50 text-sm text-zinc-900 font-body resize-none"
                              />
                              <div className="mt-3 flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReplyingToId(null);
                                    setReplyDraft('');
                                  }}
                                  className="px-4 py-2 text-xs font-bold text-zinc-600 bg-zinc-100 cursor-pointer"
                                >
                                  Annuler
                                </button>
                                <button
                                  type="button"
                                  disabled={isSavingReply || !replyDraft.trim()}
                                  onClick={() => handleSaveReply(q.id)}
                                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#4f4be6] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                                >
                                  {isSavingReply && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                  <span>Publier la réponse</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* ------------------------------------------------------------- */}
            {/* TAB 3 : GALERIE PRIVÉE                                        */}
            {/* ------------------------------------------------------------- */}
            {activeTab === 'gallery' && (
              <section aria-label="Galerie privée">
                <div className="flex flex-wrap items-end justify-between gap-4 mb-2">
                  <div>
                    <h2 className="text-xl sm:text-2xl font-black uppercase tracking-wide text-[#4f4be6]">
                      Galerie privée
                    </h2>
                    <p className="text-xs sm:text-sm text-zinc-500 font-body mt-0.5">
                      Croquis préparatoires, encrages, recherches et illustrations inédites.
                    </p>
                  </div>
                  {isOwnerUser ? (
                    <button
                      type="button"
                      onClick={() => openCreateModal('gallery')}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#4f4be6] hover:bg-[#403cd1] text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Ajouter une image</span>
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-500 bg-zinc-100 px-3 py-1.5">
                      <Eye className="w-3.5 h-3.5" />
                      <span>Lecture seule</span>
                    </span>
                  )}
                </div>
                <div className="w-full h-[1.5px] bg-[#4f4be6] mb-8" />

                {galleryItems.length === 0 ? (
                  <div className="bg-zinc-50 p-10 sm:p-14 text-center">
                    <ImageIcon className="w-10 h-10 text-[#4f4be6]/50 mx-auto mb-3" />
                    <h3 className="text-lg font-bold text-black mb-1">
                      La galerie privée est encore vide
                    </h3>
                    <p className="text-sm text-zinc-500 font-body max-w-md mx-auto mb-5">
                      {isOwnerUser
                        ? 'Partagez vos croquis, planches brutes et illustrations exclusives ici.'
                        : `${currentArtist.name} publiera bientôt ses croquis et illustrations privées.`}
                    </p>
                    {isOwnerUser && (
                      <button
                        type="button"
                        onClick={() => openCreateModal('gallery')}
                        className="px-5 py-2.5 bg-[#4f4be6] text-white text-xs font-bold cursor-pointer"
                      >
                        Ajouter une première image
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
                    {galleryItems.map((item, idx) => (
                      <div key={item.id} className="group relative bg-zinc-100 overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setLightboxIndex(idx)}
                          className="block w-full aspect-square overflow-hidden cursor-pointer"
                        >
                          <img
                            src={normalizeImageUrl(item.mediaUrl || item.coverUrl)}
                            alt={item.title}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        </button>
                        <div className="p-3 bg-white flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-bold text-black truncate">
                              {item.title}
                            </p>
                            <p className="text-[11px] text-zinc-500 truncate">
                              {item.tag || 'Galerie VIP'}
                            </p>
                          </div>
                          {isOwnerUser && (
                            <button
                              type="button"
                              onClick={() => handleDeleteItem(item)}
                              aria-label="Supprimer"
                              className="p-1.5 text-zinc-400 hover:text-rose-600 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* ------------------------------------------------------------- */}
            {/* TAB 4 : VIDÉOS EXCLU                                          */}
            {/* ------------------------------------------------------------- */}
            {activeTab === 'videos' && (
              <section aria-label="Vidéos exclu">
                <div className="flex flex-wrap items-end justify-between gap-4 mb-2">
                  <div>
                    <h2 className="text-xl sm:text-2xl font-black uppercase tracking-wide text-[#4f4be6]">
                      Vidéos exclu
                    </h2>
                    <p className="text-xs sm:text-sm text-zinc-500 font-body mt-0.5">
                      Speed-drawings, démonstrations d&apos;encrage et coulisses réservés aux abonnés.
                    </p>
                  </div>
                  {isOwnerUser ? (
                    <button
                      type="button"
                      onClick={() => openCreateModal('video')}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#4f4be6] hover:bg-[#403cd1] text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Ajouter une vidéo</span>
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-500 bg-zinc-100 px-3 py-1.5">
                      <Eye className="w-3.5 h-3.5" />
                      <span>Lecture seule</span>
                    </span>
                  )}
                </div>
                <div className="w-full h-[1.5px] bg-[#4f4be6] mb-8" />

                {videoItems.length === 0 ? (
                  <div className="bg-zinc-50 p-10 sm:p-14 text-center">
                    <Video className="w-10 h-10 text-[#4f4be6]/50 mx-auto mb-3" />
                    <h3 className="text-lg font-bold text-black mb-1">
                      Aucune vidéo exclusive publiée pour le moment
                    </h3>
                    <p className="text-sm text-zinc-500 font-body max-w-md mx-auto mb-5">
                      {isOwnerUser
                        ? 'Ajoutez un lien YouTube, Vimeo ou MP4 pour partager vos coulisses avec vos membres.'
                        : `${currentArtist.name} ajoutera bientôt des vidéos exclusives ici.`}
                    </p>
                    {isOwnerUser && (
                      <button
                        type="button"
                        onClick={() => openCreateModal('video')}
                        className="px-5 py-2.5 bg-[#4f4be6] text-white text-xs font-bold cursor-pointer"
                      >
                        Ajouter une première vidéo
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {videoItems.map((video) => (
                      <div key={video.id} className="bg-zinc-50 overflow-hidden group shadow-sm">
                        <button
                          type="button"
                          onClick={() => setPlayingVideo(video)}
                          className="relative w-full aspect-video bg-zinc-900 block overflow-hidden cursor-pointer"
                        >
                          {video.coverUrl ? (
                            <img
                              src={normalizeImageUrl(video.coverUrl)}
                              alt={video.title}
                              className="w-full h-full object-cover opacity-85 group-hover:scale-105 transition-transform duration-300"
                            />
                          ) : (
                            <div className="w-full h-full bg-gradient-to-br from-[#1f1d45] to-[#4f4be6] opacity-90" />
                          )}
                          <span className="absolute inset-0 flex items-center justify-center">
                            <span className="w-14 h-14 rounded-full bg-white text-[#4f4be6] shadow-xl flex items-center justify-center group-hover:scale-110 transition-transform">
                              <Play className="w-6 h-6 fill-[#4f4be6] ml-0.5" />
                            </span>
                          </span>
                        </button>
                        <div className="p-5 flex items-start justify-between gap-3">
                          <div>
                            <div className="text-[11px] font-bold uppercase tracking-wider text-[#4f4be6] mb-1">
                              {video.tag || 'Vidéo exclu'} · {formatShortDate(video.createdAt)}
                            </div>
                            <h3 className="text-base sm:text-lg font-bold text-black leading-snug">
                              {video.title}
                            </h3>
                            {video.description && (
                              <p className="text-xs sm:text-sm text-zinc-600 font-body mt-1 line-clamp-2">
                                {video.description}
                              </p>
                            )}
                          </div>
                          {isOwnerUser && (
                            <button
                              type="button"
                              onClick={() => handleDeleteItem(video)}
                              aria-label="Supprimer"
                              className="p-2 text-zinc-400 hover:text-rose-600 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* ------------------------------------------------------------- */}
            {/* TAB 5 : MES NOTES (NOTES APPROFONDIES)                        */}
            {/* ------------------------------------------------------------- */}
            {activeTab === 'notes' && (
              <section aria-label="Mes notes">
                <div className="flex flex-wrap items-end justify-between gap-4 mb-2">
                  <div>
                    <h2 className="text-xl sm:text-2xl font-black uppercase tracking-wide text-[#4f4be6]">
                      Mes notes
                    </h2>
                    <p className="text-xs sm:text-sm text-zinc-500 font-body mt-0.5">
                      Notes importantes, coulisses de réflexion et analyses plus approfondies que les articles publics.
                    </p>
                  </div>
                  {isOwnerUser ? (
                    <button
                      type="button"
                      onClick={() => openCreateModal('note')}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#4f4be6] hover:bg-[#403cd1] text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Écrire une note</span>
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-500 bg-zinc-100 px-3 py-1.5">
                      <Eye className="w-3.5 h-3.5" />
                      <span>Lecture seule</span>
                    </span>
                  )}
                </div>
                <div className="w-full h-[1.5px] bg-[#4f4be6] mb-8" />

                {notes.length === 0 ? (
                  <div className="bg-zinc-50 p-10 sm:p-14 text-center">
                    <FileText className="w-10 h-10 text-[#4f4be6]/50 mx-auto mb-3" />
                    <h3 className="text-lg font-bold text-black mb-1">
                      Aucune note publiée pour le moment
                    </h3>
                    <p className="text-sm text-zinc-500 font-body max-w-md mx-auto mb-5">
                      {isOwnerUser
                        ? 'Rédigez votre première note approfondie pour partager vos réflexions exclusives avec vos membres VIP.'
                        : `${currentArtist.name} publiera bientôt des notes de fond réservées à ses membres VIP.`}
                    </p>
                    {isOwnerUser && (
                      <button
                        type="button"
                        onClick={() => openCreateModal('note')}
                        className="px-5 py-2.5 bg-[#4f4be6] text-white text-xs font-bold cursor-pointer"
                      >
                        Écrire ma première note
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-5">
                    {notes.map((note) => {
                      const readMins = estimateReadingMinutes(note.contentText || note.description);
                      const wasEdited =
                        note.updatedAt &&
                        note.createdAt &&
                        new Date(note.updatedAt).getTime() - new Date(note.createdAt).getTime() > 60_000;
                      const previewText = note.description || note.contentText || '';
                      return (
                        <article
                          key={note.id}
                          className="bg-zinc-50 hover:bg-zinc-100/80 transition-colors p-5 sm:p-7 border-l-4 border-[#4f4be6] flex flex-col sm:flex-row gap-5 sm:gap-7 shadow-xs"
                        >
                          {note.coverUrl && (
                            <button
                              type="button"
                              onClick={() => setReadingStory(note)}
                              className="sm:w-52 sm:shrink-0 aspect-[16/10] sm:aspect-[4/3] bg-zinc-200 overflow-hidden cursor-pointer block"
                            >
                              <img
                                src={normalizeImageUrl(note.coverUrl)}
                                alt={note.title}
                                className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                              />
                            </button>
                          )}

                          <div className="flex-1 min-w-0 flex flex-col justify-between">
                            <div>
                              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white text-black text-xs sm:text-[13px] font-bold font-body shadow-2xs">
                                  <Calendar className="w-3.5 h-3.5 text-[#4f4be6] shrink-0" />
                                  <span>{formatFullDate(note.createdAt)}</span>
                                  {wasEdited && (
                                    <span className="text-[11px] font-normal text-zinc-500">
                                      · Mis à jour le {formatFullDate(note.updatedAt)}
                                    </span>
                                  )}
                                </span>

                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-bold uppercase tracking-wider text-[#4f4be6]">
                                  <span>{note.tag || 'Note approfondie'}</span>
                                  <span className="inline-flex items-center gap-1 text-zinc-500 font-medium normal-case tracking-normal">
                                    <Clock className="w-3 h-3" />
                                    {readMins} min de lecture
                                  </span>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => setReadingStory(note)}
                                className="text-left cursor-pointer group"
                              >
                                <h3 className="text-xl sm:text-2xl font-black text-black leading-snug group-hover:text-[#4f4be6] transition-colors mb-2">
                                  {note.title}
                                </h3>
                              </button>

                              {previewText && (
                                <p className="text-sm text-zinc-700 font-body leading-relaxed line-clamp-3">
                                  {previewText}
                                </p>
                              )}
                            </div>

                            <div className="mt-5 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setReadingStory(note)}
                                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#4f4be6] hover:bg-[#403cd1] text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                <span>Lire la note</span>
                              </button>
                              {isOwnerUser && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditNoteModal(note)}
                                    className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-white hover:bg-zinc-200 text-zinc-800 text-xs font-bold uppercase tracking-wider cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                    <span>Modifier</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteItem(note)}
                                    aria-label="Supprimer la note"
                                    className="p-2.5 bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </div>

      {/* ================================================================= */}
      {/* MODAL : LECTEUR HISTOIRE INÉDITE                                  */}
      {/* ================================================================= */}
      {readingStory && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          onClick={() => setReadingStory(null)}
        >
          <div
            className={`bg-white text-black w-full ${
              readingStory.section === 'note' ? 'max-w-3xl' : 'max-w-2xl'
            } max-h-[90vh] overflow-y-auto shadow-2xl relative`}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setReadingStory(null)}
              aria-label="Fermer"
              className="sticky top-3 float-right mr-3 z-20 w-9 h-9 bg-black/75 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {readingStory.coverUrl && (
              <div className="w-full max-h-72 overflow-hidden bg-zinc-100">
                <img
                  src={normalizeImageUrl(readingStory.coverUrl)}
                  alt={readingStory.title}
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            <div className="p-6 sm:p-10 clear-both">
              {readingStory.section === 'note' ? (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-3">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#4f4be6]/10 text-black text-xs sm:text-sm font-bold font-body">
                    <Calendar className="w-4 h-4 text-[#4f4be6] shrink-0" />
                    <span>Publiée le {formatFullDate(readingStory.createdAt)}</span>
                    {readingStory.updatedAt &&
                      readingStory.createdAt &&
                      new Date(readingStory.updatedAt).getTime() -
                        new Date(readingStory.createdAt).getTime() >
                        60_000 && (
                        <span className="text-xs font-normal text-zinc-600">
                          · Modifiée le {formatFullDate(readingStory.updatedAt)}
                        </span>
                      )}
                  </span>
                  <span className="text-[11px] font-bold uppercase tracking-widest text-[#4f4be6]">
                    {readingStory.tag || 'Note approfondie'}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs text-zinc-500 font-medium">
                    <Clock className="w-3.5 h-3.5" />
                    {estimateReadingMinutes(readingStory.contentText || readingStory.description)} min de lecture
                  </span>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-bold uppercase tracking-widest text-[#4f4be6] mb-1.5">
                  <span>
                    {readingStory.tag || 'Histoire inédite'} · {formatShortDate(readingStory.createdAt)}
                  </span>
                  <span className="inline-flex items-center gap-1 text-zinc-500 font-medium normal-case tracking-normal">
                    <Clock className="w-3 h-3" />
                    {estimateReadingMinutes(readingStory.contentText || readingStory.description)} min de lecture
                  </span>
                </div>
              )}
              <h2 className="text-2xl sm:text-3xl font-black text-black mb-4 leading-tight">
                {readingStory.title}
              </h2>
              {readingStory.description && (
                <p
                  className={`text-sm sm:text-[15px] text-zinc-600 font-body mb-6 ${
                    readingStory.section === 'note'
                      ? 'bg-zinc-50 border-l-4 border-[#4f4be6] px-4 py-3 leading-relaxed'
                      : 'italic'
                  }`}
                >
                  {readingStory.description}
                </p>
              )}
              <div className="font-body text-[15px] sm:text-[16px] leading-8 text-zinc-800 whitespace-pre-wrap">
                {readingStory.contentText || readingStory.description || ''}
              </div>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                {readingStory.mediaUrl && (
                  <a
                    href={readingStory.mediaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-3 bg-[#4f4be6] text-white text-xs font-bold uppercase tracking-wider"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>Ouvrir le fichier / lien complet</span>
                  </a>
                )}
                {isOwnerUser && readingStory.section === 'note' && (
                  <button
                    type="button"
                    onClick={() => openEditNoteModal(readingStory)}
                    className="inline-flex items-center gap-2 px-5 py-3 bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs font-bold uppercase tracking-wider cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                    <span>Modifier cette note</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL : LIGHTBOX GALERIE PRIVÉE                                   */}
      {/* ================================================================= */}
      {lightboxIndex !== null && galleryItems[lightboxIndex] && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/92 flex items-center justify-center p-4"
          onClick={() => setLightboxIndex(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxIndex(null)}
            aria-label="Fermer"
            className="absolute top-4 right-4 z-20 p-2 bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-6 h-6" />
          </button>

          {galleryItems.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex((lightboxIndex - 1 + galleryItems.length) % galleryItems.length);
                }}
                aria-label="Précédent"
                className="absolute left-3 sm:left-6 z-20 p-2.5 bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex((lightboxIndex + 1) % galleryItems.length);
                }}
                aria-label="Suivant"
                className="absolute right-3 sm:right-6 z-20 p-2.5 bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </>
          )}

          <div
            className="max-w-4xl w-full flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={normalizeImageUrl(
                galleryItems[lightboxIndex].mediaUrl || galleryItems[lightboxIndex].coverUrl
              )}
              alt={galleryItems[lightboxIndex].title}
              className="max-h-[78vh] w-auto object-contain shadow-2xl"
            />
            <div className="text-center text-white">
              <h3 className="text-lg font-bold">{galleryItems[lightboxIndex].title}</h3>
              {galleryItems[lightboxIndex].description && (
                <p className="text-xs sm:text-sm text-zinc-300 font-body mt-1 max-w-xl">
                  {galleryItems[lightboxIndex].description}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL : LECTEUR VIDÉO EXCLU                                       */}
      {/* ================================================================= */}
      {playingVideo && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setPlayingVideo(null)}
        >
          <div
            className="bg-zinc-950 text-white w-full max-w-4xl shadow-2xl overflow-hidden relative"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 bg-black">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#ff8679]">
                  {playingVideo.tag || 'Vidéo exclu'}
                </p>
                <h3 className="text-sm sm:text-base font-bold truncate">{playingVideo.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPlayingVideo(null)}
                aria-label="Fermer"
                className="p-1.5 text-zinc-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="w-full aspect-video bg-black">
              {(() => {
                const embed = parseVideoEmbed(playingVideo.mediaUrl);
                if (embed.type === 'video') {
                  return (
                    <video
                      src={embed.src}
                      controls
                      autoPlay
                      className="w-full h-full object-contain"
                    />
                  );
                }
                if (embed.type === 'iframe') {
                  return (
                    <iframe
                      src={embed.src}
                      title={playingVideo.title}
                      className="w-full h-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  );
                }
                return (
                  <div className="w-full h-full flex items-center justify-center text-sm text-zinc-400">
                    Lien vidéo invalide.
                  </div>
                );
              })()}
            </div>
            {playingVideo.description && (
              <p className="p-5 text-xs sm:text-sm text-zinc-300 font-body">
                {playingVideo.description}
              </p>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL AUTEUR : PUBLIER UN CONTENU VIP                             */}
      {/* ================================================================= */}
      {isOwnerUser && createSection && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => {
            setCreateSection(null);
            setEditingItemId(null);
          }}
        >
          <form
            onSubmit={handlePublishItem}
            className={`bg-white text-black w-full ${
              createSection === 'note' ? 'max-w-3xl' : 'max-w-xl'
            } max-h-[90vh] overflow-y-auto shadow-2xl`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#4f4be6] text-white px-6 py-4 flex items-center justify-between">
              <h3 className="text-lg font-black uppercase">
                {createSection === 'story'
                  ? 'Publier une histoire inédite'
                  : createSection === 'gallery'
                  ? 'Ajouter une image privée'
                  : createSection === 'note'
                  ? editingItemId
                    ? 'Modifier la note'
                    : 'Écrire une note'
                  : 'Ajouter une vidéo exclu'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setCreateSection(null);
                  setEditingItemId(null);
                }}
                aria-label="Fermer"
                className="text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 font-body">
              <div>
                <label className="block text-xs font-bold uppercase text-zinc-700 mb-1">
                  Titre *
                </label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder={
                    createSection === 'note'
                      ? 'Ex: Ce que je ne dis pas dans mon dernier article...'
                      : 'Titre du contenu exclusif'
                  }
                  className="w-full px-3.5 py-2.5 bg-zinc-100 text-sm text-black"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-zinc-700 mb-1">
                  Catégorie / Badge
                </label>
                <input
                  type="text"
                  value={formTag}
                  onChange={(e) => setFormTag(e.target.value)}
                  placeholder={
                    createSection === 'note'
                      ? 'Ex: Réflexion, Analyse, Coulisses, Stratégie'
                      : 'Ex: Avant-première, Croquis, Speed-drawing'
                  }
                  className="w-full px-3.5 py-2.5 bg-zinc-100 text-sm text-black"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-zinc-700 mb-1">
                  {createSection === 'story'
                    ? 'Résumé court'
                    : createSection === 'note'
                    ? 'Idée clé / Résumé court'
                    : 'Description'}
                </label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder={
                    createSection === 'note'
                      ? "En une ou deux phrases, l'essentiel de cette note..."
                      : 'Une courte présentation...'
                  }
                  className="w-full px-3.5 py-2.5 bg-zinc-100 text-sm text-black resize-none"
                />
              </div>

              {createSection !== 'gallery' && (
                <div>
                  <label className="block text-xs font-bold uppercase text-zinc-700 mb-1">
                    Image de couverture / miniature
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={formCoverUrl}
                      onChange={(e) => setFormCoverUrl(e.target.value)}
                      placeholder="https://... ou importer une image"
                      className="flex-1 px-3.5 py-2.5 bg-zinc-100 text-sm text-black"
                    />
                    <label className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-black text-white text-xs font-bold cursor-pointer shrink-0">
                      {isUploadingAsset ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>Importer</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleUploadImage(e, 'cover')}
                      />
                    </label>
                  </div>
                </div>
              )}

              {createSection === 'gallery' && (
                <div>
                  <label className="block text-xs font-bold uppercase text-zinc-700 mb-1">
                    Image haute qualité *
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={formMediaUrl}
                      onChange={(e) => setFormMediaUrl(e.target.value)}
                      placeholder="https://... ou importer une image"
                      className="flex-1 px-3.5 py-2.5 bg-zinc-100 text-sm text-black"
                    />
                    <label className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-black text-white text-xs font-bold cursor-pointer shrink-0">
                      {isUploadingAsset ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>Importer</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleUploadImage(e, 'media')}
                      />
                    </label>
                  </div>
                </div>
              )}

              {createSection === 'video' && (
                <div>
                  <label className="block text-xs font-bold uppercase text-zinc-700 mb-1">
                    Lien vidéo (YouTube, Vimeo ou MP4) *
                  </label>
                  <input
                    type="url"
                    required
                    value={formMediaUrl}
                    onChange={(e) => setFormMediaUrl(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=..."
                    className="w-full px-3.5 py-2.5 bg-zinc-100 text-sm text-black"
                  />
                </div>
              )}

              {(createSection === 'story' || createSection === 'note') && (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-bold uppercase text-zinc-700">
                      {createSection === 'note'
                        ? 'Contenu complet de votre note'
                        : "Texte complet de l'histoire"}
                    </label>
                    {createSection === 'note' && (
                      <span className="text-[11px] text-zinc-500 tabular-nums">
                        {countWords(formContentText)} mots · ~{estimateReadingMinutes(formContentText)} min ·{' '}
                        {formContentText.length.toLocaleString('fr-FR')} / 100 000 car.
                      </span>
                    )}
                  </div>
                  <textarea
                    rows={createSection === 'note' ? 14 : 8}
                    maxLength={createSection === 'note' ? 100000 : 40000}
                    value={formContentText}
                    onChange={(e) => setFormContentText(e.target.value)}
                    placeholder={
                      createSection === 'note'
                        ? 'Développez ici vos idées en profondeur, vos retours d’expérience, analyses et notes personnelles…'
                        : 'Écrivez ou collez votre histoire inédite...'
                    }
                    className="w-full px-3.5 py-2.5 bg-zinc-100 text-sm leading-relaxed text-black"
                  />
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCreateSection(null);
                    setEditingItemId(null);
                  }}
                  className="px-4 py-2.5 bg-zinc-100 text-zinc-700 text-xs font-bold cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isPublishingItem || isUploadingAsset}
                  className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#4f4be6] hover:bg-[#403cd1] text-white text-xs font-bold uppercase tracking-wider disabled:opacity-50 cursor-pointer"
                >
                  {isPublishingItem && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{editingItemId ? 'Enregistrer' : 'Publier'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

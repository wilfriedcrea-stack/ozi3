import React, { useState, useEffect } from 'react';
import { 
  X, 
  Save, 
  Sparkles, 
  Image as ImageIcon, 
  Globe, 
  BookOpen, 
  Tag, 
  ShieldCheck,
  Star,
  Upload,
  Loader2,
  CheckCircle2,
  User,
  ShoppingBag,
  Plus,
  Trash2,
  ExternalLink,
  Layers,
  FileText,
  Quote,
  Clock,
  RotateCcw
} from 'lucide-react';
import { Series, SeriesGenre, SeriesStatus, SeriesShopItem } from '../../types';
import { useData } from '../../context/DataContext';
import { compressImageToWebP, uploadToLWS } from '../../services/lwsUploadService';
import { normalizeImageUrl } from '../../utils/imageUtils';
import { formatPriceXofWithEur } from '../../utils/currency';
import { getWorkFormat, countNovelWords, WorkFormatType } from '../../utils/seriesFormat';
import {
  clearWorkDraft,
  DEFAULT_BANNER_URL,
  DEFAULT_COVER_URL,
  formatDraftTime,
  hasMeaningfulNewWorkDraft,
  loadWorkDraft,
  saveWorkDraft
} from '../../utils/draftStorage';
import {
  getSavedAuthorProfiles,
  saveAuthorProfileToDirectory
} from '../../utils/authorProfiles';

interface AdminSeriesModalProps {
  series: Series | null;
  onClose: () => void;
  onSave: (data: Partial<Series>) => void;
}

const ALL_GENRES: SeriesGenre[] = [
  'Sci-Fi & Cyberpunk',
  'Action & Shonen',
  'Romance & Drame',
  'Mythologie & Histoire',
  'Thriller & Mystère',
  'Arts Martiaux',
  'Jeunesse & Aventure',
  'Horreur',
  'Comédie',
  'Seinen',
  'Tranche de vie'
];

const normalizeGenreValue = (g?: string): SeriesGenre =>
  ALL_GENRES.includes(g as SeriesGenre) ? (g as SeriesGenre) : 'Action & Shonen';

export const DEFAULT_AUTHOR_QUOTE = 'Chaque chapitre est minutieusement composé avec passion et sens du détail. Merci pour votre lecture !';

export const AdminSeriesModal: React.FC<AdminSeriesModalProps> = ({ series, onClose, onSave }) => {
  const { series: allSeries, artists: allArtists, addLwsFile } = useData();
  const [activeTab, setActiveTab] = useState<'all' | 'author' | 'shop' | 'media' | 'info'>('all');

  const [title, setTitle] = useState(series?.title || '');
  const [author, setAuthor] = useState(series?.author || '');
  const [artist, setArtist] = useState(series?.artist || '');
  const [authorPhotoUrl, setAuthorPhotoUrl] = useState(series?.authorPhotoUrl || '');
  const [authorBio, setAuthorBio] = useState(series?.authorBio || '');
  const [authorQuote, setAuthorQuote] = useState(
    typeof series?.authorQuote === 'string' ? series.authorQuote : ''
  );
  const [showAuthorBio, setShowAuthorBio] = useState<boolean>(series?.showAuthorBio !== false);
  const [showAuthorQuote, setShowAuthorQuote] = useState<boolean>(series?.showAuthorQuote !== false);
  const [genre, setGenre] = useState<SeriesGenre>(normalizeGenreValue(series?.genre));
  const [format, setFormat] = useState<WorkFormatType>(getWorkFormat(series));
  const [country, setCountry] = useState(series?.country || 'Côte d\'Ivoire');
  const [releaseYear, setReleaseYear] = useState(series?.releaseYear || new Date().getFullYear());
  const [ageRating, setAgeRating] = useState<Series['ageRating']>(series?.ageRating || 'Tous publics');
  const [status, setStatus] = useState<SeriesStatus>(series?.status || 'ongoing');
  const [isExclusive, setIsExclusive] = useState(series?.isExclusive ?? true);
  const [synopsis, setSynopsis] = useState(series?.synopsis || '');
  const [coverUrl, setCoverUrl] = useState(series?.coverUrl || DEFAULT_COVER_URL);
  const [mobileCoverUrl, setMobileCoverUrl] = useState(series?.mobileCoverUrl || '');
  const [bannerUrl, setBannerUrl] = useState(series?.bannerUrl || DEFAULT_BANNER_URL);
  const [tagsInput, setTagsInput] = useState(series?.tags?.join(', ') || 'Afro-Futurisme, Webtoon, Épique');
  const [shopArticles, setShopArticles] = useState<SeriesShopItem[]>(series?.shopArticles || []);
  const [lastDraftSavedAt, setLastDraftSavedAt] = useState<string | null>(null);
  const [restoredDraftAt, setRestoredDraftAt] = useState<string | null>(null);
  const [formValidationError, setFormValidationError] = useState<string | null>(null);
  const [appliedAuthorNotice, setAppliedAuthorNotice] = useState<string | null>(null);

  const savedAuthors = React.useMemo(
    () => getSavedAuthorProfiles(allSeries, allArtists),
    [allSeries, allArtists]
  );

  const matchedSavedAuthorKey = React.useMemo(() => {
    const clean = author.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!clean) return '';
    return savedAuthors.find((a) => a.key === clean)?.key || '';
  }, [author, savedAuthors]);

  const handleSelectSavedAuthor = (key: string) => {
    if (!key) {
      setAuthor('');
      setArtist('');
      setAuthorPhotoUrl('');
      setAuthorBio('');
      setAuthorQuote('');
      setShowAuthorBio(true);
      setShowAuthorQuote(true);
      setAppliedAuthorNotice(null);
      return;
    }

    const found = savedAuthors.find((a) => a.key === key);
    if (!found) return;

    setAuthor(found.name);
    setArtist(found.artist || found.name);
    setAuthorPhotoUrl(found.photoUrl || '');
    setAuthorBio(found.bio || '');
    setAuthorQuote(found.quote || '');
    setAppliedAuthorNotice(`Profil de « ${found.name} » chargé (photo et descriptions remplies).`);
    setTimeout(() => setAppliedAuthorNotice(null), 3500);
  };

  const isSubmittingRef = React.useRef(false);
  const skipHydrationRef = React.useRef(true);

  // Sync state when series prop changes or restore saved draft
  useEffect(() => {
    skipHydrationRef.current = true;
    const savedDraft = loadWorkDraft(series?.id || null);

    if (savedDraft) {
      setTitle(savedDraft.title || '');
      setAuthor(savedDraft.author || '');
      setArtist(savedDraft.artist || '');
      setAuthorPhotoUrl(savedDraft.authorPhotoUrl || '');
      setAuthorBio(savedDraft.authorBio || '');
      setAuthorQuote(typeof savedDraft.authorQuote === 'string' ? savedDraft.authorQuote : '');
      setShowAuthorBio(savedDraft.showAuthorBio !== false);
      setShowAuthorQuote(savedDraft.showAuthorQuote !== false);
      setGenre(normalizeGenreValue(savedDraft.genre));
      setFormat(
        savedDraft.format === 'roman'
          ? 'roman'
          : savedDraft.format === 'manga'
          ? 'manga'
          : 'webtoon'
      );
      setCountry(savedDraft.country || "Côte d'Ivoire");
      setReleaseYear(savedDraft.releaseYear || new Date().getFullYear());
      setAgeRating(savedDraft.ageRating || 'Tous publics');
      setStatus(savedDraft.status || 'ongoing');
      setIsExclusive(savedDraft.isExclusive ?? true);
      setSynopsis(savedDraft.synopsis || '');
      setCoverUrl(savedDraft.coverUrl || DEFAULT_COVER_URL);
      setMobileCoverUrl(savedDraft.mobileCoverUrl || '');
      setBannerUrl(savedDraft.bannerUrl || DEFAULT_BANNER_URL);
      setTagsInput(savedDraft.tagsInput || 'Afro-Futurisme, Webtoon, Épique');
      setShopArticles(Array.isArray(savedDraft.shopArticles) ? savedDraft.shopArticles : []);
      setRestoredDraftAt(savedDraft.updatedAt);
      setLastDraftSavedAt(savedDraft.updatedAt);
    } else if (series) {
      setTitle(series.title || '');
      setAuthor(series.author || '');
      setArtist(series.artist || '');
      setAuthorPhotoUrl(series.authorPhotoUrl || '');
      setAuthorBio(series.authorBio || '');
      setAuthorQuote(typeof series.authorQuote === 'string' ? series.authorQuote : '');
      setShowAuthorBio(series.showAuthorBio !== false);
      setShowAuthorQuote(series.showAuthorQuote !== false);
      setGenre(normalizeGenreValue(series.genre));
      setFormat(getWorkFormat(series));
      setCountry(series.country || "Côte d'Ivoire");
      setReleaseYear(series.releaseYear || new Date().getFullYear());
      setAgeRating(series.ageRating || 'Tous publics');
      setStatus(series.status || 'ongoing');
      setIsExclusive(series.isExclusive ?? true);
      setSynopsis(series.synopsis || '');
      setCoverUrl(series.coverUrl || DEFAULT_COVER_URL);
      setMobileCoverUrl(series.mobileCoverUrl || '');
      setBannerUrl(series.bannerUrl || DEFAULT_BANNER_URL);
      setTagsInput(series.tags?.join(', ') || 'Afro-Futurisme, Webtoon, Épique');
      setShopArticles(series.shopArticles || []);
      setRestoredDraftAt(null);
      setLastDraftSavedAt(null);
    } else {
      setTitle('');
      setAuthor('');
      setArtist('');
      setAuthorPhotoUrl('');
      setAuthorBio('');
      setAuthorQuote('');
      setShowAuthorBio(true);
      setShowAuthorQuote(true);
      setGenre('Action & Shonen');
      setFormat('webtoon');
      setCountry("Côte d'Ivoire");
      setReleaseYear(new Date().getFullYear());
      setAgeRating('Tous publics');
      setStatus('ongoing');
      setIsExclusive(true);
      setSynopsis('');
      setCoverUrl(DEFAULT_COVER_URL);
      setMobileCoverUrl('');
      setBannerUrl(DEFAULT_BANNER_URL);
      setTagsInput('Afro-Futurisme, Webtoon, Épique');
      setShopArticles([]);
      setRestoredDraftAt(null);
      setLastDraftSavedAt(null);
    }

    const timer = setTimeout(() => {
      skipHydrationRef.current = false;
    }, 50);
    return () => clearTimeout(timer);
  }, [series]);

  const draftSnapshotRef = React.useRef({
    format,
    title,
    author,
    artist,
    authorPhotoUrl,
    authorBio,
    authorQuote,
    showAuthorBio,
    showAuthorQuote,
    genre,
    country,
    releaseYear,
    ageRating,
    status,
    isExclusive,
    synopsis,
    coverUrl,
    mobileCoverUrl,
    bannerUrl,
    tagsInput,
    shopArticles
  });

  draftSnapshotRef.current = {
    format,
    title,
    author,
    artist,
    authorPhotoUrl,
    authorBio,
    authorQuote,
    showAuthorBio,
    showAuthorQuote,
    genre,
    country,
    releaseYear,
    ageRating,
    status,
    isExclusive,
    synopsis,
    coverUrl,
    mobileCoverUrl,
    bannerUrl,
    tagsInput,
    shopArticles
  };

  const shouldPersistDraft = React.useCallback(
    (snap: typeof draftSnapshotRef.current): boolean => {
      if (!series) {
        return hasMeaningfulNewWorkDraft(snap, DEFAULT_AUTHOR_QUOTE);
      }
      return (
        snap.title !== (series.title || '') ||
        snap.author !== (series.author || '') ||
        snap.artist !== (series.artist || '') ||
        snap.authorPhotoUrl !== (series.authorPhotoUrl || '') ||
        snap.authorBio !== (series.authorBio || '') ||
        snap.authorQuote !== (typeof series.authorQuote === 'string' ? series.authorQuote : '') ||
        snap.showAuthorBio !== (series.showAuthorBio !== false) ||
        snap.showAuthorQuote !== (series.showAuthorQuote !== false) ||
        snap.genre !== normalizeGenreValue(series.genre) ||
        snap.format !== getWorkFormat(series) ||
        snap.synopsis !== (series.synopsis || '') ||
        snap.coverUrl !== (series.coverUrl || DEFAULT_COVER_URL) ||
        (snap.mobileCoverUrl || '') !== (series.mobileCoverUrl || '') ||
        snap.bannerUrl !== (series.bannerUrl || DEFAULT_BANNER_URL) ||
        snap.tagsInput !== (series.tags?.join(', ') || 'Afro-Futurisme, Webtoon, Épique') ||
        JSON.stringify(snap.shopArticles) !== JSON.stringify(series.shopArticles || [])
      );
    },
    [series]
  );

  // Auto-save draft whenever any field changes
  useEffect(() => {
    if (skipHydrationRef.current || isSubmittingRef.current) return;
    const snap = draftSnapshotRef.current;
    if (!shouldPersistDraft(snap)) return;

    const timer = setTimeout(() => {
      if (isSubmittingRef.current) return;
      const saved = saveWorkDraft(series?.id || null, snap);
      if (saved) setLastDraftSavedAt(saved.updatedAt);
    }, 200);
    return () => clearTimeout(timer);
  }, [
    series,
    shouldPersistDraft,
    format,
    title,
    author,
    artist,
    authorPhotoUrl,
    authorBio,
    authorQuote,
    showAuthorBio,
    showAuthorQuote,
    genre,
    country,
    releaseYear,
    ageRating,
    status,
    isExclusive,
    synopsis,
    coverUrl,
    mobileCoverUrl,
    bannerUrl,
    tagsInput,
    shopArticles
  ]);

  // Flush draft synchronously on tab close / refresh / pagehide and warn if unsaved
  useEffect(() => {
    const flushDraftNow = () => {
      if (isSubmittingRef.current) return;
      const snap = draftSnapshotRef.current;
      if (shouldPersistDraft(snap)) {
        saveWorkDraft(series?.id || null, snap);
      }
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isSubmittingRef.current) return;
      const snap = draftSnapshotRef.current;
      if (shouldPersistDraft(snap)) {
        saveWorkDraft(series?.id || null, snap);
        e.preventDefault();
        e.returnValue = '';
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', flushDraftNow);
    return () => {
      flushDraftNow();
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', flushDraftNow);
    };
  }, [series, shouldPersistDraft]);

  const handleCloseKeepingDraft = () => {
    if (!isSubmittingRef.current && shouldPersistDraft(draftSnapshotRef.current)) {
      saveWorkDraft(series?.id || null, draftSnapshotRef.current);
    }
    onClose();
  };

  const handleDiscardDraftAndReset = () => {
    clearWorkDraft(series?.id || null);
    setRestoredDraftAt(null);
    setLastDraftSavedAt(null);
    setFormValidationError(null);
    if (series) {
      setTitle(series.title || '');
      setAuthor(series.author || '');
      setArtist(series.artist || '');
      setAuthorPhotoUrl(series.authorPhotoUrl || '');
      setAuthorBio(series.authorBio || '');
      setAuthorQuote(typeof series.authorQuote === 'string' ? series.authorQuote : '');
      setShowAuthorBio(series.showAuthorBio !== false);
      setShowAuthorQuote(series.showAuthorQuote !== false);
      setGenre(normalizeGenreValue(series.genre));
      setFormat(getWorkFormat(series));
      setCountry(series.country || "Côte d'Ivoire");
      setReleaseYear(series.releaseYear || new Date().getFullYear());
      setAgeRating(series.ageRating || 'Tous publics');
      setStatus(series.status || 'ongoing');
      setIsExclusive(series.isExclusive ?? true);
      setSynopsis(series.synopsis || '');
      setCoverUrl(series.coverUrl || DEFAULT_COVER_URL);
      setMobileCoverUrl(series.mobileCoverUrl || '');
      setBannerUrl(series.bannerUrl || DEFAULT_BANNER_URL);
      setTagsInput(series.tags?.join(', ') || 'Afro-Futurisme, Webtoon, Épique');
      setShopArticles(series.shopArticles || []);
    } else {
      setTitle('');
      setAuthor('');
      setArtist('');
      setAuthorPhotoUrl('');
      setAuthorBio('');
      setAuthorQuote('');
      setShowAuthorBio(true);
      setShowAuthorQuote(true);
      setGenre('Action & Shonen');
      setFormat('webtoon');
      setCountry("Côte d'Ivoire");
      setReleaseYear(new Date().getFullYear());
      setAgeRating('Tous publics');
      setStatus('ongoing');
      setIsExclusive(true);
      setSynopsis('');
      setCoverUrl(DEFAULT_COVER_URL);
      setMobileCoverUrl('');
      setBannerUrl(DEFAULT_BANNER_URL);
      setTagsInput('Afro-Futurisme, Webtoon, Épique');
      setShopArticles([]);
    }
  };

  const handleSelectFormat = (nextFormat: WorkFormatType) => {
    setFormat(nextFormat);
    if (!series) {
      const defaultTags = [
        'Afro-Futurisme, Webtoon, Épique',
        'Manga, Action, Chapitres',
        'Roman, Littérature, Chapitres'
      ];
      if (defaultTags.includes(tagsInput)) {
        if (nextFormat === 'roman') {
          setTagsInput('Roman, Littérature, Chapitres');
        } else if (nextFormat === 'manga') {
          setTagsInput('Manga, Action, Chapitres');
        } else {
          setTagsInput('Afro-Futurisme, Webtoon, Épique');
        }
      }
    }
  };

  // Shop Articles State (add-item inputs)
  const [isAddingShopItem, setIsAddingShopItem] = useState(false);
  const [newShopTitle, setNewShopTitle] = useState('');
  const [newShopImage, setNewShopImage] = useState('');
  const [newShopLink, setNewShopLink] = useState('');
  const [newShopPriceCfa, setNewShopPriceCfa] = useState<number>(10000);
  const [newShopPriceEur, setNewShopPriceEur] = useState<number>(15);
  const [newShopCategory, setNewShopCategory] = useState('Livre & Édition');
  const [newShopDescription, setNewShopDescription] = useState('');

  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [isUploadingMobileCover, setIsUploadingMobileCover] = useState(false);
  const [isUploadingBanner, setIsUploadingBanner] = useState(false);
  const [isUploadingAuthorPhoto, setIsUploadingAuthorPhoto] = useState(false);
  const [isUploadingShopImage, setIsUploadingShopImage] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [brokenPreviewUrls, setBrokenPreviewUrls] = useState<Record<string, boolean>>({});
  const [tempUploadPreviews, setTempUploadPreviews] = useState<{
    cover?: string;
    mobileCover?: string;
    banner?: string;
  }>({});

  const markPreviewBroken = (url: string) => {
    if (!url) return;
    setBrokenPreviewUrls(prev => (prev[url] ? prev : { ...prev, [url]: true }));
  };

  const clearPreviewBroken = (url: string) => {
    if (!url) return;
    setBrokenPreviewUrls(prev => {
      if (!prev[url]) return prev;
      const next = { ...prev };
      delete next[url];
      return next;
    });
  };

  const handleUploadAuthorPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingAuthorPhoto(true);
    try {
      setUploadStatus("Optimisation photo de profil de l'auteur...");
      const compressed = await compressImageToWebP(file, 400, 0.88);
      setAuthorPhotoUrl(compressed.dataUrl);
      const res = await uploadToLWS(
        compressed.file,
        `author_${Date.now()}.webp`,
        'authors',
        { workId: series?.id }
      );
      const finalUrl = res.url || compressed.dataUrl;
      clearPreviewBroken(finalUrl);
      setAuthorPhotoUrl(finalUrl);
      if (res.fileInfo) addLwsFile(res.fileInfo);
      setUploadStatus("Photo de profil de l'auteur mise à jour !");
      setTimeout(() => setUploadStatus(null), 3000);
    } catch (err) {
      console.error("Upload author photo error:", err);
      setUploadStatus("Erreur lors du transfert de la photo.");
    } finally {
      setIsUploadingAuthorPhoto(false);
      e.target.value = '';
    }
  };

  const handleUploadShopImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingShopImage(true);
    try {
      setUploadStatus("Optimisation de la photo du produit...");
      const compressed = await compressImageToWebP(file, 800, 0.88);
      setNewShopImage(compressed.dataUrl);
      const res = await uploadToLWS(
        compressed.file,
        `shop_${Date.now()}.webp`,
        'shop',
        { workId: series?.id }
      );
      const finalUrl = res.url || compressed.dataUrl;
      clearPreviewBroken(finalUrl);
      setNewShopImage(finalUrl);
      if (res.fileInfo) addLwsFile(res.fileInfo);
      setUploadStatus("Photo du produit prête !");
      setTimeout(() => setUploadStatus(null), 3000);
    } catch (err) {
      console.error("Upload shop image error:", err);
      setUploadStatus("Erreur lors du transfert de l'image.");
    } finally {
      setIsUploadingShopImage(false);
      e.target.value = '';
    }
  };

  const handleAddShopArticle = () => {
    if (!newShopTitle.trim() || !newShopImage.trim()) return;

    const newItem: SeriesShopItem = {
      id: `shop-${Date.now()}`,
      title: newShopTitle.trim(),
      category: newShopCategory.trim() || 'Article Officiel',
      image: newShopImage.trim(),
      linkUrl: newShopLink.trim() || undefined,
      priceCfa: Number(newShopPriceCfa) || 0,
      priceEur: Number(newShopPriceEur) || 0,
      description: newShopDescription.trim() || undefined
    };

    setShopArticles(prev => [...prev, newItem]);
    setNewShopTitle('');
    setNewShopImage('');
    setNewShopLink('');
    setNewShopDescription('');
    setIsAddingShopItem(false);
  };

  const handleRemoveShopArticle = (id: string) => {
    setShopArticles(prev => prev.filter(item => item.id !== id));
  };

  const handleUploadFile = async (
    e: React.ChangeEvent<HTMLInputElement>,
    type: 'cover' | 'mobileCover' | 'banner'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (type === 'cover') setIsUploadingCover(true);
    else if (type === 'mobileCover') setIsUploadingMobileCover(true);
    else setIsUploadingBanner(true);

    try {
      const label =
        type === 'cover'
          ? 'couverture'
          : type === 'mobileCover'
            ? 'cover mobile'
            : 'bannière';
      setUploadStatus(`Optimisation WebP ${label}...`);
      const width = type === 'banner' ? 1600 : 800;
      const compressed = await compressImageToWebP(file, width, 0.88);
      // Afficher immédiatement l'aperçu local pendant le transfert distant
      setTempUploadPreviews(prev => ({ ...prev, [type]: compressed.dataUrl }));

      setUploadStatus(`Transfert et vérification de la ${label}...`);
      const res = await uploadToLWS(
        compressed.file,
        `${type === 'mobileCover' ? 'mobile_cover' : type}_${Date.now()}.webp`,
        type === 'banner' ? 'banners' : 'covers',
        { workId: series?.id }
      );

      const finalUrl = res.url || compressed.dataUrl;
      if (finalUrl) {
        clearPreviewBroken(finalUrl);
        if (type === 'cover') setCoverUrl(finalUrl);
        else if (type === 'mobileCover') setMobileCoverUrl(finalUrl);
        else setBannerUrl(finalUrl);
        if (res.fileInfo) addLwsFile(res.fileInfo);
        setUploadStatus(
          res.isLocalFallback
            ? `Image optimisée et prête (aperçu local garanti) !`
            : `Image transférée et vérifiée avec succès !`
        );
        setTimeout(() => setUploadStatus(null), 3000);
      }
    } catch (err) {
      console.error(`Upload ${type} error:`, err);
      setUploadStatus(`Erreur lors du transfert du fichier.`);
    } finally {
      setTempUploadPreviews(prev => {
        const next = { ...prev };
        delete next[type];
        return next;
      });
      if (type === 'cover') setIsUploadingCover(false);
      else if (type === 'mobileCover') setIsUploadingMobileCover(false);
      else setIsUploadingBanner(false);
      e.target.value = '';
    }
  };

  const buildSavePayload = (asPublished: boolean): Partial<Series> => {
    const tags = tagsInput
      .split(',')
      .map(t => t.trim())
      .filter(Boolean);

    const formatLabel = format === 'roman' ? 'Roman' : format === 'manga' ? 'Manga' : 'Webtoon';
    const safeTitle = title.trim() || `Brouillon ${formatLabel}`;
    const safeAuthor = author.trim() || 'Auteur OZI';
    const safeSynopsis = synopsis.trim() || 'Œuvre en cours de préparation (brouillon).';
    const starterNovelText = `${safeSynopsis}\n\n---\n\nRédigez ou importez le texte complet de ce premier chapitre depuis l'éditeur de chapitres du Studio OZI.`;

    return {
      title: safeTitle,
      author: safeAuthor,
      artist: artist.trim() || safeAuthor,
      authorPhotoUrl: authorPhotoUrl.trim(),
      authorBio: authorBio.trim(),
      authorQuote: authorQuote.trim(),
      showAuthorBio,
      showAuthorQuote,
      shopArticles,
      genre,
      format,
      published: asPublished,
      publishedAt: asPublished ? (series?.publishedAt || new Date().toISOString()) : null,
      country,
      releaseYear: Number(releaseYear),
      ageRating,
      status,
      isExclusive,
      synopsis: safeSynopsis,
      coverUrl: coverUrl.trim() || DEFAULT_COVER_URL,
      mobileCoverUrl: mobileCoverUrl.trim(),
      bannerUrl: bannerUrl.trim() || DEFAULT_BANNER_URL,
      tags: tags.length > 0 ? tags : [formatLabel, 'OZI'],
      rating: series?.rating ?? 0,
      reviewsCount: series?.reviewsCount ?? 0,
      totalReads: series?.totalReads ?? 0,
      totalLikes: series?.totalLikes ?? 0,
      chaptersCount: series?.chaptersCount || (series?.chapters?.length || 1),
      chapters: series?.chapters || [
        format === 'roman'
          ? {
              id: `ch-1-${Date.now()}`,
              seriesId: series?.id || 'new-series',
              chapterNumber: 1,
              title: 'Chapitre 1 : Ouverture',
              pages: [],
              novelContent: starterNovelText,
              wordCount: countNovelWords(starterNovelText),
              isFree: true,
              coinsRequired: 0,
              readTimeMinutes: 2,
              releaseDate: new Date().toISOString().split('T')[0],
              likesCount: 0,
              summary: 'Le commencement de l\'histoire.'
            }
          : {
              id: `ch-1-${Date.now()}`,
              seriesId: series?.id || 'new-series',
              chapterNumber: 1,
              title: 'Prologue : L\'Appel des Racines',
              pages: [
                'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=900&q=80',
                'https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=900&q=80'
              ],
              isFree: true,
              coinsRequired: 0,
              readTimeMinutes: 4,
              releaseDate: new Date().toISOString().split('T')[0],
              likesCount: 0,
              summary: 'Le commencement de la légende.'
            }
      ]
    };
  };

  const persistCurrentAuthorProfile = () => {
    if (!author.trim()) return;
    saveAuthorProfileToDirectory({
      name: author.trim(),
      artist: artist.trim() || author.trim(),
      photoUrl: authorPhotoUrl.trim(),
      bio: authorBio.trim(),
      quote: authorQuote.trim()
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormValidationError(null);
    if (!title.trim() || !author.trim() || !synopsis.trim()) {
      setFormValidationError('Veuillez renseigner le titre, l\'auteur et le synopsis pour publier sur le site (ou enregistrez en brouillon).');
      return;
    }

    isSubmittingRef.current = true;
    persistCurrentAuthorProfile();
    clearWorkDraft(series?.id || null);
    onSave(buildSavePayload(true));
  };

  const handleSaveCatalogueDraft = () => {
    setFormValidationError(null);
    isSubmittingRef.current = true;
    persistCurrentAuthorProfile();
    clearWorkDraft(series?.id || null);
    onSave(buildSavePayload(false));
  };

  const showAuthor = activeTab === 'all' || activeTab === 'author';
  const showShop = activeTab === 'all' || activeTab === 'shop';
  const showMedia = activeTab === 'all' || activeTab === 'media';
  const showInfo = activeTab === 'all' || activeTab === 'info';

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/85 backdrop-blur-md animate-in fade-in"
      onClick={handleCloseKeepingDraft}
    >
      <div 
        className="relative w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-3xl bg-zinc-900 border border-zinc-700 shadow-2xl text-zinc-100 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Header */}
        <div className="sticky top-0 z-20 bg-zinc-900/95 backdrop-blur-md px-6 py-4 border-b border-zinc-800 flex items-center justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                Studio OZI Éditions
              </span>
              <span className="px-2 py-0.5 rounded-full bg-orange-500/10 border border-orange-500/30 text-orange-400 text-[10px] font-bold">
                {series ? 'Édition Œuvre' : 'Nouvelle Publication'}
              </span>
              {lastDraftSavedAt && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[10px] font-semibold">
                  <Clock className="w-3 h-3" />
                  <span>Brouillon auto • {formatDraftTime(lastDraftSavedAt)}</span>
                </span>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-white mt-0.5">
              {series ? `Modifier : ${series.title}` : 'Publier une Nouvelle Œuvre'}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleCloseKeepingDraft}
            title="Fermer (votre brouillon reste sauvegardé)"
            className="p-2 rounded-full bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Section Navigation Tabs */}
        <div className="sticky top-[73px] z-10 bg-zinc-950 px-6 py-2.5 border-b border-zinc-800 flex items-center gap-2 overflow-x-auto scrollbar-none text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('all')}
            className={`px-3.5 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'all' 
                ? 'bg-amber-500 text-zinc-950 shadow-md font-black' 
                : 'bg-zinc-900 text-zinc-400 hover:text-white hover:bg-zinc-800'
            }`}
          >
            📌 Vue Complète
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('info')}
            className={`px-3.5 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'info' 
                ? 'bg-amber-500 text-zinc-950 shadow-md font-black' 
                : 'bg-zinc-900 text-zinc-400 hover:text-white hover:bg-zinc-800'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>1. Métadonnées Générales</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('author')}
            className={`px-3.5 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'author' 
                ? 'bg-amber-500 text-zinc-950 shadow-md font-black' 
                : 'bg-zinc-900 text-zinc-400 hover:text-white hover:bg-zinc-800'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>2. Informations sur l'Auteur</span>
            {authorPhotoUrl && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('media')}
            className={`px-3.5 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'media' 
                ? 'bg-amber-500 text-zinc-950 shadow-md font-black' 
                : 'bg-zinc-900 text-zinc-400 hover:text-white hover:bg-zinc-800'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>3. Synopsis & Visuels</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('shop')}
            className={`px-3.5 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'shop' 
                ? 'bg-amber-500 text-zinc-950 shadow-md font-black' 
                : 'bg-zinc-900 text-zinc-400 hover:text-white hover:bg-zinc-800'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>4. Articles Boutique</span>
            <span className="px-1.5 py-0.2 rounded-full bg-orange-500/20 text-orange-400 text-[10px] font-bold">
              {shopArticles.length}
            </span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {restoredDraftAt && (
            <div className="p-3.5 rounded-2xl bg-amber-500/15 text-amber-200 text-xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  Brouillon restauré automatiquement (sauvegardé à <strong>{formatDraftTime(restoredDraftAt)}</strong>).
                </span>
              </div>
              <button
                type="button"
                onClick={handleDiscardDraftAndReset}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-200 text-[11px] font-bold cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                <span>Repartir à zéro</span>
              </button>
            </div>
          )}

          {formValidationError && (
            <div className="p-3.5 rounded-2xl bg-rose-950/70 text-rose-200 text-xs font-semibold">
              {formValidationError}
            </div>
          )}

          {/* 1. INFORMATIONS GÉNÉRALES & MÉTADONNÉES DE L'ŒUVRE */}
          {showInfo && (
            <div className="p-5 rounded-3xl bg-zinc-950/70 border border-zinc-800 space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-zinc-800 text-xs font-bold uppercase tracking-wider text-amber-400">
                <FileText className="w-4 h-4 text-amber-400" />
                <span>1. Métadonnées & Format de l'Œuvre</span>
              </div>

              {/* Format de l'œuvre : Webtoon vs Manga vs Roman */}
              <div>
                <label className="text-xs font-semibold text-zinc-300 block mb-2">
                  Format de publication *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => handleSelectFormat('webtoon')}
                    className={`p-3.5 rounded-2xl text-left transition-all cursor-pointer flex items-start gap-3 ${
                      format === 'webtoon'
                        ? 'bg-[#ff8679] text-white shadow-lg shadow-[#ff8679]/20'
                        : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-200'
                    }`}
                  >
                    <div className={`p-2 rounded-xl shrink-0 ${format === 'webtoon' ? 'bg-white/20 text-white' : 'bg-zinc-800 text-[#ff8679]'}`}>
                      <Layers className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-black uppercase tracking-wide">Webtoon</div>
                      <p className={`text-[11px] mt-0.5 leading-snug ${format === 'webtoon' ? 'text-white/90 font-medium' : 'text-zinc-400'}`}>
                        Planches illustrées à défilement vertical continu.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectFormat('manga')}
                    className={`p-3.5 rounded-2xl text-left transition-all cursor-pointer flex items-start gap-3 ${
                      format === 'manga'
                        ? 'bg-[#ff8679] text-white shadow-lg shadow-[#ff8679]/20'
                        : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-200'
                    }`}
                  >
                    <div className={`p-2 rounded-xl shrink-0 ${format === 'manga' ? 'bg-white/20 text-white' : 'bg-zinc-800 text-[#ff8679]'}`}>
                      <FileText className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-black uppercase tracking-wide">Manga</div>
                      <p className={`text-[11px] mt-0.5 leading-snug ${format === 'manga' ? 'text-white/90 font-medium' : 'text-zinc-400'}`}>
                        Lecture page par page avec navigation gauche / droite.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectFormat('roman')}
                    className={`p-3.5 rounded-2xl text-left transition-all cursor-pointer flex items-start gap-3 ${
                      format === 'roman'
                        ? 'bg-[#ff8679] text-white shadow-lg shadow-[#ff8679]/20'
                        : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-200'
                    }`}
                  >
                    <div className={`p-2 rounded-xl shrink-0 ${format === 'roman' ? 'bg-white/20 text-white' : 'bg-zinc-800 text-[#ff8679]'}`}>
                      <BookOpen className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-black uppercase tracking-wide">Roman</div>
                      <p className={`text-[11px] mt-0.5 leading-snug ${format === 'roman' ? 'text-white/90 font-medium' : 'text-zinc-400'}`}>
                        Chapitres rédigés en texte avec mode lecture littéraire.
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-zinc-300 block mb-1">Titre de l'Œuvre *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    format === 'roman'
                      ? "Ex: Les Chroniques de Sable et d'Or"
                      : format === 'manga'
                      ? 'Ex: Lame du Sahel'
                      : 'Ex: La Légende de Kemet'
                  }
                  className="w-full px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-sm text-zinc-100 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-semibold text-zinc-300 block mb-1">Genre Principal *</label>
                  <select
                    value={genre}
                    onChange={(e) => setGenre(e.target.value as SeriesGenre)}
                    className="w-full px-3 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
                  >
                    {ALL_GENRES.map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-zinc-300 block mb-1">Pays d'Origine</label>
                  <input
                    type="text"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    placeholder="Ex: Côte d'Ivoire, Sénégal..."
                    className="w-full px-3 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-zinc-300 block mb-1">Année de Sortie</label>
                  <input
                    type="number"
                    value={releaseYear}
                    onChange={(e) => setReleaseYear(Number(e.target.value))}
                    className="w-full px-3 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-zinc-100 focus:outline-none focus:border-amber-500 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-zinc-300 block mb-1">Statut</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as any)}
                    className="w-full px-3 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
                  >
                    <option value="ongoing">En cours de parution</option>
                    <option value="completed">Série Terminée</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-zinc-300 block mb-1">Classification d'âge</label>
                  <select
                    value={ageRating}
                    onChange={(e) => setAgeRating(e.target.value as any)}
                    className="w-full px-3 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
                  >
                    <option value="Tous publics">Tous publics</option>
                    <option value="12+">12+ (Ados)</option>
                    <option value="16+">16+ (Jeunes Adultes)</option>
                    <option value="18+">18+ (Public Averti)</option>
                  </select>
                </div>
              </div>

              {/* Exclusivity switch */}
              <div className="p-3.5 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-white block">Exclusivité OZI Original</span>
                  <span className="text-[11px] text-zinc-400">
                    Affiche le badge d'exclusivité violet et met en avant la série sur l'application.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsExclusive(!isExclusive)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    isExclusive ? 'bg-purple-600 text-white' : 'bg-zinc-800 text-zinc-400'
                  }`}
                >
                  {isExclusive ? 'Oui (Exclusivité)' : 'Non (Standard)'}
                </button>
              </div>

              {/* Phrase de signature de l'auteur dans les métadonnées (optionnelle & désactivable) */}
              <div className={`p-4 rounded-2xl border-2 space-y-2.5 shadow-md transition-all ${
                showAuthorQuote
                  ? 'bg-gradient-to-r from-amber-950/40 via-zinc-900 to-zinc-900 border-amber-500/50'
                  : 'bg-zinc-950/70 border-zinc-800 opacity-75'
              }`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label className="text-xs font-bold text-amber-300 flex items-center gap-2">
                    <Quote className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>Phrase de signature / Mot de remerciement de l'auteur (en italique)</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAuthorQuote(prev => !prev)}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition-colors cursor-pointer ${
                        showAuthorQuote
                          ? 'bg-[#ff8679] text-white'
                          : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                      }`}
                    >
                      {showAuthorQuote ? 'Activé' : 'Désactivé'}
                    </button>
                    {showAuthorQuote && (
                      <button
                        type="button"
                        onClick={() => setAuthorQuote(DEFAULT_AUTHOR_QUOTE)}
                        className="text-[10px] text-amber-400/80 hover:text-amber-300 underline cursor-pointer"
                      >
                        Phrase par défaut
                      </button>
                    )}
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300 font-bold">
                      Optionnel
                    </span>
                  </div>
                </div>
                {showAuthorQuote ? (
                  <>
                    <textarea
                      rows={2}
                      value={authorQuote}
                      onChange={(e) => setAuthorQuote(e.target.value)}
                      placeholder="Facultatif — laissez vide ou désactivez pour masquer sur la page publique."
                      className="w-full px-4 py-2.5 rounded-xl bg-zinc-950 border border-amber-500/40 text-xs text-amber-100 italic focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400 leading-relaxed font-sans placeholder-zinc-500"
                    />
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] text-zinc-400">
                      <span>S'affiche en italique sous la biographie uniquement si rempli et activé.</span>
                      <span className="text-[10px] text-amber-400/80 font-mono">{authorQuote.length} caractères</span>
                    </div>
                  </>
                ) : (
                  <p className="text-[11px] text-zinc-400">
                    Désactivé — cette phrase ne sera pas affichée sur la page publique de l'œuvre.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* 2. SECTION AUTEUR & BIOGRAPHIE (DEMANDÉE PAR L'UTILISATEUR) */}
          {showAuthor && (
            <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-b from-amber-950/20 to-zinc-950 border-2 border-amber-500/40 shadow-xl space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-amber-500/20">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400">
                    <User className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-black uppercase text-amber-400 tracking-wide">
                      2. Informations sur l'Auteur
                    </h3>
                    <p className="text-[11px] text-zinc-400">
                      Ces informations s'affichent directement sur la page de l'œuvre dans la section « L'AUTEUR ».
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[10px] font-bold">
                  2. Informations sur l'Auteur
                </span>
              </div>

              {/* Sélection rapide depuis la liste des auteurs enregistrés */}
              <div className="p-4 rounded-2xl bg-zinc-900/90 border border-amber-500/30 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label className="text-xs font-bold text-amber-300 block">
                      Liste des auteurs enregistrés
                    </label>
                    <p className="text-[11px] text-zinc-400">
                      {savedAuthors.length > 0
                        ? 'Sélectionnez un auteur existant pour remplir automatiquement son nom, sa photo de profil et ses descriptions.'
                        : 'Enregistrez une première œuvre pour ajouter automatiquement cet auteur dans la liste.'}
                    </p>
                  </div>
                  {savedAuthors.length > 0 && (
                    <span className="text-[10px] px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 font-bold self-start sm:self-auto shrink-0">
                      {savedAuthors.length} auteur{savedAuthors.length > 1 ? 's' : ''}
                    </span>
                  )}
                </div>

                {savedAuthors.length > 0 && (
                  <>
                    <select
                      value={matchedSavedAuthorKey}
                      onChange={(e) => handleSelectSavedAuthor(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-700 text-xs font-semibold text-zinc-100 focus:outline-none focus:border-amber-400 cursor-pointer"
                    >
                      <option value="">-- Nouvel auteur (ou sélectionner un auteur existant) --</option>
                      {savedAuthors.map((entry) => (
                        <option key={entry.key} value={entry.key}>
                          {entry.name}
                          {entry.worksCount > 0 ? ` (${entry.worksCount} œuvre${entry.worksCount > 1 ? 's' : ''})` : ''}
                        </option>
                      ))}
                    </select>

                    <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                      {savedAuthors.map((entry) => {
                        const isSelected = matchedSavedAuthorKey === entry.key;
                        return (
                          <button
                            key={entry.key}
                            type="button"
                            onClick={() => handleSelectSavedAuthor(entry.key)}
                            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                              isSelected
                                ? 'bg-amber-500 text-zinc-950 shadow-md'
                                : 'bg-zinc-950 hover:bg-zinc-800 text-zinc-200 border border-zinc-800'
                            }`}
                          >
                            {entry.photoUrl ? (
                              <img
                                src={entry.photoUrl}
                                alt={entry.name}
                                className="w-5 h-5 rounded-full object-cover shrink-0"
                                referrerPolicy="no-referrer"
                              />
                            ) : (
                              <span
                                className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 ${
                                  isSelected ? 'bg-zinc-950/20 text-zinc-950' : 'bg-zinc-800 text-amber-400'
                                }`}
                              >
                                {entry.name.charAt(0).toUpperCase()}
                              </span>
                            )}
                            <span>{entry.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}

                {appliedAuthorNotice && (
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{appliedAuthorNotice}</span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-zinc-200 block mb-1">
                    Auteur / Scénariste *
                  </label>
                  <input
                    type="text"
                    required
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    placeholder="Ex: Kofi Mensah"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-sm text-zinc-100 focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-zinc-200 block mb-1">
                    Dessinateur / Artiste
                  </label>
                  <input
                    type="text"
                    value={artist}
                    onChange={(e) => setArtist(e.target.value)}
                    placeholder="Ex: Kwame Diawara"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-sm text-zinc-100 focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              {/* Photo de profil de l'auteur */}
              <div className="p-4 rounded-2xl bg-zinc-900/80 border border-zinc-800 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label className="text-xs font-bold text-white block">
                      Photo de profil de l'auteur (Avatar)
                    </label>
                    <p className="text-[11px] text-zinc-400">
                      Téléversez un portrait ou collez une URL. Il sera affiché en médaillon rond officiel.
                    </p>
                  </div>

                  <label className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer transition-all shadow-md shrink-0">
                    {isUploadingAuthorPhoto ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    <span>{isUploadingAuthorPhoto ? 'Téléversement...' : 'Téléverser photo (WebP)'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={isUploadingAuthorPhoto}
                      onChange={handleUploadAuthorPhoto}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="flex items-center gap-4">
                  <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-full overflow-hidden border-2 border-amber-400 shadow-xl bg-zinc-950 shrink-0 flex items-center justify-center">
                    {authorPhotoUrl ? (
                      <img 
                        src={normalizeImageUrl(authorPhotoUrl)} 
                        alt="Aperçu photo auteur" 
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80';
                        }}
                      />
                    ) : (
                      <User className="w-8 h-8 text-zinc-600" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <input
                      type="url"
                      value={authorPhotoUrl}
                      onChange={(e) => setAuthorPhotoUrl(e.target.value)}
                      placeholder="https://... ou cliquez sur Téléverser ci-dessus"
                      className="w-full px-3.5 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-xs text-zinc-100 focus:outline-none focus:border-amber-400"
                    />
                    <span className="text-[10px] text-zinc-500 mt-1 block">
                      Format recommandé : image carrée ou portrait (PNG, JPG ou WebP).
                    </span>
                  </div>
                </div>
              </div>

              {/* Texte de Biographie de l'auteur (optionnel & désactivable) */}
              <div className={`p-4 rounded-2xl border space-y-2.5 transition-all ${
                showAuthorBio
                  ? 'bg-zinc-900/50 border-zinc-700'
                  : 'bg-zinc-950/70 border-zinc-800 opacity-75'
              }`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label className="text-xs font-bold text-zinc-200">
                    Texte de biographie de l'auteur
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAuthorBio(prev => !prev)}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition-colors cursor-pointer ${
                        showAuthorBio
                          ? 'bg-[#ff8679] text-white'
                          : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                      }`}
                    >
                      {showAuthorBio ? 'Activé' : 'Désactivé'}
                    </button>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300 font-bold">
                      Optionnel
                    </span>
                    {showAuthorBio && (
                      <span className="text-[11px] text-zinc-500 font-mono">
                        {authorBio.length} caractères
                      </span>
                    )}
                  </div>
                </div>
                {showAuthorBio ? (
                  <>
                    <textarea
                      rows={4}
                      value={authorBio}
                      onChange={(e) => setAuthorBio(e.target.value)}
                      placeholder="Facultatif — racontez le parcours de l'auteur ou laissez vide pour ne rien afficher."
                      className="w-full px-4 py-3 rounded-2xl bg-zinc-900 border border-zinc-700 text-xs text-zinc-100 focus:outline-none focus:border-amber-400 leading-relaxed font-sans placeholder-zinc-500"
                    />
                    <span className="text-[10px] text-zinc-500 block">
                      Ce texte s'affiche sous le portrait de l'auteur uniquement s'il est rempli et activé.
                    </span>
                  </>
                ) : (
                  <p className="text-[11px] text-zinc-400">
                    Désactivé — la biographie ne sera pas affichée sur la page publique de l'œuvre.
                  </p>
                )}
              </div>

              {/* Phrase de signature / Mot de remerciement de l'auteur (en italique) - optionnelle & désactivable */}
              <div className={`p-4 rounded-2xl border-2 space-y-2.5 shadow-md transition-all ${
                showAuthorQuote
                  ? 'bg-gradient-to-r from-amber-950/40 via-zinc-900 to-zinc-900 border-amber-500/50'
                  : 'bg-zinc-950/70 border-zinc-800 opacity-75'
              }`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label className="text-xs font-bold text-amber-300 flex items-center gap-2">
                    <Quote className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>Phrase de signature / Mot de remerciement de l'auteur (en italique)</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAuthorQuote(prev => !prev)}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition-colors cursor-pointer ${
                        showAuthorQuote
                          ? 'bg-[#ff8679] text-white'
                          : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                      }`}
                    >
                      {showAuthorQuote ? 'Activé' : 'Désactivé'}
                    </button>
                    {showAuthorQuote && (
                      <button
                        type="button"
                        onClick={() => setAuthorQuote(DEFAULT_AUTHOR_QUOTE)}
                        className="text-[10px] text-amber-400/80 hover:text-amber-300 underline cursor-pointer"
                      >
                        Phrase par défaut
                      </button>
                    )}
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300 font-bold">
                      Optionnel
                    </span>
                  </div>
                </div>

                {showAuthorQuote ? (
                  <>
                    <textarea
                      rows={2}
                      value={authorQuote}
                      onChange={(e) => setAuthorQuote(e.target.value)}
                      placeholder="Facultatif — laissez vide ou désactivez pour masquer sur la page publique."
                      className="w-full px-4 py-2.5 rounded-xl bg-zinc-950 border border-amber-500/40 text-xs text-amber-100 italic focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400 leading-relaxed font-sans placeholder-zinc-500"
                    />
                    <div className="flex items-center justify-between text-[11px] text-zinc-400">
                      <span>S'affiche en italique sous la biographie uniquement si rempli et activé.</span>
                      <span className="text-[10px] text-amber-400/80 font-mono">{authorQuote.length} car.</span>
                    </div>
                  </>
                ) : (
                  <p className="text-[11px] text-zinc-400">
                    Désactivé — cette phrase ne sera pas affichée sur la page publique de l'œuvre.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* 3. SECTION HISTOIRE & VISUELS */}
          {showMedia && (
            <div className="p-5 rounded-3xl bg-zinc-950/70 border border-zinc-800 space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-zinc-800 text-xs font-bold uppercase tracking-wider text-amber-400">
                <ImageIcon className="w-4 h-4 text-amber-400" />
                <span>3. Histoire & Visuels de l'Œuvre</span>
              </div>

              <div>
                <label className="text-xs font-semibold text-zinc-300 block mb-1">
                  Synopsis & Histoire Complète *
                </label>
                <textarea
                  rows={4}
                  required
                  value={synopsis}
                  onChange={(e) => setSynopsis(e.target.value)}
                  placeholder="Racontez le synopsis captivant de la série..."
                  className="w-full px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-sm text-zinc-100 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Couverture */}
                <div className="p-3.5 rounded-2xl bg-zinc-900 border border-zinc-800 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-zinc-200">Couverture (Portrait) *</label>
                    <label className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 text-[11px] font-bold cursor-pointer transition-all shrink-0">
                      {isUploadingCover ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                      <span>{isUploadingCover ? 'Upload...' : 'Fichier vers LWS'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={isUploadingCover}
                        onChange={(e) => handleUploadFile(e, 'cover')}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <input
                    type="text"
                    required
                    value={coverUrl}
                    onChange={(e) => setCoverUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
                  />
                  {(tempUploadPreviews.cover || coverUrl) && (() => {
                    const displaySrc = tempUploadPreviews.cover || normalizeImageUrl(coverUrl);
                    const isBroken = !tempUploadPreviews.cover && (!displaySrc || Boolean(brokenPreviewUrls[displaySrc]));
                    return (
                      <div className="flex items-center gap-3 pt-1">
                        {isBroken ? (
                          <div className="w-12 h-16 rounded-lg border border-rose-500/40 bg-rose-950/30 flex items-center justify-center shrink-0 text-rose-400">
                            <ImageIcon className="w-5 h-5" />
                          </div>
                        ) : (
                          <img
                            src={displaySrc}
                            alt="Aperçu couverture"
                            className="w-12 h-16 object-cover rounded-lg border border-zinc-700 shrink-0 bg-zinc-950"
                            referrerPolicy="no-referrer"
                            onLoad={() => clearPreviewBroken(displaySrc)}
                            onError={() => markPreviewBroken(displaySrc)}
                          />
                        )}
                        <span className={`text-[11px] font-semibold truncate ${isBroken ? 'text-rose-400' : 'text-emerald-400'}`}>
                          {isUploadingCover
                            ? 'Transfert en cours...'
                            : isBroken
                            ? 'Aperçu indisponible — réimportez le fichier'
                            : 'Aperçu couverture validé'}
                        </span>
                      </div>
                    );
                  })()}
                </div>

                {/* Image Cover Mobile (Portrait page œuvre mobile) */}
                <div className="p-3.5 rounded-2xl bg-zinc-900 border border-orange-500/30 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-orange-300">Image Cover Mobile (Portrait)</label>
                    <label className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-orange-500/20 hover:bg-orange-500/30 text-orange-300 border border-orange-500/30 text-[11px] font-bold cursor-pointer transition-all shrink-0">
                      {isUploadingMobileCover ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                      <span>{isUploadingMobileCover ? 'Upload...' : 'Fichier vers LWS'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={isUploadingMobileCover}
                        onChange={(e) => handleUploadFile(e, 'mobileCover')}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <input
                    type="text"
                    value={mobileCoverUrl}
                    onChange={(e) => setMobileCoverUrl(e.target.value)}
                    placeholder="https://... (optionnel, sinon Couverture)"
                    className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-xs text-zinc-100 focus:outline-none focus:border-orange-500"
                  />
                  <p className="text-[10px] text-zinc-400 leading-snug">
                    Affichée en portrait au-dessus du titre sur la page mobile ({format === 'roman' ? 'Roman' : 'Œuvre'}).
                  </p>
                  {(tempUploadPreviews.mobileCover || mobileCoverUrl) && (() => {
                    const displaySrc = tempUploadPreviews.mobileCover || normalizeImageUrl(mobileCoverUrl);
                    const isBroken = !tempUploadPreviews.mobileCover && (!displaySrc || Boolean(brokenPreviewUrls[displaySrc]));
                    return (
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-3 min-w-0">
                          {isBroken ? (
                            <div className="w-12 h-16 border border-rose-500/40 bg-rose-950/30 flex items-center justify-center shrink-0 text-rose-400">
                              <ImageIcon className="w-5 h-5" />
                            </div>
                          ) : (
                            <img
                              src={displaySrc}
                              alt="Aperçu cover mobile"
                              className="w-12 h-16 object-cover rounded-none border border-zinc-700 shrink-0 bg-zinc-950"
                              referrerPolicy="no-referrer"
                              onLoad={() => clearPreviewBroken(displaySrc)}
                              onError={() => markPreviewBroken(displaySrc)}
                            />
                          )}
                          <span className={`text-[11px] font-semibold truncate ${isBroken ? 'text-rose-400' : 'text-emerald-400'}`}>
                            {isUploadingMobileCover
                              ? 'Transfert en cours...'
                              : isBroken
                              ? 'Aperçu indisponible — réimportez'
                              : 'Cover mobile prêt'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setMobileCoverUrl('')}
                          className="text-[11px] text-zinc-400 hover:text-red-400 cursor-pointer shrink-0"
                          title="Retirer le cover mobile"
                        >
                          Retirer
                        </button>
                      </div>
                    );
                  })()}
                </div>

                {/* Bannière */}
                <div className="p-3.5 rounded-2xl bg-zinc-900 border border-zinc-800 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-zinc-200">Bannière (Paysage) *</label>
                    <label className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 text-[11px] font-bold cursor-pointer transition-all shrink-0">
                      {isUploadingBanner ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                      <span>{isUploadingBanner ? 'Upload...' : 'Fichier vers LWS'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={isUploadingBanner}
                        onChange={(e) => handleUploadFile(e, 'banner')}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <input
                    type="text"
                    required
                    value={bannerUrl}
                    onChange={(e) => setBannerUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
                  />
                  {(tempUploadPreviews.banner || bannerUrl) && (() => {
                    const displaySrc = tempUploadPreviews.banner || normalizeImageUrl(bannerUrl);
                    const isBroken = !tempUploadPreviews.banner && (!displaySrc || Boolean(brokenPreviewUrls[displaySrc]));
                    return (
                      <div className="flex items-center gap-3 pt-1">
                        {isBroken ? (
                          <div className="w-24 h-12 rounded-lg border border-rose-500/40 bg-rose-950/30 flex items-center justify-center shrink-0 text-rose-400">
                            <ImageIcon className="w-5 h-5" />
                          </div>
                        ) : (
                          <img
                            src={displaySrc}
                            alt="Aperçu bannière"
                            className="w-24 h-12 object-cover rounded-lg border border-zinc-700 shrink-0 bg-zinc-950"
                            referrerPolicy="no-referrer"
                            onLoad={() => clearPreviewBroken(displaySrc)}
                            onError={() => markPreviewBroken(displaySrc)}
                          />
                        )}
                        <span className={`text-[11px] font-semibold truncate ${isBroken ? 'text-rose-400' : 'text-emerald-400'}`}>
                          {isUploadingBanner
                            ? 'Transfert en cours...'
                            : isBroken
                            ? 'Aperçu indisponible — réimportez'
                            : 'Aperçu bannière validé'}
                        </span>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          )}

          {/* 4. SECTION ARTICLES DE LA BOUTIQUE & LIENS (DEMANDÉE PAR L'UTILISATEUR) */}
          {showShop && (
            <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-b from-orange-950/20 to-zinc-950 border-2 border-orange-500/40 shadow-xl space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-orange-500/20">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-orange-500/20 text-orange-400">
                    <ShoppingBag className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm sm:text-base font-black uppercase text-orange-400 tracking-wide">
                        Articles & Produits de la Boutique
                      </h3>
                      <span className="px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-300 text-[10px] font-bold">
                        {shopArticles.length} produit{shopArticles.length > 1 ? 's' : ''}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400">
                      Ajoutez les produits dérivés (Artbooks, Tomes reliés, Goodies, T-shirts) avec leur photo et leur lien d'achat direct.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsAddingShopItem(!isAddingShopItem)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 font-black text-xs shadow-lg shadow-orange-950/40 transition-all cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>{isAddingShopItem ? 'Fermer le formulaire' : 'Ajouter un article boutique'}</span>
                </button>
              </div>

              {/* Formulaire d'ajout d'un produit boutique */}
              {isAddingShopItem && (
                <div className="p-5 rounded-2xl bg-zinc-950 border border-orange-500/50 space-y-4 animate-in fade-in">
                  <div className="flex items-center justify-between pb-2 border-b border-zinc-800">
                    <span className="text-xs font-bold text-white flex items-center gap-2">
                      <Plus className="w-4 h-4 text-orange-400" />
                      <span>Nouveau Produit Dérivé pour cette Œuvre</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsAddingShopItem(false)}
                      className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-zinc-300 block mb-1">
                        1. Nom / Titre du produit *
                      </label>
                      <input
                        type="text"
                        value={newShopTitle}
                        onChange={(e) => setNewShopTitle(e.target.value)}
                        placeholder="Ex: Artbook Collector Tome 1, T-Shirt Officiel..."
                        className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-zinc-100 focus:outline-none focus:border-orange-500"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-zinc-300 block mb-1">
                        Catégorie
                      </label>
                      <input
                        type="text"
                        value={newShopCategory}
                        onChange={(e) => setNewShopCategory(e.target.value)}
                        placeholder="Ex: Livre & Édition, Vêtements, Goodies..."
                        className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-zinc-100 focus:outline-none focus:border-orange-500"
                      />
                    </div>
                  </div>

                  {/* Photo du produit */}
                  <div className="p-3 rounded-xl bg-zinc-900/90 border border-zinc-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-zinc-300">
                        2. Photo du produit *
                      </label>
                      <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-500/20 hover:bg-orange-500/30 text-orange-300 border border-orange-500/30 text-[11px] font-bold cursor-pointer transition-all">
                        {isUploadingShopImage ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                        <span>{isUploadingShopImage ? 'Upload...' : 'Téléverser photo (WebP)'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={isUploadingShopImage}
                          onChange={handleUploadShopImage}
                          className="hidden"
                        />
                      </label>
                    </div>

                    <div className="flex items-center gap-3">
                      {newShopImage ? (() => {
                        const displaySrc = normalizeImageUrl(newShopImage);
                        const isBroken = !displaySrc || Boolean(brokenPreviewUrls[displaySrc]);
                        return (
                          <div className="w-14 h-14 rounded-lg overflow-hidden border border-zinc-700 bg-zinc-950 shrink-0 flex items-center justify-center">
                            {isBroken ? (
                              <ImageIcon className="w-6 h-6 text-rose-400" />
                            ) : (
                              <img
                                src={displaySrc}
                                alt="Aperçu"
                                className="w-full h-full object-cover"
                                referrerPolicy="no-referrer"
                                onLoad={() => clearPreviewBroken(displaySrc)}
                                onError={() => markPreviewBroken(displaySrc)}
                              />
                            )}
                          </div>
                        );
                      })() : (
                        <div className="w-14 h-14 rounded-lg border border-dashed border-zinc-700 bg-zinc-950 shrink-0 flex items-center justify-center text-zinc-600">
                          <ImageIcon className="w-6 h-6" />
                        </div>
                      )}
                      <input
                        type="url"
                        value={newShopImage}
                        onChange={(e) => setNewShopImage(e.target.value)}
                        placeholder="https://... ou cliquez sur Téléverser ci-contre"
                        className="flex-1 px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-xs text-zinc-100 focus:outline-none focus:border-orange-500"
                      />
                    </div>
                  </div>

                  {/* Lien vers la boutique */}
                  <div>
                    <label className="text-xs font-semibold text-zinc-300 block mb-1">
                      3. Lien vers la boutique / page d'achat
                    </label>
                    <div className="relative">
                      <ExternalLink className="w-4 h-4 absolute left-3 top-3 text-zinc-500" />
                      <input
                        type="url"
                        value={newShopLink}
                        onChange={(e) => setNewShopLink(e.target.value)}
                        placeholder="https://ozibd.net/boutique/... ou lien de paiement externe"
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-zinc-100 focus:outline-none focus:border-orange-500 font-mono"
                      />
                    </div>
                    <span className="text-[10px] text-zinc-500 block mt-1">
                      🔗 Les visiteurs cliqueront sur « Achetez » sur l'œuvre pour être redirigés vers ce lien.
                    </span>
                  </div>

                  {/* Tarifs */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-zinc-300 block mb-1">Prix (FCFA)</label>
                      <input
                        type="number"
                        value={newShopPriceCfa}
                        onChange={(e) => setNewShopPriceCfa(Number(e.target.value))}
                        placeholder="10000"
                        className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-zinc-100 focus:outline-none focus:border-orange-500 font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-zinc-300 block mb-1">Prix (EUR €)</label>
                      <input
                        type="number"
                        value={newShopPriceEur}
                        onChange={(e) => setNewShopPriceEur(Number(e.target.value))}
                        placeholder="15"
                        className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-zinc-100 focus:outline-none focus:border-orange-500 font-mono"
                      />
                    </div>
                  </div>

                  {/* Description */}
                  <div>
                    <label className="text-xs font-semibold text-zinc-300 block mb-1">Description courte (optionnelle)</label>
                    <textarea
                      rows={2}
                      value={newShopDescription}
                      onChange={(e) => setNewShopDescription(e.target.value)}
                      placeholder="Ex: T-shirt officiel collector 100% coton peigné bio, sérigraphie haute définition..."
                      className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-zinc-100 focus:outline-none focus:border-orange-500"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1 border-t border-zinc-800">
                    <button
                      type="button"
                      onClick={() => setIsAddingShopItem(false)}
                      className="px-3.5 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-semibold"
                    >
                      Annuler
                    </button>
                    <button
                      type="button"
                      onClick={handleAddShopArticle}
                      disabled={!newShopTitle.trim() || !newShopImage.trim()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-50 text-slate-950 font-black text-xs cursor-pointer shadow-md"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Ajouter cet article à l'œuvre</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Liste des produits déjà configurés */}
              {shopArticles.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {shopArticles.map((art) => (
                    <div 
                      key={art.id} 
                      className="p-3 rounded-2xl bg-zinc-900 border border-zinc-800 hover:border-orange-500/40 transition-colors flex flex-col justify-between"
                    >
                      <div className="flex gap-3 items-start">
                        <div className="w-16 h-16 rounded-xl overflow-hidden bg-zinc-950 shrink-0 border border-zinc-800">
                          <img 
                            src={art.image} 
                            alt={art.title} 
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&w=400&q=80';
                            }}
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <span className="text-[10px] font-bold text-orange-400 uppercase font-mono block truncate">
                            {art.category || 'Article'}
                          </span>
                          <h4 className="text-xs font-bold text-white truncate">{art.title}</h4>
                          <p className="text-xs font-bold text-emerald-400 font-mono mt-0.5">
                            {formatPriceXofWithEur(art.priceCfa || 0, art.priceEur)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between mt-3 pt-2 border-t border-zinc-800/80">
                        {art.linkUrl ? (
                          <a 
                            href={art.linkUrl} 
                            target="_blank" 
                            rel="noopener noreferrer" 
                            className="text-[11px] text-amber-400 hover:text-amber-300 flex items-center gap-1 font-semibold truncate max-w-[170px]"
                          >
                            <ExternalLink className="w-3 h-3 shrink-0" />
                            <span className="truncate">Lien configuré</span>
                          </a>
                        ) : (
                          <span className="text-[10px] text-zinc-500">Pas de lien externe</span>
                        )}

                        <button
                          type="button"
                          onClick={() => handleRemoveShopArticle(art.id)}
                          className="p-1.5 rounded-lg hover:bg-red-500/20 text-zinc-400 hover:text-red-400 transition-colors cursor-pointer"
                          title="Supprimer ce produit"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                !isAddingShopItem && (
                  <div className="text-center py-8 px-4 text-zinc-500 text-xs border border-dashed border-zinc-800 rounded-2xl bg-zinc-950/40">
                    <ShoppingBag className="w-8 h-8 text-zinc-600 mx-auto mb-2 opacity-60" />
                    <p className="font-semibold text-zinc-400">Aucun produit dérivé configuré pour cette œuvre.</p>
                    <p className="text-[11px] mt-1 text-zinc-500">
                      Cliquez sur le bouton orange <strong>« Ajouter un article boutique »</strong> ci-dessus pour associer des livres, vêtements ou goodies avec leur photo et leur lien d'achat.
                    </p>
                  </div>
                )
              )}
            </div>
          )}

          {/* 5. TAGS & RÉFÉRENCEMENT */}
          {showInfo && (
            <div className="p-4 rounded-2xl bg-zinc-950/70 border border-zinc-800">
              <label className="text-xs font-semibold text-zinc-300 block mb-1">
                Tags (séparés par des virgules)
              </label>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="Afro-Futurisme, Webtoon, Épique, Magie, Shonen..."
                className="w-full px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-sm text-zinc-100 focus:outline-none focus:border-amber-500"
              />
            </div>
          )}

          {/* Upload Status Banner */}
          {uploadStatus && (
            <div className="p-3 rounded-2xl bg-amber-950/60 border border-amber-500/50 text-amber-300 text-xs flex items-center gap-2">
              <Sparkles className="w-4 h-4 shrink-0 text-amber-400 animate-spin" />
              <span className="font-medium">{uploadStatus}</span>
            </div>
          )}

          {/* Sticky Bottom Bar */}
          <div className="sticky bottom-0 z-20 bg-zinc-900/95 backdrop-blur-md -mx-6 -mb-6 p-4 sm:p-5 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-3 rounded-b-3xl">
            <span className="text-[11px] text-zinc-400 hidden lg:inline">
              {lastDraftSavedAt
                ? `Sauvegarde automatique active (${formatDraftTime(lastDraftSavedAt)})`
                : 'Sauvegarde automatique du brouillon active.'}
            </span>
            <div className="flex flex-wrap items-center gap-2.5 ml-auto">
              {lastDraftSavedAt && (
                <button
                  type="button"
                  onClick={handleDiscardDraftAndReset}
                  className="px-3.5 py-2.5 rounded-xl bg-zinc-950 hover:bg-rose-950/50 text-zinc-400 hover:text-rose-300 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Supprimer brouillon
                </button>
              )}
              <button
                type="button"
                onClick={handleCloseKeepingDraft}
                className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold transition-colors cursor-pointer"
              >
                Fermer
              </button>
              <button
                type="button"
                onClick={handleSaveCatalogueDraft}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-bold text-xs transition-colors cursor-pointer"
                title="Enregistrer dans le studio sans publier sur le site public"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Enregistrer en brouillon</span>
              </button>
              <button
                type="submit"
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-zinc-950 font-black text-xs shadow-lg shadow-amber-500/20 active:scale-95 transition-all cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Publier l'Œuvre</span>
              </button>
            </div>
          </div>

        </form>
      </div>
    </div>
  );
};

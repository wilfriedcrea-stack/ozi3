import React, { useState, useRef } from 'react';
import { 
  Palette, 
  BookOpen, 
  Plus, 
  Trash2, 
  Edit3, 
  Eye, 
  Globe, 
  Sparkles, 
  Download, 
  DollarSign, 
  Check, 
  X, 
  Search, 
  User, 
  Image as ImageIcon,
  ExternalLink,
  Receipt,
  Phone,
  Mail,
  Calendar,
  Layers,
  Star,
  Link as LinkIcon,
  Copy,
  CheckCircle2,
  AlertCircle,
  FileText,
  Youtube,
  Instagram,
  Twitter,
  RefreshCw,
  Laptop,
  Smartphone,
  Tablet,
  Cloud,
  Upload,
  Loader2,
  RotateCcw,
  CornerDownLeft,
  ShoppingBag
} from 'lucide-react';
import { useData } from '../../context/DataContext';
import { Artist, Artbook } from '../../types';
import { compressImageToWebP, uploadToLWS } from '../../services/lwsUploadService';
import { normalizeImageUrl } from '../../utils/imageUtils';
import { formatPriceXofWithEur } from '../../utils/currency';
import { AdminArtistMerchTab } from './AdminArtistMerchTab';
import { AdminArtistPremiumTab } from './AdminArtistPremiumTab';

export const AdminArtistsManager: React.FC = () => {
  const { 
    artists, 
    artbooks, 
    artbookDownloads, 
    artbookPurchases, 
    addArtist, 
    updateArtist, 
    deleteArtist, 
    addArtbook, 
    updateArtbook, 
    deleteArtbook, 
    openArtistPage, 
    openArtbookPage,
    syncAllArtistsToFirestoreNow,
    syncAllArtbooksToFirestoreNow,
    isSyncingArtists,
    isSyncingArtbooks,
    addLwsFile,
    lastCloudError
  } = useData();

  const [activeSubTab, setActiveSubTab] = useState<'artists' | 'artbooks' | 'merch' | 'premium' | 'activity'>('artists');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals state
  const [artistModalOpen, setArtistModalOpen] = useState(false);
  const [editingArtist, setEditingArtist] = useState<Artist | null>(null);

  const [artbookModalOpen, setArtbookModalOpen] = useState(false);
  const [editingArtbook, setEditingArtbook] = useState<Artbook | null>(null);
  const [artbookModalTab, setArtbookModalTab] = useState<'general' | 'covers' | 'preview' | 'link'>('general');
  const [copiedArtbookLinkId, setCopiedArtbookLinkId] = useState<string | null>(null);

  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [deleteType, setDeleteType] = useState<'artist' | 'artbook' | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const bioTextareaRef = useRef<HTMLTextAreaElement>(null);

  const handleInsertBioLineBreak = () => {
    const textarea = bioTextareaRef.current;
    if (!textarea) {
      setArtistForm(prev => ({ ...prev, bio: `${prev.bio}\n` }));
      return;
    }
    const start = textarea.selectionStart ?? artistForm.bio.length;
    const end = textarea.selectionEnd ?? artistForm.bio.length;
    const nextValue = artistForm.bio.slice(0, start) + '\n' + artistForm.bio.slice(end);
    setArtistForm(prev => ({ ...prev, bio: nextValue }));
    requestAnimationFrame(() => {
      textarea.focus();
      const cursor = start + 1;
      textarea.setSelectionRange(cursor, cursor);
    });
  };

  // Global Cross-Device Sync State
  const [isSyncingGlobal, setIsSyncingGlobal] = useState(false);
  const [syncStatusNotice, setSyncStatusNotice] = useState<{ success: boolean; message: string; timestamp: string } | null>(null);

  const handleGlobalSyncArtistsAndArtbooks = async () => {
    setIsSyncingGlobal(true);
    setSyncStatusNotice(null);
    try {
      const [resArtists, resArtbooks] = await Promise.all([
        syncAllArtistsToFirestoreNow(),
        syncAllArtbooksToFirestoreNow()
      ]);
      const now = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      if (resArtists.success && resArtbooks.success) {
        setSyncStatusNotice({
          success: true,
          message: `Mise à jour réussie ! ${artists.length} artiste(s) et ${artbooks.length} artbook(s) sont maintenant synchronisés et visibles en direct sur l'ensemble des téléphones, tablettes et ordinateurs.`,
          timestamp: now
        });
      } else {
        setSyncStatusNotice({
          success: false,
          message: resArtists.message || resArtbooks.message || 'Erreur lors de la mise à jour Firestore.',
          timestamp: now
        });
      }
    } catch (err: any) {
      setSyncStatusNotice({
        success: false,
        message: err?.message || 'Erreur lors de la mise à jour Firestore.',
        timestamp: new Date().toLocaleTimeString('fr-FR')
      });
    } finally {
      setIsSyncingGlobal(false);
    }
  };

  const [syncingSingleArtistId, setSyncingSingleArtistId] = useState<string | null>(null);

  const handleSyncSingleArtist = async (artist: Artist) => {
    setSyncingSingleArtistId(artist.id);
    try {
      const ok = await updateArtist(artist.id, artist);
      if (ok) {
        setSaveNotice(`Artiste "${artist.name}" enregistré et mis à jour avec succès sur le site !`);
        setTimeout(() => setSaveNotice(null), 3500);
      } else {
        setSyncStatusNotice({
          success: false,
          message: lastCloudError?.message || `Impossible de sauvegarder ${artist.name}.`,
          timestamp: new Date().toLocaleTimeString('fr-FR')
        });
      }
    } catch (err: any) {
      setSyncStatusNotice({
        success: false,
        message: err?.message || `Erreur de mise à jour pour ${artist.name}`,
        timestamp: new Date().toLocaleTimeString('fr-FR')
      });
    } finally {
      setSyncingSingleArtistId(null);
    }
  };

  // Demo models cleanup helper
  const DEMO_IDS = new Set([
    'artist-kofi-mensah',
    'artist-tidiane-traore',
    'artist-nathalie-kouame',
    'artist-cherif-keita',
    'artist-fatou-sow',
    'artist-emeka-okafor',
    'artist-aissata-diallo',
    'artist-malick-sidibe-jr',
    'artist-zainab-al-mansoor',
    'artist-baba-kante'
  ]);
  const hasDemoArtists = artists.some(a => DEMO_IDS.has(a.id));

  const handlePurgeDemos = async () => {
    setIsSyncingGlobal(true);
    try {
      for (const dId of DEMO_IDS) {
        if (artists.some(a => a.id === dId)) {
          await deleteArtist(dId);
        }
      }
      setSyncStatusNotice({
        success: true,
        message: 'Modèles de démonstration nettoyés ! Seuls vos artistes personnels sont conservés.',
        timestamp: new Date().toLocaleTimeString('fr-FR')
      });
    } catch (err: any) {
      setSyncStatusNotice({
        success: false,
        message: err?.message || 'Erreur lors du nettoyage des modèles.',
        timestamp: new Date().toLocaleTimeString('fr-FR')
      });
    } finally {
      setIsSyncingGlobal(false);
    }
  };

  // Artist Form State
  const [artistForm, setArtistForm] = useState<{
    name: string;
    photoUrl: string;
    bannerAvatarUrl: string;
    bannerUrl: string;
    country: string;
    bio: string;
    specialties: string[];
    featuredSeriesTitle: string;
    instagram: string;
    twitter: string;
    artstation: string;
    youtube: string;
  }>({
    name: '',
    photoUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=600&q=80',
    bannerAvatarUrl: '',
    bannerUrl: '',
    country: 'Côte d\'Ivoire',
    bio: '',
    specialties: ['Concept Art', 'Illustration'],
    featuredSeriesTitle: '',
    instagram: '',
    twitter: '',
    artstation: '',
    youtube: ''
  });

  const [newSpecialtyInput, setNewSpecialtyInput] = useState('');
  const [modalHoverActive, setModalHoverActive] = useState(false);
  const [hoveredCardArtbookId, setHoveredCardArtbookId] = useState<string | null>(null);
  const [isUploadingArtistPhoto, setIsUploadingArtistPhoto] = useState(false);
  const [artistPhotoUploadStatus, setArtistPhotoUploadStatus] = useState<string | null>(null);
  const [isUploadingBannerAvatar, setIsUploadingBannerAvatar] = useState(false);
  const [artistBannerAvatarUploadStatus, setArtistBannerAvatarUploadStatus] = useState<string | null>(null);
  const [isUploadingArtistBanner, setIsUploadingArtistBanner] = useState(false);
  const [artistBannerUploadStatus, setArtistBannerUploadStatus] = useState<string | null>(null);
  const [isSavingArtist, setIsSavingArtist] = useState(false);
  const [artistSaveError, setArtistSaveError] = useState<string | null>(null);
  const [isSavingArtbook, setIsSavingArtbook] = useState(false);
  const [artbookSaveError, setArtbookSaveError] = useState<string | null>(null);

  const handleUploadArtistPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingArtistPhoto(true);
    setArtistSaveError(null);
    setArtistPhotoUploadStatus('Optimisation WebP de la photo de profil...');
    try {
      const compressed = await compressImageToWebP(file, 600, 0.88);
      setArtistPhotoUploadStatus('Enregistrement de la photo sur le serveur...');
      const res = await uploadToLWS(
        compressed.file,
        `artist_avatar_${Date.now()}.webp`,
        'authors'
      );
      const finalUrl = res.url || compressed.dataUrl;
      setArtistForm(prev => ({ ...prev, photoUrl: finalUrl }));
      if (res.fileInfo) addLwsFile(res.fileInfo);

      if (editingArtist) {
        const savedOk = await updateArtist(editingArtist.id, { photoUrl: finalUrl });
        if (savedOk) {
          setEditingArtist(prev => (prev ? { ...prev, photoUrl: finalUrl } : null));
          setArtistPhotoUploadStatus('Photo de profil téléversée et enregistrée automatiquement sur le site !');
        } else {
          setArtistPhotoUploadStatus('Photo prête localement, mais l\'enregistrement serveur a échoué.');
          setArtistSaveError('Session expirée ou serveur indisponible : la photo n\'a pas pu être sauvegardée sur le serveur.');
        }
      } else {
        setArtistPhotoUploadStatus('Photo de profil prête ! Cliquez sur « Créer l\'Artiste » pour valider.');
      }
    } catch (err) {
      console.error('Upload artist photo error:', err);
      setArtistPhotoUploadStatus('Erreur lors du téléversement de la photo de profil.');
    } finally {
      setIsUploadingArtistPhoto(false);
      e.target.value = '';
    }
  };

  const handleUploadArtistBannerAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingBannerAvatar(true);
    setArtistSaveError(null);
    setArtistBannerAvatarUploadStatus('Optimisation WebP de la photo circulaire...');
    try {
      const compressed = await compressImageToWebP(file, 600, 0.88);
      setArtistBannerAvatarUploadStatus('Enregistrement de la photo circulaire sur le serveur...');
      const res = await uploadToLWS(
        compressed.file,
        `artist_circle_${Date.now()}.webp`,
        'authors'
      );
      const finalUrl = res.url || compressed.dataUrl;
      setArtistForm(prev => ({ ...prev, bannerAvatarUrl: finalUrl }));
      if (res.fileInfo) addLwsFile(res.fileInfo);

      if (editingArtist) {
        const savedOk = await updateArtist(editingArtist.id, { bannerAvatarUrl: finalUrl });
        if (savedOk) {
          setEditingArtist(prev => (prev ? { ...prev, bannerAvatarUrl: finalUrl } : null));
          setArtistBannerAvatarUploadStatus('Photo circulaire enregistrée automatiquement sur la bannière !');
        } else {
          setArtistBannerAvatarUploadStatus('Photo prête localement, mais l\'enregistrement serveur a échoué.');
          setArtistSaveError('Session expirée ou serveur indisponible : la photo circulaire n\'a pas pu être sauvegardée.');
        }
      } else {
        setArtistBannerAvatarUploadStatus('Photo circulaire prête ! Cliquez sur « Créer l\'Artiste » pour valider.');
      }
    } catch (err) {
      console.error('Upload artist circle avatar error:', err);
      setArtistBannerAvatarUploadStatus('Erreur lors du téléversement de la photo circulaire.');
    } finally {
      setIsUploadingBannerAvatar(false);
      e.target.value = '';
    }
  };

  const handleUploadArtistBanner = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingArtistBanner(true);
    setArtistSaveError(null);
    setArtistBannerUploadStatus('Optimisation WebP de la bannière en cours...');
    try {
      const compressed = await compressImageToWebP(file, 1600, 0.88);
      setArtistBannerUploadStatus('Transfert vers le stockage sécurisé...');
      const res = await uploadToLWS(
        compressed.file,
        `artist_banner_${Date.now()}.webp`,
        'banners'
      );
      const finalUrl = res.url || compressed.dataUrl;
      setArtistForm(prev => ({ ...prev, bannerUrl: finalUrl }));
      if (res.fileInfo) addLwsFile(res.fileInfo);

      if (editingArtist) {
        const savedOk = await updateArtist(editingArtist.id, { bannerUrl: finalUrl });
        if (savedOk) {
          setEditingArtist(prev => (prev ? { ...prev, bannerUrl: finalUrl } : null));
          setArtistBannerUploadStatus('Bannière téléversée et enregistrée automatiquement sur le site !');
        } else {
          setArtistBannerUploadStatus('Bannière prête localement, mais l\'enregistrement serveur a échoué.');
          setArtistSaveError('Session expirée ou serveur indisponible : la bannière n\'a pas pu être sauvegardée.');
        }
      } else {
        setArtistBannerUploadStatus('Bannière prête ! Cliquez sur « Créer l\'Artiste » pour publier.');
      }
    } catch (err) {
      console.error('Upload artist banner error:', err);
      setArtistBannerUploadStatus('Erreur lors du téléversement de la bannière.');
    } finally {
      setIsUploadingArtistBanner(false);
      e.target.value = '';
    }
  };

  // Artbook Form State
  const [artbookForm, setArtbookForm] = useState<{
    artistId: string;
    artistName: string;
    title: string;
    description: string;
    coverUrl: string;
    alternateCoverUrl: string;
    previewImages: [string, string, string, string, string];
    price: number;
    isFree: boolean;
    pageCount: number;
    releaseYear: number;
    tags: string[];
    fileSizeFormatted: string;
    downloadUrl: string;
    epubDownloadUrl: string;
    rating: number;
  }>({
    artistId: artists[0]?.id || '',
    artistName: artists[0]?.name || '',
    title: '',
    description: '',
    coverUrl: 'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=900&q=80',
    alternateCoverUrl: 'https://images.unsplash.com/photo-1603048588665-791ca8aea617?auto=format&fit=crop&w=900&q=80',
    previewImages: [
      'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1541701494587-cb58502866ab?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?auto=format&fit=crop&w=1200&q=80'
    ],
    price: 0,
    isFree: true,
    pageCount: 64,
    releaseYear: new Date().getFullYear(),
    tags: ['Artbook', 'Concept Art'],
    fileSizeFormatted: '45 Mo',
    downloadUrl: '',
    epubDownloadUrl: '',
    rating: 0
  });

  const [newTagInput, setNewTagInput] = useState('');

  // Total stats
  const totalArtbookDownloadsCount = artbookDownloads.length + artbooks.reduce((acc, a) => acc + (a.downloadsCount || 0), 0);
  const totalPurchasesRevenueXof = artbookPurchases
    .filter(p => p.status === 'completed')
    .reduce((acc, p) => acc + (p.priceXof || 0), 0);

  // Open modal handlers
  const handleOpenAddArtist = () => {
    setEditingArtist(null);
    setArtistPhotoUploadStatus(null);
    setArtistBannerAvatarUploadStatus(null);
    setArtistBannerUploadStatus(null);
    setArtistSaveError(null);
    setArtistForm({
      name: '',
      photoUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=600&q=80',
      bannerAvatarUrl: '',
      bannerUrl: '',
      country: 'Côte d\'Ivoire',
      bio: '',
      specialties: ['Concept Art', 'Peinture Digitale'],
      featuredSeriesTitle: '',
      instagram: '',
      twitter: '',
      artstation: '',
      youtube: ''
    });
    setArtistModalOpen(true);
  };

  const handleOpenEditArtist = (artist: Artist) => {
    setEditingArtist(artist);
    setArtistPhotoUploadStatus(null);
    setArtistBannerAvatarUploadStatus(null);
    setArtistBannerUploadStatus(null);
    setArtistSaveError(null);
    setArtistForm({
      name: artist.name,
      photoUrl: artist.photoUrl,
      bannerAvatarUrl: artist.bannerAvatarUrl || '',
      bannerUrl: artist.bannerUrl || '',
      country: artist.country || 'Côte d\'Ivoire',
      bio: artist.bio || '',
      specialties: artist.specialties || [],
      featuredSeriesTitle: artist.featuredSeriesTitle || '',
      instagram: artist.socials?.instagram || '',
      twitter: artist.socials?.twitter || '',
      artstation: artist.socials?.artstation || '',
      youtube: artist.socials?.youtube || ''
    });
    setArtistModalOpen(true);
  };

  const saveArtistFormToCloud = async () => {
    if (!artistForm.name.trim()) return;
    setIsSavingArtist(true);
    setArtistSaveError(null);

    const pendingSpec = newSpecialtyInput.trim();
    const finalSpecialties = pendingSpec && !artistForm.specialties.includes(pendingSpec)
      ? [...artistForm.specialties, pendingSpec]
      : artistForm.specialties;
    if (pendingSpec) {
      setNewSpecialtyInput('');
    }

    const normalizedPhotoUrl = normalizeImageUrl(artistForm.photoUrl);
    const normalizedBannerAvatarUrl = artistForm.bannerAvatarUrl.trim()
      ? normalizeImageUrl(artistForm.bannerAvatarUrl)
      : '';
    const normalizedBannerUrl = artistForm.bannerUrl.trim()
      ? normalizeImageUrl(artistForm.bannerUrl)
      : '';

    const payload = {
      name: artistForm.name.trim(),
      photoUrl: normalizedPhotoUrl,
      bannerAvatarUrl: normalizedBannerAvatarUrl,
      bannerUrl: normalizedBannerUrl,
      country: artistForm.country.trim(),
      bio: artistForm.bio.trim(),
      specialties: finalSpecialties,
      featuredSeriesTitle: artistForm.featuredSeriesTitle.trim(),
      socials: {
        instagram: artistForm.instagram.trim(),
        twitter: artistForm.twitter.trim(),
        artstation: artistForm.artstation.trim(),
        youtube: artistForm.youtube.trim()
      }
    };

    try {
      const ok = editingArtist
        ? await updateArtist(editingArtist.id, payload)
        : await addArtist({ ...payload, artbookIds: [] });

      if (!ok) {
        setArtistSaveError(
          lastCloudError?.message ||
          'Session Studio expirée ou serveur indisponible. Veuillez vous reconnecter puis réessayer.'
        );
        return;
      }

      setSaveNotice(
        editingArtist
          ? `Artiste "${artistForm.name}" mis à jour et enregistré sur le site.`
          : `Nouvel artiste "${artistForm.name}" ajouté et enregistré sur le site.`
      );
      setArtistModalOpen(false);
      setTimeout(() => setSaveNotice(null), 3500);
    } finally {
      setIsSavingArtist(false);
    }
  };

  const handleSaveArtist = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveArtistFormToCloud();
  };

  const handleOpenAddArtbook = (initialTab: 'general' | 'covers' | 'preview' | 'link' = 'general') => {
    setEditingArtbook(null);
    setArtbookModalTab(initialTab);
    setModalHoverActive(false);
    const defaultArtist = artists[0];
    setArtbookForm({
      artistId: defaultArtist?.id || '',
      artistName: defaultArtist?.name || 'Artiste OZI',
      title: '',
      description: '',
      coverUrl: 'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=900&q=80',
      alternateCoverUrl: 'https://images.unsplash.com/photo-1603048588665-791ca8aea617?auto=format&fit=crop&w=900&q=80',
      previewImages: [
        'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1541701494587-cb58502866ab?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?auto=format&fit=crop&w=1200&q=80'
      ],
      price: 0,
      isFree: true,
      pageCount: 64,
      releaseYear: new Date().getFullYear(),
      tags: ['Artbook', 'Concept Art'],
      fileSizeFormatted: '45 Mo',
      downloadUrl: '',
      epubDownloadUrl: '',
      rating: 0
    });
    setArtbookSaveError(null);
    setArtbookModalOpen(true);
  };

  const handleOpenEditArtbook = (artbook: Artbook, initialTab: 'general' | 'covers' | 'preview' | 'link' = 'general') => {
    setEditingArtbook(artbook);
    setArtbookModalTab(initialTab);
    setModalHoverActive(false);
    setArtbookSaveError(null);
    setArtbookForm({
      artistId: artbook.artistId,
      artistName: artbook.artistName,
      title: artbook.title,
      description: artbook.description,
      coverUrl: artbook.coverUrl,
      alternateCoverUrl: artbook.alternateCoverUrl || '',
      previewImages: [
        artbook.previewImages[0] || '',
        artbook.previewImages[1] || '',
        artbook.previewImages[2] || '',
        artbook.previewImages[3] || '',
        artbook.previewImages[4] || ''
      ],
      price: artbook.price || 0,
      isFree: artbook.isFree,
      pageCount: artbook.pageCount,
      releaseYear: artbook.releaseYear,
      tags: artbook.tags || [],
      fileSizeFormatted: artbook.fileSizeFormatted,
      downloadUrl: artbook.downloadUrl || artbook.pdfDownloadUrl || '',
      epubDownloadUrl: artbook.epubDownloadUrl || '',
      rating: artbook.rating ?? 0
    });
    setArtbookModalOpen(true);
  };

  const saveArtbookFormToCloud = async () => {
    if (!artbookForm.title.trim()) return;
    setIsSavingArtbook(true);
    setArtbookSaveError(null);

    const pendingTag = newTagInput.trim();
    const finalTags = pendingTag && !artbookForm.tags.includes(pendingTag)
      ? [...artbookForm.tags, pendingTag]
      : artbookForm.tags;
    if (pendingTag) {
      setNewTagInput('');
    }

    const selectedArtObj = artists.find(a => a.id === artbookForm.artistId);
    const finalArtistName = selectedArtObj?.name || artbookForm.artistName || 'Artiste OZI';
    const cleanDownloadUrl = artbookForm.downloadUrl.trim();
    const cleanEpubUrl = artbookForm.epubDownloadUrl.trim();
    const cleanAlternateCoverUrl = artbookForm.alternateCoverUrl.trim();

    const payload = {
      artistId: artbookForm.artistId,
      artistName: finalArtistName,
      title: artbookForm.title.trim(),
      description: artbookForm.description.trim(),
      coverUrl: normalizeImageUrl(artbookForm.coverUrl),
      alternateCoverUrl: cleanAlternateCoverUrl ? normalizeImageUrl(cleanAlternateCoverUrl) : '',
      previewImages: artbookForm.previewImages,
      price: Number(artbookForm.price),
      isFree: Number(artbookForm.price) === 0,
      pageCount: Number(artbookForm.pageCount),
      releaseYear: Number(artbookForm.releaseYear),
      tags: finalTags,
      fileSizeFormatted: artbookForm.fileSizeFormatted.trim(),
      downloadUrl: cleanDownloadUrl,
      pdfDownloadUrl: cleanDownloadUrl,
      epubDownloadUrl: cleanEpubUrl,
      rating: Number(artbookForm.rating)
    };

    try {
      const ok = editingArtbook
        ? await updateArtbook(editingArtbook.id, payload)
        : await addArtbook(payload);

      if (!ok) {
        setArtbookSaveError(
          lastCloudError?.message ||
          'Session Studio expirée ou serveur indisponible. Veuillez vous reconnecter puis réessayer.'
        );
        return;
      }

      setSaveNotice(
        editingArtbook
          ? `Artbook "${artbookForm.title}" mis à jour et enregistré sur le site.`
          : `Nouvel artbook "${artbookForm.title}" publié avec succès.`
      );
      setArtbookModalOpen(false);
      setTimeout(() => setSaveNotice(null), 3500);
    } finally {
      setIsSavingArtbook(false);
    }
  };

  const handleSaveArtbook = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveArtbookFormToCloud();
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirmId || !deleteType) return;
    if (deleteType === 'artist') {
      await deleteArtist(deleteConfirmId);
      setSaveNotice('Artiste supprimé.');
    } else if (deleteType === 'artbook') {
      await deleteArtbook(deleteConfirmId);
      setSaveNotice('Artbook supprimé.');
    }
    setDeleteConfirmId(null);
    setDeleteType(null);
    setTimeout(() => setSaveNotice(null), 3000);
  };

  // Filtered artists
  const filteredArtists = artists.filter(a => 
    a.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    a.bio.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (a.country && a.country.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  // Filtered artbooks
  const filteredArtbooks = artbooks.filter(b => 
    b.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    b.artistName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    b.tags.some(t => t.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <div className="p-6 sm:p-8 space-y-8 bg-[#090a0f] min-h-screen text-slate-100">
      
      {/* Studio & LWS Active Persistence Indicator */}
      <div className="px-4 py-2.5 rounded-2xl bg-emerald-950/35 border border-emerald-500/30 text-emerald-300 text-xs font-bold flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>Sauvegarde Studio & hébergeur LWS active — vos photos, bannières, descriptions et fichiers s'enregistrent directement sans compte externe.</span>
        </div>
      </div>

      {/* Top Notification */}
      {saveNotice && (
        <div className="p-4 rounded-2xl bg-emerald-950/80 border border-emerald-500/50 text-emerald-300 text-sm font-bold flex items-center justify-between shadow-lg animate-in fade-in">
          <div className="flex items-center gap-2">
            <Check className="w-5 h-5 text-emerald-400" />
            <span>{saveNotice}</span>
          </div>
          <button onClick={() => setSaveNotice(null)} className="p-1 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header and Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-[#11121c] border border-slate-800 flex items-center justify-between">
          <div>
            <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">Artistes Actifs</div>
            <div className="text-2xl font-black text-white mt-1 font-almodobar">{artists.length}</div>
            <div className="text-[11px] text-purple-400 mt-1">Illustrateurs & Créateurs</div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-400">
            <Palette className="w-6 h-6" />
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-[#11121c] border border-slate-800 flex items-center justify-between">
          <div>
            <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">Artbooks Publiés</div>
            <div className="text-2xl font-black text-white mt-1 font-almodobar">{artbooks.length}</div>
            <div className="text-[11px] text-[#ff8679] mt-1">{artbooks.filter(a => a.isFree).length} Gratuits • {artbooks.filter(a => !a.isFree).length} Payants</div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[#ff8679]/10 border border-[#ff8679]/30 flex items-center justify-center text-[#ff8679]">
            <BookOpen className="w-6 h-6" />
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-[#11121c] border border-slate-800 flex items-center justify-between">
          <div>
            <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">Téléchargements PDF</div>
            <div className="text-2xl font-black text-white mt-1 font-almodobar">{totalArtbookDownloadsCount.toLocaleString()}</div>
            <div className="text-[11px] text-emerald-400 mt-1">{artbookDownloads.length} formulaires enregistrés</div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <Download className="w-6 h-6" />
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-[#11121c] border border-slate-800 flex items-center justify-between">
          <div>
            <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">Ventes & Commandes</div>
            <div className="text-2xl font-black text-white mt-1 font-almodobar">{totalPurchasesRevenueXof.toLocaleString()} FCFA</div>
            <div className="text-[11px] text-amber-400 mt-1">{artbookPurchases.length} transactions Paystack/Mobile</div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
            <DollarSign className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Sub-Tabs and Action Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        {/* Sub-Tabs */}
        <div className="flex flex-wrap items-center gap-2 p-1 rounded-2xl bg-[#11121c] border border-slate-800">
          <button
            onClick={() => setActiveSubTab('artists')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
              activeSubTab === 'artists'
                ? 'bg-purple-600 text-white shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Palette className="w-4 h-4" />
            <span>Artistes ({artists.length})</span>
          </button>

          <button
            onClick={() => setActiveSubTab('artbooks')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
              activeSubTab === 'artbooks'
                ? 'bg-[#ff8679] text-white shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Artbooks ({artbooks.length})</span>
          </button>

          <button
            onClick={() => setActiveSubTab('merch')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
              activeSubTab === 'merch'
                ? 'bg-emerald-600 text-white shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Merch ({artists[0]?.merchItems?.length || 0})</span>
          </button>

          <button
            onClick={() => setActiveSubTab('premium')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
              activeSubTab === 'premium'
                ? 'bg-[#4f4be6] text-white shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>Exclu Premium +</span>
          </button>

          <button
            onClick={() => setActiveSubTab('activity')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
              activeSubTab === 'activity'
                ? 'bg-amber-600 text-white shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Receipt className="w-4 h-4" />
            <span>Ventes ({artbookDownloads.length + artbookPurchases.length})</span>
          </button>
        </div>

        {/* Actions Controls (Sync & New buttons) */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Rechercher..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#11121c] border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#ff8679]"
            />
          </div>

          {/* BOUTON METTRE À JOUR LES ARTISTES (TOUS APPAREILS) */}
          <button
            type="button"
            disabled={isSyncingGlobal || isSyncingArtists || isSyncingArtbooks}
            onClick={handleGlobalSyncArtistsAndArtbooks}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 hover:from-emerald-400 hover:to-teal-400 text-slate-950 text-xs font-black transition-all shadow-md shadow-emerald-950/40 cursor-pointer disabled:opacity-50 hover:scale-[1.02] active:scale-[0.98]"
            title="Met à jour immédiatement les artistes sur Firestore et sur l'ensemble des appareils (mobile, tablette, PC)"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${(isSyncingGlobal || isSyncingArtists || isSyncingArtbooks) ? 'animate-spin' : ''}`} />
            <span>{(isSyncingGlobal || isSyncingArtists || isSyncingArtbooks) ? 'Mise à jour en cours...' : '⚡ Mettre à jour'}</span>
          </button>

          {hasDemoArtists && (
            <button
              type="button"
              disabled={isSyncingGlobal}
              onClick={handlePurgeDemos}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-950/50 hover:bg-rose-900/70 border border-rose-800/60 text-rose-300 text-xs font-bold transition-all cursor-pointer"
              title="Supprime définitivement les modèles d'artistes de démo"
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-400" />
              <span>Nettoyer les modèles démo</span>
            </button>
          )}

          {activeSubTab === 'artists' && (
            <button
              onClick={handleOpenAddArtist}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold transition-all shadow-md shadow-purple-600/20 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Nouvel Artiste</span>
            </button>
          )}

          {activeSubTab === 'artbooks' && (
            <button
              onClick={() => handleOpenAddArtbook('general')}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#ff8679] hover:bg-[#eb6e60] text-white text-xs font-bold transition-all shadow-md shadow-[#ff8679]/20 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Nouvel Artbook</span>
            </button>
          )}
        </div>
      </div>

      {/* Real-time Multi-Device Sync Banner */}
      {syncStatusNotice && (
        <div className={`p-3 rounded-2xl border flex items-center justify-between text-xs animate-in fade-in slide-in-from-top-2 ${
          syncStatusNotice.success 
            ? 'bg-emerald-950/50 border-emerald-800 text-emerald-200' 
            : 'bg-rose-950/50 border-rose-800 text-rose-200'
        }`}>
          <div className="flex items-center gap-2.5">
            {syncStatusNotice.success ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <div>
              <span className="font-bold">{syncStatusNotice.message}</span>
              <span className="text-[10px] text-slate-400 block sm:inline sm:ml-2">
                (Dernière synchronisation cloud à {syncStatusNotice.timestamp})
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>Multi-écrans actif</span>
            </span>
            <button
              onClick={() => setSyncStatusNotice(null)}
              className="p-1 rounded text-slate-400 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 1. ARTISTS LIST VIEW */}
      {/* ======================================================== */}
      {activeSubTab === 'artists' && (
        <div className="space-y-6">
          {/* Dedicated Artists Sync Banner */}
          <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-slate-900/95 via-[#121326] to-[#1e1535] border border-purple-700/40 shadow-2xl relative overflow-hidden">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 relative z-10">
              <div className="space-y-2 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
                  <span className="text-xs font-black uppercase tracking-wider text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                    Sauvegarde & Diffusion Studio Active
                  </span>
                </div>

                <h3 className="text-lg sm:text-xl font-black text-white font-almodobar flex items-center gap-2.5">
                  <Cloud className="w-6 h-6 text-purple-400 shrink-0" />
                  <span>Synchroniser les Artistes sur le site</span>
                </h3>

                <p className="text-xs text-slate-300 leading-relaxed">
                  Toutes vos modifications (photos, bannières LWS, descriptions, artbooks) sont sauvegardées directement sur le serveur du Studio et diffusées immédiatement sur l'ensemble des appareils sans authentification Google requise.
                </p>

                {/* Compatibility Badges */}
                <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-slate-400 font-medium">
                  <span className="flex items-center gap-1.5 text-slate-300">
                    <Laptop className="w-3.5 h-3.5 text-purple-400" />
                    <span>PC (5 colonnes)</span>
                  </span>
                  <span className="text-slate-600">•</span>
                  <span className="flex items-center gap-1.5 text-slate-300">
                    <Tablet className="w-3.5 h-3.5 text-purple-400" />
                    <span>Tablettes (3 colonnes)</span>
                  </span>
                  <span className="text-slate-600">•</span>
                  <span className="flex items-center gap-1.5 text-slate-300">
                    <Smartphone className="w-3.5 h-3.5 text-purple-400" />
                    <span>Mobiles (2 colonnes)</span>
                  </span>
                </div>
              </div>

              {/* Action Button */}
              <div className="flex flex-col sm:flex-row lg:flex-col items-start lg:items-end gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={isSyncingGlobal || isSyncingArtists}
                  onClick={handleGlobalSyncArtistsAndArtbooks}
                  className="w-full sm:w-auto px-6 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-xs sm:text-sm transition-all shadow-xl shadow-emerald-950/60 flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50 hover:scale-[1.02] active:scale-[0.98]"
                >
                  <RefreshCw className={`w-4 h-4 ${isSyncingGlobal || isSyncingArtists ? 'animate-spin' : ''}`} />
                  <span>
                    {isSyncingGlobal || isSyncingArtists 
                      ? 'Mise à jour en cours...' 
                      : `⚡ Mettre à jour les ${artists.length} Artiste(s) sur tous les appareils`}
                  </span>
                </button>
                <span className="text-[10px] text-slate-400 text-right">
                  {syncStatusNotice?.timestamp 
                    ? `Dernière synchronisation réussie à ${syncStatusNotice.timestamp}`
                    : 'Diffusion cloud vers toute la vitrine publique'}
                </span>
              </div>
            </div>

            <div className="absolute top-0 right-0 w-80 h-full bg-purple-500/10 blur-3xl pointer-events-none" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredArtists.map(artist => {
            const artistArtbooksCount = artbooks.filter(b => b.artistId === artist.id || b.artistName.toLowerCase() === artist.name.toLowerCase()).length;
            return (
              <div 
                key={artist.id}
                className="p-5 rounded-2xl bg-[#11121c] border border-slate-800 hover:border-slate-700 flex flex-col justify-between transition-all"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-14 h-14 rounded-full overflow-hidden border border-slate-700 shrink-0 bg-slate-900">
                        <img 
                          src={normalizeImageUrl(artist.bannerAvatarUrl || artist.photoUrl, 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=600&q=80')} 
                          alt={artist.name}
                          referrerPolicy="no-referrer"
                          onError={e => {
                            (e.currentTarget as HTMLImageElement).src = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=600&q=80';
                          }}
                          className="w-full h-full object-cover rounded-full" 
                        />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-white flex items-center gap-2">
                          <span>{artist.name}</span>
                        </h3>
                        <div className="flex items-center gap-1.5 text-xs text-slate-400 mt-0.5">
                          <Globe className="w-3.5 h-3.5 text-slate-500" />
                          <span>{artist.country || 'Non spécifié'}</span>
                        </div>
                      </div>
                    </div>

                    <span className="px-2.5 py-1 rounded-full bg-purple-500/10 text-purple-300 border border-purple-500/20 text-[11px] font-bold">
                      {artistArtbooksCount} {artistArtbooksCount > 1 ? 'Artbooks' : 'Artbook'}
                    </span>
                  </div>

                  <p className="text-xs text-slate-300 line-clamp-3 whitespace-pre-line leading-relaxed mb-4">
                    {artist.bio}
                  </p>

                  {/* Specialties */}
                  <div className="flex flex-wrap gap-1.5 mb-4">
                    {artist.specialties?.map(s => (
                      <span key={s} className="px-2 py-0.5 rounded-lg bg-slate-900 border border-slate-800 text-[10px] text-slate-400">
                        {s}
                      </span>
                    ))}
                  </div>

                  {artist.featuredSeriesTitle && (
                    <div className="text-xs text-slate-400 mb-2">
                      Univers phare : <strong className="text-white">{artist.featuredSeriesTitle}</strong>
                    </div>
                  )}

                  {/* Social links mini strip */}
                  {(artist.socials?.youtube || artist.socials?.instagram || artist.socials?.twitter || artist.socials?.artstation) && (
                    <div className="flex items-center gap-1.5 mb-3 pt-1">
                      {artist.socials?.youtube && (
                        <a
                          href={artist.socials.youtube}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-red-500 hover:text-red-400 hover:border-red-500/40 transition-colors"
                          title="Chaîne YouTube"
                        >
                          <Youtube className="w-3.5 h-3.5" />
                        </a>
                      )}
                      {artist.socials?.instagram && (
                        <a
                          href={artist.socials.instagram}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-pink-400 hover:text-pink-300 hover:border-pink-500/40 transition-colors"
                          title="Instagram"
                        >
                          <Instagram className="w-3.5 h-3.5" />
                        </a>
                      )}
                      {artist.socials?.twitter && (
                        <a
                          href={artist.socials.twitter}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-sky-400 hover:text-sky-300 hover:border-sky-500/40 transition-colors"
                          title="X / Twitter"
                        >
                          <Twitter className="w-3.5 h-3.5" />
                        </a>
                      )}
                      {artist.socials?.artstation && (
                        <a
                          href={artist.socials.artstation}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-cyan-400 hover:text-cyan-300 hover:border-cyan-500/40 transition-colors"
                          title="Artstation"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  )}
                </div>

                {/* Actions Footer */}
                <div className="pt-4 border-t border-slate-800/80 flex items-center justify-between text-xs">
                  <button
                    onClick={() => openArtistPage(artist.id)}
                    className="flex items-center gap-1.5 text-slate-400 hover:text-white transition-colors cursor-pointer"
                    title="Voir sur la vitrine publique"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-purple-400" />
                    <span>Page Publique</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={syncingSingleArtistId === artist.id}
                      onClick={() => handleSyncSingleArtist(artist)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-950/60 hover:bg-emerald-900/80 text-emerald-300 hover:text-white border border-emerald-700/60 text-[11px] font-bold shadow-sm transition-all cursor-pointer disabled:opacity-50"
                      title="Diffuser cet artiste immédiatement vers Firestore sur tous les appareils"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${syncingSingleArtistId === artist.id ? 'animate-spin text-emerald-400' : ''}`} />
                      <span>{syncingSingleArtistId === artist.id ? 'Mise à jour...' : '⚡ Mettre à jour'}</span>
                    </button>

                    <button
                      onClick={() => handleOpenEditArtist(artist)}
                      className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-200 hover:text-white transition-colors cursor-pointer"
                      title="Modifier l'artiste"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>

                    <button
                      onClick={() => {
                        setDeleteConfirmId(artist.id);
                        setDeleteType('artist');
                      }}
                      className="p-2 rounded-xl bg-rose-950/40 hover:bg-rose-950/80 text-rose-400 hover:text-rose-200 border border-rose-800/40 transition-colors cursor-pointer"
                      title="Supprimer l'artiste"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 2. ARTBOOKS LIST VIEW */}
      {/* ======================================================== */}
      {activeSubTab === 'artbooks' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredArtbooks.map(artbook => {
            return (
              <div 
                key={artbook.id}
                className="p-5 rounded-2xl bg-[#11121c] border border-slate-800 hover:border-slate-700 flex flex-col justify-between transition-all"
              >
                <div>
                  <div className="flex items-start gap-4 mb-4">
                    <div 
                      onMouseEnter={() => setHoveredCardArtbookId(artbook.id)}
                      onMouseLeave={() => setHoveredCardArtbookId(null)}
                      className="relative w-20 h-28 rounded-xl overflow-hidden border border-slate-800 shrink-0 shadow-md bg-black group cursor-pointer"
                      title={artbook.alternateCoverUrl ? "Survolez pour voir l'image 2 alternative" : "Image 1"}
                    >
                      <img 
                        src={
                          hoveredCardArtbookId === artbook.id && artbook.alternateCoverUrl 
                            ? artbook.alternateCoverUrl 
                            : artbook.coverUrl
                        } 
                        alt="" 
                        className="w-full h-full object-cover" 
                      />
                      {artbook.alternateCoverUrl && (
                        <div className={`absolute bottom-0 inset-x-0 py-0.5 text-[8px] font-black uppercase text-center transition-colors ${
                          hoveredCardArtbookId === artbook.id 
                            ? 'bg-purple-600 text-white' 
                            : 'bg-black/75 text-slate-300'
                        }`}>
                          {hoveredCardArtbookId === artbook.id ? 'Vue 2' : '2 Vues'}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          artbook.isFree 
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
                            : 'bg-[#ff8679]/20 text-[#ff8679] border border-[#ff8679]/30'
                        }`}>
                          {artbook.isFree ? 'Gratuit' : formatPriceXofWithEur(artbook.price)}
                        </span>
                        <span className="text-[10px] text-slate-500">{artbook.releaseYear}</span>
                      </div>

                      <h3 className="text-sm font-bold text-white truncate font-almodobar mb-1">
                        {artbook.title}
                      </h3>

                      <div className="text-xs text-purple-400 font-semibold truncate mb-1">
                        Par {artbook.artistName}
                      </div>

                      <div className="text-[11px] text-slate-400">
                        {artbook.pageCount} p. • PDF {artbook.fileSizeFormatted}
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-slate-300 line-clamp-2 leading-relaxed mb-4">
                    {artbook.description}
                  </p>

                  {/* 5 Preview Images strip */}
                  <div className="mb-4">
                    <div className="text-[11px] font-bold text-slate-400 mb-1.5 flex items-center justify-between">
                      <span>5 Aperçus HD intégrés :</span>
                      <span className="text-emerald-400">Complet</span>
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {artbook.previewImages?.slice(0, 5).map((img, idx) => (
                        <div key={idx} className="aspect-square rounded-lg overflow-hidden bg-slate-900 border border-slate-800">
                          <img src={img} alt="" className="w-full h-full object-cover" />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Download Link Status Strip */}
                  <div className="mb-4 p-2.5 rounded-xl bg-slate-950/70 border border-slate-800/90 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0 flex-1 mr-2">
                      <LinkIcon className={`w-3.5 h-3.5 shrink-0 ${(artbook.downloadUrl || artbook.pdfDownloadUrl) ? 'text-emerald-400' : 'text-amber-400'}`} />
                      <div className="truncate">
                        <span className="text-[10px] uppercase font-bold text-slate-400 block leading-tight">Lien Téléchargement</span>
                        {(artbook.downloadUrl || artbook.pdfDownloadUrl) ? (
                          <span className="text-emerald-300 font-mono text-[11px] truncate block" title={artbook.downloadUrl || artbook.pdfDownloadUrl}>
                            {artbook.downloadUrl || artbook.pdfDownloadUrl}
                          </span>
                        ) : (
                          <span className="text-amber-400/90 italic text-[11px] block">
                            Non configuré (cliquez pour ajouter)
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {(artbook.downloadUrl || artbook.pdfDownloadUrl) ? (
                        <>
                          <a
                            href={artbook.downloadUrl || artbook.pdfDownloadUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-400 hover:text-emerald-300 transition-colors"
                            title="Tester le lien en direct ↗"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(artbook.downloadUrl || artbook.pdfDownloadUrl || '');
                              setCopiedArtbookLinkId(artbook.id);
                              setTimeout(() => setCopiedArtbookLinkId(null), 2000);
                            }}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
                            title="Copier le lien"
                          >
                            {copiedArtbookLinkId === artbook.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleOpenEditArtbook(artbook, 'link')}
                          className="px-2 py-1 rounded-lg bg-purple-600/30 hover:bg-purple-600 text-purple-300 hover:text-white border border-purple-500/40 text-[10px] font-bold transition-all"
                        >
                          + Ajouter
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Actions Footer */}
                <div className="pt-4 border-t border-slate-800/80 flex items-center justify-between text-xs">
                  <button
                    onClick={() => openArtbookPage(artbook.id)}
                    className="flex items-center gap-1.5 text-slate-400 hover:text-white transition-colors cursor-pointer"
                    title="Voir sur la vitrine publique"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#ff8679]" />
                    <span>Vitrine & Aperçu</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenEditArtbook(artbook, 'covers')}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-purple-900/60 to-pink-900/60 hover:from-purple-800 hover:to-pink-800 text-purple-200 hover:text-white border border-purple-500/40 text-[11px] font-bold transition-all shadow-sm cursor-pointer"
                      title="Configurer l'Image 1 (Couverture) et l'Image 2 (Survol)"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-yellow-300" />
                      <span>2 Couvertures</span>
                    </button>

                    <button
                      onClick={() => handleOpenEditArtbook(artbook, 'link')}
                      className="p-2 rounded-xl bg-purple-950/40 hover:bg-purple-900/60 text-purple-300 border border-purple-800/40 transition-colors cursor-pointer"
                      title="Gérer le lien de téléchargement direct"
                    >
                      <LinkIcon className="w-3.5 h-3.5" />
                    </button>

                    <button
                      onClick={() => handleOpenEditArtbook(artbook, 'general')}
                      className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-200 hover:text-white transition-colors cursor-pointer"
                      title="Modifier l'artbook"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>

                    <button
                      onClick={() => {
                        setDeleteConfirmId(artbook.id);
                        setDeleteType('artbook');
                      }}
                      className="p-2 rounded-xl bg-rose-950/40 hover:bg-rose-950/80 text-rose-400 hover:text-rose-200 border border-rose-800/40 transition-colors cursor-pointer"
                      title="Supprimer l'artbook"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ======================================================== */}
      {/* 2B. MERCH MANAGEMENT VIEW (WIL SOLEIL K)                 */}
      {/* ======================================================== */}
      {activeSubTab === 'merch' && artists[0] && (
        <AdminArtistMerchTab
          artist={artists[0]}
          onSaveArtist={updateArtist}
          onAddLwsFile={addLwsFile}
        />
      )}

      {/* ======================================================== */}
      {/* 2C. EXCLU PREMIUM + MANAGEMENT VIEW (WIL SOLEIL K)       */}
      {/* ======================================================== */}
      {activeSubTab === 'premium' && artists[0] && (
        <AdminArtistPremiumTab
          artist={artists[0]}
          onSaveArtist={updateArtist}
          onAddLwsFile={addLwsFile}
        />
      )}

      {/* ======================================================== */}
      {/* 3. DOWNLOADS & PURCHASES ACTIVITY VIEW */}
      {/* ======================================================== */}
      {activeSubTab === 'activity' && (
        <div className="space-y-6">
          {/* Purchases Table */}
          <div className="p-6 rounded-2xl bg-[#11121c] border border-slate-800 space-y-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-amber-400" />
              <span>Achats & Commandes Paystack / Mobile Money ({artbookPurchases.length})</span>
            </h3>

            {artbookPurchases.length === 0 ? (
              <div className="text-xs text-slate-400 py-6 text-center">
                Aucune transaction d'artbook enregistrée pour le moment.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-300">
                  <thead className="bg-slate-900/60 text-slate-400 font-bold uppercase text-[10px] border-b border-slate-800">
                    <tr>
                      <th className="p-3">Référence</th>
                      <th className="p-3">Artbook</th>
                      <th className="p-3">Client</th>
                      <th className="p-3">Contact</th>
                      <th className="p-3">Passerelle</th>
                      <th className="p-3">Montant</th>
                      <th className="p-3">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {artbookPurchases.map(p => (
                      <tr key={p.id} className="hover:bg-slate-900/40">
                        <td className="p-3 font-mono font-bold text-white">{p.paymentReference}</td>
                        <td className="p-3 font-semibold text-slate-200">{p.artbookTitle}</td>
                        <td className="p-3">{p.userName}</td>
                        <td className="p-3 text-[11px] text-slate-400">{p.userEmail} • {p.userPhone}</td>
                        <td className="p-3 uppercase font-bold text-slate-400">{p.paymentGateway}</td>
                        <td className="p-3 font-bold text-amber-400">{formatPriceXofWithEur(p.priceXof || 0)}</td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            p.status === 'completed' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'
                          }`}>
                            {p.status === 'completed' ? 'Validé' : 'En attente'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Downloads Table */}
          <div className="p-6 rounded-2xl bg-[#11121c] border border-slate-800 space-y-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Download className="w-5 h-5 text-emerald-400" />
              <span>Formulaires de Téléchargement Gratuit ({artbookDownloads.length})</span>
            </h3>

            {artbookDownloads.length === 0 ? (
              <div className="text-xs text-slate-400 py-6 text-center">
                Aucun formulaire de téléchargement gratuit enregistré pour le moment.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-300">
                  <thead className="bg-slate-900/60 text-slate-400 font-bold uppercase text-[10px] border-b border-slate-800">
                    <tr>
                      <th className="p-3">Artbook</th>
                      <th className="p-3">Nom & Prénom</th>
                      <th className="p-3">Adresse Email</th>
                      <th className="p-3">Téléphone</th>
                      <th className="p-3">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {artbookDownloads.map(d => (
                      <tr key={d.id} className="hover:bg-slate-900/40">
                        <td className="p-3 font-semibold text-white">{d.artbookTitle}</td>
                        <td className="p-3">{d.userName}</td>
                        <td className="p-3 text-slate-400">{d.userEmail}</td>
                        <td className="p-3 font-mono">{d.userPhone || '—'}</td>
                        <td className="p-3 text-[11px] text-slate-500">{new Date(d.downloadedAt).toLocaleDateString('fr-FR')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: EDIT / CREATE ARTIST */}
      {/* ======================================================== */}
      {artistModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in">
          <div className="relative w-full max-w-2xl rounded-3xl bg-[#12131d] border border-slate-800 shadow-2xl p-6 sm:p-8 text-slate-100 max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setArtistModalOpen(false)}
              className="absolute top-5 right-5 p-2 rounded-xl text-slate-400 hover:text-white bg-slate-900 border border-slate-800"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-xl font-black text-white mb-6 font-almodobar flex items-center gap-2">
              <Palette className="w-5 h-5 text-purple-400" />
              <span>{editingArtist ? 'Modifier l\'Artiste' : 'Ajouter un Nouvel Artiste'}</span>
            </h3>

            <form onSubmit={handleSaveArtist} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Nom de l'artiste <span className="text-purple-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={artistForm.name}
                    onChange={e => setArtistForm({ ...artistForm, name: e.target.value })}
                    placeholder="Ex: Kofi Mensah"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 focus:border-purple-500 text-sm text-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Pays d'origine
                  </label>
                  <input
                    type="text"
                    value={artistForm.country}
                    onChange={e => setArtistForm({ ...artistForm, country: e.target.value })}
                    placeholder="Ex: Sénégal"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 focus:border-purple-500 text-sm text-white focus:outline-none"
                  />
                </div>
              </div>

              {/* Photo de profil principale */}
              <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label className="block text-xs font-bold text-white">
                      Photo de Profil Principale <span className="text-purple-400">*</span>
                    </label>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Affichée dans la grille des artistes et utilisée par défaut dans l'en-tête.
                    </p>
                  </div>
                  <label className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs cursor-pointer transition-all shadow-md shadow-purple-600/20 shrink-0">
                    {isUploadingArtistPhoto ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>{isUploadingArtistPhoto ? 'Transfert...' : 'Téléverser photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={isUploadingArtistPhoto}
                      onChange={handleUploadArtistPhoto}
                      className="hidden"
                    />
                  </label>
                </div>
                <div className="flex items-center gap-3">
                  <img
                    src={normalizeImageUrl(artistForm.photoUrl, 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=600&q=80')}
                    alt="Photo de profil"
                    referrerPolicy="no-referrer"
                    onError={e => {
                      (e.currentTarget as HTMLImageElement).src = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=600&q=80';
                    }}
                    className="w-14 h-14 rounded-full object-cover border border-slate-700 shrink-0 bg-slate-950"
                  />
                  <input
                    type="text"
                    required
                    value={artistForm.photoUrl}
                    onChange={e => setArtistForm({ ...artistForm, photoUrl: e.target.value })}
                    placeholder="https://..."
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-purple-500 text-xs text-white focus:outline-none"
                  />
                </div>
                {artistPhotoUploadStatus && (
                  <p className="text-[11px] text-purple-300 font-medium">
                    {artistPhotoUploadStatus}
                  </p>
                )}
              </div>

              {/* Section En-tête & Bannière de la Page Artiste */}
              <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-4">
                {/* Photo Circulaire spécifique à la bannière */}
                <div className="space-y-2.5 pb-4 border-b border-slate-800/80">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <User className="w-4 h-4 text-purple-400 shrink-0" />
                        <label className="text-xs font-bold text-white">
                          Photo Circulaire de la Bannière (Page Artiste)
                        </label>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            artistForm.bannerAvatarUrl.trim()
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                              : 'bg-slate-800 text-slate-400 border border-slate-700'
                          }`}
                        >
                          {artistForm.bannerAvatarUrl.trim() ? 'Personnalisée' : 'Photo principale'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Avatar rond affiché avant le nom dans la bannière. Laissez vide pour réutiliser la photo principale.
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {artistForm.bannerAvatarUrl.trim() && (
                        <button
                          type="button"
                          onClick={async () => {
                            setArtistForm(prev => ({ ...prev, bannerAvatarUrl: '' }));
                            if (editingArtist) {
                              const ok = await updateArtist(editingArtist.id, { bannerAvatarUrl: '' });
                              if (ok) {
                                setEditingArtist(prev => (prev ? { ...prev, bannerAvatarUrl: '' } : null));
                                setArtistBannerAvatarUploadStatus('Photo circulaire réinitialisée sur la photo principale.');
                              }
                            } else {
                              setArtistBannerAvatarUploadStatus('Photo circulaire réinitialisée sur la photo principale.');
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-bold border border-slate-700 transition-colors cursor-pointer"
                          title="Réutiliser la photo principale"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Photo principale</span>
                        </button>
                      )}

                      <label className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs cursor-pointer transition-all shadow-md shadow-purple-600/20">
                        {isUploadingBannerAvatar ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>{isUploadingBannerAvatar ? 'Transfert...' : 'Téléverser'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={isUploadingBannerAvatar}
                          onChange={handleUploadArtistBannerAvatar}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <img
                      src={normalizeImageUrl(
                        artistForm.bannerAvatarUrl || artistForm.photoUrl,
                        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=600&q=80'
                      )}
                      alt="Aperçu photo circulaire"
                      referrerPolicy="no-referrer"
                      onError={e => {
                        (e.currentTarget as HTMLImageElement).src = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=600&q=80';
                      }}
                      className="w-14 h-14 rounded-full object-cover border border-slate-700 shrink-0 bg-slate-950"
                    />
                    <input
                      type="text"
                      value={artistForm.bannerAvatarUrl}
                      onChange={e => setArtistForm({ ...artistForm, bannerAvatarUrl: e.target.value })}
                      placeholder="https://... (laisser vide pour utiliser la photo principale)"
                      className="flex-1 px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-purple-500 text-xs text-white focus:outline-none"
                    />
                  </div>
                  {artistBannerAvatarUploadStatus && (
                    <p className="text-[11px] text-purple-300 font-medium">
                      {artistBannerAvatarUploadStatus}
                    </p>
                  )}
                </div>

                {/* Image d'arrière-plan de la bannière */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <ImageIcon className="w-4 h-4 text-purple-400 shrink-0" />
                      <label className="text-xs font-bold text-white">
                        Image de Bannière (Page Artiste)
                      </label>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          artistForm.bannerUrl.trim()
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                            : 'bg-slate-800 text-slate-400 border border-slate-700'
                        }`}
                      >
                        {artistForm.bannerUrl.trim() ? 'Personnalisée' : 'Par défaut'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Grand visuel d'en-tête affiché en haut de la fiche de l'artiste. Format paysage recommandé (1920 × 640 px).
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {artistForm.bannerUrl.trim() && (
                      <button
                        type="button"
                        onClick={async () => {
                          setArtistForm(prev => ({ ...prev, bannerUrl: '' }));
                          if (editingArtist) {
                            const ok = await updateArtist(editingArtist.id, { bannerUrl: '' });
                            if (ok) {
                              setEditingArtist(prev => (prev ? { ...prev, bannerUrl: '' } : null));
                              setArtistBannerUploadStatus('Bannière réinitialisée sur l\'image par défaut.');
                            }
                          } else {
                            setArtistBannerUploadStatus('Bannière réinitialisée sur l\'image par défaut.');
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-bold border border-slate-700 transition-colors cursor-pointer"
                        title="Revenir à la bannière par défaut"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Par défaut</span>
                      </button>
                    )}

                    <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs cursor-pointer transition-all shadow-md shadow-purple-600/20">
                      {isUploadingArtistBanner ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>{isUploadingArtistBanner ? 'Transfert...' : 'Téléverser'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={isUploadingArtistBanner}
                        onChange={handleUploadArtistBanner}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                {/* Aperçu grand format en direct */}
                <div className="relative w-full h-32 sm:h-36 rounded-xl overflow-hidden border border-slate-800 bg-black">
                  <img
                    src={normalizeImageUrl(artistForm.bannerUrl, '/assets/aistudio/B_b43464f2.png')}
                    alt="Aperçu bannière de l'artiste"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center"
                    onError={e => {
                      (e.currentTarget as HTMLImageElement).src = '/assets/aistudio/B_b43464f2.png';
                    }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-black/15" />
                  <div className="absolute inset-0 flex items-center px-4 sm:px-6 pointer-events-none">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <img
                        src={normalizeImageUrl(
                          artistForm.bannerAvatarUrl || artistForm.photoUrl,
                          'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=600&q=80'
                        )}
                        alt=""
                        referrerPolicy="no-referrer"
                        onError={e => {
                          (e.currentTarget as HTMLImageElement).src = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=600&q=80';
                        }}
                        className="w-16 h-16 sm:w-20 sm:h-20 rounded-full object-cover shadow-xl shrink-0 bg-zinc-900"
                      />
                      <div className="min-w-0">
                        <span className="block text-[9px] uppercase tracking-widest text-purple-300 font-bold mb-0.5">
                          Aperçu en-tête public
                        </span>
                        <span className="block text-sm sm:text-lg font-black uppercase tracking-tight text-white truncate">
                          {artistForm.name.trim() || 'Nom de l\'artiste'}
                        </span>
                        <span className="block text-[11px] text-white/85 whitespace-pre-line line-clamp-2 max-w-md mt-0.5 leading-snug">
                          {artistForm.bio.trim() || artistForm.featuredSeriesTitle.trim() || artistForm.name.trim() || 'Sous-titre de l\'artiste'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Saisie manuelle d'URL de bannière */}
                <div>
                  <input
                    type="text"
                    value={artistForm.bannerUrl}
                    onChange={e => setArtistForm({ ...artistForm, bannerUrl: e.target.value })}
                    placeholder="https://ozibd.net/uploads/banners/... (laisser vide pour la bannière par défaut)"
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-purple-500 text-xs text-white focus:outline-none"
                  />
                  {artistBannerUploadStatus && (
                    <p className="text-[11px] text-purple-300 mt-1.5 font-medium">
                      {artistBannerUploadStatus}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-bold text-slate-300">
                    Biographie / Démarche artistique
                  </label>
                  <button
                    type="button"
                    onClick={handleInsertBioLineBreak}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-purple-600/30 text-slate-200 hover:text-purple-200 border border-slate-700 hover:border-purple-500/40 text-[11px] font-semibold transition-colors cursor-pointer"
                    title="Insérer un retour à la ligne à la position du curseur"
                  >
                    <CornerDownLeft className="w-3 h-3 text-purple-400" />
                    <span>Aller à la ligne</span>
                  </button>
                </div>
                <textarea
                  ref={bioTextareaRef}
                  rows={5}
                  value={artistForm.bio}
                  onChange={e => setArtistForm({ ...artistForm, bio: e.target.value })}
                  onKeyDown={e => e.stopPropagation()}
                  placeholder="Présentation de l'artiste, de son style et de ses inspirations...&#10;Appuyez sur Entrée pour aller à la ligne."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 focus:border-purple-500 text-sm text-white focus:outline-none resize-y whitespace-pre-wrap leading-relaxed"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Appuyez sur <span className="text-slate-200 font-semibold">Entrée</span> ou cliquez sur <span className="text-purple-300 font-semibold">Aller à la ligne</span> pour structurer le texte sur plusieurs lignes.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Spécialités & Styles
                </label>
                <div className="flex flex-wrap gap-2 mb-2">
                  {artistForm.specialties.map(spec => (
                    <span key={spec} className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs flex items-center gap-1.5 text-slate-200">
                      <span>{spec}</span>
                      <button 
                        type="button" 
                        onClick={() => setArtistForm({ ...artistForm, specialties: artistForm.specialties.filter(s => s !== spec) })}
                        className="hover:text-rose-400"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newSpecialtyInput}
                    onChange={e => setNewSpecialtyInput(e.target.value)}
                    placeholder="Ajouter une spécialité (ex: Action, Mecha)..."
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (newSpecialtyInput.trim() && !artistForm.specialties.includes(newSpecialtyInput.trim())) {
                        setArtistForm({ ...artistForm, specialties: [...artistForm.specialties, newSpecialtyInput.trim()] });
                        setNewSpecialtyInput('');
                      }
                    }}
                    className="px-3 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold"
                  >
                    Ajouter
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Univers ou Série Phare
                </label>
                <input
                  type="text"
                  value={artistForm.featuredSeriesTitle}
                  onChange={e => setArtistForm({ ...artistForm, featuredSeriesTitle: e.target.value })}
                  placeholder="Ex: La Légende de Kemet"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 focus:border-purple-500 text-sm text-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1 flex items-center gap-1">
                    <Youtube className="w-3 h-3 text-red-500" />
                    <span>YouTube URL</span>
                  </label>
                  <input
                    type="text"
                    value={artistForm.youtube}
                    onChange={e => setArtistForm({ ...artistForm, youtube: e.target.value })}
                    placeholder="https://youtube.com/@..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 focus:border-red-500 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">Instagram URL</label>
                  <input
                    type="text"
                    value={artistForm.instagram}
                    onChange={e => setArtistForm({ ...artistForm, instagram: e.target.value })}
                    placeholder="https://instagram.com/..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 focus:border-pink-500 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">Twitter / X URL</label>
                  <input
                    type="text"
                    value={artistForm.twitter}
                    onChange={e => setArtistForm({ ...artistForm, twitter: e.target.value })}
                    placeholder="https://twitter.com/..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 focus:border-sky-500 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">Artstation URL</label>
                  <input
                    type="text"
                    value={artistForm.artstation}
                    onChange={e => setArtistForm({ ...artistForm, artstation: e.target.value })}
                    placeholder="https://artstation.com/..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 focus:border-cyan-500 text-xs text-white"
                  />
                </div>
              </div>

              {artistSaveError && (
                <div className="p-3.5 rounded-2xl bg-rose-950/70 border border-rose-500/60 text-rose-100 text-xs">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span className="font-bold leading-relaxed">{artistSaveError}</span>
                  </div>
                </div>
              )}

              <div className="pt-4 flex justify-end gap-3">
                <button
                  type="button"
                  disabled={isSavingArtist}
                  onClick={() => setArtistModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isSavingArtist || isUploadingArtistBanner || isUploadingArtistPhoto || isUploadingBannerAvatar}
                  className="px-6 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold shadow-lg shadow-purple-600/20 disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
                >
                  {isSavingArtist && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {isSavingArtist
                      ? 'Enregistrement...'
                      : (editingArtist ? 'Enregistrer les modifications' : 'Créer l\'Artiste')}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: EDIT / CREATE ARTBOOK */}
      {/* ======================================================== */}
      {artbookModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in">
          <div className="relative w-full max-w-2xl rounded-3xl bg-[#12131d] border border-slate-800 shadow-2xl p-6 sm:p-8 text-slate-100 max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setArtbookModalOpen(false)}
              className="absolute top-5 right-5 p-2 rounded-xl text-slate-400 hover:text-white bg-slate-900 border border-slate-800"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-xl font-black text-white mb-4 font-almodobar flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-[#ff8679]" />
              <span>{editingArtbook ? 'Modifier l\'Artbook' : 'Publier un Nouvel Artbook'}</span>
            </h3>

            {/* TAB NAVIGATION IN MODAL - 4 EXPLICIT TABS */}
            <div className="flex items-center gap-2 border-b border-slate-800 pb-3 mb-5 overflow-x-auto">
              <button
                type="button"
                onClick={() => setArtbookModalTab('general')}
                className={`px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shrink-0 ${
                  artbookModalTab === 'general'
                    ? 'bg-[#ff8679] text-white shadow-md'
                    : 'text-slate-400 hover:text-white hover:bg-slate-900 border border-transparent'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>1. Infos & Prix</span>
              </button>

              <button
                type="button"
                onClick={() => setArtbookModalTab('covers')}
                className={`px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shrink-0 border ${
                  artbookModalTab === 'covers'
                    ? 'bg-gradient-to-r from-purple-600 via-pink-600 to-purple-600 text-white border-purple-400 shadow-md shadow-purple-600/30'
                    : 'text-purple-300 hover:text-white hover:bg-purple-950/40 border-purple-800/50 bg-purple-950/20'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-yellow-300" />
                <span>2. 🌟 Deux Couvertures (Survol)</span>
                <span className="px-1.5 py-0.2 rounded-md bg-white/20 text-[9px] font-black uppercase tracking-wider text-white">
                  2 Vues
                </span>
              </button>

              <button
                type="button"
                onClick={() => setArtbookModalTab('preview')}
                className={`px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shrink-0 ${
                  artbookModalTab === 'preview'
                    ? 'bg-[#ff8679] text-white shadow-md'
                    : 'text-slate-400 hover:text-white hover:bg-slate-900 border border-transparent'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>3. Aperçus HD (5)</span>
              </button>

              <button
                type="button"
                onClick={() => setArtbookModalTab('link')}
                className={`px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shrink-0 border ${
                  artbookModalTab === 'link'
                    ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30 border-purple-400'
                    : 'text-purple-300 hover:text-white hover:bg-purple-950/40 border-purple-800/40'
                }`}
              >
                <LinkIcon className="w-3.5 h-3.5" />
                <span>4. Onglet Lien (Téléchargement)</span>
                {artbookForm.downloadUrl ? (
                  <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" title="Lien configuré" />
                ) : (
                  <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" title="Non configuré" />
                )}
              </button>
            </div>

            <form onSubmit={handleSaveArtbook} className="space-y-4">
              
              {/* TAB 1: GENERAL & PRICING */}
              {artbookModalTab === 'general' && (
                <div className="space-y-4 animate-in fade-in duration-150">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        Titre de l'artbook <span className="text-[#ff8679]">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={artbookForm.title}
                        onChange={e => setArtbookForm({ ...artbookForm, title: e.target.value })}
                        placeholder="Ex: Chroniques Célestes de Kemet"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 focus:border-[#ff8679] text-sm text-white focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        Artiste auteur <span className="text-[#ff8679]">*</span>
                      </label>
                      <select
                        value={artbookForm.artistId}
                        onChange={e => {
                          const selected = artists.find(a => a.id === e.target.value);
                          setArtbookForm({ 
                            ...artbookForm, 
                            artistId: e.target.value,
                            artistName: selected?.name || ''
                          });
                        }}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 focus:border-[#ff8679] text-sm text-white focus:outline-none"
                      >
                        {artists.map(a => (
                          <option key={a.id} value={a.id}>{a.name} ({a.country})</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      Description & Présentation
                    </label>
                    <textarea
                      rows={3}
                      value={artbookForm.description}
                      onChange={e => setArtbookForm({ ...artbookForm, description: e.target.value })}
                      placeholder="Détaillez le contenu de ce recueil d'art, planches préparatoires, décors..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 focus:border-[#ff8679] text-sm text-white focus:outline-none"
                    />
                  </div>

                  {/* DOUBLE COUVERTURE INTERACTIVE (Effet Survol Instantané) */}
                  <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-950 via-purple-950/20 to-slate-950 border border-purple-500/40 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800/80 pb-2.5">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-r from-[#ff8679] to-purple-500 animate-pulse" />
                        <span className="text-xs font-bold text-white uppercase tracking-wider">
                          Deux Images de Couverture (Effet Survol Boutique & Galerie)
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold text-purple-400 bg-purple-500/10 px-2 py-0.5 rounded-full border border-purple-500/20">
                          0ms de latence
                        </span>
                        <button
                          type="button"
                          onClick={() => setArtbookModalTab('covers')}
                          className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-bold text-[10px] transition-all cursor-pointer shadow-sm shadow-purple-600/30 flex items-center gap-1"
                        >
                          <Sparkles className="w-3 h-3 text-yellow-300" />
                          <span>Ouvrir l'Onglet 2 Couvertures →</span>
                        </button>
                      </div>
                    </div>

                    {/* Image 1 : Couverture Principale */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <label className="font-bold text-slate-200 flex items-center gap-1.5">
                          <span className="w-4 h-4 rounded bg-white/10 text-white font-mono text-[10px] flex items-center justify-center font-bold">1</span>
                          <span>Image 1 : Couverture Principale (Par défaut) <span className="text-[#ff8679]">*</span></span>
                        </label>
                        <span className="text-[11px] text-slate-400">Vue par défaut sur le site</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <input
                          type="text"
                          required
                          value={artbookForm.coverUrl}
                          onChange={e => setArtbookForm({ ...artbookForm, coverUrl: e.target.value })}
                          placeholder="https://..."
                          className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 focus:border-[#ff8679] text-xs text-white focus:outline-none"
                        />
                        {artbookForm.coverUrl && (
                          <div className="relative group shrink-0">
                            <img src={artbookForm.coverUrl} alt="Couverture 1" className="w-12 h-14 object-cover rounded-lg border border-slate-700 shadow-md" />
                            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 text-black text-[9px] font-black flex items-center justify-center">1</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Image 2 : Couverture Alternative au survol */}
                    <div className="space-y-2 pt-2.5 border-t border-slate-800/60">
                      <div className="flex items-center justify-between text-xs">
                        <label className="font-bold text-slate-200 flex items-center gap-1.5">
                          <span className="w-4 h-4 rounded bg-purple-500/20 text-purple-300 font-mono text-[10px] flex items-center justify-center font-bold">2</span>
                          <span>Image 2 : Couverture Alternative au Survol <span className="text-purple-400 font-normal text-[11px]">(Vinyle, CD, vue ouverte)</span></span>
                        </label>
                        <span className="text-[11px] text-purple-400 font-semibold">Affichée immédiatement au survol</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <input
                          type="text"
                          value={artbookForm.alternateCoverUrl}
                          onChange={e => setArtbookForm({ ...artbookForm, alternateCoverUrl: e.target.value })}
                          placeholder="URL de la 2ème vue (ex: vinyle sorti de pochette, CD, vue ouverte)..."
                          className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 focus:border-purple-400 text-xs text-white focus:outline-none"
                        />
                        {artbookForm.alternateCoverUrl ? (
                          <div className="relative group shrink-0">
                            <img src={artbookForm.alternateCoverUrl} alt="Couverture 2" className="w-12 h-14 object-cover rounded-lg border border-purple-500/60 shadow-md" />
                            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-purple-500 text-white text-[9px] font-black flex items-center justify-center">2</span>
                          </div>
                        ) : (
                          <div className="w-12 h-14 rounded-lg border border-dashed border-slate-700 flex flex-col items-center justify-center text-[9px] text-slate-500 text-center shrink-0">
                            <span>Optionnel</span>
                          </div>
                        )}
                      </div>

                      {/* Suggestions rapides de visuels alternatifs */}
                      <div className="pt-1">
                        <span className="text-[11px] font-semibold text-slate-400 block mb-1.5">Presets rapides pour l'image 2 :</span>
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            { label: '💿 Vinyle Splatter Toffee', url: 'https://images.unsplash.com/photo-1603048588665-791ca8aea617?auto=format&fit=crop&w=900&q=80' },
                            { label: '🎵 Vinyle Noir 180g', url: 'https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?auto=format&fit=crop&w=900&q=80' },
                            { label: '📀 CD Digipack', url: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=900&q=80' },
                            { label: '📖 Carnet Ouvert', url: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=900&q=80' },
                          ].map((preset, pIdx) => (
                            <button
                              key={pIdx}
                              type="button"
                              onClick={() => setArtbookForm({ ...artbookForm, alternateCoverUrl: preset.url })}
                              className={`text-[10px] px-2.5 py-1 rounded-lg border transition-all cursor-pointer ${
                                artbookForm.alternateCoverUrl === preset.url
                                  ? 'bg-purple-600 text-white border-purple-400 font-bold shadow-sm'
                                  : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-700/80 hover:text-white'
                              }`}
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Test interactif du survol */}
                      <div className="mt-3 p-3 rounded-xl bg-slate-900/90 border border-slate-800/90 flex items-center justify-between gap-4">
                        <div className="space-y-0.5">
                          <div className="text-xs font-bold text-white flex items-center gap-1.5">
                            <Eye className="w-3.5 h-3.5 text-purple-400" />
                            <span>Simulateur interactif du survol :</span>
                          </div>
                          <p className="text-[11px] text-slate-400">
                            Passez votre curseur sur la vignette pour prévisualiser l'alternance instantanée.
                          </p>
                        </div>

                        {/* Cadre de simulation avec switch 0ms */}
                        <div
                          onMouseEnter={() => setModalHoverActive(true)}
                          onMouseLeave={() => setModalHoverActive(false)}
                          className="relative w-20 h-24 rounded-lg overflow-hidden border-2 border-purple-500/60 cursor-pointer shadow-lg shrink-0 bg-black group"
                          title="Survolez avec la souris pour tester le changement immédiat"
                        >
                          <img
                            src={
                              modalHoverActive && artbookForm.alternateCoverUrl
                                ? artbookForm.alternateCoverUrl
                                : (artbookForm.coverUrl || 'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=900&q=80')
                            }
                            alt="Aperçu du survol"
                            className="w-full h-full object-cover"
                          />
                          <div className={`absolute bottom-0 inset-x-0 py-0.5 text-[8px] font-black uppercase text-center tracking-wider transition-colors ${
                            modalHoverActive && artbookForm.alternateCoverUrl
                              ? 'bg-purple-600 text-white'
                              : 'bg-black/80 text-slate-300'
                          }`}>
                            {modalHoverActive && artbookForm.alternateCoverUrl ? 'Vue 2 (Survol)' : 'Vue 1 (Défaut)'}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        Prix (FCFA) — <span className="text-emerald-400">0 = Gratuit</span>
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="100"
                        value={artbookForm.price}
                        onChange={e => setArtbookForm({ ...artbookForm, price: Number(e.target.value), isFree: Number(e.target.value) === 0 })}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white font-bold"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        Nombre de pages
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={artbookForm.pageCount}
                        onChange={e => setArtbookForm({ ...artbookForm, pageCount: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        Taille du fichier
                      </label>
                      <input
                        type="text"
                        value={artbookForm.fileSizeFormatted}
                        onChange={e => setArtbookForm({ ...artbookForm, fileSizeFormatted: e.target.value })}
                        placeholder="Ex: 48 Mo"
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: DEDICATED DEUX COUVERTURES (EFFET SURVOL INSTANTANÉ 0MS) */}
              {artbookModalTab === 'covers' && (
                <div className="space-y-4 animate-in fade-in duration-150">
                  <div className="p-4 rounded-2xl bg-gradient-to-r from-purple-950/60 via-slate-900 to-slate-950 border border-purple-500/40 text-purple-200 text-xs leading-relaxed flex items-start gap-3">
                    <Sparkles className="w-5 h-5 text-yellow-300 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold text-white mb-0.5 flex items-center gap-2">
                        <span>Studio Double Couverture (Effet Survol Instantané)</span>
                        <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">0ms de latence</span>
                      </div>
                      <p className="text-[11px] text-slate-300">
                        Chaque artbook dispose de <strong>deux visuels</strong> : l'Image 1 est affichée par défaut, et l'Image 2 (vinyle sorti de pochette, CD collector, carnet ouvert) remplace immédiatement la première dès le survol ou le tap sur mobile.
                      </p>
                    </div>
                  </div>

                  {/* Image 1: Couverture Principale */}
                  <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <label className="font-bold text-slate-100 flex items-center gap-2">
                        <span className="w-5 h-5 rounded-md bg-white/10 text-white font-mono text-[11px] flex items-center justify-center font-bold">1</span>
                        <span>Image 1 : Couverture Principale (Vue Normale) <span className="text-[#ff8679]">*</span></span>
                      </label>
                      <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                        Vue par défaut
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Cette image s'affiche dans la galerie artistes et la boutique de l'artiste.
                    </p>
                    <div className="flex items-center gap-3">
                      <input
                        type="url"
                        required
                        value={artbookForm.coverUrl}
                        onChange={e => setArtbookForm({ ...artbookForm, coverUrl: e.target.value })}
                        placeholder="https://..."
                        className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 focus:border-[#ff8679] text-xs text-white focus:outline-none"
                      />
                      {artbookForm.coverUrl && (
                        <div className="relative group shrink-0">
                          <img 
                            src={artbookForm.coverUrl} 
                            alt="Couverture 1" 
                            className="w-14 h-16 object-cover rounded-xl border border-slate-700 shadow-md" 
                          />
                          <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-emerald-500 text-black text-[10px] font-black flex items-center justify-center shadow">
                            1
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Image 2: Couverture Alternative au survol */}
                  <div className="p-4 rounded-2xl bg-slate-950/80 border border-purple-500/30 space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <label className="font-bold text-slate-100 flex items-center gap-2">
                        <span className="w-5 h-5 rounded-md bg-purple-500/30 text-purple-300 font-mono text-[11px] flex items-center justify-center font-bold">2</span>
                        <span>Image 2 : Couverture Alternative (Vinyle, CD, Vue Ouverte)</span>
                      </label>
                      <span className="text-[10px] font-bold text-purple-300 bg-purple-500/20 px-2 py-0.5 rounded-full border border-purple-500/30">
                        Survol Instantané 0ms
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Cette image remplace la première à la milliseconde près lorsque le visiteur passe son curseur sur le produit.
                    </p>
                    <div className="flex items-center gap-3">
                      <input
                        type="url"
                        value={artbookForm.alternateCoverUrl}
                        onChange={e => setArtbookForm({ ...artbookForm, alternateCoverUrl: e.target.value })}
                        placeholder="URL de la 2ème vue (ex: vinyle sorti de pochette, CD, vue éclatée)..."
                        className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 focus:border-purple-400 text-xs text-white focus:outline-none"
                      />
                      {artbookForm.alternateCoverUrl ? (
                        <div className="relative group shrink-0">
                          <img 
                            src={artbookForm.alternateCoverUrl} 
                            alt="Couverture 2" 
                            className="w-14 h-16 object-cover rounded-xl border border-purple-500/60 shadow-md" 
                          />
                          <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-purple-500 text-white text-[10px] font-black flex items-center justify-center shadow">
                            2
                          </span>
                        </div>
                      ) : (
                        <div className="w-14 h-16 rounded-xl border border-dashed border-slate-700 flex flex-col items-center justify-center text-[9px] text-slate-500 text-center shrink-0">
                          <span>Optionnel</span>
                        </div>
                      )}
                    </div>

                    {/* Presets rapides en 1 clic */}
                    <div className="pt-1">
                      <span className="text-[11px] font-bold text-purple-300 block mb-1.5">
                        Presets rapides pour l'image 2 :
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { label: '💿 Vinyle Splatter Toffee', url: 'https://images.unsplash.com/photo-1603048588665-791ca8aea617?auto=format&fit=crop&w=900&q=80' },
                          { label: '🎵 Vinyle Noir 180g', url: 'https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?auto=format&fit=crop&w=900&q=80' },
                          { label: '📀 CD Digipack', url: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=900&q=80' },
                          { label: '📖 Carnet Ouvert', url: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=900&q=80' },
                        ].map((preset, pIdx) => (
                          <button
                            key={pIdx}
                            type="button"
                            onClick={() => setArtbookForm({ ...artbookForm, alternateCoverUrl: preset.url })}
                            className={`text-[10px] px-2.5 py-1.5 rounded-lg border transition-all cursor-pointer ${
                              artbookForm.alternateCoverUrl === preset.url
                                ? 'bg-purple-600 text-white border-purple-400 font-bold shadow-md shadow-purple-600/30'
                                : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-700/80 hover:text-white'
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Simulateur interactif de test direct */}
                    <div className="mt-3 p-3.5 rounded-xl bg-slate-900/90 border border-purple-500/30 flex items-center justify-between gap-4">
                      <div className="space-y-0.5">
                        <div className="text-xs font-bold text-white flex items-center gap-1.5">
                          <Eye className="w-4 h-4 text-purple-400" />
                          <span>Simulateur interactif du survol en direct :</span>
                        </div>
                        <p className="text-[11px] text-slate-300">
                          Survolez le cadre de droite avec votre souris ou touchez-le pour tester le basculement instantané 0ms.
                        </p>
                      </div>

                      <div
                        onMouseEnter={() => setModalHoverActive(true)}
                        onMouseLeave={() => setModalHoverActive(false)}
                        className="relative w-20 h-24 rounded-xl overflow-hidden border-2 border-purple-500/70 cursor-pointer shadow-xl shrink-0 bg-black group"
                        title="Survolez avec la souris pour tester le changement immédiat"
                      >
                        <img
                          src={
                            modalHoverActive && artbookForm.alternateCoverUrl
                              ? artbookForm.alternateCoverUrl
                              : (artbookForm.coverUrl || 'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=900&q=80')
                          }
                          alt="Aperçu du survol"
                          className="w-full h-full object-cover transition-none"
                        />
                        <div className={`absolute bottom-0 inset-x-0 py-0.5 text-[8px] font-black uppercase text-center tracking-wider transition-colors ${
                          modalHoverActive && artbookForm.alternateCoverUrl
                            ? 'bg-purple-600 text-white'
                            : 'bg-black/80 text-slate-300'
                        }`}>
                          {modalHoverActive && artbookForm.alternateCoverUrl ? 'Vue 2 (Survol)' : 'Vue 1 (Défaut)'}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: PREVIEW IMAGES */}
              {artbookModalTab === 'preview' && (
                <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-3 animate-in fade-in duration-150">
                  <div className="text-xs font-bold text-white flex items-center justify-between">
                    <span>Galerie d'Aperçu (Exactement 5 planches obligatoires) :</span>
                    <span className="text-[11px] text-slate-400">Haute Définition</span>
                  </div>

                  <div className="space-y-2">
                    {[0, 1, 2, 3, 4].map((index) => (
                      <div key={index} className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-slate-500 w-6">0{index + 1}</span>
                        <input
                          type="text"
                          required
                          value={artbookForm.previewImages[index]}
                          onChange={e => {
                            const updated = [...artbookForm.previewImages] as [string, string, string, string, string];
                            updated[index] = e.target.value;
                            setArtbookForm({ ...artbookForm, previewImages: updated });
                          }}
                          placeholder={`URL de la planche d'aperçu ${index + 1}...`}
                          className="flex-1 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
                        />
                        {artbookForm.previewImages[index] && (
                          <img 
                            src={artbookForm.previewImages[index]} 
                            alt="" 
                            className="w-7 h-7 object-cover rounded border border-slate-700 shrink-0" 
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 4: DEDICATED ONGLETS LIEN (TÉLÉCHARGEMENT DIRECT) */}
              {artbookModalTab === 'link' && (
                <div className="space-y-4 animate-in fade-in duration-150">
                  
                  {/* Explanatory banner */}
                  <div className="p-4 rounded-2xl bg-purple-950/40 border border-purple-800/60 text-purple-200 text-xs leading-relaxed flex items-start gap-3">
                    <Sparkles className="w-5 h-5 text-purple-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold text-white mb-1">Configuration des Liens de Téléchargement (PDF & EPUB)</div>
                      <span>
                        Les visiteurs choisissent toujours entre les deux formats <strong>1. PDF</strong> et <strong>2. EPUB</strong> après avoir saisi leur nom et leur adresse e-mail. Renseignez vos liens directs (LWS CDN, Google Drive...) ci-dessous ; si un lien est laissé vide, le site génère automatiquement le fichier officiel correspondant.
                      </span>
                    </div>
                  </div>

                  {/* Main PDF Link Input */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-bold text-white flex items-center gap-1.5">
                        <LinkIcon className="w-3.5 h-3.5 text-purple-400" />
                        <span>1. Lien direct PDF (optionnel) :</span>
                      </label>
                      {artbookForm.downloadUrl && (
                        <a
                          href={artbookForm.downloadUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] font-bold text-purple-400 hover:text-purple-300 flex items-center gap-1 underline"
                        >
                          <span>Tester le lien en direct</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="url"
                        value={artbookForm.downloadUrl}
                        onChange={e => setArtbookForm({ ...artbookForm, downloadUrl: e.target.value })}
                        placeholder="https://... (ex: https://ozibd.net/artbooks/mon-artbook.pdf)"
                        className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 focus:border-purple-500 text-sm text-white focus:outline-none font-mono"
                      />
                      {artbookForm.downloadUrl && (
                        <button
                          type="button"
                          onClick={() => setArtbookForm({ ...artbookForm, downloadUrl: '' })}
                          className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white"
                          title="Effacer le lien PDF"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Optional EPUB Link Input */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-bold text-white flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5 text-sky-400" />
                        <span>2. Lien direct EPUB (optionnel) :</span>
                      </label>
                      {artbookForm.epubDownloadUrl && (
                        <a
                          href={artbookForm.epubDownloadUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] font-bold text-sky-400 hover:text-sky-300 flex items-center gap-1 underline"
                        >
                          <span>Tester le lien EPUB</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="url"
                        value={artbookForm.epubDownloadUrl}
                        onChange={e => setArtbookForm({ ...artbookForm, epubDownloadUrl: e.target.value })}
                        placeholder="https://... (laisser vide pour générer automatiquement le fichier EPUB)"
                        className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 focus:border-sky-500 text-sm text-white focus:outline-none font-mono"
                      />
                      {artbookForm.epubDownloadUrl && (
                        <button
                          type="button"
                          onClick={() => setArtbookForm({ ...artbookForm, epubDownloadUrl: '' })}
                          className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white"
                          title="Effacer le lien EPUB"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Quick Preset Buttons */}
                  <div>
                    <span className="text-[11px] font-bold text-slate-400 block mb-1.5">
                      Raccourcis & Exemples d'hébergement :
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setArtbookForm({ ...artbookForm, downloadUrl: 'https://raw.githubusercontent.com/mozilla/pdf.js/master/web/compressed.tracemonkey-pldi-09.pdf' })}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[11px] text-slate-300 font-medium"
                      >
                        📄 Fichier PDF Démo
                      </button>
                      <button
                        type="button"
                        onClick={() => setArtbookForm({ ...artbookForm, downloadUrl: 'https://drive.google.com/uc?export=download&id=DEMO_ID' })}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[11px] text-slate-300 font-medium"
                      >
                        📁 Modèle Google Drive Direct
                      </button>
                      <button
                        type="button"
                        onClick={() => setArtbookForm({ ...artbookForm, downloadUrl: `https://ozibd.net/artbooks/${(artbookForm.title || 'recueil').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf` })}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[11px] text-slate-300 font-medium"
                      >
                        🌐 Modèle LWS CDN OZI
                      </button>
                    </div>
                  </div>

                  {/* Status Box */}
                  {(artbookForm.downloadUrl || artbookForm.epubDownloadUrl) ? (
                    <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-800/60 text-emerald-300 text-xs flex items-center gap-2.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                      <div>
                        <span className="font-bold">Lien(s) configuré(s) !</span> Après avoir renseigné son nom et son e-mail, l'internaute pourra choisir entre <strong>1. PDF</strong> et <strong>2. EPUB</strong> pour lancer immédiatement le téléchargement.
                      </div>
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-800/60 text-amber-300 text-xs flex items-center gap-2.5">
                      <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
                      <div>
                        <span className="font-bold">Aucun lien externe renseigné.</span> Le site proposera tout de même <strong>1. PDF</strong> et <strong>2. EPUB</strong> et générera automatiquement les deux formats officiels.
                      </div>
                    </div>
                  )}

                  {/* Google Drive / Cloud tip */}
                  <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800/80 text-[11px] text-slate-400 space-y-1">
                    <div className="font-bold text-slate-300">💡 Astuce Google Drive :</div>
                    <p>
                      Pour Google Drive, assurez-vous de partager le fichier en « Tous les utilisateurs disposant du lien : Lecteur ». Remplacez ensuite <code className="text-purple-300 font-mono">/file/d/ID/view</code> par <code className="text-emerald-300 font-mono">https://drive.google.com/uc?export=download&id=ID</code> pour que le téléchargement se lance automatiquement sans ouvrir la page Google Drive.
                    </p>
                  </div>
                </div>
              )}

              {artbookSaveError && (
                <div className="p-3.5 rounded-2xl bg-rose-950/70 border border-rose-500/60 text-rose-100 text-xs">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span className="font-bold leading-relaxed">{artbookSaveError}</span>
                  </div>
                </div>
              )}

              {/* MODAL FOOTER */}
              <div className="pt-4 border-t border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {artbookModalTab !== 'general' && (
                    <button
                      type="button"
                      onClick={() => {
                        if (artbookModalTab === 'link') setArtbookModalTab('preview');
                        else if (artbookModalTab === 'preview') setArtbookModalTab('covers');
                        else if (artbookModalTab === 'covers') setArtbookModalTab('general');
                      }}
                      className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-xs font-bold text-slate-300 cursor-pointer"
                    >
                      ← Étape précédente
                    </button>
                  )}
                  {artbookModalTab !== 'link' && (
                    <button
                      type="button"
                      onClick={() => {
                        if (artbookModalTab === 'general') setArtbookModalTab('covers');
                        else if (artbookModalTab === 'covers') setArtbookModalTab('preview');
                        else if (artbookModalTab === 'preview') setArtbookModalTab('link');
                      }}
                      className="px-3 py-2 rounded-xl bg-purple-950/60 hover:bg-purple-900/80 border border-purple-800/50 text-xs font-bold text-purple-200 cursor-pointer"
                    >
                      Étape suivante →
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={isSavingArtbook}
                    onClick={() => setArtbookModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingArtbook}
                    className="px-6 py-2.5 rounded-xl bg-[#ff8679] hover:bg-[#eb6e60] text-white text-xs font-bold shadow-lg shadow-[#ff8679]/20 cursor-pointer disabled:opacity-60 inline-flex items-center gap-2"
                  >
                    {isSavingArtbook && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>
                      {isSavingArtbook
                        ? 'Enregistrement...'
                        : (editingArtbook ? 'Enregistrer les modifications' : 'Publier l\'Artbook')}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* DELETE CONFIRMATION MODAL */}
      {/* ======================================================== */}
      {deleteConfirmId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in">
          <div className="w-full max-w-md rounded-2xl bg-[#12131d] border border-rose-800/60 p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-rose-500/20 text-rose-400 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>

            <h3 className="text-lg font-bold text-white">
              Confirmer la suppression ?
            </h3>

            <p className="text-xs text-slate-400">
              Cette action est irréversible. L'élément sera retiré du catalogue et synchronisé avec la base Firestore.
            </p>

            <div className="flex gap-3 justify-center pt-2">
              <button
                onClick={() => { setDeleteConfirmId(null); setDeleteType(null); }}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300"
              >
                Annuler
              </button>
              <button
                onClick={handleConfirmDelete}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-md shadow-rose-600/30"
              >
                Supprimer définitivement
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  ShoppingBag,
  Download,
  Youtube,
  Instagram,
  Twitter,
  X,
  Lock,
  ExternalLink,
  MessageCircle,
  Sparkles,
  Check,
  Loader2
} from 'lucide-react';
import { Artist, Artbook, Series, SeriesShopItem } from '../../types';
import { useData } from '../../context/DataContext';
import { normalizeImageUrl } from '../../utils/imageUtils';
import { formatPriceXofWithEur } from '../../utils/currency';
import { showAppToast } from '../common/AppToast';
import {
  checkWorkPremiumAccess,
  initiateArtistSubscription,
  initiateMerchPurchase
} from '../../services/paystackClientService';
import { isVipOwnerEmail } from '../../services/vipService';

export interface ArtistShopProduct {
  id: string;
  name: string;
  price: string;
  priceNumber: number;
  isFree: boolean;
  format: 'Vinyle' | 'CD' | 'Artbook' | 'Collector' | string;
  mainImage: string;
  alternateImage: string;
  description: string;
  editionBadge?: string;
  artbook?: Artbook;
}

interface PremiumPerkItem {
  id: string;
  title: string;
  image: string;
  imageFit: 'contain' | 'cover';
  bgClass: string;
  description: string;
}

interface MerchCardItem {
  id: string;
  title: string;
  image: string;
  priceLabel: string;
  priceCfa: number;
  priceEur?: number;
  description?: string;
  linkUrl?: string;
  sizes?: string[];
  seriesTitle?: string;
}

const PREMIUM_PERKS: PremiumPerkItem[] = [
  {
    id: 'histoire-inedite',
    title: 'Histoire inédite',
    image: '/assets/aistudio/Fichier_3_5f527663.png',
    imageFit: 'contain',
    bgClass: 'bg-white',
    description:
      "Accédez à des récits courts, spin-offs et planches exclusives introuvables ailleurs, publiés en avant-première pour les abonnés Premium +."
  },
  {
    id: 'communaute-privee',
    title: 'Communauté Privée',
    image: '/assets/aistudio/Fichier_4_fad285f4.png',
    imageFit: 'contain',
    bgClass: 'bg-white',
    description:
      "Rejoignez le cercle privé de l'artiste pour échanger directement, voter sur les prochains projets et participer aux sessions questions-réponses."
  },
  {
    id: 'galerie-privee',
    title: 'Galerie Privée',
    image: '/assets/aistudio/Fichier_2_e364b1a0.png',
    imageFit: 'cover',
    bgClass: 'bg-[#e6e6e6]',
    description:
      "Explorez les croquis préparatoires, encrages haute résolution, recherches de personnages et illustrations inédites directement issus des carnets de l'artiste."
  },
  {
    id: 'videos-exclu',
    title: 'Vidéos exclu',
    image: '/assets/aistudio/Fichier_1_0120993c.png',
    imageFit: 'cover',
    bgClass: 'bg-white',
    description:
      "Découvrez les coulisses de création en vidéo : speed-drawing, démonstrations d'encrage, commentaires de planches et vlogs d'atelier."
  }
];

const DEFAULT_MERCH_IMAGE = '/assets/aistudio/Fichier_5_43ec6081.png';

export const ArtistDetailPage: React.FC = () => {
  const {
    artists,
    artbooks,
    series,
    selectedArtistId,
    openArtbookPage,
    openOeuvrePage,
    openArtistVipPage,
    setViewMode,
    isCatalogHydrated,
    currentUser,
    adminAuth,
    openAuthModal,
    vipAccessRefreshKey,
  } = useData();

  // Find target artist by id, slug (case-insensitive), or slugified name
  const currentArtist = useMemo<Artist | null>(() => {
    if (!artists || artists.length === 0) return null;
    if (!selectedArtistId) return artists[0];

    const q = selectedArtistId.toLowerCase();
    const slugify = (v?: string) =>
      (v || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');

    return (
      artists.find(
        (a) =>
          a.id === selectedArtistId ||
          a.slug?.toLowerCase() === q ||
          slugify(a.name) === q
      ) || artists[0]
    );
  }, [artists, selectedArtistId]);

  // Real Artbooks / EPUBs for this artist
  const products = useMemo<ArtistShopProduct[]>(() => {
    if (!currentArtist) return [];

    const artistName = currentArtist.name;
    const relatedArtbooks = (artbooks || []).filter(
      (a) =>
        a.artistId === currentArtist.id ||
        a.artistName?.toLowerCase() === artistName.toLowerCase()
    );

    return relatedArtbooks.map((ab) => {
      const isFree = Boolean(ab.isFree || !ab.price || ab.price === 0);
      const priceStr = isFree ? 'Gratuit' : formatPriceXofWithEur(ab.price);
      const mainImg = normalizeImageUrl(ab.coverUrl);
      const altImg = ab.alternateCoverUrl ? normalizeImageUrl(ab.alternateCoverUrl) : mainImg;

      return {
        id: ab.id,
        name: `${artistName} - ${ab.title}`,
        price: priceStr,
        priceNumber: isFree ? 0 : ab.price,
        isFree,
        format: ab.tags?.[0] || 'Artbook & EPUB',
        mainImage: mainImg,
        alternateImage: altImg,
        description:
          ab.description ||
          `Édition exclusive conçue par ${artistName}. Comprend les illustrations haute définition et planches originales.`,
        editionBadge: isFree ? 'Téléchargement Libre' : 'Artbook & EPUB',
        artbook: ab
      };
    });
  }, [currentArtist, artbooks]);

  // Match all published works (Webtoon, Manga, Roman) created by this artist on the site
  const artistWorks = useMemo<Series[]>(() => {
    if (!currentArtist || !series || series.length === 0) return [];

    const normalizeText = (v?: string) =>
      (v || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();

    const normArtistName = normalizeText(currentArtist.name);
    const normArtistSlug = normalizeText(currentArtist.slug);
    const normFeaturedTitle = normalizeText(currentArtist.featuredSeriesTitle);

    const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const nameRegex =
      normArtistName.length >= 2
        ? new RegExp(`(?:^|\\s)${escapeRegex(normArtistName)}(?:\\s|$)`)
        : null;
    const slugRegex =
      normArtistSlug.length >= 2 && normArtistSlug !== normArtistName
        ? new RegExp(`(?:^|\\s)${escapeRegex(normArtistSlug)}(?:\\s|$)`)
        : null;

    const matchesCredit = (credit?: string): boolean => {
      if (!credit) return false;
      const normFull = normalizeText(credit);
      if (!normFull) return false;
      if (normArtistName && normFull === normArtistName) return true;
      if (normArtistSlug && normFull === normArtistSlug) return true;

      const tokens = credit
        .split(/[,/&+;]+|\s+(?:et|and|x|×)\s+/i)
        .map((t) => normalizeText(t))
        .filter(Boolean);

      if (
        tokens.some(
          (t) =>
            (normArtistName && t === normArtistName) ||
            (normArtistSlug && t === normArtistSlug)
        )
      ) {
        return true;
      }

      if (normArtistName.length >= 3 && nameRegex?.test(normFull)) return true;
      if (normArtistSlug.length >= 3 && slugRegex?.test(normFull)) return true;
      return false;
    };

    const seen = new Set<string>();
    return series
      .filter((s) => {
        if (!s || s.published === false || seen.has(s.id)) return false;
        const normTitle = normalizeText(s.title);
        const matches =
          matchesCredit(s.author) ||
          matchesCredit(s.artist) ||
          (Boolean(normFeaturedTitle) && normTitle === normFeaturedTitle);
        if (matches) {
          seen.add(s.id);
          return true;
        }
        return false;
      })
      .sort((a, b) => {
        const timeB =
          new Date(b.updatedAt || (b as { createdAt?: string }).createdAt || 0).getTime() ||
          (b.id?.startsWith('series-') ? Number(b.id.replace('series-', '')) : 0);
        const timeA =
          new Date(a.updatedAt || (a as { createdAt?: string }).createdAt || 0).getTime() ||
          (a.id?.startsWith('series-') ? Number(a.id.replace('series-', '')) : 0);
        return timeB - timeA;
      });
  }, [currentArtist, series]);

  // Merch products managed directly on the Artist page (Wil Soleil K),
  // falling back to series shopArticles or default t-shirt mockup when not yet configured.
  const merchItems = useMemo<MerchCardItem[]>(() => {
    if (!currentArtist) return [];

    if (Array.isArray(currentArtist.merchItems) && currentArtist.merchItems.length > 0) {
      return [...currentArtist.merchItems]
        .filter((item) => item && item.isAvailable !== false)
        .sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
        .map((item) => {
          const priceCfa = typeof item.priceCfa === 'number' ? item.priceCfa : 0;
          return {
            id: item.id,
            title: item.title,
            image: normalizeImageUrl(item.image, DEFAULT_MERCH_IMAGE),
            priceLabel:
              priceCfa > 0
                ? formatPriceXofWithEur(priceCfa, item.priceEur)
                : 'Prix sur demande',
            priceCfa,
            priceEur: item.priceEur,
            description: item.description,
            linkUrl: item.linkUrl,
            sizes: item.sizes,
            seriesTitle: item.category || currentArtist.name,
          };
        });
    }

    const collected: MerchCardItem[] = [];
    const seenIds = new Set<string>();

    artistWorks.forEach((work) => {
      (work.shopArticles || []).forEach((item: SeriesShopItem) => {
        if (!item || seenIds.has(item.id)) return;
        seenIds.add(item.id);
        const priceCfa = typeof item.priceCfa === 'number' ? item.priceCfa : 0;
        collected.push({
          id: item.id,
          title: item.title,
          image: normalizeImageUrl(item.image, DEFAULT_MERCH_IMAGE),
          priceLabel:
            priceCfa > 0
              ? formatPriceXofWithEur(priceCfa, item.priceEur)
              : 'Prix sur demande',
          priceCfa,
          priceEur: item.priceEur,
          description: item.description,
          linkUrl: item.linkUrl,
          sizes: item.sizes,
          seriesTitle: work.title
        });
      });
    });

    if (collected.length > 0) return collected;

    return [
      {
        id: `${currentArtist.id}-merch-tshirt`,
        title: `${currentArtist.name} - 50 REVENGE`,
        image: DEFAULT_MERCH_IMAGE,
        priceLabel: formatPriceXofWithEur(100, 0.15),
        priceCfa: 100,
        priceEur: 0.15,
        description: `T-shirt officiel illustré par ${currentArtist.name}. Coupe droite en coton doux, impression haute tenue.`,
        sizes: ['S', 'M', 'L', 'XL'],
        seriesTitle: currentArtist.featuredSeriesTitle || currentArtist.name
      }
    ];
  }, [currentArtist, artistWorks]);

  const premiumEnabled = currentArtist?.premiumConfig?.enabled ?? true;
  const premiumPriceCfa = currentArtist?.premiumConfig?.priceCfa ?? 2000;
  const premiumPriceEur = currentArtist?.premiumConfig?.priceEur ?? 3.05;
  const premiumPriceEurFormatted = `${premiumPriceEur.toLocaleString('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} €`;
  const premiumPriceCfaFormatted = `${Math.round(premiumPriceCfa).toLocaleString('fr-FR')} FCFA`;
  const premiumCharacterImage =
    currentArtist?.premiumConfig?.characterImageUrl || '/assets/aistudio/wsk5_1569b75f.png';

  const activePerks = useMemo<PremiumPerkItem[]>(() => {
    const customPerks = currentArtist?.premiumConfig?.perks;
    if (Array.isArray(customPerks) && customPerks.length > 0) {
      return customPerks
        .filter((p) => p && p.enabled !== false)
        .sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
        .map((p) => ({
          id: p.id,
          title: p.title,
          image: normalizeImageUrl(p.image, '/assets/aistudio/Fichier_3_5f527663.png'),
          imageFit: p.imageFit || 'contain',
          bgClass: p.bgClass || 'bg-white',
          description: p.description || '',
        }));
    }
    return PREMIUM_PERKS;
  }, [currentArtist]);

  const [hoveredProductId, setHoveredProductId] = useState<string | null>(null);
  const [bannerImgError, setBannerImgError] = useState(false);
  const [selectedPerk, setSelectedPerk] = useState<PremiumPerkItem | null>(null);
  const [isPremiumModalOpen, setIsPremiumModalOpen] = useState(false);
  const [selectedMerch, setSelectedMerch] = useState<MerchCardItem | null>(null);
  const [selectedMerchSize, setSelectedMerchSize] = useState<string>('M');
  const [isStartingSubPaystack, setIsStartingSubPaystack] = useState(false);
  const [isStartingMerchPaystack, setIsStartingMerchPaystack] = useState(false);
  const [hasVipAccess, setHasVipAccess] = useState(false);

  const isDirectVipOwner = Boolean(
    adminAuth?.isAuthenticated ||
      (isVipOwnerEmail(currentUser?.email) && currentUser?.emailVerified === true)
  );

  useEffect(() => {
    let active = true;
    if (!currentArtist) {
      setHasVipAccess(false);
      return;
    }
    if (isDirectVipOwner) {
      setHasVipAccess(true);
      return;
    }
    if (!currentUser) {
      setHasVipAccess(false);
      return;
    }
    checkWorkPremiumAccess(currentUser.uid, currentArtist.id)
      .then((res) => {
        if (active) setHasVipAccess(Boolean(res.hasAccess));
      })
      .catch(() => {
        if (active) setHasVipAccess(false);
      });
    return () => {
      active = false;
    };
  }, [currentArtist, currentUser, isDirectVipOwner, vipAccessRefreshKey]);

  useEffect(() => {
    setBannerImgError(false);
  }, [currentArtist?.id, currentArtist?.bannerUrl]);

  useEffect(() => {
    products.forEach((p) => {
      const img1 = new Image();
      img1.src = p.mainImage;
      if (p.alternateImage && p.alternateImage !== p.mainImage) {
        const img2 = new Image();
        img2.src = p.alternateImage;
      }
    });
  }, [products]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [currentArtist?.id]);

  // Escape closes any open modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedPerk(null);
        setIsPremiumModalOpen(false);
        setSelectedMerch(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleOpenMerch = (item: MerchCardItem) => {
    setSelectedMerch(item);
    setSelectedMerchSize(item.sizes?.[1] || item.sizes?.[0] || 'M');
  };

  const handlePremiumSubscribe = async () => {
    if (!currentArtist) return;
    if (!currentUser) {
      setIsPremiumModalOpen(false);
      openAuthModal('login');
      showAppToast("Connectez-vous pour rejoindre l'espace Premium +.", 'info');
      return;
    }
    const buyerEmail = (currentUser.email || '').trim();
    if (!buyerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)) {
      showAppToast('Votre compte doit disposer d’une adresse e-mail valide pour recevoir votre reçu Paystack.', 'error');
      return;
    }

    setIsStartingSubPaystack(true);
    try {
      const targetSlug = currentArtist.slug || currentArtist.id;
      try {
        localStorage.setItem(
          'ozi_pending_paystack_artist_sub',
          JSON.stringify({
            artistId: currentArtist.id,
            artistSlug: targetSlug,
            artistName: currentArtist.name,
            uid: currentUser.uid,
          })
        );
      } catch {}

      const res = await initiateArtistSubscription({
        uid: currentUser.uid,
        artistId: currentArtist.id,
        artistName: currentArtist.name,
        email: currentUser.email || '',
        name: currentUser.displayName || '',
        amount: premiumPriceCfa,
        callbackUrl: `${window.location.origin}/paystack/callback?type=artist_subscription&target=${encodeURIComponent(
          currentArtist.id
        )}&slug=${encodeURIComponent(targetSlug)}`,
      });
      if (res.success && res.authorizationUrl) {
        window.location.href = res.authorizationUrl;
        return;
      }
      showAppToast(
        res.message || "Le paiement Paystack n'est pas encore activé. Configurez vos clés dans le dashboard.",
        'error'
      );
    } catch {
      showAppToast('Impossible de démarrer le paiement Paystack pour le moment.', 'error');
    } finally {
      setIsStartingSubPaystack(false);
    }
  };

  const handleMerchPaystackCheckout = async (item: MerchCardItem) => {
    if (!currentArtist) return;
    if (!currentUser) {
      setSelectedMerch(null);
      openAuthModal('login');
      showAppToast('Connectez-vous pour commander ce Merch via Paystack.', 'info');
      return;
    }
    const buyerEmail = (currentUser.email || '').trim();
    if (!buyerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)) {
      showAppToast('Votre compte doit disposer d’une adresse e-mail valide pour recevoir votre reçu Paystack.', 'error');
      return;
    }
    if (!item.priceCfa || item.priceCfa <= 0) {
      showAppToast("Le prix de cet article n'est pas encore défini.", 'error');
      return;
    }

    setIsStartingMerchPaystack(true);
    try {
      const targetSlug = currentArtist.slug || currentArtist.id;
      const res = await initiateMerchPurchase({
        uid: currentUser.uid,
        merchId: item.id,
        merchTitle: item.title,
        artistId: currentArtist.id,
        artistName: currentArtist.name,
        size: item.sizes?.length ? selectedMerchSize : undefined,
        email: buyerEmail,
        name: currentUser.displayName || '',
        amount: item.priceCfa,
        callbackUrl: `${window.location.origin}/paystack/callback?type=merch_purchase&target=${encodeURIComponent(
          item.id
        )}&slug=${encodeURIComponent(targetSlug)}`,
      });
      if (res.success && res.authorizationUrl) {
        window.location.href = res.authorizationUrl;
        return;
      }
      showAppToast(
        res.message || "Le paiement Paystack n'est pas encore activé. Configurez vos clés dans le dashboard.",
        'error'
      );
    } catch {
      showAppToast('Impossible de démarrer le paiement Paystack pour le moment.', 'error');
    } finally {
      setIsStartingMerchPaystack(false);
    }
  };

  if (!currentArtist) {
    if (!isCatalogHydrated) {
      return (
        <div className="min-h-screen bg-white text-black flex flex-col items-center justify-center p-6 text-center">
          <div className="w-10 h-10 rounded-full border-2 border-zinc-200 border-t-[#4f4be6] animate-spin mb-4" />
          <p className="text-sm text-zinc-500">Chargement du profil artiste…</p>
        </div>
      );
    }
    return (
      <div className="min-h-screen bg-white text-black flex flex-col items-center justify-center p-6 text-center">
        <h2 className="text-2xl font-bold mb-3 font-almodobar">Artiste introuvable</h2>
        <p className="text-zinc-600 mb-6 max-w-md">
          L'artiste sélectionné n'existe pas ou a été déplacé.
        </p>
        <button
          onClick={() => setViewMode('artistes')}
          className="px-6 py-2.5 bg-black text-white font-semibold hover:bg-zinc-800 transition-colors cursor-pointer"
        >
          Retour aux artistes
        </button>
      </div>
    );
  }

  const FALLBACK_AVATAR =
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=600&q=80';
  const rawBannerUrl = currentArtist.bannerUrl ? normalizeImageUrl(currentArtist.bannerUrl) : '';
  const hasBannerImage = Boolean(rawBannerUrl) && !bannerImgError;
  const avatarImage = normalizeImageUrl(
    currentArtist.bannerAvatarUrl || currentArtist.photoUrl,
    FALLBACK_AVATAR
  );

  const normalizeSocialUrl = (raw?: string): string => {
    if (!raw || typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed) return '';
    if (/^(javascript|data|vbscript):/i.test(trimmed)) return '';
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return `https://${trimmed.replace(/^\/+/, '')}`;
  };

  const socialItems = [
    {
      key: 'youtube',
      label: 'YouTube',
      url: normalizeSocialUrl(currentArtist.socials?.youtube),
      icon: Youtube,
      hoverClass: 'hover:bg-red-600'
    },
    {
      key: 'instagram',
      label: 'Instagram',
      url: normalizeSocialUrl(currentArtist.socials?.instagram),
      icon: Instagram,
      hoverClass: 'hover:bg-pink-600'
    },
    {
      key: 'twitter',
      label: 'Twitter / X',
      url: normalizeSocialUrl(currentArtist.socials?.twitter),
      icon: Twitter,
      hoverClass: 'hover:bg-sky-500'
    }
  ];

  const subtitleText =
    currentArtist.bio?.trim() ||
    (currentArtist.specialties && currentArtist.specialties.length > 0
      ? currentArtist.specialties.join(' / ')
      : currentArtist.featuredSeriesTitle?.trim() || 'Dessinateur / Auteur de Webtoons et de Romans');

  return (
    <div className="w-full bg-white text-black font-sans">
      {/* ================================================================= */}
      {/* 1) BANNIÈRE ARTISTE (Chartreuse / Image + Avatar + PREMIUM +)     */}
      {/* ================================================================= */}
      <section className="relative w-full bg-[#b9c100] text-white">
        {/* Background container */}
        <div className="absolute inset-0 overflow-hidden bg-[#b9c100]">
          {hasBannerImage ? (
            <>
              <img
                src={rawBannerUrl}
                alt={currentArtist.name}
                referrerPolicy="no-referrer"
                onError={() => setBannerImgError(true)}
                className="w-full h-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-black/15" />
            </>
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-[#c6ce00] via-[#aeb600] to-[#989f00]" />
          )}
        </div>

        {/* Back button */}
        <div className="relative z-20 max-w-[1160px] mx-auto px-5 sm:px-8 lg:px-10 pt-4 sm:pt-5">
          <button
            type="button"
            onClick={() => setViewMode('artistes')}
            className="inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-white/95 hover:text-white bg-black/45 hover:bg-black/65 backdrop-blur-sm px-3 py-1.5 transition-colors cursor-pointer rounded-none"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Artistes</span>
          </button>
        </div>

        {/* Hero Identity */}
        <div className="relative z-20 max-w-[1160px] mx-auto px-5 sm:px-8 lg:px-10 pt-5 pb-8 sm:pt-6 sm:pb-8">
          <div className="flex flex-col sm:flex-row items-center gap-5 sm:gap-8 lg:gap-10">
            {/* Circular Portrait */}
            <div className="w-36 h-36 sm:w-44 sm:h-44 lg:w-52 lg:h-52 rounded-full overflow-hidden shrink-0 shadow-[0_14px_38px_rgba(0,0,0,0.45)] bg-zinc-900">
              <img
                src={avatarImage}
                alt={`Portrait de ${currentArtist.name}`}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  const img = e.currentTarget;
                  if (img.src !== FALLBACK_AVATAR) {
                    img.src = FALLBACK_AVATAR;
                  }
                }}
                className="w-full h-full object-cover object-center"
              />
            </div>

            {/* Name, Role, Social Icons & PREMIUM + CTA */}
            <div className="flex flex-col items-center sm:items-start text-center sm:text-left min-w-0 flex-1">
              <h1 className="text-3xl sm:text-5xl lg:text-[54px] font-black text-white uppercase tracking-tight leading-none font-sans drop-shadow-[0_3px_12px_rgba(0,0,0,0.3)]">
                {currentArtist.name}
              </h1>

              <p className="text-xs sm:text-sm lg:text-[15px] text-white font-medium mt-2.5 max-w-xl leading-relaxed drop-shadow-[0_2px_6px_rgba(0,0,0,0.3)] whitespace-pre-line">
                {subtitleText}
              </p>

              {/* Social Icons */}
              <div className="mt-3.5 flex items-center justify-center sm:justify-start gap-2.5">
                {socialItems.map(({ key, label, url, icon: Icon, hoverClass }) =>
                  url ? (
                    <a
                      key={key}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${label} de ${currentArtist.name}`}
                      title={label}
                      className={`w-8 h-8 rounded-full bg-black/50 text-white flex items-center justify-center transition-all duration-200 hover:scale-105 shadow-md ${hoverClass}`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </a>
                  ) : (
                    <span
                      key={key}
                      aria-label={`${label} (non renseigné)`}
                      title={`${label} — à configurer dans le dashboard`}
                      className="w-8 h-8 rounded-full bg-black/35 text-white/60 flex items-center justify-center cursor-default"
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                  )
                )}
              </div>

              {/* PREMIUM + Subscribe / VIP Access Button inside banner */}
              <div className="mt-4 sm:mt-5 relative z-20">
                <button
                  type="button"
                  id="artist-premium-subscribe-btn"
                  onClick={() => {
                    if (hasVipAccess) {
                      openArtistVipPage(currentArtist.slug || currentArtist.id);
                    } else {
                      setIsPremiumModalOpen(true);
                    }
                  }}
                  className="inline-flex flex-col items-center justify-center min-w-[215px] sm:min-w-[235px] px-7 py-2.5 rounded-[22px] bg-[#4f4be6] hover:bg-[#403cd1] active:scale-[0.98] text-white shadow-[0_10px_28px_rgba(79,75,230,0.4)] transition-all cursor-pointer font-almodobar"
                >
                  <span className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider leading-tight">
                    {hasVipAccess ? 'ESPACE VIP' : 'PREMIUM +'}
                  </span>
                  <span className="text-lg sm:text-[21px] font-black leading-tight tracking-wide">
                    {hasVipAccess ? 'Accéder' : "S'abonner"}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 2) CONTENU BLANC : EXCLU PREMIUM + / ARTBOOK / OEUVRES / MERCH    */}
      {/* ================================================================= */}
      <div className="w-full bg-white text-black pt-10 sm:pt-12 pb-20 sm:pb-24">
        <div className="max-w-[1160px] mx-auto px-5 sm:px-8 lg:px-10 space-y-14 sm:space-y-16">
          {/* --------------------------------------------------------------- */}
          {/* SECTION A : EXCLU PREMIUM +                                     */}
          {/* --------------------------------------------------------------- */}
          {premiumEnabled && activePerks.length > 0 && (
            <section id="artist-premium-section" aria-label="Exclu Premium +">
              <h2 className="text-[15px] sm:text-[18px] font-medium uppercase tracking-wide text-[#4f4be6] mb-2">
                EXCLU PREMIUM +
              </h2>
              <div className="w-full h-[1.5px] bg-[#4f4be6]" />

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-5 gap-y-8 sm:gap-x-7 mt-7 sm:mt-8">
                {activePerks.map((perk) => (
                  <div
                    key={perk.id}
                    id={`artist-perk-${perk.id}`}
                    className="flex flex-col items-center text-center group"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedPerk(perk)}
                      className={`w-full aspect-square overflow-hidden ${perk.bgClass} cursor-pointer focus:outline-none`}
                      aria-label={`Aperçu : ${perk.title}`}
                    >
                      <img
                        src={perk.image}
                        alt={perk.title}
                        loading="lazy"
                        className={`w-full h-full transition-transform duration-300 group-hover:scale-[1.03] ${
                          perk.imageFit === 'contain' ? 'object-contain p-1' : 'object-cover'
                        }`}
                      />
                    </button>

                    <h3 className="text-xs sm:text-[13px] font-bold text-[#4f4be6] mt-3 leading-snug">
                      {perk.title}
                    </h3>

                    <button
                      type="button"
                      onClick={() => setSelectedPerk(perk)}
                      className="mt-2 px-6 py-1.5 bg-[#4f4be6] hover:bg-[#403cd1] text-white text-[11px] font-semibold tracking-wide rounded-none transition-colors cursor-pointer"
                    >
                      Aperçu
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* --------------------------------------------------------------- */}
          {/* SECTION B : ARTBOOK & EPUB                                      */}
          {/* --------------------------------------------------------------- */}
          <section id="artist-artbooks-section" aria-label="Artbook & EPUB">
            <h2 className="text-[15px] sm:text-[18px] font-medium uppercase tracking-wide text-black mb-2">
              ARTBOOK &amp; EPUB
            </h2>
            <div className="w-full h-[1.5px] bg-black" />

            {products.length === 0 ? (
              <p className="py-10 text-sm text-zinc-500 text-center">
                Aucun artbook ou EPUB publié pour cet artiste pour le moment.
              </p>
            ) : (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-5 gap-y-10 sm:gap-x-7 mt-7 sm:mt-8">
                {products.map((product) => {
                  const isHovered =
                    hoveredProductId === product.id &&
                    Boolean(product.alternateImage) &&
                    product.alternateImage !== product.mainImage;

                  return (
                    <div
                      key={product.id}
                      onMouseEnter={() => setHoveredProductId(product.id)}
                      onMouseLeave={() => setHoveredProductId(null)}
                      onClick={() => openArtbookPage(product.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openArtbookPage(product.id);
                        }
                      }}
                      role="button"
                      tabIndex={0}
                      aria-label={`${product.name} - ${product.price}`}
                      className="flex flex-col items-center text-center group cursor-pointer focus:outline-none"
                    >
                      <div className="relative w-full aspect-square flex items-center justify-center overflow-hidden bg-white">
                        <img
                          src={product.mainImage}
                          alt={product.name}
                          loading="lazy"
                          className={`absolute inset-0 w-full h-full object-contain transition-opacity duration-200 ${
                            isHovered ? 'opacity-0' : 'opacity-100'
                          }`}
                        />
                        {product.alternateImage !== product.mainImage && (
                          <img
                            src={product.alternateImage}
                            alt={`${product.name} aperçu alternatif`}
                            loading="lazy"
                            className={`absolute inset-0 w-full h-full object-contain transition-opacity duration-200 ${
                              isHovered ? 'opacity-100' : 'opacity-0'
                            }`}
                          />
                        )}
                      </div>

                      <h3 className="text-[11px] sm:text-xs font-normal text-zinc-900 mt-3 leading-snug line-clamp-2 min-h-[2.2em] flex items-center justify-center">
                        {product.name}
                      </h3>

                      <div className="text-[11px] font-normal text-zinc-700 mt-1">
                        {product.price}
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openArtbookPage(product.id);
                        }}
                        className="mt-2.5 px-5 py-1.5 bg-black hover:bg-zinc-800 text-white text-[11px] font-semibold rounded-none inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        {product.isFree ? (
                          <>
                            <Download className="w-3 h-3" />
                            <span>Télécharger</span>
                          </>
                        ) : (
                          <>
                            <ShoppingBag className="w-3 h-3" />
                            <span>Achetez</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* --------------------------------------------------------------- */}
          {/* SECTION C : OEUVRES                                             */}
          {/* --------------------------------------------------------------- */}
          <section id="artist-library-section" aria-label="Oeuvres">
            <h2 className="text-[15px] sm:text-[18px] font-medium uppercase tracking-wide text-black mb-2">
              OEUVRES
            </h2>
            <div className="w-full h-[1.5px] bg-black" />

            {artistWorks.length === 0 ? (
              <p className="py-10 text-sm text-zinc-500 text-center">
                Aucune œuvre publiée pour cet artiste pour le moment.
              </p>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3 sm:gap-5 mt-5 sm:mt-6">
                {artistWorks.map((work) => (
                  <div
                    key={work.id}
                    id={`artist-library-work-${work.id}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => openOeuvrePage(work.slug || work.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openOeuvrePage(work.slug || work.id);
                      }
                    }}
                    aria-label={work.title}
                    className="group flex flex-col cursor-pointer select-none focus:outline-none"
                  >
                    <div className="w-full aspect-[3/4] overflow-hidden bg-black rounded-none">
                      <img
                        src={normalizeImageUrl(work.coverUrl, '/images/ozi_mosaic_banner.jpg')}
                        alt={work.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const target = e.currentTarget;
                          if (!target.dataset.fallbackApplied) {
                            target.dataset.fallbackApplied = '1';
                            target.src = '/images/ozi_mosaic_banner.jpg';
                          }
                        }}
                        className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
                      />
                    </div>
                    <h3 className="text-[10px] sm:text-xs font-medium text-zinc-900 mt-1.5 sm:mt-2 leading-snug line-clamp-2 text-center group-hover:underline">
                      {work.title}
                    </h3>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* --------------------------------------------------------------- */}
          {/* SECTION D : MERCH                                               */}
          {/* --------------------------------------------------------------- */}
          <section id="artist-merch-section" aria-label="Merch">
            <h2 className="text-[15px] sm:text-[18px] font-medium uppercase tracking-wide text-black mb-2">
              MERCH
            </h2>
            <div className="w-full h-[1.5px] bg-black" />

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-5 gap-y-10 sm:gap-x-7 mt-7 sm:mt-8">
              {merchItems.map((item) => (
                <div
                  key={item.id}
                  onClick={() => handleOpenMerch(item)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleOpenMerch(item);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  aria-label={`${item.title} - ${item.priceLabel}`}
                  className="flex flex-col items-center text-center group cursor-pointer focus:outline-none"
                >
                  <div className="w-full aspect-square overflow-hidden bg-white flex items-center justify-center">
                    <img
                      src={item.image}
                      alt={item.title}
                      loading="lazy"
                      className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>

                  <h3 className="text-[11px] sm:text-xs font-normal text-zinc-900 mt-3 leading-snug line-clamp-2">
                    {item.title}
                  </h3>

                  <div className="text-[11px] font-normal text-zinc-700 mt-1">
                    {item.priceLabel}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenMerch(item);
                    }}
                    className="mt-2.5 px-5 py-1.5 bg-black hover:bg-zinc-800 text-white text-[11px] font-semibold rounded-none inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <ShoppingBag className="w-3 h-3" />
                    <span>Achetez</span>
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* ================================================================= */}
      {/* MODAL : APERÇU EXCLU PREMIUM +                                    */}
      {/* ================================================================= */}
      {selectedPerk && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Aperçu : ${selectedPerk.title}`}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedPerk(null)}
        >
          <div
            className="bg-white text-black w-full max-w-lg rounded-none shadow-2xl overflow-hidden relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelectedPerk(null)}
              aria-label="Fermer l'aperçu"
              className="absolute top-3 right-3 z-10 w-8 h-8 bg-black/70 hover:bg-black text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className={`w-full aspect-square max-h-[340px] ${selectedPerk.bgClass} flex items-center justify-center overflow-hidden`}>
              <img
                src={selectedPerk.image}
                alt={selectedPerk.title}
                className={`w-full h-full ${
                  selectedPerk.imageFit === 'contain' ? 'object-contain p-4' : 'object-cover'
                }`}
              />
            </div>

            <div className="p-6 text-center">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-[#4f4be6] mb-1.5">
                <Lock className="w-3.5 h-3.5" />
                <span>Exclu Premium +</span>
              </div>
              <h3 className="text-xl font-black text-black mb-2">{selectedPerk.title}</h3>
              <p className="text-sm text-zinc-600 leading-relaxed mb-5">
                {selectedPerk.description}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedPerk(null);
                  if (hasVipAccess) {
                    openArtistVipPage(currentArtist.slug || currentArtist.id);
                  } else {
                    setIsPremiumModalOpen(true);
                  }
                }}
                className="w-full py-3 bg-[#4f4be6] hover:bg-[#403cd1] text-white font-bold text-sm rounded-none transition-colors cursor-pointer"
              >
                {hasVipAccess ? "Accéder à l'espace VIP" : "PREMIUM + · S'abonner"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL : ABONNEMENT PREMIUM +                                      */}
      {/* ================================================================= */}
      {isPremiumModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Abonnement Premium ${currentArtist.name}`}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
          onClick={() => setIsPremiumModalOpen(false)}
        >
          <div
            className="bg-white text-black w-full max-w-[600px] h-[390px] sm:h-[470px] overflow-hidden rounded-none shadow-2xl relative"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Bouton fermer discret en haut à droite */}
            <button
              type="button"
              onClick={() => setIsPremiumModalOpen(false)}
              aria-label="Fermer"
              className="absolute top-3 right-3 z-30 p-1.5 text-zinc-400 hover:text-black transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Grand personnage transparent à gauche (descend derrière et légèrement sous le bouton) */}
            <div className="pointer-events-none select-none absolute left-0 top-0 bottom-0 w-[44%] sm:w-[42%] flex items-start justify-center overflow-hidden z-0">
              <img
                src={premiumCharacterImage}
                alt={currentArtist.name}
                className="max-w-none w-auto h-[500px] sm:h-[615px] -mt-3 sm:-mt-5 object-contain object-top"
              />
            </div>

            {/* Colonne de droite : Titre PREMIUM + description + liste des 4 avantages */}
            <div className="relative z-10 ml-[40%] sm:ml-[39%] pt-8 sm:pt-12 pr-4 sm:pr-7 pb-20 sm:pb-24 h-full flex flex-col justify-start">
              <div className="font-body text-[30px] sm:text-[46px] font-black uppercase tracking-tight leading-none text-[#4f4be6] mb-3 sm:mb-4">
                PREMIUM
              </div>

              <p className="font-body text-xs sm:text-[15px] text-zinc-600 leading-snug mb-5 sm:mb-6">
                Débloquez l&apos;ensemble des contenus réservés aux membres de {currentArtist.name} :
              </p>

              <ul className="space-y-3 sm:space-y-4">
                {activePerks.map((perk) => (
                  <li
                    key={perk.id}
                    className="flex items-center gap-2.5 sm:gap-3 font-body text-[13px] sm:text-[16px] font-semibold text-zinc-900"
                  >
                    <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#4f4be6]/10 text-[#4f4be6] flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5]" />
                    </span>
                    <span className="leading-tight">{perk.title}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Bouton Paystack pleine largeur superposé devant le bas du personnage */}
            <div className="absolute left-3 right-3 sm:left-5 sm:right-5 bottom-4 sm:bottom-6 z-20">
              <button
                type="button"
                disabled={isStartingSubPaystack}
                onClick={handlePremiumSubscribe}
                className="w-full py-2.5 sm:py-3 px-3 bg-[#4f4be6] hover:bg-[#403cd1] text-white font-body font-bold text-xs sm:text-[15px] rounded-none shadow-lg transition-colors cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
              >
                {isStartingSubPaystack && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
                <span>
                  {currentUser ? (
                    <>
                      S&apos;abonner via Paystack · {premiumPriceEurFormatted} / mois{' '}
                      <span className="text-[11px] sm:text-xs font-medium text-white/85">
                        ({premiumPriceCfaFormatted})
                      </span>
                    </>
                  ) : (
                    <>
                      Se connecter pour s&apos;abonner · {premiumPriceEurFormatted} / mois{' '}
                      <span className="text-[11px] sm:text-xs font-medium text-white/85">
                        ({premiumPriceCfaFormatted})
                      </span>
                    </>
                  )}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL : DÉTAIL / COMMANDE MERCH                                   */}
      {/* ================================================================= */}
      {selectedMerch && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedMerch.title}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedMerch(null)}
        >
          <div
            className="bg-white text-black w-full max-w-lg rounded-none shadow-2xl overflow-hidden relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelectedMerch(null)}
              aria-label="Fermer"
              className="absolute top-3 right-3 z-10 w-8 h-8 bg-black/70 hover:bg-black text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="w-full aspect-square max-h-[300px] bg-white flex items-center justify-center p-4">
              <img
                src={selectedMerch.image}
                alt={selectedMerch.title}
                className="w-full h-full object-contain"
              />
            </div>

            <div className="px-6 pb-6 pt-2">
              <h3 className="text-lg font-black text-black">{selectedMerch.title}</h3>
              <div className="text-sm font-semibold text-zinc-700 mt-1 mb-3">
                {selectedMerch.priceLabel}
              </div>

              {selectedMerch.description && (
                <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed mb-4">
                  {selectedMerch.description}
                </p>
              )}

              {selectedMerch.sizes && selectedMerch.sizes.length > 0 && (
                <div className="mb-5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 mb-2">
                    Taille
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {selectedMerch.sizes.map((size) => (
                      <button
                        key={size}
                        type="button"
                        onClick={() => setSelectedMerchSize(size)}
                        className={`px-3.5 py-1.5 text-xs font-bold rounded-none transition-colors cursor-pointer ${
                          selectedMerchSize === size
                            ? 'bg-black text-white'
                            : 'bg-zinc-100 text-zinc-800 hover:bg-zinc-200'
                        }`}
                      >
                        {size}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2.5">
                {selectedMerch.priceCfa > 0 && (
                  <button
                    type="button"
                    disabled={isStartingMerchPaystack}
                    onClick={() => handleMerchPaystackCheckout(selectedMerch)}
                    className="w-full py-2.5 bg-[#4f4be6] hover:bg-[#403cd1] text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors rounded-none cursor-pointer disabled:opacity-60"
                  >
                    {isStartingMerchPaystack ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ShoppingBag className="w-3.5 h-3.5" />
                    )}
                    <span>Payer via Paystack · {selectedMerch.priceLabel}</span>
                  </button>
                )}

                {selectedMerch.linkUrl && (
                  <a
                    href={selectedMerch.linkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2.5 bg-black hover:bg-zinc-800 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors rounded-none"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Acheter sur la boutique</span>
                  </a>
                )}

                <a
                  href={`https://wa.me/2250700000000?text=${encodeURIComponent(
                    `Bonjour OZI ! Je souhaite commander le merch :\n- Article : ${selectedMerch.title}\n- Artiste : ${currentArtist.name}${
                      selectedMerch.sizes?.length ? `\n- Taille : ${selectedMerchSize}` : ''
                    }\n- Prix : ${selectedMerch.priceLabel}`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors rounded-none"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Commander via WhatsApp</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useState, useEffect, useMemo } from 'react';
import { ArrowLeft, ShoppingBag, Download, Youtube, Instagram, Twitter } from 'lucide-react';
import { Artist, Artbook, Series } from '../../types';
import { useData } from '../../context/DataContext';

import { normalizeImageUrl } from '../../utils/imageUtils';
import { formatPriceXofWithEur } from '../../utils/currency';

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

export const ArtistDetailPage: React.FC = () => {
  const { 
    artists, 
    artbooks, 
    series,
    selectedArtistId, 
    openArtbookPage,
    openOeuvrePage,
    setViewMode,
    isCatalogHydrated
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
        a =>
          a.id === selectedArtistId ||
          a.slug?.toLowerCase() === q ||
          slugify(a.name) === q
      ) || artists[0]
    );
  }, [artists, selectedArtistId]);

  // Build the boutique products for this artist using real artbooks from dashboard
  const products = useMemo<ArtistShopProduct[]>(() => {
    if (!currentArtist) return [];
    
    const artistName = currentArtist.name;
    const relatedArtbooks = (artbooks || []).filter(
      a => a.artistId === currentArtist.id || a.artistName?.toLowerCase() === artistName.toLowerCase()
    );

    const defaultAlternate1 = 'https://images.unsplash.com/photo-1603048588665-791ca8aea617?auto=format&fit=crop&w=900&q=80';
    const defaultAlternate3 = 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=900&q=80';

    const items: ArtistShopProduct[] = [];

    // Map each related artbook to a product with its exact 2 cover images chosen in the dashboard
    relatedArtbooks.forEach((ab, idx) => {
      const altUrl = ab.alternateCoverUrl || (idx % 2 === 0 ? defaultAlternate1 : defaultAlternate3);
      const isFree = Boolean(ab.isFree || !ab.price || ab.price === 0);
      const priceStr = isFree ? 'Gratuit' : formatPriceXofWithEur(ab.price);
      const priceNum = isFree ? 0 : ab.price;

      items.push({
        id: ab.id,
        name: `${artistName} - ${ab.title}`,
        price: priceStr,
        priceNumber: priceNum,
        isFree,
        format: ab.tags?.[0] || 'Artbook & Vinyle',
        mainImage: normalizeImageUrl(ab.coverUrl),
        alternateImage: normalizeImageUrl(altUrl),
        description: ab.description || `Édition exclusive conçue par ${artistName}. Comprend les illustrations haute définition et planches originales.`,
        editionBadge: isFree ? 'Téléchargement Libre' : 'Édition Vinyle & Artbook',
        artbook: ab
      });
    });

    return items;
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
        .map(t => normalizeText(t))
        .filter(Boolean);

      if (tokens.some(t => (normArtistName && t === normArtistName) || (normArtistSlug && t === normArtistSlug))) {
        return true;
      }

      if (normArtistName.length >= 3 && nameRegex?.test(normFull)) return true;
      if (normArtistSlug.length >= 3 && slugRegex?.test(normFull)) return true;
      return false;
    };

    const seen = new Set<string>();
    return series
      .filter(s => {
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

  // Active hover/touch product state
  const [activeProductId, setActiveProductId] = useState<string>(() => products[0]?.id || '');
  const [hoveredProductId, setHoveredProductId] = useState<string | null>(null);

  // Update active product when artist changes
  useEffect(() => {
    if (products.length > 0) {
      setActiveProductId(products[0].id);
    }
  }, [products]);

  // Preload all product images to ensure zero flicker or flash on hover
  useEffect(() => {
    products.forEach(p => {
      const img1 = new Image();
      img1.src = p.mainImage;
      const img2 = new Image();
      img2.src = p.alternateImage;
    });
  }, [products]);

  // Scroll to top on mount
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [currentArtist?.id]);

  // Navigate to the Artbook preview, download & comments/ratings page
  const handleProductAction = (product: ArtistShopProduct) => {
    openArtbookPage(product.id);
  };

  // Find currently featured/spotlighted product
  const spotlightProduct = useMemo<ArtistShopProduct>(() => {
    const found = products.find(p => p.id === activeProductId);
    return found || products[0];
  }, [products, activeProductId]);

  if (!currentArtist) {
    if (!isCatalogHydrated) {
      return (
        <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center p-6 text-center">
          <div className="w-10 h-10 rounded-full border-2 border-white/15 border-t-[#ff8679] animate-spin mb-4" />
          <p className="text-sm text-zinc-400">Chargement du profil artiste…</p>
        </div>
      );
    }
    return (
      <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center p-6 text-center">
        <h2 className="text-2xl font-bold mb-3 font-almodobar">Artiste introuvable</h2>
        <p className="text-zinc-400 mb-6 max-w-md">L'artiste sélectionné n'existe pas ou a été déplacé.</p>
        <button
          onClick={() => setViewMode('artistes')}
          className="px-6 py-2.5 bg-white text-black font-semibold hover:bg-zinc-200 transition-colors cursor-pointer"
        >
          Retour aux artistes
        </button>
      </div>
    );
  }

  // Fallback banner & avatar images if artist has none
  const FALLBACK_BANNER = '/assets/aistudio/B_b43464f2.png';
  const FALLBACK_AVATAR = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=600&q=80';
  const bannerImage = normalizeImageUrl(currentArtist.bannerUrl, FALLBACK_BANNER);
  const avatarImage = normalizeImageUrl(currentArtist.bannerAvatarUrl || currentArtist.photoUrl, FALLBACK_AVATAR);
  const normalizeSocialUrl = (raw?: string): string => {
    if (!raw || typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed) return '';
    if (/^(javascript|data|vbscript):/i.test(trimmed)) return '';
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return `https://${trimmed.replace(/^\/+/, '')}`;
  };

  const youtubeUrl = normalizeSocialUrl(currentArtist.socials?.youtube);
  const instagramUrl = normalizeSocialUrl(currentArtist.socials?.instagram);
  const twitterUrl = normalizeSocialUrl(currentArtist.socials?.twitter);

  const socialItems = [
    {
      key: 'youtube',
      label: 'YouTube',
      url: youtubeUrl,
      icon: Youtube,
      hoverClass: 'hover:bg-red-600 hover:border-red-500 hover:text-white',
    },
    {
      key: 'instagram',
      label: 'Instagram',
      url: instagramUrl,
      icon: Instagram,
      hoverClass: 'hover:bg-pink-600 hover:border-pink-500 hover:text-white',
    },
    {
      key: 'twitter',
      label: 'Twitter / X',
      url: twitterUrl,
      icon: Twitter,
      hoverClass: 'hover:bg-sky-500 hover:border-sky-400 hover:text-white',
    },
  ];

  const subtitleText =
    currentArtist.bio?.trim() ||
    currentArtist.featuredSeriesTitle?.trim() ||
    currentArtist.name;

  return (
    <div className="w-full bg-[#000000] text-white">

      {/* ======================================================== */}
      {/* 1) SECTION BANNIÈRE ARTISTE (Avatar Circulaire + Nom)    */}
      {/* ======================================================== */}
      <section className="relative w-full min-h-[360px] sm:h-[44vh] sm:min-h-[370px] sm:max-h-[520px] overflow-hidden bg-black flex flex-col justify-between">
        
        {/* Background Banner Image */}
        <div className="absolute inset-0 w-full h-full">
          <img 
            src={bannerImage} 
            alt={currentArtist.name}
            referrerPolicy="no-referrer"
            onError={e => {
              const img = e.currentTarget;
              if (!img.src.endsWith(FALLBACK_BANNER)) {
                img.src = FALLBACK_BANNER;
              }
            }}
            className="w-full h-full object-cover object-center"
          />
          {/* Scrim dégradé très léger vers le bas */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-transparent" />
        </div>

        {/* Top Floating Back Link */}
        <div className="relative z-20 px-6 sm:px-10 lg:px-14 pt-5 sm:pt-6">
          <button
            onClick={() => setViewMode('artistes')}
            className="inline-flex items-center gap-2 text-[11px] uppercase tracking-widest text-white/85 hover:text-white transition-colors bg-black/45 backdrop-blur-md px-3.5 py-1.5 border border-white/15 hover:border-white cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Artistes</span>
          </button>
        </div>

        {/* Main Banner Content: Photo circulaire à gauche + Titre & Sous-titre à droite */}
        <div className="relative z-20 w-full flex-1 flex items-center px-6 sm:px-12 lg:px-24 py-6 sm:py-8">
          <div className="flex flex-col sm:flex-row items-center gap-5 sm:gap-8 lg:gap-10 w-full max-w-6xl">
            {/* Photo de profil circulaire avant le nom */}
            <div className="w-32 h-32 sm:w-44 sm:h-44 md:w-48 md:h-48 lg:w-56 lg:h-56 rounded-full overflow-hidden shrink-0 shadow-[0_14px_38px_rgba(0,0,0,0.65)] bg-zinc-900">
              <img
                src={avatarImage}
                alt={`Portrait de ${currentArtist.name}`}
                referrerPolicy="no-referrer"
                onError={e => {
                  const img = e.currentTarget;
                  if (img.src !== FALLBACK_AVATAR) {
                    img.src = FALLBACK_AVATAR;
                  }
                }}
                className="w-full h-full object-cover object-center"
              />
            </div>

            {/* Titre + Sous-titre disposés à droite de la photo */}
            <div className="flex flex-col items-center sm:items-start text-center sm:text-left min-w-0">
              <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black text-white uppercase tracking-tight font-sans leading-none drop-shadow-[0_4px_16px_rgba(0,0,0,0.55)]">
                {currentArtist.name}
              </h1>

              <p className="text-sm sm:text-base lg:text-[17px] text-white/90 max-w-2xl mt-2.5 sm:mt-3 leading-relaxed font-sans font-normal drop-shadow-[0_2px_10px_rgba(0,0,0,0.6)] whitespace-pre-line">
                {subtitleText}
              </p>

              {/* Icônes réseaux sociaux (YouTube, Instagram, Twitter) sous la description */}
              <div className="mt-4 flex items-center justify-center sm:justify-start gap-2.5">
                {socialItems.map(({ key, label, url, icon: Icon, hoverClass }) =>
                  url ? (
                    <a
                      key={key}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${label} de ${currentArtist.name}`}
                      title={label}
                      className={`w-9 h-9 rounded-full bg-black/45 backdrop-blur-md border border-white/25 text-white flex items-center justify-center transition-all duration-200 hover:scale-105 shadow-md ${hoverClass}`}
                    >
                      <Icon className="w-4 h-4" />
                    </a>
                  ) : (
                    <span
                      key={key}
                      aria-label={`${label} (non renseigné)`}
                      title={`${label} — à configurer dans le dashboard`}
                      className="w-9 h-9 rounded-full bg-black/30 backdrop-blur-md border border-white/15 text-white/45 flex items-center justify-center cursor-default"
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                  )
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ======================================================== */}
      {/* 2) SECTION ŒUVRES / BOUTIQUE (Fond Blanc, style Capitol)  */}
      {/* ======================================================== */}
      <section className="w-full bg-[#FFFFFF] text-[#000000] py-14 sm:py-20 lg:py-24">
        <div className="w-full max-w-[1500px] mx-auto px-4 sm:px-8 lg:px-12">
          
          {products.length === 0 ? (
            <div className="py-16 text-center text-zinc-500">
              <p className="text-base font-medium">Aucune œuvre ou artbook publié pour cet artiste pour le moment.</p>
              <p className="text-xs text-zinc-400 mt-1">Les nouvelles publications apparaîtront ici dès leur mise en ligne.</p>
            </div>
          ) : (
            /* Grille de 4 produits par ligne sur ordinateur, 2 sur tablette, 1 sur mobile */
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-8 lg:gap-x-10 gap-y-14">
            {products.map((product) => {
              const isHovered = hoveredProductId === product.id;
              const showAlternate = isHovered;

              return (
                <div
                  key={product.id}
                  onMouseEnter={() => {
                    setHoveredProductId(product.id);
                    setActiveProductId(product.id);
                  }}
                  onMouseLeave={() => {
                    setHoveredProductId(null);
                  }}
                  onClick={() => {
                    setActiveProductId(product.id);
                    handleProductAction(product);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveProductId(product.id);
                      handleProductAction(product);
                    }
                  }}
                  onFocus={() => {
                    setHoveredProductId(product.id);
                    setActiveProductId(product.id);
                  }}
                  onBlur={() => {
                    setHoveredProductId(null);
                  }}
                  tabIndex={0}
                  role="button"
                  aria-label={`${product.name} - ${product.price}`}
                  className="flex flex-col justify-between focus:outline-none group cursor-pointer"
                >
                  {/* Zone Image : Grande image produit entièrement visible sans recadrage */}
                  <div className="relative w-full aspect-[4/3] sm:aspect-square flex items-center justify-center p-2 overflow-hidden bg-transparent">
                    {/* Vue Principale : revient immédiatement sans latence dès la sortie du curseur */}
                    <img
                      src={product.mainImage}
                      alt={product.name}
                      className={`absolute inset-0 w-full h-full object-contain ${
                        showAlternate ? 'opacity-0 pointer-events-none' : 'opacity-100'
                      }`}
                    />

                    {/* Vue Alternative (Vinyle / CD / Livret) : apparaît immédiatement au survol sans délai */}
                    <img
                      src={product.alternateImage}
                      alt={`${product.name} vue alternative`}
                      className={`absolute inset-0 w-full h-full object-contain ${
                        showAlternate ? 'opacity-100' : 'opacity-0 pointer-events-none'
                      }`}
                    />
                  </div>

                  {/* Informations Produit : Harmonisation de la hauteur des titres pour aligner les boutons */}
                  <div className="flex flex-col items-center text-center mt-4">
                    {/* Nom du produit centré */}
                    <h3 className="text-zinc-900 font-sans text-[13px] sm:text-[14px] leading-snug line-clamp-2 h-11 flex items-center justify-center px-1 font-normal">
                      {product.name}
                    </h3>

                    {/* Prix centré */}
                    <div className="mt-2 text-zinc-900 font-sans text-[13px] sm:text-[14px] font-normal">
                      {product.price}
                    </div>

                    {/* Bouton rectangulaire noir « Achetez » (ou « Télécharger » si gratuit) */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleProductAction(product);
                      }}
                      className="mt-3.5 px-6 py-2.5 bg-black hover:bg-zinc-800 active:bg-zinc-900 text-white font-sans text-[12px] font-semibold tracking-normal transition-colors cursor-pointer rounded-none inline-flex items-center justify-center gap-1.5"
                    >
                      {product.isFree ? (
                        <>
                          <Download className="w-3.5 h-3.5" />
                          <span>Télécharger</span>
                        </>
                      ) : (
                        <>
                          <ShoppingBag className="w-3.5 h-3.5" />
                          <span>Achetez</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

          {/* ======================================================== */}
          {/* SECONDE SECTION : PRÉSENTATION SPOTLIGHT DU PRODUIT     */}
          {/* Apparaît / se met à jour automatiquement sous la grille  */}
          {/* ======================================================== */}
          {spotlightProduct && (
            <div 
              id="spotlight-section"
              className="mt-20 pt-16 border-t border-zinc-200 transition-all duration-300 ease-out"
            >
              <div className="grid grid-cols-1 md:grid-cols-12 gap-10 items-center max-w-5xl mx-auto">
                
                {/* Grand aperçu du CD ou du Vinyle */}
                <div className="md:col-span-6 flex items-center justify-center p-4">
                  <div
                    onClick={() => handleProductAction(spotlightProduct)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleProductAction(spotlightProduct);
                      }
                    }}
                    className="relative w-full max-w-[420px] aspect-square flex items-center justify-center cursor-pointer"
                  >
                    <img 
                      src={spotlightProduct.alternateImage} 
                      alt={spotlightProduct.name}
                      className="w-full h-full object-contain transition-all duration-300 hover:scale-[1.02]"
                    />
                  </div>
                </div>

                {/* Détails : Titre, Courte description, Prix, Bouton d'achat / téléchargement */}
                <div className="md:col-span-6 flex flex-col items-center md:items-start text-center md:text-left">
                  {spotlightProduct.editionBadge && (
                    <span className="text-[11px] font-bold uppercase tracking-widest text-zinc-500 mb-2">
                      {spotlightProduct.editionBadge}
                    </span>
                  )}

                  <h2
                    onClick={() => handleProductAction(spotlightProduct)}
                    className="text-xl sm:text-2xl font-black text-black font-sans leading-tight cursor-pointer hover:underline"
                  >
                    {spotlightProduct.name}
                  </h2>

                  <div
                    onClick={() => handleProductAction(spotlightProduct)}
                    className="text-lg sm:text-xl font-normal text-zinc-900 my-3 cursor-pointer hover:underline"
                  >
                    {spotlightProduct.price}
                  </div>

                  <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed max-w-lg mb-6">
                    {spotlightProduct.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleProductAction(spotlightProduct)}
                      className="px-8 py-3 bg-black hover:bg-zinc-800 text-white text-xs font-bold uppercase tracking-wider transition-colors rounded-none cursor-pointer flex items-center gap-2"
                    >
                      {spotlightProduct.isFree ? (
                        <>
                          <Download className="w-4 h-4" />
                          <span>Télécharger</span>
                        </>
                      ) : (
                        <>
                          <ShoppingBag className="w-4 h-4" />
                          <span>Achetez</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

              </div>
            </div>
          )}

        </div>
      </section>

      {/* ======================================================== */}
      {/* 3) SECTION OEUVRES (Fond Blanc, minimaliste, 1 ligne)    */}
      {/* ======================================================== */}
      <section
        id="artist-library-section"
        className="w-full bg-[#FFFFFF] text-[#000000] py-10 sm:py-12 border-t border-zinc-200"
      >
        <div className="w-full max-w-[1500px] mx-auto px-4 sm:px-8 lg:px-12">
          <h2 className="text-lg sm:text-xl font-bold text-black font-sans tracking-tight mb-5 md:text-center">
            Oeuvres
          </h2>

          {artistWorks.length === 0 ? (
            <p className="text-sm text-zinc-400 md:text-center">Aucune œuvre publiée.</p>
          ) : (
            <div className="md:overflow-x-auto pb-2 scrollbar-none">
              <div className="grid grid-cols-2 gap-4 md:flex md:flex-nowrap md:items-start md:gap-5 md:w-max md:mx-auto">
                {artistWorks.map(work => (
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
                    className="group w-full md:w-36 md:shrink-0 flex flex-col cursor-pointer select-none focus:outline-none"
                  >
                    <div className="w-full aspect-[2/3] overflow-hidden bg-zinc-100">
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
                    <h3 className="text-zinc-900 font-sans font-medium text-xs mt-2 leading-snug line-clamp-2 md:text-center group-hover:underline">
                      {work.title}
                    </h3>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

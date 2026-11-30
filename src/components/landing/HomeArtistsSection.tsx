import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookOpen, ChevronLeft, ChevronRight, ExternalLink, Instagram, Twitter, Youtube } from 'lucide-react';
import { useData } from '../../context/DataContext';
import { normalizeImageUrl } from '../../utils/imageUtils';
import { formatPriceXofWithEur } from '../../utils/currency';

function sanitizeExternalUrl(raw?: string): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed.replace(/^\/+/, '')}`;
}

export const HomeArtistsSection: React.FC = () => {
  const { artists, artbooks, openArtistPage, openArtbookPage, setViewMode } = useData();
  const [selectedArtistId, setSelectedArtistId] = useState<string>('');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (artists.length > 0 && !artists.some((a) => a.id === selectedArtistId)) {
      setSelectedArtistId(artists[0].id);
    }
  }, [artists, selectedArtistId]);

  const activeArtist = useMemo(() => {
    if (!artists || artists.length === 0) return null;
    return artists.find((a) => a.id === selectedArtistId) || artists[0];
  }, [artists, selectedArtistId]);

  const artistArtbooks = useMemo(() => {
    if (!activeArtist || !artbooks) return [];
    const targetName = activeArtist.name.trim().toLowerCase();
    return artbooks.filter(
      (ab) =>
        ab.artistId === activeArtist.id ||
        (ab.artistName && ab.artistName.trim().toLowerCase() === targetName)
    );
  }, [activeArtist, artbooks]);

  const handleImageError = (id: string) => {
    setFailedImages((prev) => ({ ...prev, [id]: true }));
  };

  if (!activeArtist) {
    return (
      <section
        id="section-discover-artists"
        aria-label="Découvrir l'artiste"
        className="relative py-14 sm:py-20 bg-[#0b0c12] border-b border-zinc-800/80"
      >
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center text-center gap-4">
            <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight font-almodobar text-balance">
              Découvrir <span className="text-ozi-gradient">l&apos;artiste</span>
            </h2>
            <p className="text-sm sm:text-base text-zinc-400 font-body max-w-xl mx-auto">
              Les profils des artistes et créateurs enregistrés sur OZI apparaîtront ici dès leur publication.
            </p>
            <button
              type="button"
              onClick={() => setViewMode('artistes')}
              className="mt-2 inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-sm font-bold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Espace Artistes</span>
              <ArrowRight className="w-4 h-4 text-[#ff8679]" />
            </button>
          </div>
        </div>
      </section>
    );
  }

  const resolvedPhotoUrl = failedImages[activeArtist.id]
    ? ''
    : normalizeImageUrl(activeArtist.photoUrl || activeArtist.bannerAvatarUrl || '', '');

  const socialLinks = [
    {
      key: 'instagram',
      label: 'Instagram',
      url: sanitizeExternalUrl(activeArtist.socials?.instagram),
      icon: Instagram,
    },
    {
      key: 'youtube',
      label: 'YouTube',
      url: sanitizeExternalUrl(activeArtist.socials?.youtube),
      icon: Youtube,
    },
    {
      key: 'twitter',
      label: 'X / Twitter',
      url: sanitizeExternalUrl(activeArtist.socials?.twitter),
      icon: Twitter,
    },
    {
      key: 'artstation',
      label: 'ArtStation',
      url: sanitizeExternalUrl(activeArtist.socials?.artstation),
      icon: ExternalLink,
    },
  ].filter((item) => Boolean(item.url));


  const foundIndex = artists.findIndex((a) => a.id === activeArtist.id);
  const activeIndex = foundIndex >= 0 ? foundIndex : 0;

  const handlePrevArtist = () => {
    if (artists.length <= 1) return;
    const prevIndex = (activeIndex - 1 + artists.length) % artists.length;
    setSelectedArtistId(artists[prevIndex].id);
  };

  const handleNextArtist = () => {
    if (artists.length <= 1) return;
    const nextIndex = (activeIndex + 1) % artists.length;
    setSelectedArtistId(artists[nextIndex].id);
  };

  return (
    <section
      id="section-discover-artists"
      aria-label="Découvrir l'artiste enregistré sur le site"
      className="relative py-14 sm:py-20 lg:py-24 bg-[#0b0c12] border-b border-zinc-800/80 overflow-hidden"
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* Centered Vertical Artist Spotlight */}
        <div className="relative flex flex-col items-center text-center">
          {/* Side Carousel Arrows (when multiple artists exist) */}
          {artists.length > 1 && (
            <>
              <button
                type="button"
                onClick={handlePrevArtist}
                aria-label="Artiste précédent"
                className="hidden sm:flex items-center justify-center w-10 h-10 rounded-full bg-[#ff8679] hover:bg-[#eb6e60] text-white shadow-lg transition-transform hover:scale-105 active:scale-95 cursor-pointer absolute left-0 top-12 z-20"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={handleNextArtist}
                aria-label="Artiste suivant"
                className="hidden sm:flex items-center justify-center w-10 h-10 rounded-full bg-[#ff8679] hover:bg-[#eb6e60] text-white shadow-lg transition-transform hover:scale-105 active:scale-95 cursor-pointer absolute right-0 top-12 z-20"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}

          {/* 1. Photo au centre (cercle avec bordure accentuée) */}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => openArtistPage(activeArtist.slug || activeArtist.id)}
              aria-label={`Ouvrir le profil de ${activeArtist.name}`}
              className="group relative w-28 h-28 sm:w-32 sm:h-32 rounded-full overflow-hidden bg-zinc-950 border-[3px] border-[#ff8679] hover:border-[#ffa296] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff8679] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0b0c12] shadow-xl shadow-[#ff8679]/15"
            >
              {resolvedPhotoUrl ? (
                <img
                  src={resolvedPhotoUrl}
                  alt={activeArtist.name}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  onError={() => handleImageError(activeArtist.id)}
                  className="w-full h-full rounded-full object-cover object-top transition-transform duration-300 ease-out group-hover:scale-105"
                />
              ) : (
                <div className="w-full h-full rounded-full flex items-center justify-center bg-gradient-to-br from-zinc-900 via-[#151621] to-zinc-950">
                  <span className="text-3xl sm:text-4xl font-black text-[#ff8679] font-almodobar">
                    {activeArtist.name.charAt(0).toUpperCase()}
                  </span>
                </div>
              )}
            </button>
          </div>

          {/* 2. Nom en dessous */}
          <h3 className="mt-5 text-2xl sm:text-3xl font-black text-white tracking-tight leading-tight font-almodobar text-center text-balance">
            {activeArtist.name}
          </h3>

          {/* Œuvre phare centrée */}
          {activeArtist.featuredSeriesTitle && (
            <p className="mt-2 text-xs sm:text-sm font-semibold text-[#ffa296] font-body text-center">
              Œuvre phare · {activeArtist.featuredSeriesTitle}
            </p>
          )}

          {/* 3. Sous-texte (biographie centrée) */}
          <p className="mt-4 text-sm sm:text-base text-zinc-300 leading-relaxed font-body max-w-2xl mx-auto text-center whitespace-pre-line line-clamp-5">
            {activeArtist.bio ||
              `Découvrez l'univers graphique, les créations et les artbooks officiels de ${activeArtist.name} sur OZI.`}
          </p>

          {/* 4. Artbooks centrés en dessous */}
          {artistArtbooks.length > 0 && (
            <div className="w-full max-w-3xl mx-auto mt-8 pt-6 border-t border-zinc-800/80 text-center">
              <div className="flex items-center justify-center gap-2 mb-4">
                <span className="text-xs font-bold text-zinc-400 font-body">
                  Artbooks &amp; Éditions disponibles
                </span>
                <span aria-hidden="true" className="text-zinc-600">
                  ·
                </span>
                <span className="text-xs font-mono tabular-nums text-zinc-500">
                  {artistArtbooks.length} titre{artistArtbooks.length > 1 ? 's' : ''}
                </span>
              </div>

              <div className="flex flex-wrap items-stretch justify-center gap-4">
                {artistArtbooks.slice(0, 3).map((ab) => {
                  const isFree = Boolean(ab.isFree || !ab.price || ab.price === 0);
                  const coverUrl = failedImages[`ab-${ab.id}`]
                    ? ''
                    : normalizeImageUrl(ab.coverUrl, '');

                  return (
                    <button
                      key={ab.id}
                      type="button"
                      onClick={() => openArtbookPage(ab.slug || ab.id)}
                      className="group relative w-44 h-44 sm:w-48 sm:h-48 aspect-square rounded-none border-0 outline-none overflow-hidden bg-[#11121a] hover:bg-[#171824] transition-transform duration-300 hover:scale-[1.02] text-left cursor-pointer flex flex-col justify-end"
                    >
                      {coverUrl ? (
                        <img
                          src={coverUrl}
                          alt={ab.title}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          onError={() => handleImageError(`ab-${ab.id}`)}
                          className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="absolute inset-0 flex items-center justify-center bg-zinc-900">
                          <BookOpen className="w-8 h-8 text-zinc-600" />
                        </div>
                      )}
                      <div className="relative z-10 w-full p-3 bg-gradient-to-t from-black/90 via-black/60 to-transparent">
                        <div className="text-xs sm:text-sm font-bold text-white truncate group-hover:text-[#ff8679] transition-colors">
                          {ab.title}
                        </div>
                        <div className="text-[11px] text-zinc-300 mt-0.5 tabular-nums font-body truncate">
                          {isFree ? 'Gratuit' : formatPriceXofWithEur(ab.price)}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Actions centrées (CTA + Réseaux + Bouton Tous les artistes) */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              id="discover-artist-cta-btn"
              type="button"
              onClick={() => openArtistPage(activeArtist.slug || activeArtist.id)}
              className="inline-flex items-center justify-center gap-2.5 px-7 py-3 min-h-[46px] rounded-2xl bg-ozi-primary bg-ozi-primary-hover text-white font-black text-sm sm:text-base shadow-xl glow-ozi hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0 font-almodobar"
            >
              <span>Découvrir {activeArtist.name}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>

            {artists.length > 1 && (
              <button
                type="button"
                onClick={() => setViewMode('artistes')}
                className="inline-flex items-center gap-2 px-4 py-3 min-h-[46px] rounded-2xl bg-zinc-900 hover:bg-zinc-800 text-xs sm:text-sm font-bold text-zinc-200 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Tous les artistes ({artists.length})</span>
                <ArrowRight className="w-4 h-4 text-[#ff8679]" />
              </button>
            )}

            {socialLinks.length > 0 && (
              <div className="flex items-center justify-center gap-2">
                {socialLinks.map((social) => {
                  const Icon = social.icon;
                  return (
                    <a
                      key={social.key}
                      href={social.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${social.label} de ${activeArtist.name}`}
                      title={social.label}
                      className="w-10 h-10 rounded-xl bg-zinc-900 hover:bg-zinc-800 flex items-center justify-center text-zinc-400 hover:text-white transition-colors"
                    >
                      <Icon className="w-4 h-4" />
                    </a>
                  );
                })}
              </div>
            )}
          </div>

          {/* Points de pagination centrés (comme sur l'exemple) */}
          {artists.length > 1 && (
            <div
              className="mt-7 flex items-center justify-center gap-2"
              role="tablist"
              aria-label="Choisir un artiste à découvrir"
            >
              {artists.map((artist) => {
                const isSelected = artist.id === activeArtist.id;
                return (
                  <button
                    key={artist.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    aria-label={artist.name}
                    title={artist.name}
                    onClick={() => setSelectedArtistId(artist.id)}
                    className={`rounded-full transition-all cursor-pointer ${
                      isSelected
                        ? 'w-3 h-3 bg-[#ff8679]'
                        : 'w-2.5 h-2.5 bg-zinc-700 hover:bg-zinc-500'
                    }`}
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

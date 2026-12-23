import React, { useEffect, useState, useMemo } from 'react';
import { 
  ArrowLeft, 
  Star, 
  ChevronRight,
  Play,
  BookOpen,
  Eye,
  Heart
} from 'lucide-react';
import { Series, Chapter } from '../../types';
import { useData } from '../../context/DataContext';
import { ChapterSection } from './chapters/ChapterSection';
import { WorkBanner } from './banner/WorkBanner';
import { AuthorAndShopSection } from './author-shop/AuthorAndShopSection';
import { WorkReviewsSection } from '../comments/WorkReviewsSection';
import { getWorkFormat } from '../../utils/seriesFormat';
import { normalizeImageUrl } from '../../utils/imageUtils';
import {
  getDisplayProgressPercent,
  useSeriesReadingProgress
} from '../../services/readingProgressService';

export const OeuvreDetailPage: React.FC = () => {
  const { 
    series, 
    selectedOeuvreId, 
    openOeuvrePage,
    openReader, 
    openTeaserModal, 
    teasers, 
    setViewMode,
    adminAuth,
    isCatalogHydrated
  } = useData();

  const [isLiked, setIsLiked] = useState(false);

  // Find target series by id, slug (case-insensitive), or slugified title
  const currentSeries = useMemo(() => {
    if (!series || series.length === 0) return null;
    const publicPool = series.filter(s => s.published !== false);
    if (!selectedOeuvreId) {
      return adminAuth.isAuthenticated ? series[0] : (publicPool[0] || null);
    }

    const q = selectedOeuvreId.toLowerCase();
    const slugify = (v?: string) =>
      (v || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');

    const matchedAll = series.find(
      s =>
        s.id === selectedOeuvreId ||
        s.slug?.toLowerCase() === q ||
        slugify(s.title) === q
    );

    if (matchedAll) {
      if (matchedAll.published === false && !adminAuth.isAuthenticated) {
        return null;
      }
      return matchedAll;
    }

    return adminAuth.isAuthenticated ? series[0] : (publicPool[0] || null);
  }, [series, selectedOeuvreId, adminAuth.isAuthenticated]);

  const savedProgress = useSeriesReadingProgress(currentSeries?.id);

  // Teaser for this series if exists
  const seriesTeaser = useMemo(() => {
    if (!currentSeries || !teasers) return null;
    return teasers.find(t => t.seriesId === currentSeries.id || t.seriesTitle?.toLowerCase() === currentSeries.title.toLowerCase()) || null;
  }, [currentSeries, teasers]);

  // Related series in similar genres (only published works)
  const relatedSeries = useMemo(() => {
    if (!currentSeries || !series) return [];
    return series
      .filter(s => s.id !== currentSeries.id && s.published !== false)
      .filter(s => s.genre === currentSeries.genre || s.country === currentSeries.country)
      .slice(0, 3);
  }, [series, currentSeries]);

  useEffect(() => {
    window.scrollTo(0, 0);
    setIsLiked(false);
  }, [currentSeries?.id]);

  if (!currentSeries) {
    if (!isCatalogHydrated) {
      return (
        <div className="min-h-[70vh] bg-[#0c0d12] text-white flex flex-col items-center justify-center p-6 text-center">
          <div className="w-10 h-10 rounded-full border-2 border-white/15 border-t-[#ff8679] animate-spin mb-4" />
          <p className="text-sm text-zinc-400">Chargement de l'œuvre…</p>
        </div>
      );
    }
    return (
      <div className="min-h-[70vh] bg-[#0c0d12] text-white flex flex-col items-center justify-center p-6 text-center">
        <h2 className="text-2xl font-bold mb-4">Œuvre introuvable</h2>
        <p className="text-zinc-400 mb-6 max-w-md">L'œuvre demandée n'existe pas ou a été retirée du catalogue.</p>
        <button
          onClick={() => setViewMode('oeuvres')}
          className="px-6 py-2.5 rounded-full bg-[#ff8679] text-white font-semibold hover:bg-[#eb6e60] transition-colors"
        >
          Retour au catalogue
        </button>
      </div>
    );
  }

  const workFormat = getWorkFormat(currentSeries);
  const romanWork = workFormat === 'roman';

  const chapters: Chapter[] = currentSeries.chapters && currentSeries.chapters.length > 0 
    ? currentSeries.chapters 
    : [
        {
          id: `${currentSeries.id}-ch-1`,
          seriesId: currentSeries.id,
          chapterNumber: 1,
          title: 'Prologue & Chapitre 1',
          releaseDate: currentSeries.updatedAt || '2026-08-20',
          isFree: true,
          coinsRequired: 0,
          likesCount: 0,
          readTimeMinutes: 6,
          summary: 'Découvrez les premiers pas et l\'ouverture de l\'histoire.',
          pages: romanWork ? [] : [normalizeImageUrl(currentSeries.coverUrl, '/images/ozi_mosaic_banner.jpg')],
          novelContent: romanWork ? currentSeries.synopsis : undefined
        }
      ];

  const firstChapter = chapters[0];
  const resumeChapter =
    savedProgress && chapters.find((ch) => ch.id === savedProgress.chapterId)
      ? chapters.find((ch) => ch.id === savedProgress.chapterId)!
      : null;
  const resumePercent = getDisplayProgressPercent(savedProgress);
  const ctaLabel = resumeChapter
    ? savedProgress?.isCompleted
      ? `Relire · Ch. ${resumeChapter.chapterNumber ?? savedProgress.chapterNumber}`
      : resumePercent > 0
        ? `Reprendre · Ch. ${resumeChapter.chapterNumber ?? savedProgress?.chapterNumber} (${resumePercent}%)`
        : `Reprendre · Ch. ${resumeChapter.chapterNumber ?? savedProgress?.chapterNumber}`
    : undefined;
  const publishedChaptersCount =
    currentSeries.chapters && currentSeries.chapters.length > 0
      ? currentSeries.chapters.filter((c) => c.published !== false).length || currentSeries.chapters.length
      : currentSeries.chaptersCount || chapters.length;
  const totalViewsCount = currentSeries.totalReads || 0;
  const totalLikesCount = Math.max(
    currentSeries.totalLikes || 0,
    (currentSeries.chapters || []).reduce((acc, ch) => acc + (ch.likesCount || 0), 0)
  );

  return (
    <article id="oeuvre-standalone-page" className="min-h-screen bg-[#07080c] text-white pb-24 font-sans relative overflow-hidden">
      
      {/* 0. Top Navigation & Breadcrumbs Bar */}
      <div className="bg-[#0b0c13]/90 border-b border-zinc-800/80 sticky top-0 z-20 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <nav aria-label="Fil d'Ariane" className="flex items-center gap-1.5 text-xs text-zinc-400 flex-wrap">
              <button 
                onClick={() => setViewMode('accueil')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Accueil
              </button>
              <ChevronRight className="w-3.5 h-3.5 text-zinc-600" />
              <button 
                onClick={() => setViewMode('oeuvres')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Catalogue des Œuvres
              </button>
              <ChevronRight className="w-3.5 h-3.5 text-zinc-600" />
              <span className="text-orange-400 font-medium truncate max-w-[200px] sm:max-w-xs">
                {currentSeries.title}
              </span>
            </nav>

            <button
              id="back-to-catalog-top-btn"
              onClick={() => setViewMode('oeuvres')}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-zinc-900/90 border border-zinc-800 text-xs font-semibold text-zinc-300 hover:text-white hover:bg-zinc-800 transition-all cursor-pointer shadow-sm"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>
                {workFormat === 'roman'
                  ? 'Tous les Romans'
                  : workFormat === 'manga'
                  ? 'Tous les Mangas'
                  : 'Tous les Webtoons'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Admin Offline Preview Banner */}
      {adminAuth.isAuthenticated && currentSeries.published === false && (
        <div className="bg-rose-950/80 border-b border-rose-500/40 px-4 py-2.5 text-center text-xs font-semibold text-rose-200">
          Aperçu administrateur : cette œuvre est actuellement hors connexion et invisible pour les visiteurs.
        </div>
      )}

      {/* 1. Large Top Hero WorkBanner */}
      <WorkBanner 
        work={currentSeries} 
        onReadFirstChapter={() => openReader(currentSeries.id, (resumeChapter || firstChapter).id)}
        ctaLabel={ctaLabel}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 pt-6">

        {/* 2. Direct Synopsis Section (Unframed & Clean) */}
        <section className="mb-10 relative">
          <div className="flex items-center justify-between gap-4 flex-wrap mb-4">
            <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-orange-400 font-heading">
              Synopsis
            </h2>
            <div className="flex items-center gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-300 font-medium">
                {currentSeries.genre}
              </span>
              <span className="px-2.5 py-1 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-300 font-medium">
                {currentSeries.ageRating || 'Tous publics'}
              </span>
              <span className={`px-2.5 py-1 rounded-md font-semibold ${
                currentSeries.status === 'completed' 
                  ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-800/60' 
                  : 'bg-[#ff8679]/15 text-[#ffa296] border border-[#ff8679]/30'
              }`}>
                {currentSeries.status === 'completed' ? 'Terminé' : 'En cours'}
              </span>
            </div>
          </div>

          <p className="text-sm sm:text-base text-zinc-200 leading-relaxed font-body mb-4">
            {currentSeries.synopsis}
          </p>

          <div className="flex items-center whitespace-nowrap gap-3.5 sm:gap-6 text-xs sm:text-sm text-zinc-300 font-medium mb-6 overflow-x-auto scrollbar-none">
            <span className="inline-flex items-center gap-1.5 shrink-0">
              <BookOpen className="w-4 h-4 text-orange-400 shrink-0" />
              <span>{publishedChaptersCount} chapitre{publishedChaptersCount > 1 ? 's' : ''}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 shrink-0">
              <Eye className="w-4 h-4 text-zinc-400 shrink-0" />
              <span>{totalViewsCount.toLocaleString('fr-FR')} vue{totalViewsCount > 1 ? 's' : ''}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 shrink-0">
              <Heart className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{totalLikesCount.toLocaleString('fr-FR')} j&apos;aime</span>
            </span>
          </div>

          {seriesTeaser && (
            <div className="flex items-center gap-2 flex-wrap pt-2">
              <button
                onClick={() => openTeaserModal(seriesTeaser)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-zinc-900 hover:bg-zinc-800 text-white font-bold text-xs border border-zinc-700 transition-all cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 text-orange-400 fill-orange-400" />
                <span>Bande-Annonce</span>
              </button>
            </div>
          )}
        </section>

        {/* Editorial Dynamic Chapter Section */}
        <ChapterSection series={currentSeries} />

        {/* Author & Shop Sections (L'Auteur et Boutique) - Placé en bas des chapitres */}
        <AuthorAndShopSection series={currentSeries} />

        {/* Espace Avis & Notations des Lecteurs (Étape 5) */}
        <section className="pt-8">
          <WorkReviewsSection seriesId={currentSeries.id} seriesTitle={currentSeries.title} />
        </section>

        {/* Related Series Recommendations */}
        {relatedSeries.length > 0 && (
          <section className="pt-8">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl sm:text-2xl font-black text-white font-almodobar">
                Dans le même univers / Recommandé
              </h2>
              <button
                onClick={() => setViewMode('oeuvres')}
                className="text-xs sm:text-sm font-semibold text-orange-400 hover:text-orange-300 flex items-center gap-1 cursor-pointer"
              >
                <span>Voir tout le catalogue</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
              {relatedSeries.map(rel => (
                <div
                  key={rel.id}
                  onClick={() => openOeuvrePage(rel.slug || rel.id)}
                  className="group p-4 rounded-2xl bg-[#0d0e15] border border-zinc-800/80 hover:border-orange-500/40 transition-all cursor-pointer flex gap-3.5"
                >
                  <div className="w-20 aspect-[2/3] rounded-xl overflow-hidden bg-zinc-900 shrink-0 border border-zinc-800">
                    <img
                      src={normalizeImageUrl(rel.coverUrl, '/images/ozi_mosaic_banner.jpg')}
                      alt={rel.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const target = e.currentTarget;
                        if (!target.dataset.fallbackApplied) {
                          target.dataset.fallbackApplied = '1';
                          target.src = '/images/ozi_mosaic_banner.jpg';
                        }
                      }}
                    />
                  </div>
                  <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                    <div>
                      <span className="text-[10px] font-bold text-orange-400 uppercase font-heading">
                        {rel.genre}
                      </span>
                      <h3 className="text-sm font-bold text-white group-hover:text-orange-300 transition-colors line-clamp-2 mt-0.5 font-heading">
                        {rel.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-zinc-400">
                      <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                      <span>{typeof rel.rating === 'number' && rel.rating > 0 ? rel.rating.toFixed(1) : '—'}</span>
                      <span className="text-zinc-600">•</span>
                      <span>{rel.country}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Bottom Back Button */}
        <div className="mt-14 text-center">
          <button
            onClick={() => setViewMode('oeuvres')}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-sm font-semibold text-zinc-200 hover:text-white transition-all shadow-md cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Retour au catalogue complet</span>
          </button>
        </div>

      </div>
    </article>
  );
};

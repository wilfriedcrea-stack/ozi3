import React, { useState, useEffect, useRef } from 'react';
import { 
  X, 
  ChevronLeft, 
  ChevronRight, 
  Heart, 
  Maximize2, 
  Minimize2, 
  ZoomIn, 
  ZoomOut, 
  Volume2,
  VolumeX,
  WifiOff,
  Type,
  Clock,
  MessageSquare,
  ArrowLeftRight,
  Image as ImageIcon,
  RotateCcw
} from 'lucide-react';
import { useData } from '../../context/DataContext';
import { ambientAudio } from '../../lib/ambientAudioEngine';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { WorkReviewsSection } from '../comments/WorkReviewsSection';
import {
  NovelContentRenderer,
  NovelFontFamily,
  NovelFontSize,
  NovelReaderTheme
} from './NovelContentRenderer';
import {
  countNovelWords,
  estimateNovelReadMinutes,
  isMangaWork,
  isNovelChapterContent
} from '../../utils/seriesFormat';
import { normalizeImageUrl } from '../../utils/imageUtils';
import {
  flushReadingProgressToCloud,
  getSeriesReadingProgress,
  saveReadingProgress
} from '../../services/readingProgressService';
import { showAppToast } from '../common/AppToast';

interface NovelReaderPrefs {
  theme: NovelReaderTheme;
  fontSize: NovelFontSize;
  fontFamily: NovelFontFamily;
}

const NOVEL_PREFS_KEY = 'ozi_novel_reader_prefs_v1';
const FONT_SIZE_ORDER: NovelFontSize[] = ['sm', 'md', 'lg', 'xl'];

function loadNovelPrefs(): NovelReaderPrefs {
  try {
    const raw = localStorage.getItem(NOVEL_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        theme: parsed.theme === 'light' || parsed.theme === 'sepia' ? parsed.theme : 'dark',
        fontSize: FONT_SIZE_ORDER.includes(parsed.fontSize) ? parsed.fontSize : 'md',
        fontFamily: parsed.fontFamily === 'sans' ? 'sans' : 'serif'
      };
    }
  } catch {}
  return { theme: 'dark', fontSize: 'md', fontFamily: 'serif' };
}

type MangaReadingDirection = 'ltr' | 'rtl';
const MANGA_PREFS_KEY = 'ozi_manga_reader_prefs_v1';

function loadMangaDirection(): MangaReadingDirection {
  try {
    const raw = localStorage.getItem(MANGA_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return parsed.direction === 'rtl' ? 'rtl' : 'ltr';
    }
  } catch {}
  return 'ltr';
}

export const WebtoonReaderModal: React.FC = () => {
  const { 
    activeReaderSeries, 
    activeReaderChapter, 
    closeReader, 
    openReader, 
    likeChapter,
    currentUser
  } = useData();

  const isOnline = useOnlineStatus();
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [fullscreen, setFullscreen] = useState<boolean>(false);
  const [liked, setLiked] = useState<boolean>(false);
  const [isAudioMuted, setIsAudioMuted] = useState<boolean>(false);
  const [scrollProgress, setScrollProgress] = useState<number>(0);
  const [showNovelSettings, setShowNovelSettings] = useState<boolean>(false);
  const [novelPrefs, setNovelPrefs] = useState<NovelReaderPrefs>(loadNovelPrefs);
  const [currentPageIndex, setCurrentPageIndex] = useState<number>(0);
  const [mangaDirection, setMangaDirection] = useState<MangaReadingDirection>(loadMangaDirection);
  const [showMangaComments, setShowMangaComments] = useState<boolean>(false);
  const [brokenMangaPages, setBrokenMangaPages] = useState<Record<string, boolean>>({});
  const [mangaRetryTick, setMangaRetryTick] = useState<number>(0);
  const audioStartedRef = useRef<boolean>(false);
  const scrollContainerRef = useRef<HTMLElement>(null);
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const latestProgressRef = useRef<{ scrollPercent: number; pageIndex: number }>({
    scrollPercent: 0,
    pageIndex: 0
  });
  const pendingScrollRestoreRef = useRef<number | null>(null);
  const currentUid = currentUser?.uid || null;

  const toggleMangaDirection = () => {
    setMangaDirection((prev) => {
      const next: MangaReadingDirection = prev === 'ltr' ? 'rtl' : 'ltr';
      try {
        localStorage.setItem(MANGA_PREFS_KEY, JSON.stringify({ direction: next }));
      } catch {}
      return next;
    });
  };

  const updateNovelPrefs = (patch: Partial<NovelReaderPrefs>) => {
    setNovelPrefs((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(NOVEL_PREFS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  // Auto-play immersive ambient soundtrack and restore saved reading progress
  useEffect(() => {
    setZoomLevel(100);
    setLiked(false);
    setShowMangaComments(false);
    setBrokenMangaPages({});
    setMangaRetryTick(0);
    pendingScrollRestoreRef.current = null;

    if (!activeReaderChapter || !activeReaderSeries) {
      setScrollProgress(0);
      setCurrentPageIndex(0);
      latestProgressRef.current = { scrollPercent: 0, pageIndex: 0 };
      return;
    }

    const chapterPagesCount = (activeReaderChapter.pages || []).filter(Boolean).length;
    const isRomanCh = isNovelChapterContent(activeReaderChapter, activeReaderSeries);
    const isMangaCh = !isRomanCh && isMangaWork(activeReaderSeries);
    const saved = getSeriesReadingProgress(activeReaderSeries.id);
    const isSameChapter = saved && saved.chapterId === activeReaderChapter.id;

    let restoredPage = 0;
    let restoredScroll = 0;

    if (isSameChapter && !saved.isCompleted) {
      if (isMangaCh && chapterPagesCount > 1 && saved.pageIndex > 0) {
        restoredPage = Math.min(saved.pageIndex, chapterPagesCount - 1);
        showAppToast(`Reprise à la page ${restoredPage + 1}/${chapterPagesCount}`, 'info');
      } else if (!isMangaCh && saved.scrollPercent >= 5 && saved.scrollPercent < 95) {
        restoredScroll = saved.scrollPercent;
        pendingScrollRestoreRef.current = restoredScroll;
        showAppToast(`Reprise de lecture à ${Math.round(restoredScroll)}%`, 'info');
      }
    }

    setCurrentPageIndex(restoredPage);
    setScrollProgress(restoredScroll);
    latestProgressRef.current = { scrollPercent: restoredScroll, pageIndex: restoredPage };

    // Scroll to top (or restore saved scroll ratio once content has laid out)
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }

    let restoreTimerA: number | undefined;
    let restoreTimerB: number | undefined;
    if (restoredScroll > 0) {
      const applyScrollRestore = () => {
        const el = scrollContainerRef.current;
        if (!el || pendingScrollRestoreRef.current === null) return;
        const maxScroll = el.scrollHeight - el.clientHeight;
        if (maxScroll > 120) {
          el.scrollTop = (pendingScrollRestoreRef.current / 100) * maxScroll;
          pendingScrollRestoreRef.current = null;
        }
      };
      restoreTimerA = window.setTimeout(applyScrollRestore, 120);
      restoreTimerB = window.setTimeout(applyScrollRestore, 600);
    }

    // Record opened chapter immediately so "Reprendre Ch. X" appears right away
    saveReadingProgress(
      {
        seriesId: activeReaderSeries.id,
        seriesTitle: activeReaderSeries.title,
        seriesSlug: activeReaderSeries.slug || '',
        coverUrl: activeReaderSeries.coverUrl || '',
        chapterId: activeReaderChapter.id,
        chapterNumber: activeReaderChapter.chapterNumber ?? 1,
        chapterTitle: activeReaderChapter.title || '',
        scrollPercent: restoredScroll,
        pageIndex: restoredPage,
        totalPages: isMangaCh ? chapterPagesCount : 0
      },
      { uid: currentUid }
    );

    // Launch ambient soundtrack for this chapter
    const launchAudio = () => {
      ambientAudio.playChapterAudio(
        activeReaderChapter.audioConfig,
        activeReaderSeries.genre
      );
      ambientAudio.resumeAudioContext();
    };

    launchAudio();
    audioStartedRef.current = true;

    // Browser autoplay policy handler: ensure sound starts on first interaction if blocked
    const handleFirstGesture = () => {
      ambientAudio.resumeAudioContext();
      if (!ambientAudio.isPlaying() && !isAudioMuted) {
        launchAudio();
      }
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
      window.removeEventListener('scroll', handleFirstGesture, true);
    };

    window.addEventListener('pointerdown', handleFirstGesture, { once: true });
    window.addEventListener('keydown', handleFirstGesture, { once: true });
    window.addEventListener('scroll', handleFirstGesture, { capture: true, once: true });

    return () => {
      if (restoreTimerA !== undefined) window.clearTimeout(restoreTimerA);
      if (restoreTimerB !== undefined) window.clearTimeout(restoreTimerB);
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
      window.removeEventListener('scroll', handleFirstGesture, true);
    };
  }, [activeReaderChapter?.id, activeReaderSeries?.id]);

  // Handle scroll progress tracking & persist reading position
  const handleScroll = (e: React.UIEvent<HTMLElement>) => {
    const target = e.currentTarget;
    const maxScroll = target.scrollHeight - target.clientHeight;
    const percentage =
      maxScroll > 0 ? Math.min(100, Math.max(0, (target.scrollTop / maxScroll) * 100)) : 0;
    setScrollProgress(percentage);
    latestProgressRef.current.scrollPercent = percentage;

    if (activeReaderSeries && activeReaderChapter && !isMangaChapter) {
      saveReadingProgress(
        {
          seriesId: activeReaderSeries.id,
          seriesTitle: activeReaderSeries.title,
          seriesSlug: activeReaderSeries.slug || '',
          coverUrl: activeReaderSeries.coverUrl || '',
          chapterId: activeReaderChapter.id,
          chapterNumber: activeReaderChapter.chapterNumber ?? 1,
          chapterTitle: activeReaderChapter.title || '',
          scrollPercent: percentage,
          pageIndex: 0,
          totalPages: 0
        },
        { uid: currentUid }
      );
    }
  };

  // Persist current position immediately and stop audio when closing the reader
  const handleClose = () => {
    if (activeReaderSeries && activeReaderChapter) {
      const currentPages = (activeReaderChapter.pages || []).filter(Boolean).length;
      const isMangaCh =
        !isNovelChapterContent(activeReaderChapter, activeReaderSeries) &&
        isMangaWork(activeReaderSeries);
      saveReadingProgress(
        {
          seriesId: activeReaderSeries.id,
          seriesTitle: activeReaderSeries.title,
          seriesSlug: activeReaderSeries.slug || '',
          coverUrl: activeReaderSeries.coverUrl || '',
          chapterId: activeReaderChapter.id,
          chapterNumber: activeReaderChapter.chapterNumber ?? 1,
          chapterTitle: activeReaderChapter.title || '',
          scrollPercent: latestProgressRef.current.scrollPercent,
          pageIndex: latestProgressRef.current.pageIndex,
          totalPages: isMangaCh ? currentPages : 0
        },
        { uid: currentUid, immediate: true }
      );
      flushReadingProgressToCloud();
    }
    setShowMangaComments(false);
    ambientAudio.stop();
    closeReader();
  };

  // Precompute chapter & format info safely so keyboard/preload hooks stay unconditional
  const chapters = activeReaderSeries?.chapters || [];
  const currentChapterIndex = activeReaderChapter
    ? chapters.findIndex(c => c.id === activeReaderChapter.id)
    : -1;
  const prevChapter = currentChapterIndex > 0 ? chapters[currentChapterIndex - 1] : null;
  const nextChapter =
    currentChapterIndex >= 0 && currentChapterIndex < chapters.length - 1
      ? chapters[currentChapterIndex + 1]
      : null;

  const displayedPages = React.useMemo(
    () =>
      (activeReaderChapter?.pages || [])
        .map((p) => normalizeImageUrl(p))
        .filter(Boolean),
    [activeReaderChapter?.pages]
  );
  const normalizedSeriesCover = normalizeImageUrl(activeReaderSeries?.coverUrl, '/images/ozi_mosaic_banner.jpg');
  const totalPages = displayedPages.length;
  const safePageIndex = totalPages > 0 ? Math.min(currentPageIndex, totalPages - 1) : 0;
  const currentMangaPageUrl = displayedPages[safePageIndex] || '';
  const currentMangaPageKey = `${activeReaderChapter?.id || 'ch'}-${safePageIndex}-${mangaRetryTick}`;
  const isCurrentMangaPageBroken = Boolean(currentMangaPageUrl && brokenMangaPages[currentMangaPageKey]);
  const isNovelChapter = isNovelChapterContent(activeReaderChapter, activeReaderSeries);
  const isMangaChapter = !isNovelChapter && isMangaWork(activeReaderSeries);
  const mangaProgress = totalPages > 0 ? ((safePageIndex + 1) / totalPages) * 100 : 0;
  const isLastMangaPage = totalPages > 0 && safePageIndex >= totalPages - 1;
  const isFirstMangaPage = safePageIndex <= 0;

  const goToMangaPage = (index: number) => {
    if (totalPages === 0) return;
    const clamped = Math.max(0, Math.min(totalPages - 1, index));
    setCurrentPageIndex(clamped);
    latestProgressRef.current.pageIndex = clamped;
    if (activeReaderSeries && activeReaderChapter) {
      saveReadingProgress(
        {
          seriesId: activeReaderSeries.id,
          seriesTitle: activeReaderSeries.title,
          seriesSlug: activeReaderSeries.slug || '',
          coverUrl: activeReaderSeries.coverUrl || '',
          chapterId: activeReaderChapter.id,
          chapterNumber: activeReaderChapter.chapterNumber ?? 1,
          chapterTitle: activeReaderChapter.title || '',
          scrollPercent: ((clamped + 1) / totalPages) * 100,
          pageIndex: clamped,
          totalPages
        },
        { uid: currentUid }
      );
    }
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
      scrollContainerRef.current.scrollLeft = 0;
    }
  };

  const goNextMangaPage = () => {
    if (safePageIndex < totalPages - 1) {
      goToMangaPage(safePageIndex + 1);
    } else if (nextChapter && activeReaderSeries) {
      openReader(activeReaderSeries.id, nextChapter.id);
    }
  };

  const goPrevMangaPage = () => {
    if (safePageIndex > 0) {
      goToMangaPage(safePageIndex - 1);
    } else if (prevChapter && activeReaderSeries) {
      openReader(activeReaderSeries.id, prevChapter.id);
    }
  };

  // Preload adjacent pages in Manga mode for instant page turns
  useEffect(() => {
    if (!isMangaChapter || totalPages === 0) return;
    const neighbors = [displayedPages[safePageIndex + 1], displayedPages[safePageIndex - 1]];
    neighbors.forEach((url) => {
      if (url) {
        const img = new Image();
        img.src = url;
      }
    });
  }, [isMangaChapter, safePageIndex, displayedPages, totalPages]);

  // Keyboard shortcuts: Escape to close, Left/Right arrows to turn Manga pages
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showMangaComments) {
          setShowMangaComments(false);
          return;
        }
        handleClose();
        return;
      }

      if (!isMangaChapter || showMangaComments) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (mangaDirection === 'rtl') {
          goPrevMangaPage();
        } else {
          goNextMangaPage();
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (mangaDirection === 'rtl') {
          goNextMangaPage();
        } else {
          goPrevMangaPage();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  });

  // Stop soundtrack when modal closes (unmounts)
  useEffect(() => {
    return () => {
      ambientAudio.stop();
    };
  }, []);

  if (!activeReaderSeries || !activeReaderChapter) return null;

  const novelText = (activeReaderChapter.novelContent || '').trim();
  const novelWordCount = activeReaderChapter.wordCount || countNovelWords(novelText);
  const novelReadMinutes = activeReaderChapter.readTimeMinutes || estimateNovelReadMinutes(novelWordCount);

  const activeTheme = isNovelChapter ? novelPrefs.theme : 'dark';
  const themeClasses = {
    dark: {
      shell: 'bg-[#09090e] text-zinc-100',
      header: 'bg-[#12121c]/95 text-zinc-100',
      surface: 'bg-[#12121c]',
      control: 'bg-[#1c1c2b] hover:bg-[#26263a] text-zinc-200',
      muted: 'text-zinc-400',
      title: 'text-white',
      accent: 'text-orange-400'
    },
    light: {
      shell: 'bg-[#f4f4f6] text-zinc-900',
      header: 'bg-white/95 text-zinc-900 shadow-sm',
      surface: 'bg-white shadow-xl',
      control: 'bg-zinc-100 hover:bg-zinc-200 text-zinc-800',
      muted: 'text-zinc-500',
      title: 'text-zinc-950',
      accent: 'text-orange-600'
    },
    sepia: {
      shell: 'bg-[#efe6d2] text-[#3b2f22]',
      header: 'bg-[#f7f0e0]/95 text-[#3b2f22] shadow-sm',
      surface: 'bg-[#fbf6ea] shadow-xl',
      control: 'bg-[#e8dcc2] hover:bg-[#dfd0b0] text-[#3b2f22]',
      muted: 'text-[#6e5a44]',
      title: 'text-[#24190e]',
      accent: 'text-[#b45309]'
    }
  }[activeTheme];

  const toggleAudio = () => {
    if (isAudioMuted) {
      ambientAudio.resumeAudioContext();
      ambientAudio.playChapterAudio(
        activeReaderChapter.audioConfig,
        activeReaderSeries.genre
      );
      setIsAudioMuted(false);
    } else {
      ambientAudio.stop();
      setIsAudioMuted(true);
    }
  };

  const handleLike = () => {
    if (!liked) {
      likeChapter(activeReaderSeries.id, activeReaderChapter.id);
      setLiked(true);
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setFullscreen(true);
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
      setFullscreen(false);
    }
  };

  return (
    <div 
      id="webtoon-reader-modal"
      className={`fixed inset-0 z-50 flex flex-col ${themeClasses.shell} overflow-hidden select-none animate-in fade-in duration-200 transition-colors`}
    >
      {/* Slim Non-Intrusive Progress Bar at the very top edge */}
      <div 
        id="reader-scroll-progress-container"
        className="fixed top-0 left-0 right-0 h-1 bg-transparent z-50 pointer-events-none"
      >
        <div 
          id="reader-scroll-progress-bar"
          className="h-full transition-[width] duration-150 ease-out bg-gradient-to-r from-[#ff8679] to-[#eb6e60] shadow-[0_0_8px_rgba(255,134,121,0.7)]"
          style={{ width: `${isMangaChapter ? mangaProgress : scrollProgress}%` }}
        />
      </div>

      {/* Top Sticky Header */}
      <header className={`h-16 shrink-0 ${themeClasses.header} px-4 sm:px-6 flex items-center justify-between z-20 backdrop-blur-md transition-colors relative`}>
        {/* Left: Series & Chapter info */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            id="reader-close-btn"
            onClick={handleClose}
            className={`p-2 rounded-xl ${themeClasses.control} transition-colors cursor-pointer shrink-0`}
            title="Quitter le lecteur"
            aria-label="Quitter le lecteur"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-2">
              <span className={`font-black text-sm sm:text-base ${themeClasses.title} line-clamp-1 font-heading`}>
                {activeReaderSeries.title}
              </span>
            </div>
            <span className={`text-xs ${isMangaChapter ? 'text-[#ff8679]' : themeClasses.accent} font-bold line-clamp-1 font-heading`}>
              <span className="md:hidden">
                Ch. {activeReaderChapter.chapterNumber}
                {isMangaChapter && totalPages > 0 ? ` • p. ${safePageIndex + 1}/${totalPages}` : ` : ${activeReaderChapter.title}`}
              </span>
              <span className="hidden md:inline">
                Ch. {activeReaderChapter.chapterNumber}
                {isMangaChapter && totalPages > 0 ? ` • Page ${safePageIndex + 1} / ${totalPages}` : ''}
              </span>
            </span>
          </div>
        </div>

        {/* Center: Chapter switcher selector */}
        <div className="hidden md:flex items-center gap-2">
          <button
            id="reader-prev-chapter-btn"
            disabled={!prevChapter}
            onClick={() => prevChapter && openReader(activeReaderSeries.id, prevChapter.id)}
            className="p-2 rounded-lg bg-[#1c1c2b] hover:bg-[#26263a] disabled:opacity-30 disabled:pointer-events-none text-zinc-300 transition-colors text-xs flex items-center gap-1 font-heading font-bold cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Précédent</span>
          </button>

          <select
            id="reader-chapter-select"
            value={activeReaderChapter.id}
            onChange={(e) => openReader(activeReaderSeries.id, e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-[#1c1c2b] border border-[#2e2e46] text-xs font-bold text-zinc-200 focus:outline-none focus:border-orange-500 font-heading cursor-pointer"
          >
            {chapters.map((c) => (
              <option key={c.id} value={c.id}>
                Ch. {c.chapterNumber}
              </option>
            ))}
          </select>

          <button
            id="reader-next-chapter-btn"
            disabled={!nextChapter}
            onClick={() => nextChapter && openReader(activeReaderSeries.id, nextChapter.id)}
            className="p-2 rounded-lg bg-[#1c1c2b] hover:bg-[#26263a] disabled:opacity-30 disabled:pointer-events-none text-zinc-300 transition-colors text-xs flex items-center gap-1 font-heading font-bold cursor-pointer"
          >
            <span>Suivant</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Right Tools: Audio, Zoom, Fullscreen, Like */}
        <div className="flex items-center gap-2">

          {/* Mode Hors-Ligne Indicator when disconnected */}
          {!isOnline && (
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#ff8679]/15 border border-[#ff8679]/30 text-[#ffa296] text-xs font-bold font-heading animate-pulse">
              <WifiOff className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Hors-Ligne</span>
            </div>
          )}

          {/* Audio Soundtrack Toggle Button */}
          <button
            id="reader-audio-toggle-btn"
            onClick={toggleAudio}
            className={`p-2 rounded-xl border transition-all cursor-pointer ${
              !isAudioMuted 
                ? 'bg-orange-500/20 text-orange-400 border-orange-500/40 hover:bg-orange-500/30' 
                : 'bg-[#1c1c2b] hover:bg-[#26263a] text-zinc-400 border-[#2e2e46]'
            }`}
            title={isAudioMuted ? 'Activer la musique' : 'Couper la musique'}
            aria-label={isAudioMuted ? 'Activer la musique' : 'Couper la musique'}
          >
            {!isAudioMuted ? <Volume2 className="w-4 h-4 animate-pulse" /> : <VolumeX className="w-4 h-4" />}
          </button>

          {/* Manga reading direction toggle (LTR / RTL) */}
          {isMangaChapter && (
            <button
              id="reader-manga-direction-btn"
              type="button"
              onClick={toggleMangaDirection}
              className={`flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                mangaDirection === 'rtl'
                  ? 'bg-[#ff8679]/20 text-[#ffa296] border-[#ff8679]/40 hover:bg-[#ff8679]/30'
                  : 'bg-[#1c1c2b] hover:bg-[#26263a] text-zinc-300 border-[#2e2e46]'
              }`}
              title={
                mangaDirection === 'rtl'
                  ? 'Sens de lecture : Droite vers Gauche (Manga japonais)'
                  : 'Sens de lecture : Gauche vers Droite'
              }
              aria-label="Changer le sens de lecture du manga"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>{mangaDirection === 'rtl' ? 'D→G' : 'G→D'}</span>
            </button>
          )}

          {/* Zoom controls (Webtoon & Manga) OR Novel Typography/Theme Toggle (Roman) */}
          {isNovelChapter ? (
            <button
              type="button"
              onClick={() => setShowNovelSettings((prev) => !prev)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl transition-all text-xs font-bold cursor-pointer ${
                showNovelSettings
                  ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20'
                  : themeClasses.control
              }`}
              title="Réglages de lecture (Thème, Police, Taille)"
            >
              <Type className="w-4 h-4" />
              <span className="hidden sm:inline">Affichage</span>
            </button>
          ) : (
            <div className="hidden sm:flex items-center gap-1 bg-[#1c1c2b] border border-[#2e2e46] rounded-lg p-1">
              <button
                onClick={() => setZoomLevel(prev => Math.max(60, prev - 15))}
                className="p-1 hover:text-orange-400 text-zinc-400 transition-colors cursor-pointer"
                title="Dézoomer"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="text-[11px] font-bold text-zinc-300 w-10 text-center font-mono">
                {zoomLevel}%
              </span>
              <button
                onClick={() => setZoomLevel(prev => Math.min(150, prev + 15))}
                className="p-1 hover:text-orange-400 text-zinc-400 transition-colors cursor-pointer"
                title="Zoomer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Fullscreen Toggle */}
          <button
            onClick={toggleFullscreen}
            className={`hidden sm:flex p-2 rounded-xl ${themeClasses.control} transition-colors cursor-pointer`}
            title="Plein écran"
          >
            {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          {/* Like button */}
          <button
            id="reader-like-btn"
            onClick={handleLike}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl transition-all text-xs font-bold cursor-pointer ${
              liked 
                ? 'bg-rose-500 text-white shadow-md shadow-rose-500/20' 
                : `${themeClasses.control} text-rose-400`
            }`}
          >
            <Heart className={`w-4 h-4 ${liked ? 'fill-white text-white' : 'fill-rose-500 text-rose-500'}`} />
            <span>{(activeReaderChapter.likesCount + (liked ? 1 : 0)).toLocaleString()}</span>
          </button>
        </div>

        {/* Novel Typography & Theme Bar Drawer */}
        {isNovelChapter && showNovelSettings && (
          <div
            className={`absolute top-16 right-4 sm:right-6 z-30 mt-2 p-4 rounded-2xl shadow-2xl w-[300px] sm:w-[340px] space-y-4 ${
              activeTheme === 'dark'
                ? 'bg-[#171724] text-zinc-100'
                : activeTheme === 'sepia'
                ? 'bg-[#f4ead5] text-[#3b2f22]'
                : 'bg-white text-zinc-900'
            }`}
          >
            {/* Theme Selector */}
            <div>
              <span className={`text-[11px] font-bold uppercase tracking-wider block mb-2 ${themeClasses.muted}`}>
                Thème de lecture
              </span>
              <div className="grid grid-cols-3 gap-2">
                {([
                  { id: 'dark', label: 'Sombre', swatch: 'bg-[#09090e] text-zinc-100' },
                  { id: 'light', label: 'Clair', swatch: 'bg-zinc-100 text-zinc-900' },
                  { id: 'sepia', label: 'Sépia', swatch: 'bg-[#ebe0ca] text-[#3b2f22]' }
                ] as const).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => updateNovelPrefs({ theme: t.id })}
                    className={`py-2 px-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${t.swatch} ${
                      novelPrefs.theme === t.id ? 'ring-2 ring-orange-500 scale-[1.02]' : 'opacity-80 hover:opacity-100'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Font Size Selector */}
            <div>
              <span className={`text-[11px] font-bold uppercase tracking-wider block mb-2 ${themeClasses.muted}`}>
                Taille du texte
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {([
                  { id: 'sm', label: 'Petit' },
                  { id: 'md', label: 'Moyen' },
                  { id: 'lg', label: 'Grand' },
                  { id: 'xl', label: 'XL' }
                ] as const).map((sz) => (
                  <button
                    key={sz.id}
                    type="button"
                    onClick={() => updateNovelPrefs({ fontSize: sz.id })}
                    className={`py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      novelPrefs.fontSize === sz.id
                        ? 'bg-orange-500 text-white'
                        : themeClasses.control
                    }`}
                  >
                    {sz.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Font Family Selector */}
            <div>
              <span className={`text-[11px] font-bold uppercase tracking-wider block mb-2 ${themeClasses.muted}`}>
                Police de caractère
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => updateNovelPrefs({ fontFamily: 'serif' })}
                  className={`py-2 px-3 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                    novelPrefs.fontFamily === 'serif'
                      ? 'bg-orange-500 text-white'
                      : themeClasses.control
                  }`}
                  style={{ fontFamily: 'Georgia, serif' }}
                >
                  Littéraire (Serif)
                </button>
                <button
                  type="button"
                  onClick={() => updateNovelPrefs({ fontFamily: 'sans' })}
                  className={`py-2 px-3 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                    novelPrefs.fontFamily === 'sans'
                      ? 'bg-orange-500 text-white'
                      : themeClasses.control
                  }`}
                >
                  Moderne (Sans)
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Main Canvas Container */}
      <main 
        ref={scrollContainerRef}
        onScroll={isMangaChapter ? undefined : handleScroll}
        className={`flex-1 ${
          isNovelChapter
            ? `${themeClasses.surface} overflow-y-auto overflow-x-hidden flex flex-col items-stretch p-0`
            : isMangaChapter
            ? `${themeClasses.shell} overflow-hidden flex flex-col relative`
            : `${themeClasses.shell} overflow-y-auto overflow-x-hidden flex flex-col items-center py-0 sm:py-8 px-0 sm:px-6`
        } transition-colors`}
      >
        {isNovelChapter ? (
          /* DEDICATED FULL-SCREEN NOVEL EDITORIAL READER */
          <div className="w-full min-h-full flex flex-col">
            <article className={`w-full flex-1 ${themeClasses.surface} px-5 sm:px-10 md:px-16 lg:px-24 py-8 sm:py-12 transition-colors select-text`}>
              <div className="w-full max-w-5xl mx-auto">
                {/* Optional chapter illustration */}
                {activeReaderChapter.thumbnailUrl && (
                  <div className="mb-8 rounded-none overflow-hidden max-h-72 bg-black/20">
                    <img
                      src={normalizeImageUrl(activeReaderChapter.thumbnailUrl)}
                      alt={activeReaderChapter.title}
                      className="w-full h-56 sm:h-72 object-cover rounded-none"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                )}

                {/* Chapter Heading Block */}
                <header className="text-center mb-10 pb-8">
                  <h1 className={`text-2xl sm:text-4xl font-black tracking-tight leading-tight ${themeClasses.title} font-almodobar`}>
                    {activeReaderChapter.title}
                  </h1>

                  <div className={`mt-4 flex flex-wrap items-center justify-center gap-3 text-xs ${themeClasses.muted}`}>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{novelReadMinutes} min de lecture</span>
                    </span>
                  </div>

                  {activeReaderChapter.summary && (
                    <p className={`mt-5 text-sm italic max-w-2xl mx-auto leading-relaxed ${themeClasses.muted}`}>
                      « {activeReaderChapter.summary} »
                    </p>
                  )}

                  <div className="mt-8 flex items-center justify-center gap-3 opacity-50 select-none">
                    <span className="h-px w-12 bg-current" />
                    <span className="text-xs">✦</span>
                    <span className="h-px w-12 bg-current" />
                  </div>
                </header>

                {/* Formatted Prose */}
                {novelText ? (
                  <NovelContentRenderer
                    content={novelText}
                    theme={novelPrefs.theme}
                    fontSize={novelPrefs.fontSize}
                    fontFamily={novelPrefs.fontFamily}
                  />
                ) : (
                  <div className={`py-12 text-center text-sm italic ${themeClasses.muted}`}>
                    Le texte de ce chapitre sera publié très prochainement.
                  </div>
                )}

                {/* End of Chapter Sign-off & Chapter Navigation */}
                <div className="mt-12 pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 select-none">
                  <span className={`text-xs font-bold uppercase tracking-wider ${themeClasses.muted}`}>
                    Fin du Chapitre {activeReaderChapter.chapterNumber}
                  </span>

                  <div className="flex items-center gap-2">
                    {prevChapter && (
                      <button
                        type="button"
                        onClick={() => openReader(activeReaderSeries.id, prevChapter.id)}
                        className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${themeClasses.control}`}
                      >
                        <ChevronLeft className="w-4 h-4" />
                        <span>Chapitre précédent</span>
                      </button>
                    )}
                    {nextChapter && (
                      <button
                        type="button"
                        onClick={() => openReader(activeReaderSeries.id, nextChapter.id)}
                        className="hidden md:flex px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs sm:text-sm font-bold items-center gap-1.5 cursor-pointer shadow-lg shadow-orange-500/20 transition-all hover:scale-[1.02] active:scale-[0.98]"
                      >
                        <span>Lire le chapitre suivant</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </article>

            {/* Comments Section */}
            <div className="w-full px-5 sm:px-10 md:px-16 lg:px-24 pb-12 bg-[#0f0f0f] text-zinc-100">
              <div id="reader-comments-section" className="w-full max-w-5xl mx-auto pt-8">
                <WorkReviewsSection
                  seriesId={activeReaderSeries.id}
                  seriesTitle={activeReaderSeries.title}
                  chapterId={activeReaderChapter.id}
                  chapterNumber={activeReaderChapter.chapterNumber}
                />
              </div>
            </div>
          </div>
        ) : isMangaChapter ? (
          /* DEDICATED PAGE-BY-PAGE MANGA READER (no vertical scrolling) */
          <div className="flex-1 flex flex-col min-h-0 w-full relative">
            {/* Single-page display stage */}
            <div
              className={`flex-1 min-h-0 w-full relative flex items-center justify-center ${
                zoomLevel > 100 ? 'overflow-auto' : 'overflow-hidden'
              } px-0 sm:px-14 py-1 sm:py-3`}
              onTouchStart={(e) => {
                if (zoomLevel > 100) return;
                touchStartXRef.current = e.touches[0].clientX;
                touchStartYRef.current = e.touches[0].clientY;
              }}
              onTouchEnd={(e) => {
                if (zoomLevel > 100 || touchStartXRef.current === null || touchStartYRef.current === null) return;
                const dx = e.changedTouches[0].clientX - touchStartXRef.current;
                const dy = e.changedTouches[0].clientY - touchStartYRef.current;
                touchStartXRef.current = null;
                touchStartYRef.current = null;
                if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
                  const swipedLeft = dx < 0;
                  if (mangaDirection === 'rtl') {
                    if (swipedLeft) goPrevMangaPage();
                    else goNextMangaPage();
                  } else {
                    if (swipedLeft) goNextMangaPage();
                    else goPrevMangaPage();
                  }
                }
              }}
            >
              {totalPages > 0 ? (
                <>
                  {/* Displayed single manga page */}
                  {isCurrentMangaPageBroken ? (
                    <div className="flex flex-col items-center justify-center gap-3 p-6 max-w-sm text-center z-20 relative bg-[#12121c]/90 rounded-2xl border border-rose-500/30">
                      <div className="w-12 h-12 rounded-2xl bg-rose-500/15 flex items-center justify-center text-rose-400">
                        <ImageIcon className="w-6 h-6" />
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm font-bold text-white">
                          Page {safePageIndex + 1} inaccessible
                        </p>
                        <p className="text-xs text-zinc-400 leading-relaxed">
                          Le serveur média ne renvoie pas cette image pour le moment. Vérifiez que le fichier est bien accessible en ligne ou réessayez.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setBrokenMangaPages((prev) => {
                            const next = { ...prev };
                            delete next[currentMangaPageKey];
                            return next;
                          });
                          setMangaRetryTick((t) => t + 1);
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#ff8679] hover:bg-[#eb6e60] text-white text-xs font-bold transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Réessayer</span>
                      </button>
                    </div>
                  ) : (
                    <img
                      key={currentMangaPageKey}
                      src={currentMangaPageUrl}
                      alt={`Page ${safePageIndex + 1} sur ${totalPages}`}
                      className="select-none pointer-events-none transition-all duration-150 shadow-2xl"
                      style={
                        zoomLevel <= 100
                          ? {
                              maxHeight: `${Math.round(zoomLevel)}%`,
                              maxWidth: `${Math.round(zoomLevel)}%`,
                              width: 'auto',
                              height: 'auto',
                              objectFit: 'contain'
                            }
                          : {
                              height: `${Math.round(zoomLevel)}%`,
                              width: 'auto',
                              maxWidth: 'none',
                              objectFit: 'contain'
                            }
                      }
                      referrerPolicy="no-referrer"
                      draggable={false}
                      onError={() => {
                        setBrokenMangaPages((prev) => ({ ...prev, [currentMangaPageKey]: true }));
                      }}
                    />
                  )}

                  {/* Left invisible tap zone (respects LTR/RTL direction) */}
                  {zoomLevel <= 100 && (
                    <button
                      type="button"
                      onClick={() => (mangaDirection === 'rtl' ? goNextMangaPage() : goPrevMangaPage())}
                      disabled={mangaDirection === 'rtl' ? isLastMangaPage && !nextChapter : isFirstMangaPage && !prevChapter}
                      aria-label={mangaDirection === 'rtl' ? 'Page suivante' : 'Page précédente'}
                      className="absolute inset-y-0 left-0 w-[38%] z-10 cursor-pointer disabled:cursor-default bg-transparent focus:outline-none"
                    />
                  )}

                  {/* Right invisible tap zone (respects LTR/RTL direction) */}
                  {zoomLevel <= 100 && (
                    <button
                      type="button"
                      onClick={() => (mangaDirection === 'rtl' ? goPrevMangaPage() : goNextMangaPage())}
                      disabled={mangaDirection === 'rtl' ? isFirstMangaPage && !prevChapter : isLastMangaPage && !nextChapter}
                      aria-label={mangaDirection === 'rtl' ? 'Page précédente' : 'Page suivante'}
                      className="absolute inset-y-0 right-0 w-[38%] z-10 cursor-pointer disabled:cursor-default bg-transparent focus:outline-none"
                    />
                  )}

                  {/* Visible desktop Left Arrow */}
                  <button
                    id="manga-left-arrow-btn"
                    type="button"
                    onClick={() => (mangaDirection === 'rtl' ? goNextMangaPage() : goPrevMangaPage())}
                    disabled={mangaDirection === 'rtl' ? isLastMangaPage && !nextChapter : isFirstMangaPage && !prevChapter}
                    aria-label={mangaDirection === 'rtl' ? 'Page suivante' : 'Page précédente'}
                    className="hidden sm:flex items-center justify-center w-11 h-11 rounded-full bg-[#12121c]/85 hover:bg-[#ff8679] text-zinc-200 hover:text-white disabled:opacity-20 disabled:pointer-events-none transition-all shadow-xl absolute left-3 top-1/2 -translate-y-1/2 z-20 cursor-pointer"
                  >
                    <ChevronLeft className="w-6 h-6" />
                  </button>

                  {/* Visible desktop Right Arrow */}
                  <button
                    id="manga-right-arrow-btn"
                    type="button"
                    onClick={() => (mangaDirection === 'rtl' ? goPrevMangaPage() : goNextMangaPage())}
                    disabled={mangaDirection === 'rtl' ? isFirstMangaPage && !prevChapter : isLastMangaPage && !nextChapter}
                    aria-label={mangaDirection === 'rtl' ? 'Page précédente' : 'Page suivante'}
                    className="hidden sm:flex items-center justify-center w-11 h-11 rounded-full bg-[#12121c]/85 hover:bg-[#ff8679] text-zinc-200 hover:text-white disabled:opacity-20 disabled:pointer-events-none transition-all shadow-xl absolute right-3 top-1/2 -translate-y-1/2 z-20 cursor-pointer"
                  >
                    <ChevronRight className="w-6 h-6" />
                  </button>
                </>
              ) : (
                <div className="text-center text-sm text-zinc-400 px-6">
                  Aucune page disponible pour ce chapitre de manga.
                </div>
              )}
            </div>

            {/* Desktop compact bottom page control bar */}
            <div className="hidden md:flex shrink-0 h-14 bg-[#12121c]/95 border-t border-[#1f1f2e] px-6 items-center justify-between gap-4 z-20">
              <div className="flex items-center gap-3 min-w-[140px]">
                <span className="text-xs font-bold text-[#ff8679] font-mono">
                  Page {totalPages > 0 ? safePageIndex + 1 : 0} / {totalPages}
                </span>
                <span className="text-[11px] text-zinc-500">
                  {mangaDirection === 'rtl' ? 'Sens D→G' : 'Sens G→D'}
                </span>
              </div>

              <div className="flex-1 max-w-md flex items-center gap-3">
                <input
                  id="manga-page-scrubber"
                  type="range"
                  min={1}
                  max={Math.max(1, totalPages)}
                  value={totalPages > 0 ? safePageIndex + 1 : 1}
                  disabled={totalPages <= 1}
                  dir={mangaDirection}
                  onChange={(e) => goToMangaPage(Number(e.target.value) - 1)}
                  className="w-full accent-[#ff8679] cursor-pointer disabled:opacity-40"
                  aria-label="Aller à la page"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowMangaComments(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1c1c2b] hover:bg-[#26263a] text-xs font-bold text-zinc-200 transition-colors cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-[#ff8679]" />
                  <span>Commenter</span>
                </button>

                {isLastMangaPage && nextChapter && (
                  <button
                    type="button"
                    onClick={() => openReader(activeReaderSeries.id, nextChapter.id)}
                    className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#ff8679] hover:bg-[#eb6e60] text-white text-xs font-black transition-all cursor-pointer shadow-lg shadow-[#ff8679]/20"
                  >
                    <span>Chapitre suivant</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Comments Drawer Overlay for Manga Mode */}
            {showMangaComments && (
              <div
                className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
                onClick={() => setShowMangaComments(false)}
              >
                <div
                  className="bg-[#0f0f15] border border-zinc-800 rounded-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden shadow-2xl"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="px-5 py-3.5 border-b border-zinc-800 flex items-center justify-between bg-[#14141f]">
                    <span className="text-sm font-bold text-white flex items-center gap-2">
                      <MessageSquare className="w-4 h-4 text-[#ff8679]" />
                      <span>Avis — Chapitre {activeReaderChapter.chapterNumber}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowMangaComments(false)}
                      className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
                      aria-label="Fermer les commentaires"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="p-4 sm:p-6 overflow-y-auto flex-1 select-text">
                    <WorkReviewsSection
                      seriesId={activeReaderSeries.id}
                      seriesTitle={activeReaderSeries.title}
                      chapterId={activeReaderChapter.id}
                      chapterNumber={activeReaderChapter.chapterNumber}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Webtoon Column Canvas */
          <div 
            className="w-full flex flex-col items-center transition-all duration-200 rounded-none"
            style={{ maxWidth: `${Math.round(750 * (zoomLevel / 100))}px` }}
          >
            {/* Webtoon Panels / Vertical strip with zero rounded borders and full-bleed mobile width */}
            <div className="w-full flex flex-col gap-0 shadow-2xl rounded-none overflow-hidden bg-[#12121c]">
              {displayedPages.map((pageUrl, idx) => (
                <div key={idx} className="relative w-full overflow-hidden rounded-none bg-[#12121c]">
                  <img 
                    src={pageUrl} 
                    alt={`Planche ${idx + 1}`}
                    className="w-full h-auto object-cover block rounded-none"
                    loading={idx < 2 ? 'eager' : 'lazy'}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      const target = e.currentTarget;
                      if (!target.dataset.fallbackApplied) {
                        target.dataset.fallbackApplied = '1';
                        target.src = normalizedSeriesCover;
                      }
                    }}
                  />
                </div>
              ))}
            </div>

            {/* End of Pages Next Chapter Action + Comments Section */}
            <div id="reader-comments-section" className="w-full mt-8 mb-8 pt-4 px-3 sm:px-0">
              {nextChapter && (
                <div className="hidden md:flex justify-center mb-6">
                  <button
                    type="button"
                    onClick={() => openReader(activeReaderSeries.id, nextChapter.id)}
                    className="px-6 py-3 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold font-heading flex items-center gap-2 cursor-pointer shadow-lg shadow-orange-500/25 transition-all hover:scale-[1.02] active:scale-[0.98]"
                  >
                    <span>Lire le chapitre suivant</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              <WorkReviewsSection
                seriesId={activeReaderSeries.id}
                seriesTitle={activeReaderSeries.title}
                chapterId={activeReaderChapter.id}
                chapterNumber={activeReaderChapter.chapterNumber}
              />
            </div>

          </div>
        )}
      </main>

      {/* Bottom Sticky Mobile Navigation Helper */}
      {isMangaChapter ? (
        <footer className="md:hidden h-14 bg-[#12121c] border-t border-[#1f1f2e] px-3 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            disabled={mangaDirection === 'rtl' ? isLastMangaPage && !nextChapter : isFirstMangaPage && !prevChapter}
            onClick={() => (mangaDirection === 'rtl' ? goNextMangaPage() : goPrevMangaPage())}
            className="px-3 py-2 rounded-lg bg-[#1c1c2b] disabled:opacity-30 text-xs font-bold flex items-center gap-1 text-zinc-200 font-heading cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>{mangaDirection === 'rtl' ? (isLastMangaPage ? 'Ch. suiv.' : 'Suiv.') : (isFirstMangaPage ? 'Ch. préc.' : 'Préc.')}</span>
          </button>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-[#ff8679] font-mono">
              {totalPages > 0 ? safePageIndex + 1 : 0}/{totalPages}
            </span>
            <button
              type="button"
              onClick={() => setShowMangaComments(true)}
              className="p-2 rounded-lg bg-[#1c1c2b] text-[#ff8679] cursor-pointer"
              aria-label="Ouvrir les commentaires"
            >
              <MessageSquare className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            disabled={mangaDirection === 'rtl' ? isFirstMangaPage && !prevChapter : isLastMangaPage && !nextChapter}
            onClick={() => (mangaDirection === 'rtl' ? goPrevMangaPage() : goNextMangaPage())}
            className="px-3 py-2 rounded-lg bg-[#1c1c2b] disabled:opacity-30 text-xs font-bold flex items-center gap-1 text-zinc-200 font-heading cursor-pointer"
          >
            <span>{mangaDirection === 'rtl' ? (isFirstMangaPage ? 'Ch. préc.' : 'Préc.') : (isLastMangaPage ? 'Ch. suiv.' : 'Suiv.')}</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </footer>
      ) : (
        <footer className="md:hidden h-14 bg-[#12121c] border-t border-[#1f1f2e] px-4 flex items-center justify-between shrink-0">
          <button
            disabled={!prevChapter}
            onClick={() => prevChapter && openReader(activeReaderSeries.id, prevChapter.id)}
            className="p-2 rounded-lg bg-[#1c1c2b] disabled:opacity-30 text-xs font-bold flex items-center gap-1 text-zinc-300 font-heading cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Précédent</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const el = document.getElementById('reader-comments-section');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1c1c2b] text-xs font-bold text-orange-400 font-heading cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Commenter</span>
          </button>

          <button
            disabled={!nextChapter}
            onClick={() => nextChapter && openReader(activeReaderSeries.id, nextChapter.id)}
            className="p-2 rounded-lg bg-[#1c1c2b] disabled:opacity-30 text-xs font-bold flex items-center gap-1 text-zinc-300 font-heading cursor-pointer"
          >
            <span>Suivant</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </footer>
      )}
    </div>
  );
};

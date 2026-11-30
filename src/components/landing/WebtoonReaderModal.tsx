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
  CheckCircle2,
  Download,
  WifiOff,
  Loader2,
  MessageSquare,
  Type,
  Clock,
  BookOpen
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
  isNovelChapterContent,
  extractNovelImageUrls
} from '../../utils/seriesFormat';

interface NovelReaderPrefs {
  theme: NovelReaderTheme;
  fontSize: NovelFontSize;
  fontFamily: NovelFontFamily;
}

const NOVEL_PREFS_KEY = 'ozi_novel_reader_prefs_v1';
const OFFLINE_NOVELS_KEY = 'ozi_offline_novel_chapters_v1';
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

export const WebtoonReaderModal: React.FC = () => {
  const { 
    activeReaderSeries, 
    activeReaderChapter, 
    closeReader, 
    openReader, 
    likeChapter
  } = useData();

  const isOnline = useOnlineStatus();
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [fullscreen, setFullscreen] = useState<boolean>(false);
  const [liked, setLiked] = useState<boolean>(false);
  const [isAudioMuted, setIsAudioMuted] = useState<boolean>(false);
  const [scrollProgress, setScrollProgress] = useState<number>(0);
  const [isCaching, setIsCaching] = useState<boolean>(false);
  const [isCachedOffline, setIsCachedOffline] = useState<boolean>(false);
  const [cacheProgress, setCacheProgress] = useState<number>(0);
  const [showComments, setShowComments] = useState<boolean>(false);
  const [showNovelSettings, setShowNovelSettings] = useState<boolean>(false);
  const [novelPrefs, setNovelPrefs] = useState<NovelReaderPrefs>(loadNovelPrefs);
  const audioStartedRef = useRef<boolean>(false);
  const scrollContainerRef = useRef<HTMLElement>(null);

  const updateNovelPrefs = (patch: Partial<NovelReaderPrefs>) => {
    setNovelPrefs((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(NOVEL_PREFS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  // Auto-play immersive ambient soundtrack whenever chapter opens or switches
  useEffect(() => {
    // Reset zoom, like state, and scroll progress
    setZoomLevel(100);
    setLiked(false);
    setScrollProgress(0);

    // Scroll to top of container when chapter changes
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }

    if (!activeReaderChapter || !activeReaderSeries) return;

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
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
      window.removeEventListener('scroll', handleFirstGesture, true);
    };
  }, [activeReaderChapter?.id, activeReaderSeries?.id]);

  // Handle scroll progress tracking
  const handleScroll = (e: React.UIEvent<HTMLElement>) => {
    const target = e.currentTarget;
    const maxScroll = target.scrollHeight - target.clientHeight;
    if (maxScroll > 0) {
      const percentage = Math.min(100, Math.max(0, (target.scrollTop / maxScroll) * 100));
      setScrollProgress(percentage);
    } else {
      setScrollProgress(0);
    }
  };

  // Instantaneous audio cut and cleanup when closing the reader
  const handleClose = () => {
    ambientAudio.stop();
    closeReader();
  };

  // Keyboard shortcut: Escape to close and silence instantly
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Stop soundtrack when modal closes (unmounts)
  useEffect(() => {
    return () => {
      ambientAudio.stop();
    };
  }, []);

  // Vérification de la disponibilité hors-ligne des planches ou chapitres texte
  useEffect(() => {
    let isMounted = true;
    const checkChapterCache = async () => {
      if (!activeReaderChapter) return;
      const novelMode = isNovelChapterContent(activeReaderChapter, activeReaderSeries);
      if (novelMode) {
        try {
          const raw = localStorage.getItem(OFFLINE_NOVELS_KEY);
          const map = raw ? JSON.parse(raw) : {};
          if (isMounted) setIsCachedOffline(Boolean(map?.[activeReaderChapter.id]));
        } catch {
          if (isMounted) setIsCachedOffline(false);
        }
        return;
      }

      if (!('caches' in window) || !activeReaderChapter.pages?.length) {
        if (isMounted) setIsCachedOffline(false);
        return;
      }
      try {
        const cache = await caches.open('ozi-webtoon-panels-v1');
        const firstPage = activeReaderChapter.pages[0];
        const match = await cache.match(firstPage);
        if (isMounted) {
          setIsCachedOffline(!!match);
        }
      } catch (err) {
        console.warn('[Cache status check]', err);
      }
    };
    checkChapterCache();
    return () => { isMounted = false; };
  }, [activeReaderChapter?.id, activeReaderChapter?.pages, activeReaderSeries]);

  // Téléchargement / mise en cache des planches ou du texte pour lecture hors-ligne
  const handleDownloadForOffline = async () => {
    if (!activeReaderChapter) return;
    const novelMode = isNovelChapterContent(activeReaderChapter, activeReaderSeries);
    if (novelMode) {
      try {
        setIsCaching(true);
        setCacheProgress(25);
        const raw = localStorage.getItem(OFFLINE_NOVELS_KEY);
        const map = raw ? JSON.parse(raw) : {};
        const contentText = activeReaderChapter.novelContent || '';
        map[activeReaderChapter.id] = {
          id: activeReaderChapter.id,
          title: activeReaderChapter.title,
          novelContent: contentText,
          savedAt: new Date().toISOString()
        };
        localStorage.setItem(OFFLINE_NOVELS_KEY, JSON.stringify(map));

        const inlineImages = extractNovelImageUrls(contentText).filter(u => !u.startsWith('data:'));
        if ('caches' in window && inlineImages.length > 0) {
          const cache = await caches.open('ozi-webtoon-panels-v1');
          let done = 0;
          for (const imgUrl of inlineImages) {
            try {
              const resp = await fetch(imgUrl, { mode: 'no-cors' });
              if (resp) await cache.put(imgUrl, resp);
            } catch {}
            done++;
            setCacheProgress(25 + Math.round((done / inlineImages.length) * 75));
          }
        }
        setCacheProgress(100);
        setIsCachedOffline(true);
      } catch (err) {
        console.error('[Novel offline save failed]', err);
      } finally {
        setIsCaching(false);
      }
      return;
    }

    if (!('caches' in window) || !activeReaderChapter.pages?.length) return;
    try {
      setIsCaching(true);
      setCacheProgress(15);
      const cache = await caches.open('ozi-webtoon-panels-v1');
      const validUrls = activeReaderChapter.pages.filter(Boolean);
      let loaded = 0;
      for (const url of validUrls) {
        try {
          const response = await fetch(url, { mode: 'no-cors' });
          if (response) {
            await cache.put(url, response);
          }
        } catch (fetchErr) {
          console.warn('[Cache direct fetch]', url, fetchErr);
        }
        loaded++;
        setCacheProgress(Math.round((loaded / validUrls.length) * 100));
      }

      if (navigator.serviceWorker?.controller) {
        navigator.serviceWorker.controller.postMessage({
          type: 'CACHE_CHAPTER_PAGES',
          chapterId: activeReaderChapter.id,
          urls: validUrls
        });
      }
      setIsCachedOffline(true);
    } catch (err) {
      console.error('[Download offline failed]', err);
    } finally {
      setIsCaching(false);
    }
  };

  if (!activeReaderSeries || !activeReaderChapter) return null;

  const chapters = activeReaderSeries.chapters || [];
  const currentChapterIndex = chapters.findIndex(c => c.id === activeReaderChapter.id);
  const prevChapter = currentChapterIndex > 0 ? chapters[currentChapterIndex - 1] : null;
  const nextChapter = currentChapterIndex >= 0 && currentChapterIndex < chapters.length - 1 
    ? chapters[currentChapterIndex + 1] 
    : null;

  const displayedPages = activeReaderChapter.pages || [];
  const isNovelChapter = isNovelChapterContent(activeReaderChapter, activeReaderSeries);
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
          className="h-full bg-gradient-to-r from-orange-600 via-orange-500 to-amber-400 transition-[width] duration-75 ease-out shadow-[0_0_8px_rgba(249,115,22,0.8)]"
          style={{ width: `${scrollProgress}%` }}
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
            <span className={`text-xs ${themeClasses.accent} font-bold line-clamp-1 font-heading`}>
              Chapitre {activeReaderChapter.chapterNumber} : {activeReaderChapter.title}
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
                Ch. {c.chapterNumber} - {c.title}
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
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-bold font-heading animate-pulse">
              <WifiOff className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Hors-Ligne</span>
            </div>
          )}

          {/* Download chapter offline for low/no connectivity */}
          <button
            type="button"
            onClick={handleDownloadForOffline}
            disabled={isCaching}
            title={isCachedOffline ? "Chapitre sauvegardé pour lecture hors-ligne" : "Télécharger les planches pour lire sans connexion"}
            className={`p-2 rounded-xl border transition-all text-xs flex items-center gap-1.5 font-heading cursor-pointer ${
              isCachedOffline
                ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40 hover:bg-emerald-500/30'
                : 'bg-[#1c1c2b] hover:bg-[#26263a] text-zinc-300 border-[#2e2e46]'
            }`}
          >
            {isCaching ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-orange-400" />
                <span className="hidden md:inline text-[11px] font-bold text-orange-400">{cacheProgress}%</span>
              </>
            ) : isCachedOffline ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span className="hidden md:inline font-bold">Hors-ligne prêt</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4 text-zinc-300" />
                <span className="hidden md:inline font-bold">Sauvegarder</span>
              </>
            )}
          </button>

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

          {/* Zoom controls (Webtoon) OR Novel Typography/Theme Toggle (Roman) */}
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

          {/* Scroll to chapter comments */}
          <button
            type="button"
            onClick={() => {
              const el = document.getElementById('reader-comments-section');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }}
            title="Avis et commentaires des lecteurs"
            className={`p-2 rounded-xl ${themeClasses.control} transition-colors cursor-pointer`}
          >
            <MessageSquare className="w-4 h-4" />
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

      {/* Main Scrolling Canvas Container */}
      <main 
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className={`flex-1 overflow-y-auto overflow-x-hidden ${themeClasses.shell} flex flex-col items-center py-6 sm:py-8 px-3 sm:px-6 transition-colors`}
      >
        {isNovelChapter ? (
          /* DEDICATED NOVEL EDITORIAL READER */
          <div className="w-full max-w-3xl flex flex-col items-center">
            <article className={`w-full rounded-3xl ${themeClasses.surface} px-6 sm:px-12 md:px-14 py-8 sm:py-12 transition-colors select-text`}>
              {/* Optional chapter illustration */}
              {activeReaderChapter.thumbnailUrl && (
                <div className="mb-8 rounded-2xl overflow-hidden max-h-64 bg-black/20">
                  <img
                    src={activeReaderChapter.thumbnailUrl}
                    alt={activeReaderChapter.title}
                    className="w-full h-56 sm:h-64 object-cover"
                    referrerPolicy="no-referrer"
                  />
                </div>
              )}

              {/* Chapter Heading Block */}
              <header className="text-center mb-10 pb-8">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-500/15 text-orange-500 text-xs font-bold uppercase tracking-widest mb-3 font-heading">
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>{activeReaderSeries.title} • Chapitre {activeReaderChapter.chapterNumber}</span>
                </div>

                <h1 className={`text-2xl sm:text-4xl font-black tracking-tight leading-tight ${themeClasses.title} font-almodobar`}>
                  {activeReaderChapter.title}
                </h1>

                <div className={`mt-4 flex flex-wrap items-center justify-center gap-3 text-xs ${themeClasses.muted}`}>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{novelReadMinutes} min de lecture</span>
                  </span>
                  {novelWordCount > 0 && (
                    <>
                      <span>•</span>
                      <span>{novelWordCount.toLocaleString()} mots</span>
                    </>
                  )}
                </div>

                {activeReaderChapter.summary && (
                  <p className={`mt-5 text-sm italic max-w-xl mx-auto leading-relaxed ${themeClasses.muted}`}>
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
                      className="px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-lg shadow-orange-500/20"
                    >
                      <span>Chapitre suivant</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </article>

            {/* Reviews Section inside a stable dark surface so controls stay consistent */}
            <div id="reader-comments-section" className="w-full mt-10 mb-8 rounded-3xl bg-[#12121c] text-zinc-100 p-6 sm:p-8 shadow-xl">
              <div className="mb-6 flex items-center justify-between">
                <div>
                  <span className="text-xs uppercase tracking-wider font-bold text-orange-400 font-heading">
                    Chapitre {activeReaderChapter.chapterNumber}
                  </span>
                  <h3 className="text-lg sm:text-xl font-black text-white font-heading mt-0.5">
                    Avis & Réactions des Lecteurs
                  </h3>
                </div>
                {nextChapter && (
                  <button
                    onClick={() => openReader(activeReaderSeries.id, nextChapter.id)}
                    className="px-3.5 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold font-heading flex items-center gap-1.5 cursor-pointer shadow-lg shadow-orange-500/20"
                  >
                    <span>Ch. {nextChapter.chapterNumber}</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>

              <WorkReviewsSection
                seriesId={activeReaderSeries.id}
                seriesTitle={activeReaderSeries.title}
                chapterId={activeReaderChapter.id}
                chapterNumber={activeReaderChapter.chapterNumber}
              />
            </div>
          </div>
        ) : (
          /* Webtoon Column Canvas */
          <div 
            className="w-full flex flex-col items-center transition-all duration-200"
            style={{ maxWidth: `${Math.round(750 * (zoomLevel / 100))}px` }}
          >
            {/* Chapter Title Cover Page */}
            <div className="w-full bg-[#12121c] border border-[#242436] rounded-2xl p-6 sm:p-8 mb-4 text-center shadow-2xl relative overflow-hidden">
              <div className="absolute -top-10 -right-10 w-40 h-40 bg-orange-500/10 rounded-full blur-2xl pointer-events-none" />
              <span className="text-xs font-bold uppercase tracking-widest text-orange-400 font-heading">
                {activeReaderSeries.title} • Épisode {activeReaderChapter.chapterNumber}
              </span>
              <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight mt-1 mb-3 font-heading">
                {activeReaderChapter.title}
              </h1>
              {activeReaderChapter.summary && (
                <p className="text-xs sm:text-sm text-zinc-400 max-w-lg mx-auto italic font-body">
                  « {activeReaderChapter.summary} »
                </p>
              )}
            </div>

            {/* Webtoon Panels / Vertical strip with zero page indicator overlay */}
            <div className="w-full flex flex-col gap-0 shadow-2xl rounded-2xl overflow-hidden border border-[#242436] bg-[#12121c]">
              {displayedPages.map((pageUrl, idx) => (
                <div key={idx} className="relative w-full overflow-hidden bg-[#12121c]">
                  <img 
                    src={pageUrl} 
                    alt={`Planche ${idx + 1}`}
                    className="w-full h-auto object-cover block"
                    loading={idx < 2 ? 'eager' : 'lazy'}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      // Fallback to series cover if chapter page is broken
                      const target = e.currentTarget;
                      if (target.src !== activeReaderSeries.coverUrl) {
                        target.src = activeReaderSeries.coverUrl;
                      }
                    }}
                  />
                </div>
              ))}
            </div>

            {/* Espace Commentaires & Notations au bas des planches (Étape 5) */}
            <div id="reader-comments-section" className="w-full mt-12 mb-8 border-t border-zinc-800/80 pt-8">
              <div className="mb-6 flex items-center justify-between">
                <div>
                  <span className="text-xs uppercase tracking-wider font-bold text-orange-400 font-heading">
                    Fin du Chapitre {activeReaderChapter.chapterNumber}
                  </span>
                  <h3 className="text-lg sm:text-xl font-black text-white font-heading mt-0.5">
                    Avis & Réactions des Lecteurs
                  </h3>
                </div>
                {nextChapter && (
                  <button
                    onClick={() => openReader(activeReaderSeries.id, nextChapter.id)}
                    className="px-3.5 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold font-heading flex items-center gap-1.5 cursor-pointer shadow-lg shadow-orange-500/20"
                  >
                    <span>Ch. {nextChapter.chapterNumber}</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>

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
          <span>Avis (Ch. {activeReaderChapter.chapterNumber})</span>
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
    </div>
  );
};

import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Sparkles,
  Calendar,
  X,
  Check,
  TrendingUp,
  Clock
} from 'lucide-react';
import { ArtTask } from '../../types';
import { AnnualGrowthChart } from './AnnualGrowthChart';

const MONTHS_FR = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre'
];

const MONTHS_SHORT_FR = [
  'Janv.',
  'Févr.',
  'Mars',
  'Avr.',
  'Mai',
  'Juin',
  'Juil.',
  'Août',
  'Sept.',
  'Oct.',
  'Nov.',
  'Déc.'
];

const createDemoThumbnail = (bgStart: string, bgEnd: string, label: string): string => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${bgStart}"/><stop offset="100%" stop-color="${bgEnd}"/></linearGradient></defs><rect width="240" height="240" fill="url(#g)"/><circle cx="170" cy="65" r="36" fill="rgba(255,255,255,0.14)"/><path d="M0 190 Q70 135 130 168 T240 145 L240 240 L0 240 Z" fill="rgba(0,0,0,0.28)"/><text x="20" y="210" fill="#ffffff" font-family="sans-serif" font-size="18" font-weight="700">${label}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

export const SAMPLE_TIMELINE_TASKS: ArtTask[] = [
  {
    id: 'demo-2026-1',
    title: 'Esquisse personnage Kamina',
    completedAt: '2026-01-14',
    deadline: '2026-01-20',
    createdAt: '2026-01-10T10:00:00Z',
    imageDataUrl: createDemoThumbnail('#6d28d9', '#1e1b4b', 'Kamina')
  },
  {
    id: 'demo-2026-2',
    title: 'Illustration Mami Wata',
    completedAt: '2026-03-08',
    deadline: '2026-03-10',
    createdAt: '2026-03-01T10:00:00Z',
    imageDataUrl: createDemoThumbnail('#0f766e', '#09090b', 'Mami Wata')
  },
  {
    id: 'demo-2026-3',
    title: 'Couverture Chapitre 4',
    completedAt: '2026-03-19',
    createdAt: '2026-03-12T10:00:00Z',
    imageDataUrl: createDemoThumbnail('#be185d', '#2e1065', 'Chap. 4')
  },
  {
    id: 'demo-2026-4',
    title: 'Design décor Abidjan 2099',
    completedAt: '2026-03-22',
    createdAt: '2026-03-15T10:00:00Z',
    imageDataUrl: createDemoThumbnail('#4338ca', '#09090b', 'Abidjan')
  },
  {
    id: 'demo-2026-5',
    title: 'Planche combat nocturne',
    completedAt: '2026-06-11',
    createdAt: '2026-06-05T10:00:00Z',
    imageDataUrl: createDemoThumbnail('#15803d', '#052e16', 'Action')
  },
  {
    id: 'demo-2026-6',
    title: 'Portrait d’atelier Wil Soleil',
    completedAt: '2026-09-04',
    createdAt: '2026-09-01T10:00:00Z',
    imageDataUrl: createDemoThumbnail('#b45309', '#1c1917', 'Atelier')
  },
  {
    id: 'demo-2026-7',
    title: 'Chara-design Gardien Zaun',
    completedAt: '2026-12-17',
    deadline: '2026-12-20',
    createdAt: '2026-12-10T10:00:00Z',
    imageDataUrl: createDemoThumbnail('#7c3aed', '#10b981', 'Gardien')
  },
  {
    id: 'demo-2026-8',
    title: 'Affiche finale OZI 2026',
    completedAt: '2026-12-17',
    createdAt: '2026-12-12T10:00:00Z',
    imageDataUrl: createDemoThumbnail('#db2777', '#4c1d95', 'Affiche')
  },
  {
    id: 'demo-2025-1',
    title: 'Prototype couverture Tome 1',
    completedAt: '2025-05-15',
    createdAt: '2025-05-01T10:00:00Z',
    imageDataUrl: createDemoThumbnail('#4f46e5', '#09090b', 'Tome 1')
  },
  {
    id: 'demo-2025-2',
    title: 'Concept Art Masque Sacré',
    completedAt: '2025-11-02',
    createdAt: '2025-10-20T10:00:00Z',
    imageDataUrl: createDemoThumbnail('#059669', '#064e3b', 'Masque')
  }
];

interface AnnualTimelineViewProps {
  tasks: ArtTask[];
  selectedYear: number;
  onSelectYear: (year: number) => void;
  onSelectTask?: (task: ArtTask) => void;
}

const isLeapYear = (year: number): boolean =>
  (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

const getDaysInMonth = (year: number, monthIdx: number): number =>
  new Date(year, monthIdx + 1, 0).getDate();

const getDayOfYearIndex = (year: number, monthIdx: number, day: number): number => {
  let days = 0;
  for (let m = 0; m < monthIdx; m++) {
    days += getDaysInMonth(year, m);
  }
  return days + Math.max(0, day - 1);
};

const formatTimelineDate = (dateStr?: string): string => {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const year = parts[0];
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (monthIdx < 0 || monthIdx > 11 || !day) return dateStr;
  return `${day} ${MONTHS_SHORT_FR[monthIdx]} ${year}`;
};

const MIN_ZOOM = 1;
const MAX_ZOOM = 10;
const CARD_WIDTH = 224;
const CARD_HEIGHT = 64;
const LANE_STEP = 76;
const PAD_LEFT = 90;
const PAD_RIGHT = 240;

export const AnnualTimelineView: React.FC<AnnualTimelineViewProps> = ({
  tasks,
  selectedYear,
  onSelectYear,
  onSelectTask
}) => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const scrubTrackRef = useRef<HTMLDivElement>(null);

  const [zoom, setZoom] = useState<number>(1);
  const [viewportWidth, setViewportWidth] = useState<number>(960);
  const [scrollLeft, setScrollLeft] = useState<number>(0);
  const [hoveredTaskId, setHoveredTaskId] = useState<string | null>(null);
  const [showDemoData, setShowDemoData] = useState<boolean>(false);
  const [standalonePreviewTask, setStandalonePreviewTask] = useState<ArtTask | null>(null);
  const [subTab, setSubTab] = useState<'timeline' | 'growth'>('timeline');

  // Drag-to-pan state
  const isPanningRef = useRef(false);
  const panStartXRef = useRef(0);
  const panStartScrollRef = useRef(0);
  const hasDraggedRef = useRef(false);
  const [isGrabbing, setIsGrabbing] = useState(false);

  // Bottom scrubber drag state
  const isScrubbingRef = useRef(false);

  const completedRealTasks = useMemo(
    () => tasks.filter((t) => Boolean(t.imageDataUrl && t.completedAt)),
    [tasks]
  );

  const activeDataset = useMemo(
    () => (showDemoData ? SAMPLE_TIMELINE_TASKS : completedRealTasks),
    [showDemoData, completedRealTasks]
  );

  const currentYear = new Date().getFullYear();

  const availableYears = useMemo(() => {
    const years = new Set<number>([currentYear - 1, currentYear, currentYear + 1, selectedYear]);
    activeDataset.forEach((t) => {
      if (t.completedAt) {
        const y = Number(t.completedAt.split('-')[0]);
        if (y > 1990 && y < 2100) years.add(y);
      }
    });
    return Array.from(years).sort((a, b) => a - b);
  }, [activeDataset, currentYear, selectedYear]);

  // Filter artworks matching selectedYear
  const yearTasks = useMemo(() => {
    return activeDataset
      .filter((t) => {
        if (!t.completedAt || !t.imageDataUrl) return false;
        const y = Number(t.completedAt.split('-')[0]);
        return y === selectedYear;
      })
      .sort((a, b) => (a.completedAt || '').localeCompare(b.completedAt || ''));
  }, [activeDataset, selectedYear]);

  // Measure viewport width cleanly via ResizeObserver
  useEffect(() => {
    if (subTab !== 'timeline') return;
    const el = viewportRef.current;
    if (!el) return;
    const updateWidth = () => {
      setViewportWidth(el.clientWidth || 960);
    };
    updateWidth();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => updateWidth());
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, [subTab]);

  const totalDays = isLeapYear(selectedYear) ? 366 : 365;
  const baseTrackWidth = Math.max(680, viewportWidth - PAD_LEFT - 120);
  const trackWidth = baseTrackWidth * zoom;
  const canvasWidth = PAD_LEFT + trackWidth + PAD_RIGHT;

  // Month boundaries + counts
  const monthsGeometry = useMemo(() => {
    const counts = new Array(12).fill(0);
    yearTasks.forEach((t) => {
      const parts = (t.completedAt || '').split('-');
      const mIdx = Number(parts[1]) - 1;
      if (mIdx >= 0 && mIdx <= 11) counts[mIdx] += 1;
    });

    return MONTHS_FR.map((name, idx) => {
      const daysInM = getDaysInMonth(selectedYear, idx);
      const startDay = getDayOfYearIndex(selectedYear, idx, 1);
      const startX = PAD_LEFT + (startDay / totalDays) * trackWidth;
      const widthPx = (daysInM / totalDays) * trackWidth;
      return {
        idx,
        name,
        shortName: MONTHS_SHORT_FR[idx],
        daysInM,
        startX,
        widthPx,
        count: counts[idx]
      };
    });
  }, [selectedYear, totalDays, trackWidth, yearTasks]);

  // Smart anti-overlap staircase layout
  const laidOutItems = useMemo(() => {
    const laneRightEdges: number[] = [];

    return yearTasks.map((task) => {
      const parts = (task.completedAt || '').split('-');
      const mIdx = Math.max(0, Math.min(11, Number(parts[1]) - 1));
      const day = Math.max(1, Math.min(31, Number(parts[2]) || 1));
      const dayIndex = getDayOfYearIndex(selectedYear, mIdx, day);
      const ratio = (dayIndex + 0.5) / totalDays;
      const dotX = PAD_LEFT + ratio * trackWidth;
      const cardLeft = dotX - 16;
      const cardRight = cardLeft + CARD_WIDTH;

      let assignedLane = -1;
      for (let i = 0; i < laneRightEdges.length; i++) {
        if (laneRightEdges[i] + 14 <= cardLeft) {
          assignedLane = i;
          laneRightEdges[i] = cardRight;
          break;
        }
      }

      if (assignedLane === -1) {
        assignedLane = laneRightEdges.length;
        laneRightEdges.push(cardRight);
      }

      return {
        task,
        dotX,
        cardLeft,
        lane: assignedLane
      };
    });
  }, [yearTasks, selectedYear, totalDays, trackWidth]);

  const maxLane = useMemo(
    () => laidOutItems.reduce((max, item) => Math.max(max, item.lane), 0),
    [laidOutItems]
  );

  const cardsAreaHeight = Math.max(290, (maxLane + 1) * LANE_STEP + 52);

  useEffect(() => {
    if (viewportRef.current) {
      setScrollLeft(viewportRef.current.scrollLeft);
    }
  }, [selectedYear, canvasWidth]);

  // Focal zoom helper keeping cursor / center anchored
  const applyZoom = useCallback(
    (nextZoomRaw: number, focalViewportX?: number) => {
      const el = viewportRef.current;
      const clampedZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number(nextZoomRaw.toFixed(2))));
      if (!el || clampedZoom === zoom) {
        setZoom(clampedZoom);
        return;
      }

      const pivotX = focalViewportX ?? el.clientWidth / 2;
      const oldTrackWidth = baseTrackWidth * zoom;
      const newTrackWidth = baseTrackWidth * clampedZoom;
      const contentX = el.scrollLeft + pivotX - PAD_LEFT;
      const ratio = oldTrackWidth > 0 ? contentX / oldTrackWidth : 0;

      setZoom(clampedZoom);
      requestAnimationFrame(() => {
        if (!viewportRef.current) return;
        const nextScrollLeft = Math.max(0, PAD_LEFT + ratio * newTrackWidth - pivotX);
        viewportRef.current.scrollLeft = nextScrollLeft;
        setScrollLeft(viewportRef.current.scrollLeft);
      });
    },
    [zoom, baseTrackWidth]
  );

  const handleResetView = () => {
    setZoom(1);
    requestAnimationFrame(() => {
      if (viewportRef.current) {
        viewportRef.current.scrollTo({ left: 0, behavior: 'smooth' });
      }
      setScrollLeft(0);
    });
  };

  // Native non-passive wheel zoom listener so mouse wheel zooms fluidly without scrolling page
  useEffect(() => {
    if (subTab !== 'timeline') return;
    const el = viewportRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      // Allow natural horizontal trackpad scroll when horizontal delta dominates
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && !e.ctrlKey) {
        return;
      }
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const zoomFactor = e.deltaY < 0 ? 1.16 : 0.86;
      applyZoom(zoom * zoomFactor, cursorX);
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [zoom, applyZoom, subTab]);

  // Click & Drag Pan on timeline canvas
  const handleMouseDownCanvas = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const el = viewportRef.current;
    if (!el) return;
    isPanningRef.current = true;
    hasDraggedRef.current = false;
    panStartXRef.current = e.clientX;
    panStartScrollRef.current = el.scrollLeft;
    setIsGrabbing(true);
  };

  useEffect(() => {
    const handleWindowMouseMove = (e: MouseEvent) => {
      if (isPanningRef.current && viewportRef.current) {
        const dx = e.clientX - panStartXRef.current;
        if (Math.abs(dx) > 4) {
          hasDraggedRef.current = true;
        }
        viewportRef.current.scrollLeft = panStartScrollRef.current - dx;
        setScrollLeft(viewportRef.current.scrollLeft);
      } else if (isScrubbingRef.current && scrubTrackRef.current && viewportRef.current) {
        const rect = scrubTrackRef.current.getBoundingClientRect();
        const rel = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        const maxScroll = Math.max(0, canvasWidth - viewportRef.current.clientWidth);
        viewportRef.current.scrollLeft = rel * maxScroll;
        setScrollLeft(viewportRef.current.scrollLeft);
      }
    };

    const handleWindowMouseUp = () => {
      if (isPanningRef.current) {
        isPanningRef.current = false;
        setIsGrabbing(false);
        setTimeout(() => {
          hasDraggedRef.current = false;
        }, 40);
      }
      isScrubbingRef.current = false;
    };

    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', handleWindowMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);
    };
  }, [canvasWidth]);

  const handleOpenItem = (task: ArtTask) => {
    if (hasDraggedRef.current) return;
    if (onSelectTask && !showDemoData) {
      onSelectTask(task);
    } else {
      setStandalonePreviewTask(task);
    }
  };

  // Bottom stylized scrollbar geometry
  const maxScroll = Math.max(1, canvasWidth - viewportWidth);
  const thumbWidthPercent = Math.min(100, Math.max(10, (viewportWidth / canvasWidth) * 100));
  const thumbLeftPercent =
    maxScroll > 0
      ? Math.min(100 - thumbWidthPercent, (scrollLeft / maxScroll) * (100 - thumbWidthPercent))
      : 0;

  const handleScrubTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!scrubTrackRef.current || !viewportRef.current) return;
    isScrubbingRef.current = true;
    const rect = scrubTrackRef.current.getBoundingClientRect();
    const rel = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const maxS = Math.max(0, canvasWidth - viewportRef.current.clientWidth);
    viewportRef.current.scrollLeft = rel * maxS;
    setScrollLeft(viewportRef.current.scrollLeft);
  };

  // Show fine day sub-ticks when zoomed closely
  const showWeeklyTicks = zoom >= 2.2;

  return (
    <div
      id="annual-timetoast-timeline"
      className="rounded-2xl bg-[#0a0a0a] shadow-[0_0_0_1px_rgba(255,255,255,0.08)] overflow-hidden select-none"
    >
      {/* 1. Top Control Bar : Year Selector & Zoom Controls */}
      <div className="bg-[#121216] px-4 sm:px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-[0_1px_0_rgba(255,255,255,0.06)]">
        {/* Year Selector (< 2026 >) */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1 rounded-xl bg-[#1b1b22] p-1">
            <button
              type="button"
              onClick={() => onSelectYear(selectedYear - 1)}
              className="p-2 rounded-lg hover:bg-[#272732] text-zinc-300 hover:text-white transition-colors cursor-pointer"
              aria-label="Année précédente"
              title="Année précédente"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <select
              aria-label="Choisir l'année de la frise"
              value={selectedYear}
              onChange={(e) => onSelectYear(Number(e.target.value))}
              className="bg-transparent px-3 py-1 text-base font-black text-white tabular-nums cursor-pointer focus:outline-none"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr} className="bg-[#121216] text-white">
                  {yr}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => onSelectYear(selectedYear + 1)}
              className="p-2 rounded-lg hover:bg-[#272732] text-zinc-300 hover:text-white transition-colors cursor-pointer"
              aria-label="Année suivante"
              title="Année suivante"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs sm:text-sm text-zinc-400 tabular-nums">
            <span className="font-semibold text-violet-400">
              {yearTasks.length} œuvre{yearTasks.length > 1 ? 's' : ''}
            </span>
            <span>en {selectedYear}</span>
          </div>

          {completedRealTasks.length === 0 && (
            <button
              type="button"
              onClick={() => setShowDemoData((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                showDemoData
                  ? 'bg-violet-600 text-white'
                  : 'bg-[#1b1b22] hover:bg-[#25252f] text-zinc-300'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              <span>{showDemoData ? 'Mode démo actif' : "Voir avec données d'exemple"}</span>
            </button>
          )}
        </div>

        {/* Sub-Tabs + Zoom Controls */}
        <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2.5">
          {/* Sub-Tab Switcher : Frise chronologique / Courbe de croissance */}
          <div className="inline-flex items-center gap-1 rounded-xl bg-[#1b1b22] p-1">
            <button
              type="button"
              onClick={() => setSubTab('timeline')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                subTab === 'timeline'
                  ? 'bg-violet-600 text-white shadow-sm'
                  : 'text-zinc-300 hover:text-white hover:bg-[#272732]'
              }`}
            >
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>Frise chronologique</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('growth')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                subTab === 'growth'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-zinc-300 hover:text-white hover:bg-[#272732]'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5 shrink-0" />
              <span>Courbe de croissance</span>
            </button>
          </div>

          {/* Zoom Controls (+ / - / Réinitialiser la vue) */}
          {subTab === 'timeline' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 rounded-xl bg-[#1b1b22] p-1">
                <button
                  type="button"
                  onClick={() => applyZoom(zoom / 1.35)}
                  disabled={zoom <= MIN_ZOOM}
                  className="p-2 rounded-lg hover:bg-[#272732] text-zinc-300 hover:text-white transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  aria-label="Dézoomer"
                  title="Dézoomer"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>

                <span className="px-2.5 text-xs font-bold text-zinc-200 tabular-nums min-w-[52px] text-center">
                  {Math.round(zoom * 100)}%
                </span>

                <button
                  type="button"
                  onClick={() => applyZoom(zoom * 1.35)}
                  disabled={zoom >= MAX_ZOOM}
                  className="p-2 rounded-lg hover:bg-[#272732] text-zinc-300 hover:text-white transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  aria-label="Zoomer"
                  title="Zoomer"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleResetView}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1b1b22] hover:bg-[#272732] text-zinc-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5 text-violet-400" />
                <span>Réinitialiser la vue</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {subTab === 'growth' ? (
        <AnnualGrowthChart
          yearTasks={yearTasks}
          selectedYear={selectedYear}
          onOpenTask={handleOpenItem}
        />
      ) : (
        <>
          {/* 2. Scrollable & Zoomable Interactive Timeline Viewport */}
      <div
        ref={viewportRef}
        onMouseDown={handleMouseDownCanvas}
        onScroll={(e) => setScrollLeft((e.target as HTMLDivElement).scrollLeft)}
        className={`relative w-full overflow-x-auto overflow-y-hidden bg-[#0a0a0a] scrollbar-none ${
          isGrabbing ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        <div
          style={{ width: `${canvasWidth}px` }}
          className="relative flex flex-col justify-end pt-6 pb-2"
        >
          {/* Vertical Month Background Guides */}
          <div className="pointer-events-none absolute inset-0">
            {monthsGeometry.map((m) => (
              <div
                key={`guide-${m.idx}`}
                style={{ left: `${m.startX}px`, width: `${m.widthPx}px` }}
                className={`absolute top-0 bottom-16 ${
                  m.idx % 2 === 1 ? 'bg-white/[0.015]' : ''
                }`}
              >
                <div className="absolute left-0 top-0 bottom-0 w-px bg-white/[0.06]" />
                {showWeeklyTicks &&
                  [7, 14, 21].map((dayNum) => {
                    if (dayNum >= m.daysInM) return null;
                    const offset = (dayNum / m.daysInM) * m.widthPx;
                    return (
                      <div
                        key={dayNum}
                        style={{ left: `${offset}px` }}
                        className="absolute bottom-0 h-2.5 w-px bg-zinc-700/70"
                      />
                    );
                  })}
              </div>
            ))}
          </div>

          {/* Floating Cards Stage (above horizontal axis) */}
          <div style={{ height: `${cardsAreaHeight}px` }} className="relative w-full">
            {laidOutItems.length === 0 && (
              <div className="sticky left-0 w-full max-w-full flex flex-col items-center justify-center h-full px-6 text-center pointer-events-none">
                <p className="text-sm font-semibold text-zinc-400">
                  Aucune œuvre réalisée en {selectedYear}
                </p>
                <p className="text-xs text-zinc-500 mt-1">
                  Complétez une tâche dans l&apos;onglet Galerie avec une date en {selectedYear} pour la voir apparaître sur la frise.
                </p>
              </div>
            )}

            {laidOutItems.map(({ task, dotX, cardLeft, lane }) => {
              const bottomPx = 18 + lane * LANE_STEP;
              const isHovered = hoveredTaskId === task.id;
              const stemHeight = bottomPx + 4;

              return (
                <React.Fragment key={task.id}>
                  {/* Fine vertical stem connecting axis dot to floating card */}
                  <div
                    style={{
                      left: `${dotX}px`,
                      bottom: `-6px`,
                      height: `${stemHeight}px`
                    }}
                    className={`pointer-events-none absolute w-px transition-colors duration-150 ${
                      isHovered
                        ? 'bg-emerald-400 z-20'
                        : 'bg-violet-500/45 z-10'
                    }`}
                  />

                  {/* Floating Timetoast Card */}
                  <button
                    type="button"
                    onMouseEnter={() => setHoveredTaskId(task.id)}
                    onMouseLeave={() => setHoveredTaskId(null)}
                    onClick={() => handleOpenItem(task)}
                    style={{
                      left: `${cardLeft}px`,
                      bottom: `${bottomPx}px`,
                      width: `${CARD_WIDTH}px`,
                      height: `${CARD_HEIGHT}px`
                    }}
                    className={`absolute rounded-xl p-1.5 flex items-center gap-2.5 text-left transition-all duration-150 cursor-pointer ${
                      isHovered
                        ? 'bg-[#20202b] z-30 -translate-y-0.5 shadow-[0_10px_28px_rgba(0,0,0,0.75),0_0_0_1px_rgba(52,211,153,0.75)]'
                        : 'bg-[#16161d] z-20 shadow-[0_6px_20px_rgba(0,0,0,0.55),0_0_0_1px_rgba(139,92,246,0.28)]'
                    }`}
                    title={`${task.title} — ${formatTimelineDate(task.completedAt)}`}
                  >
                    <img
                      src={task.imageDataUrl}
                      alt={task.title}
                      draggable={false}
                      className="w-[52px] h-[52px] rounded-lg object-cover shrink-0 bg-[#0d0d11]"
                      referrerPolicy="no-referrer"
                    />
                    <div className="min-w-0 flex-1 pr-1">
                      <div
                        className={`text-[11px] font-bold tabular-nums leading-tight truncate ${
                          isHovered ? 'text-emerald-400' : 'text-violet-400'
                        }`}
                      >
                        {formatTimelineDate(task.completedAt)}
                      </div>
                      <div className="text-xs font-semibold text-white line-clamp-2 leading-snug mt-0.5">
                        {task.title}
                      </div>
                    </div>
                  </button>
                </React.Fragment>
              );
            })}
          </div>

          {/* Horizontal Timeline Axis Bar + Positioned Dots */}
          <div className="relative h-6 w-full flex items-center">
            {/* Accent Neon Bar across Year */}
            <div
              style={{ left: `${PAD_LEFT}px`, width: `${trackWidth}px` }}
              className="absolute h-[4px] rounded-full bg-gradient-to-r from-violet-600/80 via-purple-500 to-emerald-500/80"
            />

            {/* Colored Dots per Completed Task */}
            {laidOutItems.map(({ task, dotX }) => {
              const isHovered = hoveredTaskId === task.id;
              return (
                <button
                  key={`dot-${task.id}`}
                  type="button"
                  onMouseEnter={() => setHoveredTaskId(task.id)}
                  onMouseLeave={() => setHoveredTaskId(null)}
                  onClick={() => handleOpenItem(task)}
                  style={{ left: `${dotX}px` }}
                  aria-label={`${task.title} (${formatTimelineDate(task.completedAt)})`}
                  className={`absolute -translate-x-1/2 w-3.5 h-3.5 rounded-full transition-transform duration-150 cursor-pointer z-30 ${
                    isHovered
                      ? 'bg-emerald-400 scale-125 shadow-[0_0_0_4px_rgba(16,185,129,0.28)]'
                      : 'bg-violet-400 hover:scale-125 shadow-[0_0_0_3px_rgba(139,92,246,0.28)]'
                  }`}
                />
              );
            })}
          </div>

          {/* Graduated 12-Month Labels + Monthly Count Badges */}
          <div className="relative h-14 w-full mt-1">
            {monthsGeometry.map((m) => (
              <div
                key={`month-label-${m.idx}`}
                style={{ left: `${m.startX}px`, width: `${m.widthPx}px` }}
                className="absolute top-0 bottom-0 px-1.5 flex flex-col items-start justify-start overflow-hidden"
              >
                {/* Tick mark */}
                <div className="w-px h-2 bg-zinc-600 mb-1" />

                <div className="flex items-center gap-1.5 flex-wrap max-w-full">
                  <span className="text-[11px] sm:text-xs font-bold text-zinc-200 whitespace-nowrap">
                    {zoom < 1.35 && viewportWidth < 900 ? m.shortName : m.name}
                  </span>

                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums whitespace-nowrap ${
                      m.count > 0
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-zinc-800/80 text-zinc-500'
                    }`}
                  >
                    {m.count} image{m.count > 1 ? 's' : ''}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 3. Stylized Bottom Interactive Scrollbar Track (Timetoast Bar) */}
      <div className="bg-[#121216] px-4 sm:px-6 py-3 flex items-center gap-3 shadow-[0_-1px_0_rgba(255,255,255,0.06)]">
        <span className="text-[11px] font-semibold text-zinc-500 whitespace-nowrap hidden sm:inline">
          Navigation : glisser ou molette pour zoomer
        </span>

        <div
          ref={scrubTrackRef}
          onMouseDown={handleScrubTrackClick}
          className="relative flex-1 h-4 rounded-full bg-[#1d1d26] overflow-hidden cursor-pointer"
          title="Cliquer ou glisser pour parcourir l'année"
        >
          <div
            style={{
              left: `${thumbLeftPercent}%`,
              width: `${thumbWidthPercent}%`
            }}
            className="absolute top-0.5 bottom-0.5 rounded-full bg-gradient-to-r from-violet-600 via-purple-500 to-emerald-500 shadow-md transition-[left,width] duration-75"
          />
        </div>
      </div>
        </>
      )}

      {/* Standalone Preview Modal (used in demo mode or if onSelectTask is not supplied) */}
      {standalonePreviewTask && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm"
          onClick={() => setStandalonePreviewTask(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-[#14141a] overflow-hidden shadow-2xl text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative aspect-square bg-[#0a0a0a]">
              <img
                src={standalonePreviewTask.imageDataUrl}
                alt={standalonePreviewTask.title}
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
              <button
                type="button"
                onClick={() => setStandalonePreviewTask(null)}
                className="absolute top-3 right-3 p-2 rounded-xl bg-black/70 hover:bg-black text-white cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                  <Check className="w-4 h-4" />
                  <span>Œuvre terminée</span>
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-violet-400 tabular-nums">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>{formatTimelineDate(standalonePreviewTask.completedAt)}</span>
                </span>
              </div>
              <h3 className="text-lg font-bold text-white">{standalonePreviewTask.title}</h3>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useMemo } from 'react';
import { BookOpen, Play, X } from 'lucide-react';
import { useData } from '../../context/DataContext';
import {
  getDisplayProgressPercent,
  removeReadingProgress,
  useReadingProgressMap
} from '../../services/readingProgressService';
import { normalizeImageUrl } from '../../utils/imageUtils';

export const HomeContinueReading: React.FC = () => {
  const { series, openReader, openOeuvrePage, currentUser } = useData();
  const progressMap = useReadingProgressMap();

  const items = useMemo(() => {
    const entries = Object.values(progressMap).sort((a, b) =>
      (b.updatedAt || '').localeCompare(a.updatedAt || '')
    );

    return entries
      .map((entry) => {
        const matched = series.find(
          (s) => s.id === entry.seriesId && s.published !== false
        );
        if (!matched) return null;
        return { entry, work: matched };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .slice(0, 6);
  }, [progressMap, series]);

  if (items.length === 0) return null;

  return (
    <section
      id="continue-reading-section"
      aria-label="Reprendre la lecture"
      className="w-full bg-[#0a0b11] py-8 sm:py-10 px-4 sm:px-6 lg:px-8"
    >
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg sm:text-xl font-black text-white font-almodobar flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-[#ff8679]" />
            <span>Reprendre la lecture</span>
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map(({ entry, work }) => {
            const percent = getDisplayProgressPercent(entry);
            const cover = normalizeImageUrl(
              work.coverUrl || entry.coverUrl,
              '/images/ozi_mosaic_banner.jpg'
            );
            const pageLabel =
              entry.totalPages > 1
                ? `Page ${entry.pageIndex + 1}/${entry.totalPages}`
                : `${percent}%`;

            return (
              <div
                key={entry.seriesId}
                className="group relative flex items-center gap-3.5 p-3 rounded-2xl bg-[#12131c] hover:bg-[#191a26] transition-colors shadow-lg overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => openOeuvrePage(work.slug || work.id)}
                  className="w-14 h-20 rounded-lg overflow-hidden bg-zinc-900 shrink-0 cursor-pointer"
                  aria-label={`Ouvrir ${work.title}`}
                >
                  <img
                    src={cover}
                    alt={work.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    referrerPolicy="no-referrer"
                  />
                </button>

                <div className="flex-1 min-w-0 pr-6">
                  <button
                    type="button"
                    onClick={() => openOeuvrePage(work.slug || work.id)}
                    className="text-left text-sm font-bold text-white hover:text-[#ff8679] transition-colors line-clamp-1 cursor-pointer font-heading"
                  >
                    {work.title}
                  </button>

                  <p className="text-xs text-zinc-400 mt-0.5 line-clamp-1">
                    Ch. {entry.chapterNumber}
                    {entry.chapterTitle ? ` — ${entry.chapterTitle}` : ''}
                  </p>

                  <div className="mt-2.5 flex items-center gap-2">
                    <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-[#ff8679] rounded-full transition-[width] duration-300"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-semibold text-[#ffa296] tabular-nums shrink-0">
                      {entry.isCompleted ? 'Lu' : pageLabel}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => openReader(work.id, entry.chapterId)}
                    className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#ff8679] hover:text-[#ffa296] transition-colors cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>{entry.isCompleted ? 'Relire' : 'Reprendre'}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => void removeReadingProgress(entry.seriesId, currentUser?.uid)}
                  aria-label={`Retirer ${work.title} de la reprise`}
                  title="Retirer de la reprise"
                  className="absolute top-2.5 right-2.5 p-1 rounded-lg text-zinc-500 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

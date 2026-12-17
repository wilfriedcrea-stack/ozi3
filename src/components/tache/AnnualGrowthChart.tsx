import React, { useMemo, useState, useEffect } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine
} from 'recharts';
import { ArtTask } from '../../types';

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

interface AnnualGrowthChartProps {
  yearTasks: ArtTask[];
  selectedYear: number;
  onOpenTask: (task: ArtTask) => void;
}

interface MonthDatum {
  idx: number;
  shortName: string;
  fullName: string;
  monthlyCount: number;
  actualCumulative: number | null;
  tasks: ArtTask[];
}

export const AnnualGrowthChart: React.FC<AnnualGrowthChartProps> = ({
  yearTasks,
  selectedYear,
  onOpenTask
}) => {
  const [chartMode, setChartMode] = useState<'cumulative' | 'monthly'>('cumulative');
  const [selectedMonthIdx, setSelectedMonthIdx] = useState<number | null>(null);

  useEffect(() => {
    setSelectedMonthIdx(null);
  }, [selectedYear]);

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonthIdx = now.getMonth();

  const { monthlyData, totalCompleted, lastActiveMonthIdx } = useMemo(() => {
    const tasksByMonth: ArtTask[][] = Array.from({ length: 12 }, () => []);
    let maxTaskMonth = -1;

    yearTasks.forEach((task) => {
      if (!task.completedAt) return;
      const parts = task.completedAt.split('-');
      const mIdx = Number(parts[1]) - 1;
      if (mIdx >= 0 && mIdx <= 11) {
        tasksByMonth[mIdx].push(task);
        if (mIdx > maxTaskMonth) maxTaskMonth = mIdx;
      }
    });

    const cutoffMonthIdx =
      selectedYear < currentYear
        ? 11
        : selectedYear > currentYear
        ? maxTaskMonth
        : Math.max(currentMonthIdx, maxTaskMonth);

    let runningSum = 0;
    const data: MonthDatum[] = MONTHS_FR.map((fullName, idx) => {
      const count = tasksByMonth[idx].length;
      runningSum += count;
      return {
        idx,
        shortName: MONTHS_SHORT_FR[idx],
        fullName,
        monthlyCount: count,
        actualCumulative: idx <= cutoffMonthIdx ? runningSum : null,
        tasks: tasksByMonth[idx]
      };
    });

    return {
      monthlyData: data,
      totalCompleted: yearTasks.length,
      lastActiveMonthIdx: cutoffMonthIdx
    };
  }, [yearTasks, selectedYear, currentYear, currentMonthIdx]);

  const activeMonthDetail =
    selectedMonthIdx !== null
      ? monthlyData[selectedMonthIdx]
      : lastActiveMonthIdx >= 0
      ? monthlyData[lastActiveMonthIdx]
      : null;

  return (
    <div className="bg-[#0a0a0a] px-4 sm:px-6 py-5 space-y-5 select-text">
      {/* Section Courbe cumulée */}
      <div className="rounded-xl bg-[#121218] shadow-[0_0_0_1px_rgba(255,255,255,0.07)] p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h4 className="text-sm sm:text-base font-bold text-white">
              {chartMode === 'cumulative'
                ? `Courbe cumulée ${selectedYear}`
                : `Production mensuelle ${selectedYear}`}
            </h4>
            <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
              {totalCompleted} œuvre{totalCompleted > 1 ? 's' : ''} réalisée{totalCompleted > 1 ? 's' : ''} au total
            </p>
          </div>

          <div className="inline-flex items-center gap-1 rounded-lg bg-[#1b1b24] p-1 self-start sm:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setChartMode('cumulative')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                chartMode === 'cumulative'
                  ? 'bg-violet-600 text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Courbe cumulée
            </button>
            <button
              type="button"
              onClick={() => setChartMode('monthly')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                chartMode === 'monthly'
                  ? 'bg-violet-600 text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Par mois
            </button>
          </div>
        </div>

        <div className="w-full h-[280px] sm:h-[320px]">
          <ResponsiveContainer width="100%" height="100%">
            {chartMode === 'cumulative' ? (
              <ComposedChart
                data={monthlyData}
                margin={{ top: 12, right: 16, left: -12, bottom: 4 }}
                onClick={(state) => {
                  if (state && typeof state.activeTooltipIndex === 'number') {
                    setSelectedMonthIdx(state.activeTooltipIndex);
                  }
                }}
              >
                <defs>
                  <linearGradient id="growthActualFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis
                  dataKey="shortName"
                  tick={{ fill: '#a1a1aa', fontSize: 11 }}
                  axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#a1a1aa', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ stroke: 'rgba(139,92,246,0.45)', strokeWidth: 1 }}
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload.length) return null;
                    const datum = payload[0].payload as MonthDatum;
                    return (
                      <div className="rounded-xl bg-[#16161f] px-3.5 py-2.5 text-xs text-white shadow-[0_12px_30px_rgba(0,0,0,0.85),0_0_0_1px_rgba(139,92,246,0.4)] space-y-1">
                        <div className="font-extrabold text-zinc-100">
                          {datum.fullName} {selectedYear}
                        </div>
                        <div className="text-zinc-300 tabular-nums">
                          Ce mois-ci : <span className="font-bold text-white">{datum.monthlyCount}</span> œuvre{datum.monthlyCount > 1 ? 's' : ''}
                        </div>
                        {datum.actualCumulative !== null && (
                          <div className="text-emerald-400 font-bold tabular-nums">
                            Cumul : {datum.actualCumulative}
                          </div>
                        )}
                      </div>
                    );
                  }}
                />
                {selectedYear === currentYear && (
                  <ReferenceLine
                    x={MONTHS_SHORT_FR[currentMonthIdx]}
                    stroke="#8b5cf6"
                    strokeDasharray="3 3"
                    strokeOpacity={0.65}
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="actualCumulative"
                  stroke="#10b981"
                  strokeWidth={3}
                  fill="url(#growthActualFill)"
                  connectNulls={false}
                  dot={{ r: 4, fill: '#10b981', stroke: '#0a0a0a', strokeWidth: 2 }}
                  activeDot={{ r: 6, fill: '#34d399', stroke: '#ffffff', strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              </ComposedChart>
            ) : (
              <ComposedChart
                data={monthlyData}
                margin={{ top: 12, right: 16, left: -12, bottom: 4 }}
                onClick={(state) => {
                  if (state && typeof state.activeTooltipIndex === 'number') {
                    setSelectedMonthIdx(state.activeTooltipIndex);
                  }
                }}
              >
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis
                  dataKey="shortName"
                  tick={{ fill: '#a1a1aa', fontSize: 11 }}
                  axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#a1a1aa', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload.length) return null;
                    const datum = payload[0].payload as MonthDatum;
                    return (
                      <div className="rounded-xl bg-[#16161f] px-3.5 py-2.5 text-xs text-white shadow-[0_12px_30px_rgba(0,0,0,0.85),0_0_0_1px_rgba(139,92,246,0.4)] space-y-1">
                        <div className="font-extrabold text-zinc-100">
                          {datum.fullName} {selectedYear}
                        </div>
                        <div className="text-emerald-400 font-bold tabular-nums">
                          Réalisées : {datum.monthlyCount} œuvre{datum.monthlyCount > 1 ? 's' : ''}
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="monthlyCount"
                  fill="#10b981"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={36}
                  isAnimationActive={false}
                />
              </ComposedChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>

      {/* Détail par mois */}
      <div className="space-y-3">
        <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-12 gap-1.5">
          {monthlyData.map((m) => {
            const isSelected = activeMonthDetail?.idx === m.idx;
            return (
              <button
                key={`month-pill-${m.idx}`}
                type="button"
                onClick={() => setSelectedMonthIdx(m.idx)}
                className={`rounded-lg px-2 py-2 text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#21212e] shadow-[0_0_0_1px_rgba(139,92,246,0.75)]'
                    : 'bg-[#121218] hover:bg-[#1a1a24] shadow-[0_0_0_1px_rgba(255,255,255,0.05)]'
                }`}
              >
                <div className="text-[11px] font-semibold text-zinc-400 truncate">{m.shortName}</div>
                <div
                  className={`text-sm font-black tabular-nums mt-0.5 ${
                    m.monthlyCount === 0 ? 'text-zinc-600' : 'text-emerald-400'
                  }`}
                >
                  {m.monthlyCount}
                </div>
              </button>
            );
          })}
        </div>

        {activeMonthDetail && (
          <div className="rounded-xl bg-[#121218] shadow-[0_0_0_1px_rgba(255,255,255,0.06)] p-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="text-xs sm:text-sm font-bold text-white">
                {activeMonthDetail.fullName} {selectedYear}
                <span className="text-zinc-400 font-normal ml-2 tabular-nums">
                  - {activeMonthDetail.monthlyCount} œuvre{activeMonthDetail.monthlyCount > 1 ? 's' : ''} réalisée{activeMonthDetail.monthlyCount > 1 ? 's' : ''}
                </span>
              </div>
            </div>

            {activeMonthDetail.tasks.length === 0 ? (
              <p className="text-xs text-zinc-500">
                Aucune œuvre terminée sur ce mois pour l&apos;instant.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
                {activeMonthDetail.tasks.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => onOpenTask(task)}
                    className="group rounded-lg bg-[#191922] overflow-hidden text-left hover:bg-[#22222e] transition-colors cursor-pointer shadow-[0_0_0_1px_rgba(255,255,255,0.06)]"
                  >
                    <div className="aspect-square bg-[#0a0a0a] overflow-hidden">
                      <img
                        src={task.imageDataUrl}
                        alt={task.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                    <div className="p-2">
                      <div className="text-[11px] font-semibold text-white truncate">
                        {task.title}
                      </div>
                      <div className="text-[10px] text-violet-400 tabular-nums mt-0.5">
                        {task.completedAt}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

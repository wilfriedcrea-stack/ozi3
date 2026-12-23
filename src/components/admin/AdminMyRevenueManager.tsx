import React, { useEffect, useMemo, useState } from 'react';
import {
  TrendingUp,
  BookOpen,
  Sparkles,
  ShoppingBag,
  Calendar,
  Download,
  RefreshCw,
  CreditCard,
  Search,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ExternalLink,
} from 'lucide-react';
import { useData } from '../../context/DataContext';
import { RevenueLedgerEntry, RevenueSourceType } from '../../types';
import {
  AdminStatsData,
  fetchAdminPaystackConfig,
  fetchAdminRevenueLedger,
  PaystackAdminConfig,
} from '../../services/paystackClientService';
import { convertXofToEur } from '../../utils/currency';

interface AdminMyRevenueManagerProps {
  onNavigate?: (tab: string) => void;
}

function formatEur(amountXof: number): string {
  const eur = convertXofToEur(amountXof);
  return `${eur.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

function formatXof(amountXof: number): string {
  return `${Math.round(amountXof || 0).toLocaleString('fr-FR')} FCFA`;
}

function formatMonthLabel(monthKey: string): string {
  if (monthKey === 'all') return 'Tous les mois';
  const [yearStr, monthStr] = monthKey.split('-');
  const year = Number(yearStr);
  const monthIdx = Number(monthStr) - 1;
  if (!Number.isFinite(year) || !Number.isFinite(monthIdx) || monthIdx < 0 || monthIdx > 11) {
    return monthKey;
  }
  const d = new Date(year, monthIdx, 1);
  return d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
}

function formatShortMonth(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const year = Number(yearStr);
  const monthIdx = Number(monthStr) - 1;
  if (!Number.isFinite(year) || !Number.isFinite(monthIdx)) return monthKey;
  const d = new Date(year, monthIdx, 1);
  return d.toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' });
}

const SOURCE_META: Record<
  RevenueSourceType,
  {
    label: string;
    shortLabel: string;
    colorClass: string;
    bgClass: string;
    barColor: string;
    icon: React.FC<{ className?: string }>;
  }
> = {
  artbook_purchase: {
    label: 'EPUB & Artbook',
    shortLabel: 'EPUB / Artbook',
    colorClass: 'text-[#ff8679]',
    bgClass: 'bg-[#ff8679]/15 text-[#ffa296]',
    barColor: 'bg-[#ff8679]',
    icon: BookOpen,
  },
  artist_subscription: {
    label: 'Abonnements mensuels',
    shortLabel: 'Abonnements',
    colorClass: 'text-[#8c89ff]',
    bgClass: 'bg-[#4f4be6]/20 text-[#b7b5ff]',
    barColor: 'bg-[#4f4be6]',
    icon: Sparkles,
  },
  merch_purchase: {
    label: 'Merch',
    shortLabel: 'Merch',
    colorClass: 'text-emerald-400',
    bgClass: 'bg-emerald-500/15 text-emerald-300',
    barColor: 'bg-emerald-500',
    icon: ShoppingBag,
  },
};

export const AdminMyRevenueManager: React.FC<AdminMyRevenueManagerProps> = ({ onNavigate }) => {
  const { artbookPurchases, artists } = useData();
  const [loading, setLoading] = useState(true);
  const [paystackConfig, setPaystackConfig] = useState<PaystackAdminConfig | null>(null);
  const [serverStats, setServerStats] = useState<AdminStatsData | null>(null);
  const [serverEntries, setServerEntries] = useState<RevenueLedgerEntry[]>([]);

  const currentMonthKey = new Date().toISOString().slice(0, 7);
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | RevenueSourceType>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const mainArtist = artists[0];

  const loadData = async () => {
    setLoading(true);
    try {
      const [ledgerRes, cfgRes] = await Promise.all([
        fetchAdminRevenueLedger(),
        fetchAdminPaystackConfig(),
      ]);
      setServerStats(ledgerRes.stats);
      setServerEntries(ledgerRes.entries || []);
      if (cfgRes.success && cfgRes.config) {
        setPaystackConfig(cfgRes.config);
      }
    } catch {
      // Keep local Firestore fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Merge server ledger with live Firestore artbook purchases (deduplicated by paymentReference)
  const allEntries = useMemo<RevenueLedgerEntry[]>(() => {
    const map = new Map<string, RevenueLedgerEntry>();
    for (const entry of serverEntries) {
      const key = entry.paymentReference || entry.id;
      map.set(key, entry);
    }
    for (const pur of artbookPurchases) {
      const key = pur.paymentReference || pur.id;
      if (map.has(key)) continue;
      const date = pur.purchasedAt || new Date().toISOString();
      map.set(key, {
        id: `local_art_${pur.id}`,
        source: 'artbook_purchase',
        sourceLabel: 'EPUB & Artbook',
        itemTitle: pur.artbookTitle || 'Artbook / EPUB',
        details: pur.artistName || mainArtist?.name || 'Wil Soleil K',
        customerName: pur.userName || '',
        customerEmail: pur.userEmail || '',
        amountXof: pur.priceXof || 0,
        currency: 'XOF',
        paymentReference: pur.paymentReference || pur.id,
        status:
          pur.status === 'completed' || pur.downloadAuthorized
            ? 'completed'
            : pur.status === 'failed'
            ? 'failed'
            : 'pending',
        date,
        month: date.slice(0, 7),
      });
    }
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );
  }, [serverEntries, artbookPurchases, mainArtist?.name]);

  const isPaidEntry = (e: RevenueLedgerEntry) =>
    e.status === 'completed' || e.status === 'active' || e.status === 'expired';

  // Build available month list (always include current month + past 5 months for visual clarity)
  const monthOptions = useMemo(() => {
    const set = new Set<string>();
    const now = new Date();
    for (let i = 0; i < 6; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      set.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    for (const e of allEntries) {
      if (e.month && /^\d{4}-\d{2}$/.test(e.month)) {
        set.add(e.month);
      }
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [allEntries]);

  // Filter entries by month (for KPIs)
  const monthEntries = useMemo(() => {
    if (selectedMonth === 'all') return allEntries;
    return allEntries.filter((e) => e.month === selectedMonth);
  }, [allEntries, selectedMonth]);

  // Compute KPI totals strictly from the 3 official sources
  const totals = useMemo(() => {
    let artbooksXof = 0;
    let artbooksCount = 0;
    let subsXof = 0;
    let subsCount = 0;
    let activeSubsCount = 0;
    let merchXof = 0;
    let merchCount = 0;
    let pendingCount = 0;

    for (const e of monthEntries) {
      if (e.status === 'pending') {
        pendingCount++;
        continue;
      }
      if (!isPaidEntry(e)) continue;

      if (e.source === 'artbook_purchase') {
        artbooksXof += e.amountXof;
        artbooksCount++;
      } else if (e.source === 'artist_subscription') {
        subsXof += e.amountXof;
        subsCount++;
        if (e.status === 'active') activeSubsCount++;
      } else if (e.source === 'merch_purchase') {
        merchXof += e.amountXof;
        merchCount++;
      }
    }

    const totalXof = artbooksXof + subsXof + merchXof;
    return {
      totalXof,
      artbooksXof,
      artbooksCount,
      subsXof,
      subsCount,
      activeSubsCount,
      merchXof,
      merchCount,
      pendingCount,
      paidCount: artbooksCount + subsCount + merchCount,
    };
  }, [monthEntries]);

  // Build monthly bar chart series (last 6 months ascending)
  const chartMonths = useMemo(() => {
    const keys = [...monthOptions].slice(0, 6).reverse();
    return keys.map((month) => {
      let artbooks = 0;
      let subs = 0;
      let merch = 0;
      let count = 0;
      for (const e of allEntries) {
        if (e.month !== month || !isPaidEntry(e)) continue;
        count++;
        if (e.source === 'artbook_purchase') artbooks += e.amountXof;
        else if (e.source === 'artist_subscription') subs += e.amountXof;
        else if (e.source === 'merch_purchase') merch += e.amountXof;
      }
      return {
        month,
        label: formatShortMonth(month),
        artbooks,
        subs,
        merch,
        total: artbooks + subs + merch,
        count,
      };
    });
  }, [monthOptions, allEntries]);

  const maxChartTotal = useMemo(
    () => Math.max(1000, ...chartMonths.map((m) => m.total)),
    [chartMonths]
  );

  // Filtered table rows
  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return monthEntries.filter((e) => {
      if (sourceFilter !== 'all' && e.source !== sourceFilter) return false;
      if (!q) return true;
      return (
        e.itemTitle.toLowerCase().includes(q) ||
        e.paymentReference.toLowerCase().includes(q) ||
        (e.customerEmail || '').toLowerCase().includes(q) ||
        (e.customerName || '').toLowerCase().includes(q) ||
        e.sourceLabel.toLowerCase().includes(q)
      );
    });
  }, [monthEntries, sourceFilter, searchQuery]);

  const handleExportCsv = () => {
    const headers = [
      'Date',
      'Mois',
      'Source',
      'Article',
      'Detail',
      'Client',
      'Email',
      'Montant_FCFA',
      'Montant_EUR',
      'Statut',
      'Reference_Paystack',
    ];
    const rows = filteredEntries.map((e) => [
      new Date(e.date).toLocaleDateString('fr-FR'),
      e.month,
      e.sourceLabel,
      e.itemTitle,
      e.details || '',
      e.customerName || '',
      e.customerEmail || '',
      String(Math.round(e.amountXof)),
      convertXofToEur(e.amountXof).toFixed(2),
      e.status,
      e.paymentReference,
    ]);
    const escape = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
    const csv = [headers.join(';'), ...rows.map((r) => r.map(escape).join(';'))].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mes-revenus-ozi-${selectedMonth}.csv`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      document.body.removeChild(a);
    }, 1000);
  };

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto w-full space-y-6 font-sans">
      {/* Header Banner */}
      <div className="p-6 rounded-3xl bg-[#11121c] flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
            <TrendingUp className="w-4 h-4" />
            <span>Revenus directs · Page Artiste {mainArtist?.name || 'Wil Soleil K'}</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-white font-almodobar">
            Mes revenus OZI
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 max-w-2xl">
            Suivez mois par mois en <strong className="text-white">FCFA</strong> vos 3 uniques
            sources de revenus encaissées via Paystack :{' '}
            <strong className="text-[#ffa296]">EPUB &amp; Artbook</strong>,{' '}
            <strong className="text-[#b7b5ff]">Abonnements mensuels</strong> et{' '}
            <strong className="text-emerald-300">Merch</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Month Selector */}
          <div className="flex items-center gap-2 bg-slate-900/90 px-3 py-2 rounded-xl">
            <Calendar className="w-4 h-4 text-slate-400" />
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-transparent text-xs font-bold text-white focus:outline-none cursor-pointer capitalize"
            >
              <option value="all" className="bg-slate-900">Tous les mois</option>
              {monthOptions.map((m) => (
                <option key={m} value={m} className="bg-slate-900">
                  {formatMonthLabel(m)}
                  {m === currentMonthKey ? ' (en cours)' : ''}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredEntries.length === 0}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Paystack Status Strip */}
      <div
        className={`px-4 py-3 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
          paystackConfig?.configured
            ? 'bg-emerald-950/50 text-emerald-200'
            : 'bg-amber-950/50 text-amber-200'
        }`}
      >
        <div className="flex items-center gap-2.5">
          {paystackConfig?.configured ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
          )}
          <span>
            {paystackConfig?.configured ? (
              <>
                Passerelle Paystack connectée en mode{' '}
                <strong className="uppercase">{paystackConfig.mode}</strong>. Tous les paiements
                clients remontent automatiquement dans ce tableau.
              </>
            ) : (
              <>
                Clé API Paystack non configurée : ajoutez vos clés dans{' '}
                <strong>Pass Paystack</strong> pour encaisser en direct les EPUB/Artbooks,
                abonnements mensuels et commandes Merch.
              </>
            )}
          </span>
        </div>

        {onNavigate && (
          <button
            type="button"
            onClick={() => onNavigate('paystack')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold shrink-0 cursor-pointer transition-colors"
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Configurer Paystack</span>
            <ExternalLink className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* 4 KPI Cards (FCFA primary) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total */}
        <div className="p-5 rounded-2xl bg-[#11121c] flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Total ({selectedMonth === 'all' ? 'Cumulé' : formatShortMonth(selectedMonth)})
            </span>
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 flex items-center justify-center text-emerald-400">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl sm:text-[26px] font-black text-white tabular-nums font-almodobar">
              {formatXof(totals.totalXof)}
            </div>
            <div className="text-xs text-slate-400 mt-0.5 tabular-nums">
              ({formatEur(totals.totalXof)}) · {totals.paidCount} vente(s) validée(s)
            </div>
          </div>
        </div>

        {/* EPUB & Artbook */}
        <div className="p-5 rounded-2xl bg-[#11121c] flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#ffa296]">
              EPUB &amp; Artbook
            </span>
            <div className="w-9 h-9 rounded-xl bg-[#ff8679]/15 flex items-center justify-center text-[#ff8679]">
              <BookOpen className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-xl sm:text-2xl font-black text-white tabular-nums font-almodobar">
              {formatXof(totals.artbooksXof)}
            </div>
            <div className="text-xs text-slate-400 mt-0.5 tabular-nums">
              ({formatEur(totals.artbooksXof)}) · {totals.artbooksCount} vente(s)
            </div>
          </div>
        </div>

        {/* Abonnements mensuels */}
        <div className="p-5 rounded-2xl bg-[#11121c] flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#b7b5ff]">
              Abonnements mensuels
            </span>
            <div className="w-9 h-9 rounded-xl bg-[#4f4be6]/20 flex items-center justify-center text-[#8c89ff]">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-xl sm:text-2xl font-black text-white tabular-nums font-almodobar">
              {formatXof(totals.subsXof)}
            </div>
            <div className="text-xs text-slate-400 mt-0.5 tabular-nums">
              ({formatEur(totals.subsXof)}) · {totals.activeSubsCount} actif(s) / {totals.subsCount} total
            </div>
          </div>
        </div>

        {/* Merch */}
        <div className="p-5 rounded-2xl bg-[#11121c] flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
              Merch
            </span>
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 flex items-center justify-center text-emerald-400">
              <ShoppingBag className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-xl sm:text-2xl font-black text-white tabular-nums font-almodobar">
              {formatXof(totals.merchXof)}
            </div>
            <div className="text-xs text-slate-400 mt-0.5 tabular-nums">
              ({formatEur(totals.merchXof)}) · {totals.merchCount} commande(s)
            </div>
          </div>
        </div>
      </div>

      {/* Monthly Breakdown Chart + Source Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.6fr_1fr] gap-5">
        {/* Stacked Monthly Bar Chart */}
        <div className="p-6 rounded-2xl bg-[#11121c] space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-white font-almodobar">
                Évolution mensuelle (6 derniers mois)
              </h3>
              <p className="text-xs text-slate-400">
                Cliquez sur un mois pour filtrer les chiffres et transactions.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1.5 text-slate-300">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#ff8679]" /> EPUB / Artbook
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-300">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#4f4be6]" /> Abonnements
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-300">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Merch
              </span>
            </div>
          </div>

          <div className="grid grid-cols-6 gap-2.5 sm:gap-4 items-end h-52 pt-4">
            {chartMonths.map((m) => {
              const artPct = Math.round((m.artbooks / maxChartTotal) * 100);
              const subPct = Math.round((m.subs / maxChartTotal) * 100);
              const merchPct = Math.round((m.merch / maxChartTotal) * 100);
              const isSelected = selectedMonth === m.month;

              return (
                <button
                  key={m.month}
                  type="button"
                  onClick={() => setSelectedMonth(isSelected ? 'all' : m.month)}
                  className={`flex flex-col items-center justify-end h-full gap-2 group cursor-pointer rounded-xl p-1.5 transition-colors ${
                    isSelected ? 'bg-white/10' : 'hover:bg-white/5'
                  }`}
                  title={`${formatMonthLabel(m.month)} : ${formatXof(m.total)} (${formatEur(m.total)})`}
                >
                  <div className="text-[9px] sm:text-[10px] font-bold text-slate-300 tabular-nums opacity-80 group-hover:opacity-100 truncate max-w-full">
                    {m.total > 0 ? `${Math.round(m.total).toLocaleString('fr-FR')} F` : '0 F'}
                  </div>
                  <div className="w-full max-w-[44px] h-32 bg-slate-900/90 rounded-lg overflow-hidden flex flex-col justify-end">
                    {m.merch > 0 && (
                      <div
                        className="w-full bg-emerald-500 transition-all duration-300"
                        style={{ height: `${Math.max(4, merchPct)}%` }}
                      />
                    )}
                    {m.subs > 0 && (
                      <div
                        className="w-full bg-[#4f4be6] transition-all duration-300"
                        style={{ height: `${Math.max(4, subPct)}%` }}
                      />
                    )}
                    {m.artbooks > 0 && (
                      <div
                        className="w-full bg-[#ff8679] transition-all duration-300"
                        style={{ height: `${Math.max(4, artPct)}%` }}
                      />
                    )}
                  </div>
                  <span
                    className={`text-[10px] font-bold capitalize ${
                      isSelected ? 'text-white' : 'text-slate-400'
                    }`}
                  >
                    {m.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Share by Source */}
        <div className="p-6 rounded-2xl bg-[#11121c] space-y-5">
          <div>
            <h3 className="text-base font-bold text-white font-almodobar">
              Répartition par source
            </h3>
            <p className="text-xs text-slate-400">
              Poids de chaque revenu sur la période sélectionnée.
            </p>
          </div>

          <div className="space-y-4">
            {(
              [
                {
                  key: 'artbook_purchase' as RevenueSourceType,
                  amount: totals.artbooksXof,
                  count: totals.artbooksCount,
                },
                {
                  key: 'artist_subscription' as RevenueSourceType,
                  amount: totals.subsXof,
                  count: totals.subsCount,
                },
                {
                  key: 'merch_purchase' as RevenueSourceType,
                  amount: totals.merchXof,
                  count: totals.merchCount,
                },
              ]
            ).map(({ key, amount, count }) => {
              const meta = SOURCE_META[key];
              const pct = totals.totalXof > 0 ? Math.round((amount / totals.totalXof) * 100) : 0;
              const Icon = meta.icon;
              return (
                <div key={key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-2 font-bold text-white">
                      <Icon className={`w-3.5 h-3.5 ${meta.colorClass}`} />
                      <span>{meta.label}</span>
                    </span>
                    <span className="font-bold text-slate-200 tabular-nums">
                      {formatXof(amount)}{' '}
                      <span className="text-[10px] text-slate-400 font-medium">({pct}%)</span>
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-900 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${meta.barColor}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="text-[10px] text-slate-500 tabular-nums">
                    ({formatEur(amount)}) · {count} transaction(s)
                  </div>
                </div>
              );
            })}
          </div>

          {serverStats && serverStats.pendingCount > 0 && (
            <div className="text-[11px] text-amber-300 bg-amber-950/40 px-3 py-2 rounded-xl">
              {serverStats.pendingCount} paiement(s) Paystack en attente de confirmation.
            </div>
          )}
        </div>
      </div>

      {/* Transactions Ledger Table */}
      <div className="p-6 rounded-2xl bg-[#11121c] space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white font-almodobar">
              Historique des encaissements Paystack ({filteredEntries.length})
            </h3>
            <p className="text-xs text-slate-400">
              Période : <span className="capitalize text-slate-200">{formatMonthLabel(selectedMonth)}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl">
              {(
                [
                  { id: 'all', label: 'Toutes' },
                  { id: 'artbook_purchase', label: 'EPUB/Artbook' },
                  { id: 'artist_subscription', label: 'Abonnements' },
                  { id: 'merch_purchase', label: 'Merch' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSourceFilter(f.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    sourceFilter === f.id
                      ? 'bg-[#4f4be6] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="relative min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-900 text-xs text-white placeholder-slate-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {loading && allEntries.length === 0 ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Chargement des revenus Paystack...</span>
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <TrendingUp className="w-8 h-8 text-slate-700 mx-auto" />
            <div className="text-sm font-bold text-slate-300">
              Aucun encaissement sur cette période
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Dès qu&apos;un lecteur achète un EPUB/Artbook, s&apos;abonne en Premium + ou commande
              un article Merch via Paystack, la transaction s&apos;affiche ici automatiquement.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-900/70 text-slate-400 uppercase text-[10px] font-bold">
                <tr>
                  <th className="p-3">Date</th>
                  <th className="p-3">Source</th>
                  <th className="p-3">Article</th>
                  <th className="p-3">Client</th>
                  <th className="p-3">Réf. Paystack</th>
                  <th className="p-3 text-right">Montant</th>
                  <th className="p-3">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredEntries.map((entry) => {
                  const meta = SOURCE_META[entry.source];
                  const statusClass =
                    entry.status === 'completed' || entry.status === 'active'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : entry.status === 'expired'
                      ? 'bg-slate-700/60 text-slate-300'
                      : entry.status === 'failed'
                      ? 'bg-rose-500/20 text-rose-300'
                      : 'bg-amber-500/20 text-amber-300';
                  const statusLabel =
                    entry.status === 'completed'
                      ? 'Validé'
                      : entry.status === 'active'
                      ? 'Actif'
                      : entry.status === 'expired'
                      ? 'Expiré'
                      : entry.status === 'failed'
                      ? 'Échoué'
                      : 'En attente';

                  return (
                    <tr key={entry.id} className="hover:bg-slate-900/40 transition-colors">
                      <td className="p-3 whitespace-nowrap text-slate-400">
                        {new Date(entry.date).toLocaleDateString('fr-FR', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${meta.bgClass}`}>
                          {meta.shortLabel}
                        </span>
                      </td>
                      <td className="p-3">
                        <div className="font-bold text-white">{entry.itemTitle}</div>
                        {entry.details && (
                          <div className="text-[10px] text-slate-500">{entry.details}</div>
                        )}
                      </td>
                      <td className="p-3">
                        <div className="text-slate-200">{entry.customerName || 'Lecteur OZI'}</div>
                        {entry.customerEmail && (
                          <div className="text-[10px] text-slate-500">{entry.customerEmail}</div>
                        )}
                      </td>
                      <td className="p-3 font-mono text-[11px] text-slate-400">
                        {entry.paymentReference}
                      </td>
                      <td className="p-3 text-right whitespace-nowrap tabular-nums">
                        <div className="font-black text-white">{formatXof(entry.amountXof)}</div>
                        <div className="text-[10px] text-slate-500">({formatEur(entry.amountXof)})</div>
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${statusClass}`}>
                          {statusLabel}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

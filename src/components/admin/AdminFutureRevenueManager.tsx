import React, { useMemo, useState } from 'react';
import {
  Rocket,
  BookOpen,
  Sparkles,
  ShoppingBag,
  TrendingUp,
  Target,
  Users,
  Calendar,
  Award,
  CheckCircle2,
  ArrowUpRight,
} from 'lucide-react';
import { convertXofToEur } from '../../utils/currency';

type ScenarioKey = '500k' | '1m' | '2m' | '3m';

interface ScenarioConfig {
  key: ScenarioKey;
  label: string;
  targetXof: number;
  multiplier: number;
  description: string;
}

const SCENARIOS: ScenarioConfig[] = [
  { key: '500k', label: '500K / mois', targetXof: 500000, multiplier: 0.25, description: 'Phase décollage' },
  { key: '1m', label: '1M / mois', targetXof: 1000000, multiplier: 0.5, description: 'Croissance solide' },
  { key: '2m', label: '2M / mois', targetXof: 2000000, multiplier: 1, description: 'Objectif principal' },
  { key: '3m', label: '3M / mois', targetXof: 3000000, multiplier: 1.5, description: 'Expansion Afrique & Diaspora' },
];

// Credible 12-month ramp-up curve ending at 2,000,000 FCFA / month (base multiplier = 1)
const BASE_12_MONTHS = [
  { month: 'Mois 1', label: 'Jan', subs: 90000, artbooks: 120000, merch: 60000, subscribers: 45 },
  { month: 'Mois 2', label: 'Fév', subs: 130000, artbooks: 155000, merch: 95000, subscribers: 65 },
  { month: 'Mois 3', label: 'Mar', subs: 180000, artbooks: 210000, merch: 140000, subscribers: 90 },
  { month: 'Mois 4', label: 'Avr', subs: 240000, artbooks: 250000, merch: 175000, subscribers: 120 },
  { month: 'Mois 5', label: 'Mai', subs: 310000, artbooks: 300000, merch: 220000, subscribers: 155 },
  { month: 'Mois 6', label: 'Juin', subs: 390000, artbooks: 340000, merch: 270000, subscribers: 195 },
  { month: 'Mois 7', label: 'Juil', subs: 460000, artbooks: 390000, merch: 315000, subscribers: 230 },
  { month: 'Mois 8', label: 'Août', subs: 520000, artbooks: 430000, merch: 360000, subscribers: 260 },
  { month: 'Mois 9', label: 'Sept', subs: 590000, artbooks: 470000, merch: 420000, subscribers: 295 },
  { month: 'Mois 10', label: 'Oct', subs: 660000, artbooks: 515000, merch: 475000, subscribers: 330 },
  { month: 'Mois 11', label: 'Nov', subs: 730000, artbooks: 560000, merch: 540000, subscribers: 365 },
  { month: 'Mois 12', label: 'Déc', subs: 800000, artbooks: 600000, merch: 600000, subscribers: 400 },
];

// Credible product mix at 2,000,000 FCFA / month
const BASE_CATALOG_BREAKDOWN = [
  {
    id: 'subs',
    source: 'Abonnements mensuels (Premium +)',
    item: 'Cercle Privé Wil Soleil K (2 000 FCFA/mois)',
    unitPriceXof: 2000,
    baseUnits: 400,
    color: 'text-[#b7b5ff]',
    bar: 'bg-[#4f4be6]',
    badgeBg: 'bg-[#4f4be6]/20 text-[#b7b5ff]',
  },
  {
    id: 'artbook-collector',
    source: 'EPUB & Artbook',
    item: 'Artbook Collector — 50 REVENGE (PDF HD)',
    unitPriceXof: 4000,
    baseUnits: 100,
    color: 'text-[#ffa296]',
    bar: 'bg-[#ff8679]',
    badgeBg: 'bg-[#ff8679]/15 text-[#ffa296]',
  },
  {
    id: 'epub-pack',
    source: 'EPUB & Artbook',
    item: 'Éditions numériques EPUB & Spin-offs',
    unitPriceXof: 2500,
    baseUnits: 80,
    color: 'text-[#ffa296]',
    bar: 'bg-[#ff8679]',
    badgeBg: 'bg-[#ff8679]/15 text-[#ffa296]',
  },
  {
    id: 'merch-hoodie',
    source: 'Merch',
    item: 'Hoodie & T-shirt officiel (panier moyen)',
    unitPriceXof: 15000,
    baseUnits: 32,
    color: 'text-emerald-300',
    bar: 'bg-emerald-500',
    badgeBg: 'bg-emerald-500/15 text-emerald-300',
  },
  {
    id: 'merch-poster',
    source: 'Merch',
    item: 'Posters signés A3 & Packs Stickers',
    unitPriceXof: 15000,
    baseUnits: 8,
    color: 'text-emerald-300',
    bar: 'bg-emerald-500',
    badgeBg: 'bg-emerald-500/15 text-emerald-300',
  },
];

// Credible sample projected Paystack payments
const PROJECTED_PAYMENTS = [
  { date: '23 déc.', source: 'Abonnement', label: 'PREMIUM + · Wil Soleil K', city: 'Abidjan, CI', customer: 'Kouassi M.', amountXof: 2000, ref: 'proj_sub_8942' },
  { date: '23 déc.', source: 'Merch', label: 'Hoodie 50 REVENGE (Taille L)', city: 'Paris, FR', customer: 'Aïcha D.', amountXof: 22000, ref: 'proj_mrc_8941' },
  { date: '22 déc.', source: 'EPUB & Artbook', label: 'Artbook Collector 50 REVENGE', city: 'Dakar, SN', customer: 'Cheikh N.', amountXof: 4000, ref: 'proj_art_8939' },
  { date: '22 déc.', source: 'Abonnement', label: 'PREMIUM + · Wil Soleil K', city: 'Lyon, FR', customer: 'Yohan B.', amountXof: 2000, ref: 'proj_sub_8936' },
  { date: '21 déc.', source: 'Merch', label: 'T-shirt 50 REVENGE (Taille M)', city: 'Douala, CM', customer: 'Brice T.', amountXof: 12000, ref: 'proj_mrc_8931' },
  { date: '21 déc.', source: 'EPUB & Artbook', label: 'Pack EPUB Histoires inédites', city: 'Montréal, CA', customer: 'Sarah K.', amountXof: 2500, ref: 'proj_art_8928' },
  { date: '20 déc.', source: 'Merch', label: 'Poster A3 signé + Stickers', city: 'Abidjan, CI', customer: 'Nadia L.', amountXof: 15000, ref: 'proj_mrc_8922' },
  { date: '20 déc.', source: 'Abonnement', label: 'PREMIUM + · Wil Soleil K', city: 'Cotonou, BJ', customer: 'Gildas O.', amountXof: 2000, ref: 'proj_sub_8919' },
];

const REGIONAL_SPLIT = [
  { region: 'Côte d\'Ivoire (Abidjan & intérieur)', share: 38, color: 'bg-emerald-500' },
  { region: 'Diaspora Europe (France, Belgique)', share: 31, color: 'bg-[#4f4be6]' },
  { region: 'Afrique de l\'Ouest & Centrale (SN, CM, BJ, TG)', share: 21, color: 'bg-[#ff8679]' },
  { region: 'Amérique du Nord & Autres', share: 10, color: 'bg-amber-400' },
];

function formatXof(val: number): string {
  return `${Math.round(val).toLocaleString('fr-FR')} FCFA`;
}

function formatEur(valXof: number): string {
  return `${convertXofToEur(valXof).toLocaleString('fr-FR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })} €`;
}

export const AdminFutureRevenueManager: React.FC = () => {
  const [scenarioKey, setScenarioKey] = useState<ScenarioKey>('2m');
  const scenario = SCENARIOS.find((s) => s.key === scenarioKey) || SCENARIOS[2];
  const m = scenario.multiplier;

  const monthlyData = useMemo(() => {
    return BASE_12_MONTHS.map((row) => {
      const subs = Math.round(row.subs * m);
      const artbooks = Math.round(row.artbooks * m);
      const merch = Math.round(row.merch * m);
      const subscribers = Math.round(row.subscribers * m);
      return {
        ...row,
        subs,
        artbooks,
        merch,
        subscribers,
        total: subs + artbooks + merch,
      };
    });
  }, [m]);

  const peakMonth = monthlyData[monthlyData.length - 1];
  const annualProjectedXof = monthlyData.reduce((acc, r) => acc + r.total, 0);
  const fullYearAtTargetXof = peakMonth.total * 12;
  const maxBar = Math.max(1, ...monthlyData.map((d) => d.total));

  const catalogBreakdown = useMemo(
    () =>
      BASE_CATALOG_BREAKDOWN.map((item) => {
        const units = Math.max(1, Math.round(item.baseUnits * m));
        const revenueXof = units * item.unitPriceXof;
        return { ...item, units, revenueXof };
      }),
    [m]
  );

  const totalCatalogRevenue = catalogBreakdown.reduce((acc, i) => acc + i.revenueXof, 0);
  const subsTotalXof = peakMonth.subs;
  const artbooksTotalXof = peakMonth.artbooks;
  const merchTotalXof = peakMonth.merch;

  const artbookUnitsMonth = Math.round(180 * m);
  const merchOrdersMonth = Math.round(40 * m);
  const audienceNeeded = Math.round(18000 * m); // ~2.2% conversion to paid subscriber

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto w-full space-y-6 font-sans">
      {/* Header Banner */}
      <div className="p-6 rounded-3xl bg-gradient-to-br from-[#131426] via-[#1a1836] to-[#111924] flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-black uppercase tracking-wider">
              <Rocket className="w-3.5 h-3.5" />
              <span>Simulation / Projection</span>
            </span>
            <span className="text-[11px] font-semibold text-slate-400">
              Modèle OZI · Wil Soleil K (données prévisionnelles)
            </span>
          </div>

          <h2 className="text-2xl sm:text-3xl font-black text-white font-almodobar">
            Revenus du futur : {formatXof(peakMonth.total)} / mois
          </h2>

          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
            Projection réaliste sur 12 mois basée uniquement sur vos 3 sources Paystack :{' '}
            <strong className="text-[#b7b5ff]">Abonnements mensuels</strong> (40%),{' '}
            <strong className="text-[#ffa296]">EPUB &amp; Artbook</strong> (30%) et{' '}
            <strong className="text-emerald-300">Merch</strong> (30%).
          </p>
        </div>

        {/* Scenario Switcher */}
        <div className="flex flex-wrap items-center gap-1.5 bg-black/35 p-1.5 rounded-2xl shrink-0">
          {SCENARIOS.map((sc) => {
            const active = sc.key === scenarioKey;
            return (
              <button
                key={sc.key}
                type="button"
                onClick={() => setScenarioKey(sc.key)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  active
                    ? 'bg-[#4f4be6] text-white shadow-lg'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
              >
                {sc.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Primary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-[#11121c] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
              Objectif mensuel atteint
            </span>
            <Target className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl sm:text-[26px] font-black text-white tabular-nums font-almodobar">
            {formatXof(peakMonth.total)}
          </div>
          <div className="text-xs text-slate-400 tabular-nums">
            ≈ {formatEur(peakMonth.total)} / mois · soit {formatXof(fullYearAtTargetXof)} / an
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-[#11121c] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#b7b5ff]">
              Abonnements (40%)
            </span>
            <Sparkles className="w-4 h-4 text-[#8c89ff]" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-white tabular-nums font-almodobar">
            {formatXof(subsTotalXof)}
          </div>
          <div className="text-xs text-slate-400 tabular-nums">
            {peakMonth.subscribers} abonnés actifs × 2 000 FCFA
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-[#11121c] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#ffa296]">
              EPUB &amp; Artbook (30%)
            </span>
            <BookOpen className="w-4 h-4 text-[#ff8679]" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-white tabular-nums font-almodobar">
            {formatXof(artbooksTotalXof)}
          </div>
          <div className="text-xs text-slate-400 tabular-nums">
            {artbookUnitsMonth} ventes / mois (~{Math.max(1, Math.round(artbookUnitsMonth / 30))} / jour)
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-[#11121c] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
              Merch (30%)
            </span>
            <ShoppingBag className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-white tabular-nums font-almodobar">
            {formatXof(merchTotalXof)}
          </div>
          <div className="text-xs text-slate-400 tabular-nums">
            {merchOrdersMonth} commandes / mois (panier 15 000 F)
          </div>
        </div>
      </div>

      {/* 12-Month Growth Trajectory + Annual Cumulative */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.8fr_1fr] gap-5">
        <div className="p-6 rounded-2xl bg-[#11121c] space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-white font-almodobar flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-400" />
                <span>Montée en puissance sur 12 mois ({scenario.description})</span>
              </h3>
              <p className="text-xs text-slate-400">
                Progression crédible de {formatXof(monthlyData[0].total)} à {formatXof(peakMonth.total)} / mois
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1.5 text-slate-300">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#4f4be6]" /> Abonnements
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-300">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#ff8679]" /> EPUB / Artbook
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-300">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Merch
              </span>
            </div>
          </div>

          <div className="grid grid-cols-12 gap-1.5 sm:gap-2 items-end h-56 pt-4">
            {monthlyData.map((row) => {
              const merchPct = Math.round((row.merch / maxBar) * 100);
              const artPct = Math.round((row.artbooks / maxBar) * 100);
              const subPct = Math.round((row.subs / maxBar) * 100);
              return (
                <div
                  key={row.month}
                  className="flex flex-col items-center justify-end h-full gap-1.5 group"
                  title={`${row.label} : ${formatXof(row.total)} (${row.subscribers} abonnés)`}
                >
                  <div className="text-[8px] sm:text-[9px] font-bold text-slate-400 group-hover:text-white tabular-nums">
                    {row.total >= 1000000
                      ? `${(row.total / 1000000).toFixed(1)}M`
                      : `${Math.round(row.total / 1000)}k`}
                  </div>
                  <div className="w-full h-36 bg-slate-900 rounded-md overflow-hidden flex flex-col justify-end">
                    <div className="w-full bg-emerald-500" style={{ height: `${merchPct}%` }} />
                    <div className="w-full bg-[#ff8679]" style={{ height: `${artPct}%` }} />
                    <div className="w-full bg-[#4f4be6]" style={{ height: `${subPct}%` }} />
                  </div>
                  <span className="text-[9px] sm:text-[10px] font-bold text-slate-400">
                    {row.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Summary & Regional Split */}
        <div className="p-6 rounded-2xl bg-[#11121c] space-y-5 flex flex-col justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
              <Award className="w-4 h-4" />
              <span>Cumul Année 1 (projection)</span>
            </div>
            <div className="text-3xl font-black text-white font-almodobar tabular-nums">
              {formatXof(annualProjectedXof)}
            </div>
            <div className="text-xs text-slate-400 tabular-nums">
              En rythme de croisière : <strong className="text-emerald-300">{formatXof(fullYearAtTargetXof)} / an</strong> (≈ {formatEur(fullYearAtTargetXof)})
            </div>
          </div>

          <div className="space-y-3 pt-2">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Origine estimée des paiements Paystack
            </div>
            {REGIONAL_SPLIT.map((r) => (
              <div key={r.region} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-300">{r.region}</span>
                  <span className="font-bold text-white tabular-nums">{r.share}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden">
                  <div className={`h-full rounded-full ${r.color}`} style={{ width: `${r.share}%` }} />
                </div>
              </div>
            ))}
          </div>

          <div className="p-3 rounded-xl bg-slate-900/90 text-[11px] text-slate-300 flex items-center gap-2">
            <Users className="w-4 h-4 text-[#8c89ff] shrink-0" />
            <span>
              Audience cible estimée : <strong className="text-white">{audienceNeeded.toLocaleString('fr-FR')}</strong> abonnés réseaux sociaux (~2,2% convertis en Premium +).
            </span>
          </div>
        </div>
      </div>

      {/* Product-level Formula Breakdown + Roadmap */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-5">
        <div className="p-6 rounded-2xl bg-[#11121c] space-y-4">
          <div>
            <h3 className="text-base font-bold text-white font-almodobar">
              Détail crédible du mix produit mensuel
            </h3>
            <p className="text-xs text-slate-400">
              Volumes mensuels réalistes pour atteindre {formatXof(totalCatalogRevenue)} / mois.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-900/70 text-slate-400 uppercase text-[10px] font-bold">
                <tr>
                  <th className="p-3">Source</th>
                  <th className="p-3">Produit / Offre</th>
                  <th className="p-3 text-right">Prix unit.</th>
                  <th className="p-3 text-right">Volume / mois</th>
                  <th className="p-3 text-right">Revenu / mois</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {catalogBreakdown.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-900/40">
                    <td className="p-3 whitespace-nowrap">
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${item.badgeBg}`}>
                        {item.source.split(' ')[0]}
                      </span>
                    </td>
                    <td className="p-3 font-semibold text-white">{item.item}</td>
                    <td className="p-3 text-right tabular-nums text-slate-400">
                      {formatXof(item.unitPriceXof)}
                    </td>
                    <td className="p-3 text-right font-bold text-white tabular-nums">
                      {item.units.toLocaleString('fr-FR')}
                    </td>
                    <td className={`p-3 text-right font-black tabular-nums ${item.color}`}>
                      {formatXof(item.revenueXof)}
                    </td>
                  </tr>
                ))}
                <tr className="bg-slate-900/70 font-black text-white">
                  <td colSpan={4} className="p-3 text-right uppercase text-[11px] tracking-wider">
                    Total mensuel projeté
                  </td>
                  <td className="p-3 text-right text-emerald-400 text-sm tabular-nums">
                    {formatXof(totalCatalogRevenue)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Milestones */}
        <div className="p-6 rounded-2xl bg-[#11121c] space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-white font-almodobar">
              Objectifs quotidiens
            </h3>
            <Calendar className="w-4 h-4 text-slate-400" />
          </div>

          <div className="space-y-3">
            {[
              {
                title: `${peakMonth.subscribers} abonnés Premium + actifs`,
                detail: `Soit ~${Math.max(1, Math.round(peakMonth.subscribers / 30))} renouvellements / jour à 2 000 FCFA`,
                done: false,
              },
              {
                title: `${artbookUnitsMonth} EPUB & Artbooks vendus / mois`,
                detail: `Soit ~${Math.max(1, Math.round(artbookUnitsMonth / 30))} ventes par jour (nouveauté tous les 2 mois)`,
                done: false,
              },
              {
                title: `${merchOrdersMonth} commandes Merch / mois`,
                detail: `Soit ~${(merchOrdersMonth / 30).toFixed(1)} commande / jour (drop limité mensuel)`,
                done: false,
              },
              {
                title: 'Encaissements Paystack Mobile Money & CB',
                detail: 'Wave, Orange Money, MTN MoMo, Visa / Mastercard Diaspora',
                done: true,
              },
            ].map((step) => (
              <div key={step.title} className="p-3.5 rounded-xl bg-slate-900/70 flex items-start gap-3">
                <CheckCircle2
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    step.done ? 'text-emerald-400' : 'text-[#8c89ff]'
                  }`}
                />
                <div>
                  <div className="text-xs font-bold text-white">{step.title}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{step.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Realistic Sample Projected Transactions */}
      <div className="p-6 rounded-2xl bg-[#11121c] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-white font-almodobar">
              Exemple de flux Paystack en régime de croisière
            </h3>
            <p className="text-xs text-slate-400">
              Échantillon illustratif — aucune donnée réelle comptabilisée ici.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 text-[10px] font-bold uppercase">
            <ArrowUpRight className="w-3 h-3" />
            Données simulées
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-900/70 text-slate-400 uppercase text-[10px] font-bold">
              <tr>
                <th className="p-3">Date</th>
                <th className="p-3">Source</th>
                <th className="p-3">Article</th>
                <th className="p-3">Client</th>
                <th className="p-3">Localisation</th>
                <th className="p-3 text-right">Montant (FCFA)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {PROJECTED_PAYMENTS.map((p) => (
                <tr key={p.ref} className="hover:bg-slate-900/40">
                  <td className="p-3 text-slate-400 whitespace-nowrap">{p.date}</td>
                  <td className="p-3 whitespace-nowrap">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        p.source === 'Merch'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : p.source === 'Abonnement'
                          ? 'bg-[#4f4be6]/20 text-[#b7b5ff]'
                          : 'bg-[#ff8679]/15 text-[#ffa296]'
                      }`}
                    >
                      {p.source}
                    </span>
                  </td>
                  <td className="p-3 font-semibold text-white">{p.label}</td>
                  <td className="p-3 text-slate-300">{p.customer}</td>
                  <td className="p-3 text-slate-400">{p.city}</td>
                  <td className="p-3 text-right font-black text-white tabular-nums whitespace-nowrap">
                    {formatXof(p.amountXof)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

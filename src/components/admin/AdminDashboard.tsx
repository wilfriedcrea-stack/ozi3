import React, { useState, useMemo, useEffect } from 'react';
import { 
  Eye, 
  Users, 
  Download, 
  DollarSign, 
  BookOpen, 
  Flame, 
  Star, 
  TrendingUp, 
  ArrowUpRight, 
  Plus, 
  ShieldCheck, 
  Sparkles, 
  Smartphone,
  Search,
  Filter,
  CheckCircle2,
  ExternalLink,
  Edit3,
  Palette,
  RefreshCw,
  CreditCard,
  FileEdit,
  Trash2,
  Clock,
  Image as ImageIcon,
  Archive,
  ArchiveRestore
} from 'lucide-react';
import { Series } from '../../types';
import { useData } from '../../context/DataContext';
import { normalizeImageUrl } from '../../utils/imageUtils';
import { fetchAdminSubscriptionStats, AdminStatsData } from '../../services/paystackClientService';
import {
  WorkDraft,
  loadWorkDraft,
  clearWorkDraft,
  subscribeToDraftChanges,
  formatDraftTime
} from '../../utils/draftStorage';

interface AdminDashboardProps {
  onNavigate: (tab: string) => void;
  onNewSeriesClick: () => void;
  onEditSeries?: (series: Series) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onNavigate, onNewSeriesClick, onEditSeries }) => {
  const { 
    series, 
    artists, 
    artbooks,
    heroSlides, 
    appVersion, 
    analytics, 
    submissions, 
    adminAccounts,
    firebaseConfig, 
    openOeuvrePage, 
    openReader,
    updateSeries,
    syncAllArtistsToFirestoreNow,
    syncAllArtbooksToFirestoreNow
  } = useData();

  const [isSyncingArtistsCloud, setIsSyncingArtistsCloud] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [archivingSeriesId, setArchivingSeriesId] = useState<string | null>(null);
  const [archiveNotice, setArchiveNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [paystackStats, setPaystackStats] = useState<AdminStatsData | null>(null);
  const [pendingWorkDraft, setPendingWorkDraft] = useState<WorkDraft | null>(() => loadWorkDraft(null));
  const [brokenCoverUrls, setBrokenCoverUrls] = useState<Record<string, boolean>>({});

  const handleToggleArchive = async (s: Series) => {
    const isCurrentlyArchived = s.published === false;
    const nextPublished = isCurrentlyArchived;
    setArchivingSeriesId(s.id);
    try {
      const ok = await updateSeries(s.id, {
        published: nextPublished,
        publishedAt: nextPublished ? (s.publishedAt || new Date().toISOString()) : null
      });
      if (!ok) {
        setArchiveNotice({
          type: 'error',
          message: nextPublished
            ? 'Session Studio expirée : veuillez vous reconnecter pour désarchiver cette œuvre.'
            : 'Session Studio expirée : veuillez vous reconnecter pour archiver cette œuvre.'
        });
        setTimeout(() => setArchiveNotice(null), 5000);
      } else {
        setArchiveNotice({
          type: 'success',
          message: nextPublished
            ? `« ${s.title} » est désarchivée et de nouveau visible par tous.`
            : `« ${s.title} » est archivée et désormais invisible sur le site.`
        });
        setTimeout(() => setArchiveNotice(null), 4000);
      }
    } finally {
      setArchivingSeriesId(null);
    }
  };

  const markCoverBroken = (url: string) => {
    if (!url) return;
    setBrokenCoverUrls(prev => (prev[url] ? prev : { ...prev, [url]: true }));
  };

  useEffect(() => {
    const syncDraft = () => setPendingWorkDraft(loadWorkDraft(null));
    syncDraft();
    return subscribeToDraftChanges(syncDraft);
  }, []);

  useEffect(() => {
    let isMounted = true;
    const loadStats = () => {
      fetchAdminSubscriptionStats().then(data => {
        if (isMounted && data) {
          setPaystackStats(data);
        }
      });
    };
    loadStats();
    const interval = setInterval(loadStats, 20000);
    window.addEventListener('focus', loadStats);
    return () => {
      isMounted = false;
      clearInterval(interval);
      window.removeEventListener('focus', loadStats);
    };
  }, []);

  const handleQuickSyncArtists = async () => {
    setIsSyncingArtistsCloud(true);
    setSyncNotice(null);
    try {
      const [resArtists, resArtbooks] = await Promise.all([
        syncAllArtistsToFirestoreNow(),
        syncAllArtbooksToFirestoreNow()
      ]);
      if (resArtists.success && resArtbooks.success) {
        setSyncNotice(`Synchronisation réussie ! ${artists.length} artistes et ${artbooks.length} artbooks mis à jour sur tous les appareils.`);
      } else {
        setSyncNotice(resArtists.message || resArtbooks.message || 'Synchronisation effectuée.');
      }
    } catch (err: any) {
      setSyncNotice('Erreur lors de la synchronisation des artistes.');
    } finally {
      setIsSyncingArtistsCloud(false);
      setTimeout(() => setSyncNotice(null), 4500);
    }
  };

  const [searchCatalog, setSearchCatalog] = useState('');
  const [filterGenre, setFilterGenre] = useState('Tous');
  const [showAllLeaderboard, setShowAllLeaderboard] = useState(false);

  const totalReads = Math.max(
    series.reduce((acc, s) => acc + (s.totalReads || 0), 0),
    analytics.totalReads || 0
  );
  const totalLikes = series.reduce((acc, s) => acc + (s.totalLikes || 0), 0);
  const realApkDownloads = Math.max(
    appVersion.downloadsCount || 0,
    analytics.apkDownloads || 0
  );
  
  const sortedSeries = useMemo(() => {
    return [...series].sort((a, b) => b.totalReads - a.totalReads);
  }, [series]);

  const topSeries = useMemo(() => {
    return showAllLeaderboard ? sortedSeries : sortedSeries.slice(0, 4);
  }, [sortedSeries, showAllLeaderboard]);

  const filteredCatalog = useMemo(() => {
    const q = searchCatalog.trim().toLowerCase();
    return series.filter(s => {
      const matchesGenre = filterGenre === 'Tous' || s.genre === filterGenre || (s.secondaryGenres && s.secondaryGenres.includes(filterGenre as any));
      const matchesSearch = !q ||
        (s.title || '').toLowerCase().includes(q) ||
        (s.author || '').toLowerCase().includes(q) ||
        (s.artist || '').toLowerCase().includes(q) ||
        (s.genre || '').toLowerCase().includes(q) ||
        (s.tags || []).some(t => t.toLowerCase().includes(q));
      return matchesGenre && matchesSearch;
    });
  }, [series, searchCatalog, filterGenre]);

  return (
    <div className="p-6 sm:p-8 flex flex-col gap-8 max-w-7xl mx-auto w-full">
      
      {/* Top Welcome Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-zinc-900 via-zinc-900 to-zinc-950 border border-zinc-800 p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative overflow-hidden shadow-xl">
        <div className="relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-bold uppercase tracking-wider mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Studio Créateur Panafricain</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            Bienvenue sur le Grand Panneau OZI
          </h2>
          <p className="text-xs sm:text-sm text-zinc-300 mt-1 max-w-xl">
            Toutes vos modifications sont immédiatement propagées en temps réel dans l'application mobile des lecteurs via Firestore.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 relative z-10">
          <button
            onClick={onNewSeriesClick}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-zinc-950 font-bold text-xs shadow-lg shadow-amber-500/20 transition-all hover:scale-105"
          >
            <Plus className="w-4 h-4" />
            <span>Créer une Série</span>
          </button>

          <button
            onClick={() => onNavigate('hero-slides')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-[#ff7b6b] hover:text-white text-zinc-200 border border-zinc-700 hover:border-[#ff7b6b] text-xs font-semibold transition-all shadow-md"
            title="Gérer les bannières majeures de l'accueil"
          >
            <Sparkles className="w-4 h-4 text-[#ff8679]" />
            <span>Bannières Accueil ({heroSlides?.length || 0})</span>
          </button>

          <button
            onClick={() => onNavigate('artists')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-purple-950/60 hover:bg-purple-600 text-purple-200 hover:text-white border border-purple-800 text-xs font-semibold transition-all shadow-md"
            title="Gérer les artistes et artbooks"
          >
            <Palette className="w-4 h-4 text-purple-400" />
            <span>Artistes & Artbooks ({artists?.length || 0})</span>
          </button>

          {/* BOUTON METTRE À JOUR ARTISTES SUR TOUS LES APPAREILS */}
          <button
            type="button"
            disabled={isSyncingArtistsCloud}
            onClick={handleQuickSyncArtists}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-400/40 text-xs font-bold transition-all shadow-lg shadow-emerald-950/40 cursor-pointer disabled:opacity-50"
            title="Mettre à jour immédiatement tous les artistes sur tous les appareils (PC, Tablettes, Mobiles)"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncingArtistsCloud ? 'animate-spin' : ''}`} />
            <span>{isSyncingArtistsCloud ? 'Mise à jour...' : '⚡ Mettre à jour Artistes'}</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('paystack')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-950/80 via-amber-900/60 to-amber-950/80 hover:from-amber-500 hover:to-orange-500 text-amber-200 hover:text-zinc-950 border border-amber-600/50 hover:border-amber-400 text-xs font-bold transition-all shadow-lg shadow-amber-950/40 cursor-pointer group"
            title="Configurer vos clés Paystack et consulter vos paiements"
          >
            <CreditCard className="w-4 h-4 text-amber-400 group-hover:text-zinc-950 transition-colors" />
            <span>Paystack ({(paystackStats?.totalRevenueXof || 0).toLocaleString('fr-FR')} FCFA)</span>
          </button>

          <button
            onClick={() => onNavigate('admins')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-yellow-500/10 hover:bg-yellow-500/20 text-yellow-300 border border-yellow-500/40 text-xs font-bold transition-colors cursor-pointer"
            title="Ajouter, modifier ou révoquer les administrateurs"
          >
            <ShieldCheck className="w-4 h-4 text-yellow-400" />
            <span>Administrateurs ({adminAccounts.filter(a => a.status === 'active').length})</span>
          </button>

          <button
            onClick={() => onNavigate('firebase')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 text-xs font-semibold transition-colors"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>État Sync Firestore</span>
          </button>
        </div>

        <div className="absolute top-0 right-0 w-80 h-full bg-amber-500/5 blur-3xl pointer-events-none" />
      </div>

      {/* Pending Work Draft Recovery Banner */}
      {pendingWorkDraft && (
        <div className="rounded-3xl bg-gradient-to-r from-amber-500/15 via-zinc-900 to-zinc-900 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xl">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="p-3 rounded-2xl bg-amber-500/20 text-amber-400 shrink-0">
              <FileEdit className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-0.5">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500 text-zinc-950">
                  Brouillon en cours
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-[#ff8679] text-white">
                  {pendingWorkDraft.format === 'roman' ? 'Roman' : pendingWorkDraft.format === 'manga' ? 'Manga' : 'Webtoon'}
                </span>
                <span className="text-[11px] text-zinc-400 flex items-center gap-1">
                  <Clock className="w-3 h-3 text-amber-400" />
                  <span>Enregistré à {formatDraftTime(pendingWorkDraft.updatedAt)}</span>
                </span>
              </div>
              <p className="text-sm font-bold text-white truncate">
                {pendingWorkDraft.title?.trim() || 'Nouvelle œuvre sans titre'}
              </p>
              <p className="text-xs text-zinc-400 truncate">
                Une œuvre commencée n'a pas encore été publiée. Reprenez exactement là où vous vous êtes arrêté.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
            <button
              type="button"
              onClick={() => clearWorkDraft(null)}
              className="px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-rose-900/40 text-zinc-300 hover:text-rose-300 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Supprimer</span>
            </button>
            <button
              type="button"
              onClick={onNewSeriesClick}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-zinc-950 font-black text-xs shadow-lg shadow-amber-500/20 flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Reprendre le brouillon</span>
            </button>
          </div>
        </div>
      )}

      {/* Sync Status Banner */}
      {syncNotice && (
        <div className="p-4 rounded-2xl bg-emerald-950/80 border border-emerald-500/60 text-emerald-300 text-xs sm:text-sm font-bold flex items-center gap-3 shadow-xl animate-in fade-in">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span>{syncNotice}</span>
        </div>
      )}

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* Total Reads */}
        <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800 flex flex-col justify-between shadow-md">
          <div className="flex items-center justify-between text-zinc-400 mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider">Lectures Totales</span>
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400">
              <Eye className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              {totalReads.toLocaleString('fr-FR')}
            </div>
            <div className="flex items-center gap-1 text-[11px] text-emerald-400 font-semibold mt-1">
              <TrendingUp className="w-3 h-3" />
              <span>{series.reduce((acc, s) => acc + (s.chapters?.length || s.chaptersCount || 0), 0)} chapitres publiés</span>
            </div>
          </div>
        </div>

        {/* APK Downloads */}
        <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800 flex flex-col justify-between shadow-md">
          <div className="flex items-center justify-between text-zinc-400 mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider">Téléchargements APK</span>
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400">
              <Download className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              {realApkDownloads.toLocaleString('fr-FR')}
            </div>
            <div className="flex items-center gap-1 text-[11px] text-emerald-400 font-semibold mt-1">
              <span>Version active : {appVersion.version}</span>
            </div>
          </div>
        </div>

        {/* 3. Catalogue Actif */}
        <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800 flex flex-col justify-between shadow-md">
          <div className="flex items-center justify-between text-zinc-400 mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider">Catalogue Actif</span>
            <div className="p-2 rounded-xl bg-purple-500/10 text-purple-400">
              <BookOpen className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              {series.length} séries
            </div>
            <div className="flex items-center gap-1 text-[11px] text-zinc-400 font-medium mt-1">
              <span>{totalLikes.toLocaleString()} mentions J'aime</span>
            </div>
          </div>
        </div>

        {/* 5. Ventes Paystack & Abonnés Actifs (Accès Direct Espace Financier) */}
        <div 
          role="button"
          tabIndex={0}
          onClick={() => onNavigate('paystack')}
          className="p-5 rounded-2xl bg-gradient-to-br from-[#1a1409] via-zinc-900 to-zinc-900 border-2 border-amber-500/40 hover:border-amber-400 transition-all flex flex-col justify-between shadow-lg shadow-amber-500/5 hover:shadow-amber-500/15 cursor-pointer group relative overflow-hidden"
          title="Cliquez pour accéder directement à l'espace financier et gérer les ventes Paystack (Artbooks)"
        >
          <div className="absolute top-0 right-0 w-24 h-24 bg-amber-500/10 rounded-full blur-xl pointer-events-none group-hover:bg-amber-500/20 transition-colors" />

          <div className="flex items-center justify-between text-zinc-400 mb-3 relative z-10">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-400 font-heading">
              Ventes Paystack
            </span>
            <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 group-hover:scale-110 transition-transform shadow-inner">
              <CreditCard className="w-4 h-4" />
            </div>
          </div>
          <div className="relative z-10">
            <div className="text-2xl sm:text-3xl font-black text-amber-400 tracking-tight font-heading">
              {((paystackStats?.totalRevenueXof || 0)).toLocaleString('fr-FR')} FCFA
            </div>
            <div className="flex items-center justify-between text-[11px] text-zinc-400 font-medium mt-2 pt-2 border-t border-amber-500/20">
              <span className="text-emerald-400 font-bold flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                <span>{paystackStats?.artbooksSalesCount || 0} artbook(s) vendu(s)</span>
              </span>
              <span className="text-amber-400 font-bold flex items-center gap-0.5 group-hover:translate-x-0.5 transition-transform">
                <span>Espace financier</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </div>
        </div>

      </div>

      {/* 2-Column Grid: Leaderboard & Recent Submissions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left: Top Series Leaderboard (7 cols) */}
        <div className="lg:col-span-7 rounded-3xl bg-zinc-900 border border-zinc-800 p-6 flex flex-col justify-between shadow-lg">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2">
              <Flame className="w-5 h-5 text-orange-400" />
              <h3 className="text-base font-bold text-white">Classement des Séries les Plus Lues</h3>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowAllLeaderboard(!showAllLeaderboard)}
                className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-colors"
              >
                {showAllLeaderboard ? 'Top 4' : `Voir tout (${series.length})`}
              </button>
              <button 
                onClick={() => onNavigate('series')}
                className="text-xs font-semibold text-amber-400 hover:text-amber-300 flex items-center gap-1"
              >
                <span>Studio</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {topSeries.map((s, index) => (
              <div 
                key={s.id}
                className="flex items-center justify-between p-3 rounded-2xl bg-zinc-950/70 border border-zinc-800/80 hover:bg-zinc-800/50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <span className={`w-6 text-center font-black text-sm ${index === 0 ? 'text-amber-400' : index === 1 ? 'text-zinc-300' : 'text-zinc-500'}`}>
                    #{index + 1}
                  </span>
                  {(() => {
                    const coverSrc = normalizeImageUrl(s.coverUrl);
                    return !coverSrc || brokenCoverUrls[coverSrc] ? (
                      <div className="w-10 h-10 rounded-xl border border-zinc-700 bg-zinc-900 shrink-0 flex items-center justify-center text-zinc-500">
                        <ImageIcon className="w-4 h-4" />
                      </div>
                    ) : (
                      <img
                        src={coverSrc}
                        alt={s.title}
                        className="w-10 h-10 rounded-xl object-cover border border-zinc-700 shrink-0 bg-zinc-900"
                        referrerPolicy="no-referrer"
                        onError={() => markCoverBroken(coverSrc)}
                      />
                    );
                  })()}
                  <div className="flex flex-col">
                    <span className="text-xs font-bold text-white line-clamp-1">{s.title}</span>
                    <span className="text-[11px] text-zinc-400">{s.author} • {s.genre}</span>
                  </div>
                </div>

                <div className="flex items-center gap-3 text-right">
                  <div className="flex flex-col hidden sm:flex">
                    <span className="text-xs font-bold text-white">{s.totalReads.toLocaleString()}</span>
                    <span className="text-[10px] text-zinc-500">lectures</span>
                  </div>
                  <div className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-400 text-xs font-bold">
                    <Star className="w-3 h-3 fill-amber-400" />
                    <span>{typeof s.rating === 'number' && s.rating > 0 ? s.rating.toFixed(1) : '—'}</span>
                  </div>
                  <button
                    onClick={() => openOeuvrePage(s.id)}
                    className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-purple-400 transition-colors"
                    title="Voir sur le site public"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Quick Creator Submissions & Actions (5 cols) */}
        <div className="lg:col-span-5 rounded-3xl bg-zinc-900 border border-zinc-800 p-6 flex flex-col justify-between shadow-lg">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-amber-400" />
              <h3 className="text-base font-bold text-white">Derniers Projets Artistes</h3>
            </div>
            <button 
              onClick={() => onNavigate('submissions')}
              className="text-xs font-semibold text-amber-400 hover:text-amber-300 flex items-center gap-1"
            >
              <span>Voir tout</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-3 mb-6">
            {submissions.length === 0 ? (
              <div className="p-4 rounded-2xl bg-zinc-950/70 border border-zinc-800/80 text-center text-xs text-zinc-500">
                Aucun projet artiste soumis pour le moment.
              </div>
            ) : (
              submissions.slice(0, 3).map((sub) => (
                <div key={sub.id} className="p-3 rounded-2xl bg-zinc-950/70 border border-zinc-800/80 flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">{sub.seriesTitle}</span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${sub.status === 'pending' ? 'bg-amber-500/20 text-amber-400' : 'bg-emerald-500/20 text-emerald-400'}`}>
                      {sub.status === 'pending' ? 'En attente' : 'Examiné'}
                    </span>
                  </div>
                  <span className="text-[11px] text-zinc-400">Par {sub.creatorName} ({sub.country})</span>
                  <p className="text-[11px] text-zinc-500 line-clamp-1 italic mt-0.5">« {sub.pitch} »</p>
                </div>
              ))
            )}
          </div>

          {/* Quick Shortcuts */}
          <div className="pt-4 border-t border-zinc-800/80 grid grid-cols-2 gap-2">
            <button
              onClick={() => onNavigate('monetization')}
              className="p-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-left text-xs font-bold text-zinc-200 transition-colors flex items-center gap-2"
            >
              <DollarSign className="w-4 h-4 text-amber-400" />
              <span>Monétisation & Payouts</span>
            </button>
            <button
              onClick={() => onNavigate('moderation')}
              className="p-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-left text-xs font-bold text-zinc-200 transition-colors flex items-center gap-2"
            >
              <ShieldCheck className="w-4 h-4 text-rose-400" />
              <span>Modération & Signalements</span>
            </button>
            <button
              onClick={() => onNavigate('version')}
              className="p-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-left text-xs font-bold text-zinc-200 transition-colors flex items-center gap-2"
            >
              <Smartphone className="w-4 h-4 text-emerald-400" />
              <span>Gérer l'APK {appVersion.version}</span>
            </button>
            <button
              onClick={() => onNavigate('series')}
              className="p-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-left text-xs font-bold text-zinc-200 transition-colors flex items-center gap-2"
            >
              <BookOpen className="w-4 h-4 text-sky-400" />
              <span>Catalogue & Chapitres</span>
            </button>
          </div>
        </div>

      </div>

      {/* Full Catalog Overview Section on Admin Dashboard */}
      <div className="rounded-3xl bg-zinc-900 border border-zinc-800 p-6 flex flex-col gap-6 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-amber-400" />
              <h3 className="text-lg font-bold text-white tracking-tight">
                Catalogue Global & Statut des Œuvres
              </h3>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">
                {filteredCatalog.length} / {series.length} œuvres
              </span>
            </div>
            <p className="text-xs text-zinc-400 mt-1">
              Inventaire exhaustif des œuvres publiées sur le site et l'application mobile.
            </p>
          </div>

          <button
            onClick={() => onNavigate('series')}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs transition-colors self-start sm:self-auto"
          >
            <span>Ouvrir l'Éditeur Studio</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Search & Genre filter inside Dashboard */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-8 relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
            <input
              type="text"
              value={searchCatalog}
              onChange={(e) => setSearchCatalog(e.target.value)}
              placeholder="Rechercher une œuvre par titre, auteur, genre..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="sm:col-span-4">
            <select
              value={filterGenre}
              onChange={(e) => setFilterGenre(e.target.value)}
              className="w-full py-2.5 px-3 rounded-xl bg-zinc-950 border border-zinc-800 text-xs font-semibold text-zinc-200 focus:outline-none focus:border-amber-500"
            >
              <option value="Tous">Tous les genres ({series.length})</option>
              <option value="Sci-Fi & Cyberpunk">Sci-Fi & Cyberpunk</option>
              <option value="Action & Shonen">Action & Shonen</option>
              <option value="Romance & Drame">Romance & Drame</option>
              <option value="Mythologie & Histoire">Mythologie & Histoire</option>
              <option value="Thriller & Mystère">Thriller & Mystère</option>
              <option value="Arts Martiaux">Arts Martiaux</option>
              <option value="Comédie">Comédie</option>
              <option value="Jeunesse & Aventure">Jeunesse & Aventure</option>
              <option value="Horreur">Horreur</option>
              <option value="Seinen">Seinen</option>
              <option value="Tranche de vie">Tranche de vie</option>
            </select>
          </div>
        </div>

        {archiveNotice && (
          <div
            className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 ${
              archiveNotice.type === 'success'
                ? 'bg-emerald-950/70 text-emerald-200'
                : 'bg-rose-950/70 text-rose-200'
            }`}
          >
            {archiveNotice.type === 'success' ? (
              <ArchiveRestore className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <Archive className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{archiveNotice.message}</span>
          </div>
        )}

        {/* Works List / Table */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredCatalog.map((s) => (
            <div 
              key={s.id}
              className="p-3.5 rounded-2xl bg-zinc-950 border border-zinc-800/80 hover:border-zinc-700 transition-all flex flex-col justify-between gap-3 group"
            >
              <div className="flex items-start gap-3">
                {(() => {
                  const coverSrc = normalizeImageUrl(s.coverUrl);
                  return !coverSrc || brokenCoverUrls[coverSrc] ? (
                    <div className="w-14 h-18 rounded-xl border border-zinc-800 bg-zinc-900 shrink-0 shadow-sm flex items-center justify-center text-zinc-500">
                      <ImageIcon className="w-5 h-5" />
                    </div>
                  ) : (
                    <img 
                      src={coverSrc} 
                      alt={s.title} 
                      className="w-14 h-18 rounded-xl object-cover border border-zinc-800 shrink-0 shadow-sm bg-zinc-900"
                      referrerPolicy="no-referrer"
                      onError={() => markCoverBroken(coverSrc)}
                    />
                  );
                })()}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 mb-1">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20 truncate">
                      {s.genre}
                    </span>
                    {s.published === false ? (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30 inline-flex items-center gap-1">
                        <Archive className="w-2.5 h-2.5" />
                        <span>Archivée</span>
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                        En ligne
                      </span>
                    )}
                  </div>
                  <h4 className="text-xs font-bold text-white truncate group-hover:text-amber-400 transition-colors">
                    {s.title}
                  </h4>
                  <p className="text-[11px] text-zinc-400 truncate">
                    {s.author} • {s.country}
                  </p>
                  <div className="flex items-center gap-3 text-[10px] text-zinc-500 mt-1">
                    <span>{s.chaptersCount || (s.chapters?.length || 1)} ch.</span>
                    <span>•</span>
                    <span>{s.totalReads.toLocaleString()} lectures</span>
                  </div>
                </div>
              </div>

              {/* Quick actions for each oeuvre */}
              <div className="pt-2 border-t border-zinc-800/60 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={archivingSeriesId === s.id}
                  onClick={() => handleToggleArchive(s)}
                  className={`py-1.5 px-2.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                    s.published === false
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      : 'bg-zinc-900 hover:bg-rose-950/70 text-rose-300'
                  }`}
                  title={
                    s.published === false
                      ? 'Désarchiver : rendre cette œuvre de nouveau visible par tous'
                      : 'Archiver : rendre cette œuvre invisible sur le site sans la supprimer'
                  }
                >
                  {s.published === false ? (
                    <>
                      <ArchiveRestore className="w-3.5 h-3.5" />
                      <span>{archivingSeriesId === s.id ? '...' : 'Désarchiver'}</span>
                    </>
                  ) : (
                    <>
                      <Archive className="w-3.5 h-3.5 text-rose-400" />
                      <span>{archivingSeriesId === s.id ? '...' : 'Archiver'}</span>
                    </>
                  )}
                </button>

                <button
                  onClick={() => openOeuvrePage(s.id)}
                  className="flex-1 py-1.5 px-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-purple-300 border border-purple-500/20 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  title="Voir cette œuvre sur le site public"
                >
                  <Eye className="w-3.5 h-3.5 text-purple-400" />
                  <span>Voir</span>
                </button>

                <button
                  onClick={() => onEditSeries ? onEditSeries(s) : onNavigate('series')}
                  className="flex-1 py-1.5 px-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  title="Modifier les métadonnées de la série et la signature auteur"
                >
                  <Edit3 className="w-3.5 h-3.5 text-amber-400" />
                  <span>Modifier</span>
                </button>

                <button
                  onClick={() => onNavigate('series')}
                  className="py-1.5 px-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-800 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  title="Gérer les épisodes dans le Studio"
                >
                  <BookOpen className="w-3.5 h-3.5 text-amber-400" />
                  <span>Gérer</span>
                </button>
              </div>
            </div>
          ))}
        </div>

        {filteredCatalog.length === 0 && (
          <div className="text-center py-10 text-zinc-500 text-xs">
            Aucune œuvre ne correspond à vos filtres.
          </div>
        )}
      </div>

    </div>
  );
};

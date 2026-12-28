import React, { useState, useEffect } from 'react';
import { 
  BookOpen, 
  Plus, 
  Search, 
  Edit3, 
  Trash2, 
  Eye, 
  ChevronDown, 
  ChevronUp, 
  Star, 
  Lock, 
  Unlock, 
  Clock, 
  Sparkles,
  Layers,
  Image as ImageIcon,
  RefreshCw,
  Quote,
  FileEdit,
  Archive,
  ArchiveRestore,
  Globe
} from 'lucide-react';
import { useData } from '../../context/DataContext';
import { Series, Chapter } from '../../types';
import { AdminSeriesModal } from './AdminSeriesModal';
import { AdminChapterEditorModal } from './AdminChapterEditorModal';
import { getWorkFormat, isRomanWork, countNovelWords } from '../../utils/seriesFormat';
import { normalizeImageUrl } from '../../utils/imageUtils';
import {
  WorkDraft,
  ChapterDraft,
  loadWorkDraft,
  clearWorkDraft,
  listChapterDrafts,
  clearChapterDraft,
  subscribeToDraftChanges,
  formatDraftTime
} from '../../utils/draftStorage';

export const AdminSeriesManager: React.FC = () => {
  const { 
    series, 
    addSeries, 
    updateSeries, 
    deleteSeries, 
    addChapter, 
    updateChapter, 
    deleteChapter,
    openReader,
    openOeuvrePage,
    refreshCatalogueFromFirestore,
    isRefreshingCatalogue
  } = useData();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('Tous');
  const [selectedFormat, setSelectedFormat] = useState('Tous');
  const [selectedVisibility, setSelectedVisibility] = useState<'all' | 'online' | 'archived'>('all');
  const [expandedSeriesId, setExpandedSeriesId] = useState<string | null>(series[0]?.id || null);
  const [refreshedNotice, setRefreshedNotice] = useState(false);
  const [brokenCoverUrls, setBrokenCoverUrls] = useState<Record<string, boolean>>({});

  const markCoverBroken = (url: string) => {
    if (!url) return;
    setBrokenCoverUrls(prev => (prev[url] ? prev : { ...prev, [url]: true }));
  };

  // Modals state
  const [seriesModalOpen, setSeriesModalOpen] = useState(false);
  const [editingSeries, setEditingSeries] = useState<Series | null>(null);

  const [chapterModalOpen, setChapterModalOpen] = useState(false);
  const [targetSeriesForChapter, setTargetSeriesForChapter] = useState<Series | null>(null);
  const [editingChapter, setEditingChapter] = useState<Chapter | null>(null);

  // Reliable In-App Confirmation Modal (no blocked window.confirm)
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState<
    | { type: 'series'; id: string; title: string }
    | { type: 'chapter'; seriesId: string; chapterId: string; title: string }
    | null
  >(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Automatic local drafts state (new work + chapter drafts)
  const [pendingWorkDraft, setPendingWorkDraft] = useState<WorkDraft | null>(() => loadWorkDraft(null));
  const [chapterDrafts, setChapterDrafts] = useState<ChapterDraft[]>(() => listChapterDrafts());

  useEffect(() => {
    const syncDrafts = () => {
      setPendingWorkDraft(loadWorkDraft(null));
      setChapterDrafts(listChapterDrafts());
    };
    syncDrafts();
    return subscribeToDraftChanges(syncDrafts);
  }, []);

  const handleManualRefresh = async () => {
    await refreshCatalogueFromFirestore();
    setRefreshedNotice(true);
    setTimeout(() => setRefreshedNotice(false), 2500);
  };

  const archivedCount = series.filter(s => s.published === false).length;
  const onlineCount = series.length - archivedCount;

  const filteredSeries = series.filter(s => {
    const matchesGenre = selectedGenre === 'Tous' || s.genre === selectedGenre || (s.secondaryGenres && s.secondaryGenres.includes(selectedGenre as any));
    const workFmt = getWorkFormat(s);
    const matchesFormat = selectedFormat === 'Tous' || selectedFormat === workFmt;
    const isArchived = s.published === false;
    const matchesVisibility =
      selectedVisibility === 'all' ||
      (selectedVisibility === 'archived' && isArchived) ||
      (selectedVisibility === 'online' && !isArchived);
    const cleanSearch = searchQuery.trim().toLowerCase();
    const matchesSearch = !cleanSearch ||
      (s.title || '').toLowerCase().includes(cleanSearch) ||
      (s.author || '').toLowerCase().includes(cleanSearch) ||
      (s.artist || '').toLowerCase().includes(cleanSearch) ||
      (s.slug || '').toLowerCase().includes(cleanSearch) ||
      (s.country || '').toLowerCase().includes(cleanSearch) ||
      (s.synopsis || '').toLowerCase().includes(cleanSearch) ||
      (s.tags || []).some(t => t.toLowerCase().includes(cleanSearch));
    return matchesGenre && matchesFormat && matchesVisibility && matchesSearch;
  });

  const handleOpenNewSeries = () => {
    setEditingSeries(null);
    setSeriesModalOpen(true);
  };

  const handleOpenEditSeries = (s: Series) => {
    setEditingSeries(s);
    setSeriesModalOpen(true);
  };

  const [seriesSaveNotice, setSeriesSaveNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [archivingSeriesId, setArchivingSeriesId] = useState<string | null>(null);

  const handleSaveSeries = async (data: Partial<Series>) => {
    if (editingSeries) {
      const ok = await updateSeries(editingSeries.id, data);
      if (!ok) {
        setSeriesSaveNotice({ type: 'error', message: 'Session Studio expirée : veuillez vous reconnecter pour enregistrer sur le serveur.' });
        setTimeout(() => setSeriesSaveNotice(null), 5000);
        return;
      }
    } else {
      await addSeries(data as any);
    }
    setSeriesModalOpen(false);
    setEditingSeries(null);
  };

  const handleToggleSeriesArchive = async (s: Series) => {
    const isCurrentlyArchived = s.published === false;
    const nextPublished = isCurrentlyArchived;
    setArchivingSeriesId(s.id);
    try {
      const ok = await updateSeries(s.id, {
        published: nextPublished,
        publishedAt: nextPublished ? (s.publishedAt || new Date().toISOString()) : null
      });
      if (!ok) {
        setSeriesSaveNotice({
          type: 'error',
          message: nextPublished
            ? 'Session Studio expirée : veuillez vous reconnecter pour désarchiver cette œuvre.'
            : 'Session Studio expirée : veuillez vous reconnecter pour archiver cette œuvre.'
        });
        setTimeout(() => setSeriesSaveNotice(null), 5000);
      } else {
        setSeriesSaveNotice({
          type: 'success',
          message: nextPublished
            ? `« ${s.title} » est désarchivée et de nouveau visible par tous.`
            : `« ${s.title} » est archivée et désormais invisible sur le site.`
        });
        setTimeout(() => setSeriesSaveNotice(null), 4000);
      }
    } finally {
      setArchivingSeriesId(null);
    }
  };

  const handleResumeChapterDraft = (s: Series, draft: ChapterDraft) => {
    const existing = draft.chapterId
      ? (s.chapters || []).find(c => c.id === draft.chapterId) || null
      : null;
    setTargetSeriesForChapter(s);
    setEditingChapter(existing);
    setChapterModalOpen(true);
  };

  const handleDeleteSeries = (id: string, title: string) => {
    setDeleteConfirmTarget({ type: 'series', id, title });
  };

  const handleOpenNewChapter = (s: Series) => {
    setTargetSeriesForChapter(s);
    setEditingChapter(null);
    setChapterModalOpen(true);
  };

  const handleOpenEditChapter = (s: Series, ch: Chapter) => {
    setTargetSeriesForChapter(s);
    setEditingChapter(ch);
    setChapterModalOpen(true);
  };

  const handleSaveChapter = async (chapterData: Partial<Chapter>) => {
    if (!targetSeriesForChapter) return;

    if (editingChapter) {
      await updateChapter(targetSeriesForChapter.id, editingChapter.id, chapterData);
    } else {
      await addChapter(targetSeriesForChapter.id, chapterData as any);
    }
    setChapterModalOpen(false);
    setTargetSeriesForChapter(null);
    setEditingChapter(null);
  };

  const handleDeleteChapter = (seriesId: string, chapterId: string, title: string) => {
    setDeleteConfirmTarget({ type: 'chapter', seriesId, chapterId, title });
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirmTarget) return;
    setIsDeleting(true);
    try {
      if (deleteConfirmTarget.type === 'series') {
        await deleteSeries(deleteConfirmTarget.id);
      } else {
        await deleteChapter(deleteConfirmTarget.seriesId, deleteConfirmTarget.chapterId);
      }
    } finally {
      setIsDeleting(false);
      setDeleteConfirmTarget(null);
    }
  };

  return (
    <div className="p-6 sm:p-8 flex flex-col gap-6 max-w-7xl mx-auto w-full">
      {seriesSaveNotice && (
        <div
          className={`p-3.5 rounded-2xl text-xs font-bold flex items-center gap-2.5 ${
            seriesSaveNotice.type === 'success'
              ? 'bg-emerald-950/70 text-emerald-200'
              : 'bg-rose-950/70 text-rose-200'
          }`}
        >
          {seriesSaveNotice.type === 'success' ? (
            <ArchiveRestore className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <Archive className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{seriesSaveNotice.message}</span>
        </div>
      )}

      {/* Top Toolbar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-black text-white tracking-tight">
              Catalogue & Studio des Épisodes
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/20 border border-amber-500/40 text-amber-400">
              {filteredSeries.length} / {series.length} œuvres
            </span>
          </div>
          <p className="text-xs sm:text-sm text-zinc-400 mt-1">
            Gérez vos webtoons, mangas (page par page) et romans par chapitres, vérifiez leur statut en ligne et publiez de nouveaux épisodes.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleManualRefresh}
            disabled={isRefreshingCatalogue}
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-700/80 text-xs font-semibold transition-all"
            title="Recharger le catalogue depuis Firestore"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${isRefreshingCatalogue ? 'animate-spin' : ''}`} />
            <span>{refreshedNotice ? 'Synchronisé !' : 'Actualiser'}</span>
          </button>

          <button
            onClick={handleOpenNewSeries}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-zinc-950 font-black text-xs shadow-lg shadow-amber-500/20 transition-all hover:scale-105"
          >
            <Plus className="w-4 h-4" />
            <span>Créer une Nouvelle Œuvre</span>
          </button>
        </div>
      </div>

      {/* Filter & Search */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="sm:col-span-6 relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher par titre, auteur, artiste, tag..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-amber-500"
          />
        </div>

        <div className="sm:col-span-3">
          <select
            value={selectedGenre}
            onChange={(e) => setSelectedGenre(e.target.value)}
            className="w-full py-2.5 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-semibold text-zinc-200 focus:outline-none focus:border-amber-500"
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

        <div className="sm:col-span-3">
          <select
            value={selectedFormat}
            onChange={(e) => setSelectedFormat(e.target.value)}
            className="w-full py-2.5 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-semibold text-zinc-200 focus:outline-none focus:border-amber-500"
          >
            <option value="Tous">Tous les formats</option>
            <option value="webtoon">Webtoon</option>
            <option value="manga">Mangas</option>
            <option value="roman">Romans</option>
          </select>
        </div>
      </div>

      {/* Visibility Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSelectedVisibility('all')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
            selectedVisibility === 'all'
              ? 'bg-amber-500 text-zinc-950'
              : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
          }`}
        >
          Toutes ({series.length})
        </button>
        <button
          type="button"
          onClick={() => setSelectedVisibility('online')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
            selectedVisibility === 'online'
              ? 'bg-emerald-600 text-white'
              : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
          }`}
        >
          <Globe className="w-3.5 h-3.5" />
          <span>En ligne ({onlineCount})</span>
        </button>
        <button
          type="button"
          onClick={() => setSelectedVisibility('archived')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
            selectedVisibility === 'archived'
              ? 'bg-rose-600 text-white'
              : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
          }`}
        >
          <Archive className="w-3.5 h-3.5" />
          <span>Archivées ({archivedCount})</span>
        </button>
      </div>

      {/* Unsaved New Work Draft Banner */}
      {pendingWorkDraft && (
        <div className="rounded-3xl bg-gradient-to-r from-amber-500/15 via-zinc-900 to-zinc-900 p-4 sm:p-5 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            {(() => {
              const draftCoverSrc = normalizeImageUrl(
                pendingWorkDraft.coverUrl,
                'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=400&q=80'
              );
              return !draftCoverSrc || brokenCoverUrls[draftCoverSrc] ? (
                <div className="w-14 h-18 rounded-2xl shrink-0 shadow-md bg-zinc-950 border border-zinc-800 flex items-center justify-center text-zinc-500">
                  <ImageIcon className="w-5 h-5" />
                </div>
              ) : (
                <img
                  src={draftCoverSrc}
                  alt={pendingWorkDraft.title || 'Brouillon'}
                  className="w-14 h-18 rounded-2xl object-cover shrink-0 shadow-md bg-zinc-950"
                  referrerPolicy="no-referrer"
                  onError={() => markCoverBroken(draftCoverSrc)}
                />
              );
            })()}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500 text-zinc-950 flex items-center gap-1">
                  <FileEdit className="w-3 h-3" />
                  <span>Brouillon non publié</span>
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-[#ff8679] text-white">
                  {pendingWorkDraft.format === 'roman' ? 'Roman' : pendingWorkDraft.format === 'manga' ? 'Manga' : 'Webtoon'}
                </span>
                <span className="text-[11px] text-zinc-400 flex items-center gap-1">
                  <Clock className="w-3 h-3 text-amber-400" />
                  <span>Sauvegardé automatiquement à {formatDraftTime(pendingWorkDraft.updatedAt)}</span>
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-black text-white truncate">
                {pendingWorkDraft.title?.trim() || 'Nouvelle œuvre sans titre'}
              </h3>
              <p className="text-xs text-zinc-400 truncate">
                {pendingWorkDraft.author?.trim() ? `Par ${pendingWorkDraft.author}` : 'Auteur non renseigné'} • {pendingWorkDraft.genre}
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
              onClick={handleOpenNewSeries}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-zinc-950 font-black text-xs shadow-lg shadow-amber-500/20 flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Reprendre le brouillon</span>
            </button>
          </div>
        </div>
      )}

      {/* Series List Accordion */}
      <div className="space-y-4">
        {filteredSeries.length === 0 && (
          <div className="p-8 rounded-3xl bg-zinc-900/70 text-center text-sm text-zinc-400">
            {selectedVisibility === 'archived'
              ? 'Aucune œuvre archivée pour le moment.'
              : 'Aucune œuvre ne correspond à ces filtres.'}
          </div>
        )}
        {filteredSeries.map((s) => {
          const isExpanded = expandedSeriesId === s.id;
          const chapters = s.chapters || [];
          const workFmt = getWorkFormat(s);
          const romanWork = workFmt === 'roman';
          const isArchived = s.published === false;
          const seriesChapterDrafts = chapterDrafts.filter(d => d.seriesId === s.id);

          return (
            <div
              key={s.id}
              className={`rounded-3xl border transition-all duration-200 overflow-hidden ${
                isExpanded 
                  ? 'bg-zinc-900 border-amber-500/50 shadow-2xl' 
                  : isArchived
                    ? 'bg-zinc-900/40 border-zinc-800 opacity-85 hover:opacity-100'
                    : 'bg-zinc-900/70 border-zinc-800 hover:border-zinc-700'
              }`}
            >
              {/* Series Summary Bar */}
              <div className="p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                
                <div className="flex items-center gap-4">
                  {(() => {
                    const coverSrc = normalizeImageUrl(s.coverUrl);
                    return !coverSrc || brokenCoverUrls[coverSrc] ? (
                      <div className="w-16 h-20 sm:w-20 sm:h-24 rounded-2xl border border-zinc-700 bg-zinc-950 shrink-0 shadow-md flex items-center justify-center text-zinc-500">
                        <ImageIcon className="w-6 h-6" />
                      </div>
                    ) : (
                      <img 
                        src={coverSrc} 
                        alt={s.title} 
                        className="w-16 h-20 sm:w-20 sm:h-24 rounded-2xl object-cover border border-zinc-700 shrink-0 shadow-md bg-zinc-950"
                        referrerPolicy="no-referrer"
                        onError={() => markCoverBroken(coverSrc)}
                      />
                    );
                  })()}
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-zinc-950">
                        {s.genre}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-[#ff8679] text-white">
                        {workFmt === 'roman' ? 'Roman' : workFmt === 'manga' ? 'Manga' : 'Webtoon'}
                      </span>
                      {isArchived ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30 inline-flex items-center gap-1">
                          <Archive className="w-2.5 h-2.5" />
                          <span>Archivée</span>
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 inline-flex items-center gap-1">
                          <Globe className="w-2.5 h-2.5" />
                          <span>En ligne</span>
                        </span>
                      )}
                      {s.isExclusive && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-600/90 text-white">
                          Exclu OZI
                        </span>
                      )}
                      <span className="text-xs text-zinc-400">
                        {s.country} • Par <strong className="text-zinc-200">{s.author}</strong>
                      </span>
                    </div>

                    <h3 className="text-lg sm:text-xl font-black text-white tracking-tight">
                      {s.title}
                    </h3>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-400 mt-2">
                      <div className="flex items-center gap-1 text-amber-400 font-bold">
                        <Star className="w-3.5 h-3.5 fill-amber-400" />
                        <span>{typeof s.rating === 'number' && s.rating > 0 ? s.rating.toFixed(1) : '—'} ({s.reviewsCount || 0} avis)</span>
                      </div>
                      <span>•</span>
                      <span>{chapters.length} chapitres</span>
                      <span>•</span>
                      <span>{s.totalReads.toLocaleString()} lectures</span>
                    </div>

                    {s.showAuthorQuote !== false && s.authorQuote && (
                      <p className="text-[11px] text-amber-300/90 italic mt-2 line-clamp-1 flex items-center gap-1.5 bg-amber-950/30 px-2.5 py-1 rounded-lg border border-amber-500/20 max-w-xl">
                        <Quote className="w-3 h-3 text-amber-400 shrink-0" />
                        <span className="truncate">« {s.authorQuote} »</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Series Action Buttons */}
                <div className="flex flex-wrap items-center gap-2 self-end lg:self-center">
                  <button
                    type="button"
                    disabled={archivingSeriesId === s.id}
                    onClick={() => handleToggleSeriesArchive(s)}
                    className={`p-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                      isArchived
                        ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        : 'bg-zinc-800 hover:bg-rose-950/70 text-zinc-200 hover:text-rose-200 border border-zinc-700 hover:border-rose-500/40'
                    }`}
                    title={
                      isArchived
                        ? 'Désarchiver : rendre cette œuvre de nouveau visible par tous sur le site'
                        : 'Archiver : rendre cette œuvre invisible sur le site sans la supprimer'
                    }
                  >
                    {isArchived ? (
                      <>
                        <ArchiveRestore className="w-3.5 h-3.5" />
                        <span>{archivingSeriesId === s.id ? 'Désarchivage...' : 'Désarchiver'}</span>
                      </>
                    ) : (
                      <>
                        <Archive className="w-3.5 h-3.5 text-rose-400" />
                        <span>{archivingSeriesId === s.id ? 'Archivage...' : 'Archiver'}</span>
                      </>
                    )}
                  </button>

                  {seriesChapterDrafts.map((cd) => (
                    <div key={cd.draftKey} className="flex items-center gap-1 bg-amber-500/15 rounded-xl px-2 py-1">
                      <button
                        type="button"
                        onClick={() => handleResumeChapterDraft(s, cd)}
                        className="text-[11px] font-bold text-amber-300 hover:text-amber-200 flex items-center gap-1 px-1.5 py-1 cursor-pointer"
                        title={`Reprendre le brouillon du chapitre #${cd.chapterNumber} (${formatDraftTime(cd.updatedAt)})`}
                      >
                        <FileEdit className="w-3 h-3" />
                        <span>Reprendre chap. #{cd.chapterNumber}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => clearChapterDraft(cd.seriesId, cd.chapterId)}
                        className="p-1 rounded-lg text-zinc-400 hover:text-rose-400 cursor-pointer"
                        title="Supprimer ce brouillon de chapitre"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                  <button
                    onClick={() => openOeuvrePage(s.id)}
                    className="p-2.5 rounded-xl bg-purple-500/10 hover:bg-purple-500/20 text-purple-300 border border-purple-500/30 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                    title="Voir la page de l'œuvre sur le site public"
                  >
                    <Eye className="w-3.5 h-3.5 text-purple-400" />
                    <span className="hidden sm:inline">Sur le site</span>
                  </button>

                  <button
                    onClick={() => openReader(s.id)}
                    className="p-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                    title="Aperçu du lecteur"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-amber-400" />
                    <span className="hidden sm:inline">Lecteur</span>
                  </button>

                  <button
                    onClick={() => handleOpenNewChapter(s)}
                    className="p-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-400 border border-amber-500/40 text-xs font-bold flex items-center gap-1.5 transition-colors"
                    title={romanWork ? 'Ajouter un chapitre au roman' : 'Ajouter un épisode à cette série'}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{romanWork ? 'Ajouter Chapitre' : 'Ajouter Épisode'}</span>
                  </button>

                  <button
                    onClick={() => handleOpenEditSeries(s)}
                    className="p-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 hover:text-amber-200 border border-amber-500/30 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                    title="Modifier les métadonnées de la série et la signature de l'auteur"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-amber-400" />
                    <span>Modifier Métadonnées</span>
                  </button>

                  <button
                    onClick={() => handleDeleteSeries(s.id, s.title)}
                    className="p-2.5 rounded-xl bg-zinc-800 hover:bg-rose-900/40 text-zinc-400 hover:text-rose-400 border border-zinc-700 text-xs font-semibold"
                    title="Supprimer la série"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>

                  <button
                    onClick={() => setExpandedSeriesId(isExpanded ? null : s.id)}
                    className="p-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-colors"
                  >
                    {isExpanded ? <ChevronUp className="w-4 h-4 text-amber-400" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                </div>

              </div>

              {/* Expandable Chapter List */}
              {isExpanded && (
                <div className="p-4 sm:p-6 bg-zinc-950/80 border-t border-zinc-800 flex flex-col gap-4 animate-in fade-in">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4" />
                      <span>{romanWork ? `Chapitres Publiés (${chapters.length})` : `Épisodes Publiés (${chapters.length})`}</span>
                    </h4>
                    <button
                      onClick={() => handleOpenNewChapter(s)}
                      className="text-xs text-amber-400 hover:text-amber-300 font-bold flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Publier le Chapitre {chapters.length + 1}</span>
                    </button>
                  </div>

                  {chapters.length > 0 ? (
                    <div className="grid grid-cols-1 gap-2">
                      {chapters.map((ch) => (
                        <div
                          key={ch.id}
                          className="flex items-center justify-between p-3 rounded-2xl bg-zinc-900 border border-zinc-800 hover:border-zinc-700 transition-colors"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-xl bg-zinc-800 flex items-center justify-center text-xs font-black text-amber-400 border border-zinc-700">
                              {ch.chapterNumber}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-xs sm:text-sm font-bold text-white">
                                  {ch.title}
                                </span>
                                {ch.isFree ? (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-400">
                                    Gratuit
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-400">
                                    {ch.coinsRequired} Pièces
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 text-[11px] text-zinc-500 mt-0.5">
                                <Clock className="w-3 h-3" />
                                <span>{ch.readTimeMinutes} min</span>
                                <span>•</span>
                                {ch.novelContent && ch.novelContent.trim().length > 0 ? (
                                  <span>{(ch.wordCount || countNovelWords(ch.novelContent)).toLocaleString()} mots</span>
                                ) : (
                                  <span>{(ch.pages || []).length} planches</span>
                                )}
                                <span>•</span>
                                <span>{ch.releaseDate}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => openReader(s.id, ch.id)}
                              className="p-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white"
                              title="Lire ce chapitre"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleOpenEditChapter(s, ch)}
                              className="p-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white"
                              title={romanWork ? 'Modifier le texte et les détails du chapitre' : 'Modifier planches & accès'}
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteChapter(s.id, ch.id, ch.title)}
                              className="p-2 rounded-lg bg-zinc-800 hover:bg-rose-900/40 text-zinc-400 hover:text-rose-400"
                              title="Supprimer le chapitre"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-6 rounded-2xl bg-zinc-900 border border-zinc-800 text-center text-xs text-zinc-400">
                      {romanWork
                        ? 'Aucun chapitre publié pour ce roman. Cliquez sur « Ajouter Chapitre » pour rédiger ou importer le premier chapitre.'
                        : 'Aucun épisode publié pour cette série. Cliquez sur « Ajouter Épisode » pour uploader vos premières planches.'}
                    </div>
                  )}
                </div>
              )}

            </div>
          );
        })}
      </div>

      {/* Series Modal */}
      {seriesModalOpen && (
        <AdminSeriesModal
          series={editingSeries}
          onClose={() => { setSeriesModalOpen(false); setEditingSeries(null); }}
          onSave={handleSaveSeries}
        />
      )}

      {/* Chapter Modal */}
      {chapterModalOpen && targetSeriesForChapter && (
        <AdminChapterEditorModal
          series={targetSeriesForChapter}
          chapter={editingChapter}
          onClose={() => { setChapterModalOpen(false); setTargetSeriesForChapter(null); setEditingChapter(null); }}
          onSave={handleSaveChapter}
        />
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#12131a] border border-rose-500/30 rounded-2xl max-w-md w-full p-6 shadow-2xl text-white">
            <div className="flex items-center gap-3 text-rose-400 mb-4">
              <div className="p-3 rounded-full bg-rose-500/10 border border-rose-500/20">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">
                  {deleteConfirmTarget.type === 'series' ? 'Supprimer cette œuvre ?' : 'Supprimer cet épisode ?'}
                </h3>
                <p className="text-xs text-zinc-400">Cette action est définitive et synchronisée avec le cloud</p>
              </div>
            </div>

            <p className="text-sm text-zinc-300 mb-6 bg-zinc-900/60 p-3.5 rounded-xl border border-zinc-800">
              Êtes-vous sûr de vouloir supprimer{' '}
              <strong className="text-white">« {deleteConfirmTarget.title} »</strong> ?{' '}
              {deleteConfirmTarget.type === 'series' && "Tous les épisodes associés seront également retirés définitivement du site et de l'application."}
            </p>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteConfirmTarget(null)}
                className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-semibold transition-colors disabled:opacity-50"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-colors flex items-center gap-2 shadow-lg shadow-rose-900/40 disabled:opacity-50"
              >
                {isDeleting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Suppression...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Supprimer définitivement</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

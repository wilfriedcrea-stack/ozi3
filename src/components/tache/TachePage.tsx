import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Plus,
  Check,
  Upload,
  Trash2,
  X,
  Image as ImageIcon,
  LayoutGrid,
  CalendarRange,
  AlertCircle,
  RefreshCw
} from 'lucide-react';
import { ArtTask } from '../../types';
import { AnnualTimelineView } from './AnnualTimelineView';
import {
  deleteArtTaskFromFirestore,
  OperationType,
  prepareArtTaskDataUrlFromFile,
  saveArtTaskToFirestore,
  saveArtTasksInParallel,
  subscribeToArtTasks,
  testArtTasksConnection
} from '../../services/artTaskService';

const STORAGE_KEY = 'ozi_art_tasks_v1';
const SYNCED_IDS_KEY = 'ozi_art_tasks_synced_ids_v1';

const getTodayDateString = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const formatDateFr = (dateStr?: string): string => {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (!year || monthIdx < 0 || monthIdx > 11 || !day) return dateStr;
  const monthsShort = [
    'janv.',
    'févr.',
    'mars',
    'avr.',
    'mai',
    'juin',
    'juil.',
    'août',
    'sept.',
    'oct.',
    'nov.',
    'déc.'
  ];
  return `${day} ${monthsShort[monthIdx]} ${year}`;
};

const loadStoredTasks = (): ArtTask[] => {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ArtTask =>
        !!item &&
        typeof item.id === 'string' &&
        typeof item.title === 'string'
    );
  } catch {
    return [];
  }
};

const loadSyncedIds = (): Set<string> => {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return new Set();
    const raw = window.localStorage.getItem(SYNCED_IDS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((id): id is string => typeof id === 'string'));
  } catch {
    return new Set();
  }
};

const saveSyncedIds = (ids: Set<string>): void => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SYNCED_IDS_KEY, JSON.stringify(Array.from(ids).slice(-500)));
    }
  } catch {
    // ignore storage errors
  }
};

const readFileAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Impossible de lire le fichier image.'));
      }
    };
    reader.onerror = () => reject(new Error('Erreur de lecture du fichier.'));
    reader.readAsDataURL(file);
  });

const optimizeImageToBase64 = async (file: File): Promise<string> => {
  const rawDataUrl = await readFileAsDataUrl(file);
  // Keep small files (< 350 KB) or SVGs/GIFs intact
  if (
    file.size <= 350 * 1024 ||
    file.type === 'image/svg+xml' ||
    file.type === 'image/gif'
  ) {
    return rawDataUrl;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 1280;
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;

        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/webp', 0.86);
        if (compressed && compressed.startsWith('data:image/')) {
          resolve(compressed.length < rawDataUrl.length ? compressed : rawDataUrl);
          return;
        }
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      } catch {
        resolve(rawDataUrl);
      }
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
};

type ActiveTab = 'galerie' | 'frise';
type GalleryFilter = 'all' | 'todo' | 'done';

export const TachePage: React.FC = () => {
  const [localTasks, setLocalTasks] = useState<ArtTask[]>(() => loadStoredTasks());
  const [cloudTasks, setCloudTasks] = useState<ArtTask[]>([]);
  const [hasCloudLoaded, setHasCloudLoaded] = useState(false);
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [isSavingTask, setIsSavingTask] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const syncedIdsRef = useRef<Set<string>>(loadSyncedIds());
  const migratingIdsRef = useRef<Set<string>>(new Set());
  const isMountedRef = useRef(true);

  const [activeTab, setActiveTab] = useState<ActiveTab>('galerie');
  const [galleryFilter, setGalleryFilter] = useState<GalleryFilter>('all');
  const [storageError, setStorageError] = useState<string | null>(null);

  // Selected year for Frise Annuelle
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);

  // Add Task Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDeadline, setNewDeadline] = useState('');
  const [addFormError, setAddFormError] = useState<string | null>(null);

  // Complete / Edit Pending Task Modal State
  const [completingTask, setCompletingTask] = useState<ArtTask | null>(null);
  const [pendingTitle, setPendingTitle] = useState('');
  const [pendingDeadline, setPendingDeadline] = useState('');
  const [pendingImageBase64, setPendingImageBase64] = useState<string>('');
  const [pendingCompletionDate, setPendingCompletionDate] = useState<string>(getTodayDateString());
  const [isDraggingComplete, setIsDraggingComplete] = useState(false);
  const [completeModalError, setCompleteModalError] = useState<string | null>(null);
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [confirmDeletePending, setConfirmDeletePending] = useState(false);
  const completeFileInputRef = useRef<HTMLInputElement>(null);

  // Detail / Edit Completed Artwork Modal State
  const [detailTask, setDetailTask] = useState<ArtTask | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDeadline, setEditDeadline] = useState('');
  const [editCompletionDate, setEditCompletionDate] = useState('');
  const [editImageBase64, setEditImageBase64] = useState('');
  const [isDraggingDetail, setIsDraggingDetail] = useState(false);
  const [detailModalError, setDetailModalError] = useState<string | null>(null);
  const [confirmDeleteDetail, setConfirmDeleteDetail] = useState(false);
  const detailFileInputRef = useRef<HTMLInputElement>(null);

  // Persist local cache safely
  const persistLocalTasks = (nextTasks: ArtTask[]): boolean => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextTasks));
      }
      setStorageError(null);
      return true;
    } catch {
      setStorageError(
        "Espace de stockage local saturé : l'image reste synchronisée sur le cloud."
      );
      return false;
    }
  };

  // 1. Startup connection check & mount tracking
  useEffect(() => {
    isMountedRef.current = true;
    void testArtTasksConnection();
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // 2. Real-time Firestore listener (works across all devices & browsers)
  useEffect(() => {
    const unsubCloud = subscribeToArtTasks(
      (remoteItems) => {
        const remoteIdSet = new Set(remoteItems.map((item) => item.id));
        remoteItems.forEach((item) => {
          syncedIdsRef.current.add(item.id);
          migratingIdsRef.current.delete(item.id);
        });
        saveSyncedIds(syncedIdsRef.current);
        setCloudTasks(remoteItems);
        setHasCloudLoaded(true);

        // Keep only truly unsynced local items in localStorage (cloud items live in Firestore IndexedDB cache)
        setLocalTasks((prevLocal) => {
          const remainingUnsynced = prevLocal.filter(
            (t) => !remoteIdSet.has(t.id) && !syncedIdsRef.current.has(t.id)
          );
          if (remainingUnsynced.length !== prevLocal.length) {
            persistLocalTasks(remainingUnsynced);
          }
          return remainingUnsynced;
        });
      },
      () => {
        setHasCloudLoaded(true);
      }
    );
    return () => unsubCloud();
  }, []);

  // Merge cloud tasks with any unsynced local-only tasks
  const cloudIdSet = useMemo(() => new Set(cloudTasks.map((t) => t.id)), [cloudTasks]);

  const unsyncedLocalTasks = useMemo(
    () => localTasks.filter((t) => !cloudIdSet.has(t.id) && !syncedIdsRef.current.has(t.id)),
    [localTasks, cloudIdSet]
  );

  const tasks = useMemo(() => {
    if (!hasCloudLoaded) return localTasks;
    const merged = [...unsyncedLocalTasks, ...cloudTasks];
    merged.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    return merged;
  }, [hasCloudLoaded, localTasks, unsyncedLocalTasks, cloudTasks]);

  // 3. Auto-migrate any existing local-only tasks to Firestore in parallel (no cancellation loop)
  useEffect(() => {
    if (!hasCloudLoaded || unsyncedLocalTasks.length === 0) {
      return;
    }

    const pendingBatch = unsyncedLocalTasks.filter(
      (t) => !migratingIdsRef.current.has(t.id) && !syncedIdsRef.current.has(t.id)
    );
    if (pendingBatch.length === 0) {
      return;
    }

    pendingBatch.forEach((t) => migratingIdsRef.current.add(t.id));
    setIsSyncingCloud(true);
    setSyncNotice(null);

    void (async () => {
      try {
        const { errors } = await saveArtTasksInParallel(
          pendingBatch,
          (saved) => {
            syncedIdsRef.current.add(saved.id);
            migratingIdsRef.current.delete(saved.id);
            saveSyncedIds(syncedIdsRef.current);
          },
          4
        );
        if (isMountedRef.current && errors.length > 0) {
          const heavyErr = errors.find((e) => e.message.includes('lourde'));
          if (heavyErr) {
            setSyncNotice(heavyErr.message);
          }
        }
      } finally {
        pendingBatch.forEach((t) => migratingIdsRef.current.delete(t.id));
        if (isMountedRef.current && migratingIdsRef.current.size === 0) {
          setIsSyncingCloud(false);
        }
      }
    })();
  }, [hasCloudLoaded, unsyncedLocalTasks]);

  // Metrics & Progress calculation
  const totalCount = tasks.length;
  const completedCount = useMemo(
    () => tasks.filter((t) => Boolean(t.imageDataUrl)).length,
    [tasks]
  );
  const pendingCount = totalCount - completedCount;
  const isAllDone = totalCount > 0 && pendingCount === 0;
  const progressPercent =
    totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);

  // Filtered tasks for Galerie tab
  const filteredTasks = useMemo(() => {
    if (galleryFilter === 'todo') {
      return tasks.filter((t) => !t.imageDataUrl);
    }
    if (galleryFilter === 'done') {
      return tasks.filter((t) => Boolean(t.imageDataUrl));
    }
    return tasks;
  }, [tasks, galleryFilter]);

  // Handlers: Add Task
  const openAddModal = () => {
    setNewTitle('');
    setNewDeadline('');
    setAddFormError(null);
    setIsAddModalOpen(true);
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = newTitle.trim();
    if (!cleanTitle) {
      setAddFormError('Le titre de la tâche est obligatoire.');
      return;
    }

    const newTask: ArtTask = {
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: cleanTitle,
      deadline: newDeadline ? newDeadline.trim() : undefined,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    setIsSavingTask(true);
    setAddFormError(null);
    try {
      const saved = await saveArtTaskToFirestore(newTask, OperationType.CREATE);
      syncedIdsRef.current.add(saved.id);
      saveSyncedIds(syncedIdsRef.current);
      setIsAddModalOpen(false);
    } catch {
      const next = [newTask, ...localTasks];
      persistLocalTasks(next);
      setLocalTasks(next);
      setIsAddModalOpen(false);
    } finally {
      setIsSavingTask(false);
    }
  };

  // Handlers: Pending Task Completion / Edit Modal
  const openCompleteModal = (task: ArtTask) => {
    setCompletingTask(task);
    setPendingTitle(task.title);
    setPendingDeadline(task.deadline || '');
    setPendingImageBase64('');
    setPendingCompletionDate(getTodayDateString());
    setCompleteModalError(null);
    setConfirmDeletePending(false);
    setIsDraggingComplete(false);
  };

  const handlePendingImageFile = async (file: File | null | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setCompleteModalError('Veuillez sélectionner un fichier image valide (PNG, JPG, WEBP, GIF).');
      return;
    }
    setIsProcessingImage(true);
    setCompleteModalError(null);
    try {
      const base64 =
        file.type === 'image/svg+xml' || file.type === 'image/gif'
          ? await optimizeImageToBase64(file)
          : await prepareArtTaskDataUrlFromFile(file);
      setPendingImageBase64(base64);
    } catch {
      setCompleteModalError("Impossible de charger l'image sélectionnée.");
    } finally {
      setIsProcessingImage(false);
    }
  };

  const handleConfirmCompleteTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completingTask) return;
    const cleanTitle = pendingTitle.trim();
    if (!cleanTitle) {
      setCompleteModalError('Le titre de la tâche est obligatoire.');
      return;
    }
    const cleanDeadline = pendingDeadline ? pendingDeadline.trim() : undefined;

    if (pendingImageBase64 && !pendingCompletionDate) {
      setCompleteModalError('La date de réalisation est obligatoire.');
      return;
    }

    const updatedTask: ArtTask = pendingImageBase64
      ? {
          ...completingTask,
          title: cleanTitle,
          deadline: cleanDeadline,
          imageDataUrl: pendingImageBase64,
          completedAt: pendingCompletionDate,
          updatedAt: new Date().toISOString()
        }
      : {
          ...completingTask,
          title: cleanTitle,
          deadline: cleanDeadline,
          updatedAt: new Date().toISOString()
        };

    setIsSavingTask(true);
    setCompleteModalError(null);
    try {
      const saved = await saveArtTaskToFirestore(
        updatedTask,
        cloudIdSet.has(updatedTask.id) ? OperationType.UPDATE : OperationType.CREATE
      );
      syncedIdsRef.current.add(saved.id);
      saveSyncedIds(syncedIdsRef.current);
      setCompletingTask(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('lourde')) {
        setCompleteModalError(msg);
      } else {
        const next = localTasks.map((t) => (t.id === completingTask.id ? updatedTask : t));
        persistLocalTasks(next);
        setLocalTasks(next);
        setCompletingTask(null);
      }
    } finally {
      setIsSavingTask(false);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    const target = tasks.find((t) => t.id === taskId);
    if (target && cloudIdSet.has(target.id)) {
      setIsSavingTask(true);
      try {
        await deleteArtTaskFromFirestore(target);
        syncedIdsRef.current.add(target.id);
        saveSyncedIds(syncedIdsRef.current);
        const next = localTasks.filter((t) => t.id !== taskId);
        persistLocalTasks(next);
        setLocalTasks(next);
        setCompletingTask(null);
        setDetailTask(null);
      } catch {
        setDetailModalError('Impossible de supprimer cette tâche sur le cloud.');
        setCompleteModalError('Impossible de supprimer cette tâche sur le cloud.');
      } finally {
        setIsSavingTask(false);
      }
    } else {
      const next = localTasks.filter((t) => t.id !== taskId);
      persistLocalTasks(next);
      setLocalTasks(next);
      setCompletingTask(null);
      setDetailTask(null);
    }
  };

  // Handlers: Detail / Edit Completed Artwork Modal
  const openDetailModal = (task: ArtTask) => {
    setDetailTask(task);
    setEditTitle(task.title);
    setEditDeadline(task.deadline || '');
    setEditCompletionDate(task.completedAt || getTodayDateString());
    setEditImageBase64(task.imageDataUrl || '');
    setDetailModalError(null);
    setConfirmDeleteDetail(false);
    setIsDraggingDetail(false);
  };

  const handleDetailImageFile = async (file: File | null | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setDetailModalError('Veuillez sélectionner un fichier image valide (PNG, JPG, WEBP, GIF).');
      return;
    }
    setIsProcessingImage(true);
    setDetailModalError(null);
    try {
      const base64 =
        file.type === 'image/svg+xml' || file.type === 'image/gif'
          ? await optimizeImageToBase64(file)
          : await prepareArtTaskDataUrlFromFile(file);
      setEditImageBase64(base64);
    } catch {
      setDetailModalError("Impossible de charger la nouvelle image.");
    } finally {
      setIsProcessingImage(false);
    }
  };

  const handleSaveDetailChanges = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailTask) return;
    const cleanTitle = editTitle.trim();
    if (!cleanTitle) {
      setDetailModalError('Le titre de la tâche ne peut pas être vide.');
      return;
    }
    if (!editCompletionDate) {
      setDetailModalError('La date de réalisation est obligatoire.');
      return;
    }
    const cleanDeadline = editDeadline ? editDeadline.trim() : undefined;
    const imageChanged = Boolean(editImageBase64 && editImageBase64 !== detailTask.imageDataUrl);

    const updatedTask: ArtTask = {
      ...detailTask,
      title: cleanTitle,
      deadline: cleanDeadline,
      imageDataUrl: editImageBase64 || detailTask.imageDataUrl,
      storagePath: imageChanged ? undefined : detailTask.storagePath,
      completedAt: editCompletionDate,
      updatedAt: new Date().toISOString()
    };

    setIsSavingTask(true);
    setDetailModalError(null);
    try {
      const saved = await saveArtTaskToFirestore(
        updatedTask,
        cloudIdSet.has(updatedTask.id) ? OperationType.UPDATE : OperationType.CREATE
      );
      syncedIdsRef.current.add(saved.id);
      saveSyncedIds(syncedIdsRef.current);
      setDetailTask(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('lourde')) {
        setDetailModalError(msg);
      } else {
        const next = localTasks.map((t) => (t.id === detailTask.id ? updatedTask : t));
        persistLocalTasks(next);
        setLocalTasks(next);
        setDetailTask(null);
      }
    } finally {
      setIsSavingTask(false);
    }
  };

  const handleRemoveDetailImage = async () => {
    if (!detailTask) return;
    const cleanTitle = editTitle.trim() || detailTask.title;
    const cleanDeadline = editDeadline ? editDeadline.trim() : undefined;
    const revertedTask: ArtTask = {
      id: detailTask.id,
      title: cleanTitle,
      deadline: cleanDeadline,
      createdAt: detailTask.createdAt,
      updatedAt: new Date().toISOString()
    };

    setIsSavingTask(true);
    setDetailModalError(null);
    try {
      const saved = await saveArtTaskToFirestore(
        revertedTask,
        cloudIdSet.has(revertedTask.id) ? OperationType.UPDATE : OperationType.CREATE
      );
      syncedIdsRef.current.add(saved.id);
      saveSyncedIds(syncedIdsRef.current);
      setDetailTask(null);
    } catch {
      const next = localTasks.map((t) => (t.id === detailTask.id ? revertedTask : t));
      persistLocalTasks(next);
      setLocalTasks(next);
      setDetailTask(null);
    } finally {
      setIsSavingTask(false);
    }
  };

  const todayStr = getTodayDateString();

  return (
    <section
      id="tache-tracker-page"
      className="min-h-screen bg-[#f95e4e] text-white pb-24 pt-6 sm:pt-10"
    >
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Top Header & Subtle Progress Detail */}
        <header className="mb-6">
          <div className="flex flex-col items-center text-center mb-3.5">
            <img
              src="/assets/aistudio/Fichier_5_301x_7d730403.png"
              alt="Symbole Soleil"
              className="w-14 h-14 sm:w-16 sm:h-16 object-contain mb-3 drop-shadow-sm select-none"
              referrerPolicy="no-referrer"
            />
            <h1 className="text-2xl sm:text-4xl font-black text-white tracking-tight">
              Tâches Artistiques
            </h1>
            <p className="text-sm text-white/95 mt-1.5 max-w-xl font-medium mx-auto">
              Met toi au travail monsieur soleil ! Il reste beaucoup à faire
            </p>
          </div>

          {/* Compact Progress Strip (tightly sized to text with zero wasted margins) */}
          <div className="flex flex-col items-center">
            <div className="w-fit max-w-full rounded-lg bg-[#141416]/95 overflow-hidden shadow-md shadow-black/15">
              <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 px-2.5 pt-1 pb-1.5 text-[11px] sm:text-xs tabular-nums">
                <span
                  className={`font-semibold inline-flex items-center gap-1 ${
                    isAllDone ? 'text-emerald-400' : 'text-zinc-200'
                  }`}
                >
                  {isAllDone && <Check className="w-3 h-3 stroke-[2.5]" />}
                  <span>Progression : {progressPercent}% terminée</span>
                </span>
                <span aria-hidden="true" className="text-zinc-600">
                  ·
                </span>
                <span className="text-zinc-300">
                  À faire : <strong className="text-white font-semibold">{pendingCount}</strong>
                </span>
                <span aria-hidden="true" className="text-zinc-600">
                  ·
                </span>
                <span className="text-zinc-300">
                  Terminées :{' '}
                  <strong className={isAllDone ? 'text-emerald-400 font-semibold' : 'text-white font-semibold'}>
                    {completedCount}
                  </strong>
                </span>
              </div>

              <div
                role="progressbar"
                aria-valuenow={progressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                className="w-full h-1 bg-[#26262c]"
              >
                <div
                  className={`h-full transition-all duration-300 ${
                    isAllDone
                      ? 'bg-emerald-500'
                      : 'bg-gradient-to-r from-[#ff8679] to-emerald-400'
                  }`}
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            {storageError && (
              <div className="mt-2 p-2.5 rounded-lg bg-rose-950/60 text-rose-200 text-xs flex items-center gap-2">
                <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <span>{storageError}</span>
              </div>
            )}

            {isSyncingCloud && (
              <div className="mt-2.5 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#141418]/90 text-xs text-emerald-300 font-medium">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Synchronisation des tâches vers le cloud...</span>
              </div>
            )}

            {syncNotice && (
              <div className="mt-2 p-2.5 rounded-lg bg-rose-950/75 text-rose-200 text-xs flex items-center gap-2">
                <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <span>{syncNotice}</span>
              </div>
            )}
          </div>

          {/* Primary Navigation Tabs: Galerie | Frise Annuelle */}
          <div className="mt-6 flex items-center justify-between gap-4 flex-wrap">
            <div
              role="tablist"
              aria-label="Vues du suivi artistique"
              className="inline-flex items-center p-1 rounded-xl bg-[#141416] shadow-lg shadow-black/20"
            >
              <button
                id="tab-tache-galerie"
                type="button"
                role="tab"
                aria-selected={activeTab === 'galerie'}
                onClick={() => setActiveTab('galerie')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'galerie'
                    ? 'bg-[#26262c] text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <LayoutGrid className="w-4 h-4" />
                <span>Galerie</span>
              </button>

              <button
                id="tab-tache-frise"
                type="button"
                role="tab"
                aria-selected={activeTab === 'frise'}
                onClick={() => setActiveTab('frise')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'frise'
                    ? 'bg-[#26262c] text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <CalendarRange className="w-4 h-4" />
                <span>Frise Annuelle</span>
              </button>
            </div>

            {/* Quick Filters (only shown on Galerie tab) */}
            {activeTab === 'galerie' && (
              <div className="inline-flex items-center p-1 rounded-xl bg-[#141416] shadow-lg shadow-black/20">
                <button
                  type="button"
                  onClick={() => setGalleryFilter('all')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                    galleryFilter === 'all'
                      ? 'bg-[#26262c] text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Tout ({totalCount})
                </button>
                <button
                  type="button"
                  onClick={() => setGalleryFilter('todo')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                    galleryFilter === 'todo'
                      ? 'bg-[#26262c] text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  À faire ({pendingCount})
                </button>
                <button
                  type="button"
                  onClick={() => setGalleryFilter('done')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                    galleryFilter === 'done'
                      ? 'bg-emerald-600/25 text-emerald-300'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Terminées ({completedCount})
                </button>
              </div>
            )}
          </div>

          {/* Centered Round '+' Add Task Button below Tabs & Filters row */}
          <div className="mt-5 flex justify-center">
            <button
              id="btn-add-art-task"
              type="button"
              onClick={openAddModal}
              aria-label="Ajouter une tâche"
              title="Ajouter une tâche"
              className="w-14 h-14 rounded-full bg-white hover:bg-zinc-100 active:scale-95 text-zinc-950 flex items-center justify-center shadow-2xl shadow-black/30 hover:scale-105 transition-all cursor-pointer"
            >
              <Plus className="w-7 h-7 stroke-[2.75]" />
            </button>
          </div>
        </header>

        {/* ============================================================
            TAB 1 : GALERIE (Instagram Grid)
           ============================================================ */}
        {activeTab === 'galerie' && (
          <div>
            {filteredTasks.length === 0 ? (
              <div className="rounded-2xl bg-[#141416] py-14 px-6 text-center flex flex-col items-center justify-center shadow-xl shadow-black/20">
                <div className="w-14 h-14 rounded-2xl bg-[#1e1e24] flex items-center justify-center text-zinc-400 mb-4">
                  <ImageIcon className="w-7 h-7" />
                </div>
                <h2 className="text-lg font-bold text-white mb-1.5">
                  {totalCount === 0
                    ? 'Aucune tâche artistique enregistrée'
                    : galleryFilter === 'todo'
                    ? 'Toutes vos tâches sont terminées'
                    : 'Aucune œuvre terminée pour le moment'}
                </h2>
                <p className="text-sm text-zinc-400 max-w-md">
                  {totalCount === 0
                    ? 'Appuyez sur le bouton « + » ci-dessus pour ajouter votre première case grise à illustrer.'
                    : galleryFilter === 'todo'
                    ? 'Toutes vos cases sont illustrées. Appuyez sur « + » pour continuer votre série.'
                    : 'Cliquez sur une case grise pour y déposer votre première illustration terminée.'}
                </p>
              </div>
            ) : (
              <div
                id="tache-instagram-grid"
                className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-3 gap-0.5 sm:gap-1 -mx-2 sm:mx-0"
              >
                {filteredTasks.map((task) => {
                  const isDone = Boolean(task.imageDataUrl);
                  const isOverdue = Boolean(!isDone && task.deadline && task.deadline < todayStr);

                  if (isDone) {
                    return (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => openDetailModal(task)}
                        className="group relative aspect-square w-full overflow-hidden rounded-none bg-[#2b2b32] cursor-pointer focus:outline-none text-left"
                        title={`${task.title} — Réalisée le ${formatDateFr(task.completedAt)}`}
                      >
                        <img
                          src={task.imageDataUrl}
                          alt={task.title}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                          referrerPolicy="no-referrer"
                        />

                        {/* Green Checkmark in Top-Right Corner */}
                        <span
                          aria-label="Tâche terminée"
                          className="absolute top-2 right-2 w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-lg z-10"
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </span>

                        {/* Subtle Hover Info Scrim */}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex flex-col justify-end p-2.5 sm:p-3">
                          <span className="text-xs sm:text-sm font-bold text-white line-clamp-2 leading-snug">
                            {task.title}
                          </span>
                          {task.completedAt && (
                            <span className="text-[11px] text-emerald-300 mt-0.5 tabular-nums">
                              {formatDateFr(task.completedAt)}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  }

                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => openCompleteModal(task)}
                      className="group relative aspect-square w-full rounded-none bg-[#32323a] hover:bg-[#3d3d47] transition-colors p-3 sm:p-6 flex flex-col items-center justify-center text-center cursor-pointer overflow-hidden"
                      title={`Cliquer pour ajouter l'image de : ${task.title}`}
                    >
                      <span className="text-xs sm:text-base font-semibold text-white leading-snug line-clamp-4 break-words">
                        {task.title}
                      </span>

                      {task.deadline && (
                        <span
                          className={`mt-2 text-[10px] sm:text-[11px] font-medium tabular-nums ${
                            isOverdue ? 'text-rose-300' : 'text-zinc-300'
                          }`}
                        >
                          {formatDateFr(task.deadline)}
                        </span>
                      )}

                      <span className="mt-2 inline-flex items-center gap-1 text-[10px] text-zinc-300 opacity-0 group-hover:opacity-100 transition-opacity">
                        <Upload className="w-3 h-3" />
                        <span className="hidden sm:inline">Ajouter image</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ============================================================
            TAB 2 : FRISE ANNUELLE (Interactive Zoomable Timetoast Timeline)
           ============================================================ */}
        {activeTab === 'frise' && (
          <AnnualTimelineView
            tasks={tasks}
            selectedYear={selectedYear}
            onSelectYear={setSelectedYear}
            onSelectTask={openDetailModal}
          />
        )}
      </div>

      {/* ============================================================
          MODAL 1 : AJOUTER UNE TÂCHE
         ============================================================ */}
      {isAddModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => setIsAddModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#141418] p-6 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-white">Nouvelle tâche artistique</h2>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-2 rounded-lg bg-[#202026] hover:bg-[#2a2a32] text-zinc-400 hover:text-white cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateTask} className="space-y-4">
              <div>
                <label
                  htmlFor="art-task-title-input"
                  className="block text-xs font-semibold text-zinc-300 mb-1.5"
                >
                  Titre de la tâche *
                </label>
                <input
                  id="art-task-title-input"
                  type="text"
                  value={newTitle}
                  onChange={(e) => {
                    setNewTitle(e.target.value);
                    if (addFormError) setAddFormError(null);
                  }}
                  placeholder="Ex : illustration mami wata à faire"
                  autoFocus
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#1e1e24] text-white placeholder-zinc-500 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="art-task-deadline-input"
                  className="block text-xs font-semibold text-zinc-300 mb-1.5"
                >
                  Deadline (optionnel)
                </label>
                <input
                  id="art-task-deadline-input"
                  type="date"
                  value={newDeadline}
                  onChange={(e) => setNewDeadline(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#1e1e24] text-white text-sm"
                />
              </div>

              {addFormError && (
                <p className="text-xs text-rose-400 font-medium">{addFormError}</p>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-[#202026] hover:bg-[#2a2a32] text-zinc-300 text-xs font-semibold cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isSavingTask}
                  className="px-5 py-2.5 rounded-xl bg-[#ff8679] hover:bg-[#eb6e60] text-zinc-950 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {isSavingTask ? 'Enregistrement...' : 'Créer la tâche'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================
          MODAL 2 : COMPLÉTER UNE CASE GRISE (UPLOAD / DRAG & DROP + DATE)
         ============================================================ */}
      {completingTask && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => setCompletingTask(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-[#141418] p-6 text-white shadow-2xl max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 mb-5">
              <h2 className="text-lg font-bold text-white leading-snug">
                Modifier ou valider la tâche
              </h2>
              <button
                type="button"
                onClick={() => setCompletingTask(null)}
                className="p-2 rounded-lg bg-[#202026] hover:bg-[#2a2a32] text-zinc-400 hover:text-white cursor-pointer shrink-0"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmCompleteTask} className="space-y-4">
              {/* Editable Title & Deadline */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="pending-task-title-input"
                    className="block text-xs font-semibold text-zinc-300 mb-1.5"
                  >
                    Titre de la tâche *
                  </label>
                  <input
                    id="pending-task-title-input"
                    type="text"
                    required
                    value={pendingTitle}
                    onChange={(e) => {
                      setPendingTitle(e.target.value);
                      if (completeModalError) setCompleteModalError(null);
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#1e1e24] text-white text-sm font-medium"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="pending-task-deadline-input"
                    className="block text-xs font-semibold text-zinc-300 mb-1.5"
                  >
                    Deadline (optionnel)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="pending-task-deadline-input"
                      type="date"
                      value={pendingDeadline}
                      onChange={(e) => setPendingDeadline(e.target.value)}
                      className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#1e1e24] text-white text-sm"
                    />
                    {pendingDeadline && (
                      <button
                        type="button"
                        onClick={() => setPendingDeadline('')}
                        title="Effacer la deadline"
                        aria-label="Effacer la deadline"
                        className="p-2.5 rounded-xl bg-[#202026] hover:bg-[#2a2a32] text-zinc-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Drag & Drop / File Upload Zone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingComplete(true);
                }}
                onDragLeave={() => setIsDraggingComplete(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingComplete(false);
                  const file = e.dataTransfer.files?.[0];
                  handlePendingImageFile(file);
                }}
                onClick={() => completeFileInputRef.current?.click()}
                className={`relative rounded-xl p-5 text-center cursor-pointer transition-colors ${
                  isDraggingComplete ? 'bg-[#282832]' : 'bg-[#1c1c22] hover:bg-[#222229]'
                }`}
              >
                <input
                  ref={completeFileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handlePendingImageFile(e.target.files?.[0])}
                />

                {pendingImageBase64 ? (
                  <div className="flex flex-col items-center gap-3">
                    <div className="relative inline-block">
                      <img
                        src={pendingImageBase64}
                        alt="Aperçu"
                        className="w-44 h-44 object-cover rounded-xl shadow-lg"
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPendingImageBase64('');
                          if (completeFileInputRef.current) {
                            completeFileInputRef.current.value = '';
                          }
                        }}
                        aria-label="Retirer l'image sélectionnée"
                        title="Retirer l'image"
                        className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-black/85 hover:bg-rose-600 text-white flex items-center justify-center shadow-lg transition-colors cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5 stroke-[2.5]" />
                      </button>
                    </div>
                    <span className="text-xs text-zinc-400">
                      Cliquer ou glisser une autre image pour remplacer
                    </span>
                  </div>
                ) : (
                  <div className="py-5 flex flex-col items-center gap-2">
                    <div className="w-11 h-11 rounded-xl bg-[#26262f] flex items-center justify-center text-[#ff8679]">
                      <Upload className="w-5 h-5" />
                    </div>
                    <p className="text-sm font-semibold text-white">
                      {isProcessingImage
                        ? "Chargement de l'image..."
                        : 'Importer ou déposer une image (pour terminer)'}
                    </p>
                    <p className="text-xs text-zinc-400">
                      PNG, JPG, WEBP — ou modifie simplement le titre ci-dessus
                    </p>
                  </div>
                )}
              </div>

              {/* Completion Date (shown when an image is attached) */}
              {pendingImageBase64 && (
                <div>
                  <label
                    htmlFor="complete-task-date-input"
                    className="block text-xs font-semibold text-zinc-300 mb-1.5"
                  >
                    Date de réalisation *
                  </label>
                  <div className="relative">
                    <input
                      id="complete-task-date-input"
                      type="date"
                      required
                      value={pendingCompletionDate}
                      onChange={(e) => setPendingCompletionDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#1e1e24] text-white text-sm"
                    />
                  </div>
                </div>
              )}

              {completeModalError && (
                <p className="text-xs text-rose-400 font-medium">{completeModalError}</p>
              )}

              <div className="flex items-center justify-between gap-3 pt-2">
                {!confirmDeletePending ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDeletePending(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#202026] hover:bg-rose-950/60 text-zinc-400 hover:text-rose-300 text-xs font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Supprimer</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleDeleteTask(completingTask.id)}
                      className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                    >
                      Confirmer
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeletePending(false)}
                      className="px-2.5 py-2 rounded-xl bg-[#202026] text-zinc-300 text-xs cursor-pointer"
                    >
                      Annuler
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCompletingTask(null)}
                    className="px-4 py-2.5 rounded-xl bg-[#202026] hover:bg-[#2a2a32] text-zinc-300 text-xs font-semibold cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={isProcessingImage || isSavingTask}
                    className={`px-5 py-2.5 rounded-xl text-zinc-950 text-xs font-bold cursor-pointer disabled:opacity-50 ${
                      pendingImageBase64
                        ? 'bg-emerald-500 hover:bg-emerald-400'
                        : 'bg-[#ff8679] hover:bg-[#eb6e60]'
                    }`}
                  >
                    {isSavingTask
                      ? 'Synchronisation...'
                      : pendingImageBase64
                      ? 'Valider la tâche'
                      : 'Enregistrer'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================
          MODAL 3 : DÉTAILS & ÉDITION D'UNE ŒUVRE TERMINÉE
         ============================================================ */}
      {detailTask && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm"
          onClick={() => setDetailTask(null)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl bg-[#141418] overflow-hidden text-white shadow-2xl max-h-[92vh] flex flex-col md:flex-row"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Left Artwork Image + Replace Drag/Drop */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingDetail(true);
              }}
              onDragLeave={() => setIsDraggingDetail(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingDetail(false);
                const file = e.dataTransfer.files?.[0];
                handleDetailImageFile(file);
              }}
              className="relative md:w-1/2 aspect-square md:aspect-auto bg-[#0d0d10] flex items-center justify-center overflow-hidden shrink-0"
            >
              <img
                src={editImageBase64 || detailTask.imageDataUrl}
                alt={editTitle || detailTask.title}
                className={`w-full h-full object-cover ${isDraggingDetail ? 'opacity-60' : ''}`}
                referrerPolicy="no-referrer"
              />

              <button
                type="button"
                onClick={handleRemoveDetailImage}
                aria-label="Supprimer l'image et remettre la tâche en texte"
                title="Supprimer l'image"
                className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/75 hover:bg-rose-600 text-white flex items-center justify-center shadow-lg backdrop-blur-md transition-colors cursor-pointer z-10"
              >
                <X className="w-4 h-4 stroke-[2.5]" />
              </button>

              <input
                ref={detailFileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleDetailImageFile(e.target.files?.[0])}
              />

              <button
                type="button"
                onClick={() => detailFileInputRef.current?.click()}
                className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-black/75 hover:bg-black text-white text-xs font-semibold backdrop-blur-md cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Changer l&apos;image</span>
              </button>
            </div>

            {/* Right Details & Edit Form */}
            <div className="flex-1 p-5 sm:p-6 overflow-y-auto flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-4">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                    <Check className="w-4 h-4 stroke-[2.5]" />
                    <span>Tâche terminée</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setDetailTask(null)}
                    className="p-1.5 rounded-lg bg-[#202026] hover:bg-[#2a2a32] text-zinc-400 hover:text-white cursor-pointer"
                    aria-label="Fermer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form id="edit-completed-task-form" onSubmit={handleSaveDetailChanges} className="space-y-4">
                  <div>
                    <label
                      htmlFor="detail-task-title"
                      className="block text-xs font-semibold text-zinc-400 mb-1.5"
                    >
                      Titre de l&apos;œuvre
                    </label>
                    <input
                      id="detail-task-title"
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl bg-[#1e1e24] text-white text-sm font-medium"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="detail-task-deadline"
                      className="block text-xs font-semibold text-zinc-400 mb-1.5"
                    >
                      Deadline initiale
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="detail-task-deadline"
                        type="date"
                        value={editDeadline}
                        onChange={(e) => setEditDeadline(e.target.value)}
                        className="flex-1 px-3.5 py-2 rounded-xl bg-[#1e1e24] text-white text-sm"
                      />
                      {editDeadline && (
                        <button
                          type="button"
                          onClick={() => setEditDeadline('')}
                          title="Effacer la deadline"
                          aria-label="Effacer la deadline"
                          className="p-2 rounded-xl bg-[#202026] hover:bg-[#2a2a32] text-zinc-400 hover:text-white cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="detail-task-completed-at"
                      className="block text-xs font-semibold text-zinc-400 mb-1.5"
                    >
                      Date de réalisation *
                    </label>
                    <input
                      id="detail-task-completed-at"
                      type="date"
                      required
                      value={editCompletionDate}
                      onChange={(e) => setEditCompletionDate(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl bg-[#1e1e24] text-white text-sm"
                    />
                  </div>

                  {detailModalError && (
                    <p className="text-xs text-rose-400 font-medium">{detailModalError}</p>
                  )}
                </form>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3">
                {!confirmDeleteDetail ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteDetail(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#202026] hover:bg-rose-950/60 text-zinc-400 hover:text-rose-300 text-xs font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Supprimer</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleDeleteTask(detailTask.id)}
                      className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                    >
                      Confirmer
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteDetail(false)}
                      className="px-2.5 py-2 rounded-xl bg-[#202026] text-zinc-300 text-xs cursor-pointer"
                    >
                      Non
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  form="edit-completed-task-form"
                  disabled={isProcessingImage || isSavingTask}
                  className="px-4 py-2.5 rounded-xl bg-[#ff8679] hover:bg-[#eb6e60] text-zinc-950 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {isSavingTask ? 'Enregistrement...' : 'Enregistrer'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

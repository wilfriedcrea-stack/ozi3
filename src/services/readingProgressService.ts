import { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  deleteDoc
} from 'firebase/firestore';
import { db } from '../lib/firebase';

export interface ReadingProgressEntry {
  seriesId: string;
  seriesTitle?: string;
  seriesSlug?: string;
  coverUrl?: string;
  chapterId: string;
  chapterNumber: number;
  chapterTitle?: string;
  scrollPercent: number;
  pageIndex: number;
  totalPages: number;
  isCompleted: boolean;
  updatedAt: string;
}

const STORAGE_KEY = 'ozi_reading_progress_v1';
const MAX_ENTRIES = 50;
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const CLOUD_WRITE_DEBOUNCE_MS = 2500;

type Listener = () => void;
const listeners = new Set<Listener>();
const cloudTimers = new Map<string, number>();
const pendingCloudWrites = new Map<string, { uid: string; entry: ReadingProgressEntry }>();
const syncedUids = new Set<string>();

function notifyListeners(): void {
  listeners.forEach((fn) => fn());
}

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function sanitizeCoverUrl(raw?: string): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000) return '';
  if (/^(https?:\/\/|\/)/i.test(trimmed)) return trimmed;
  return '';
}

function normalizeEntry(entry: ReadingProgressEntry): ReadingProgressEntry {
  const scrollPercent = Math.round(clamp(entry.scrollPercent, 0, 100));
  const totalPages = Math.round(clamp(entry.totalPages, 0, 5000));
  const pageIndex = Math.round(
    clamp(entry.pageIndex, 0, totalPages > 0 ? totalPages - 1 : 5000)
  );
  const chapterNumber = clamp(entry.chapterNumber, 0, 100000);
  const isCompleted =
    Boolean(entry.isCompleted) ||
    scrollPercent >= 95 ||
    (totalPages > 1 && pageIndex >= totalPages - 1);

  return {
    seriesId: String(entry.seriesId || '').slice(0, 128),
    seriesTitle: entry.seriesTitle ? String(entry.seriesTitle).slice(0, 200) : '',
    seriesSlug: entry.seriesSlug ? String(entry.seriesSlug).slice(0, 160) : '',
    coverUrl: sanitizeCoverUrl(entry.coverUrl),
    chapterId: String(entry.chapterId || '').slice(0, 128),
    chapterNumber,
    chapterTitle: entry.chapterTitle ? String(entry.chapterTitle).slice(0, 200) : '',
    scrollPercent,
    pageIndex,
    totalPages,
    isCompleted,
    updatedAt: entry.updatedAt || new Date().toISOString()
  };
}

function readLocalMap(): Record<string, ReadingProgressEntry> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as Record<string, ReadingProgressEntry>;
  } catch {
    return {};
  }
}

function writeLocalMap(map: Record<string, ReadingProgressEntry>): void {
  try {
    const sorted = Object.values(map)
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
      .slice(0, MAX_ENTRIES);
    const trimmed: Record<string, ReadingProgressEntry> = {};
    for (const item of sorted) {
      if (item && item.seriesId) trimmed[item.seriesId] = item;
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function getReadingProgressMap(): Record<string, ReadingProgressEntry> {
  return readLocalMap();
}

export function getSeriesReadingProgress(seriesId?: string | null): ReadingProgressEntry | null {
  if (!seriesId) return null;
  const map = readLocalMap();
  return map[seriesId] || null;
}

export function getRecentReadingProgress(maxCount = 8): ReadingProgressEntry[] {
  return Object.values(readLocalMap())
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
    .slice(0, maxCount);
}

async function writeEntryToCloud(uid: string, entry: ReadingProgressEntry): Promise<void> {
  if (!SAFE_ID_RE.test(uid) || !SAFE_ID_RE.test(entry.seriesId) || !SAFE_ID_RE.test(entry.chapterId)) {
    return;
  }

  try {
    const ref = doc(db, 'users', uid, 'reading_progress', entry.seriesId);
    await setDoc(ref, {
      seriesId: entry.seriesId,
      seriesTitle: entry.seriesTitle || '',
      seriesSlug: entry.seriesSlug || '',
      coverUrl: sanitizeCoverUrl(entry.coverUrl),
      chapterId: entry.chapterId,
      chapterNumber: entry.chapterNumber,
      chapterTitle: entry.chapterTitle || '',
      scrollPercent: entry.scrollPercent,
      pageIndex: entry.pageIndex,
      totalPages: entry.totalPages,
      isCompleted: entry.isCompleted,
      updatedAt: entry.updatedAt
    });
  } catch {
    // Keep localStorage copy silently if offline or user doc is not initialized yet
  }
}

function scheduleCloudWrite(uid: string, entry: ReadingProgressEntry, immediate = false): void {
  const key = `${uid}:${entry.seriesId}`;
  pendingCloudWrites.set(key, { uid, entry });

  const existingTimer = cloudTimers.get(key);
  if (existingTimer !== undefined) {
    window.clearTimeout(existingTimer);
    cloudTimers.delete(key);
  }

  if (immediate) {
    pendingCloudWrites.delete(key);
    void writeEntryToCloud(uid, entry);
    return;
  }

  const timerId = window.setTimeout(() => {
    cloudTimers.delete(key);
    const pending = pendingCloudWrites.get(key);
    pendingCloudWrites.delete(key);
    if (pending) {
      void writeEntryToCloud(pending.uid, pending.entry);
    }
  }, CLOUD_WRITE_DEBOUNCE_MS);
  cloudTimers.set(key, timerId);
}

export function flushReadingProgressToCloud(): void {
  cloudTimers.forEach((timerId) => window.clearTimeout(timerId));
  cloudTimers.clear();
  pendingCloudWrites.forEach(({ uid, entry }) => {
    void writeEntryToCloud(uid, entry);
  });
  pendingCloudWrites.clear();
}

export function saveReadingProgress(
  input: Omit<ReadingProgressEntry, 'updatedAt' | 'isCompleted'> & { isCompleted?: boolean },
  options?: { uid?: string | null; immediate?: boolean }
): ReadingProgressEntry {
  const normalized = normalizeEntry({
    ...input,
    isCompleted: Boolean(input.isCompleted),
    updatedAt: new Date().toISOString()
  });

  const map = readLocalMap();
  const prev = map[normalized.seriesId];

  // Skip no-op updates when chapter and rounded progress haven't moved meaningfully
  if (
    prev &&
    prev.chapterId === normalized.chapterId &&
    prev.pageIndex === normalized.pageIndex &&
    Math.abs(prev.scrollPercent - normalized.scrollPercent) < 2 &&
    prev.isCompleted === normalized.isCompleted &&
    !options?.immediate
  ) {
    return prev;
  }

  map[normalized.seriesId] = normalized;
  writeLocalMap(map);
  notifyListeners();

  if (options?.uid) {
    scheduleCloudWrite(options.uid, normalized, Boolean(options.immediate));
  }

  return normalized;
}

export async function removeReadingProgress(
  seriesId: string,
  uid?: string | null
): Promise<void> {
  const map = readLocalMap();
  if (map[seriesId]) {
    delete map[seriesId];
    writeLocalMap(map);
    notifyListeners();
  }

  if (uid && SAFE_ID_RE.test(uid) && SAFE_ID_RE.test(seriesId)) {
    try {
      await deleteDoc(doc(db, 'users', uid, 'reading_progress', seriesId));
    } catch {
      // Ignore network/permission errors on cleanup
    }
  }
}

export async function syncReadingProgressFromCloud(uid: string): Promise<void> {
  if (!uid || !SAFE_ID_RE.test(uid) || syncedUids.has(uid)) return;
  syncedUids.add(uid);

  try {
    const q = query(
      collection(db, 'users', uid, 'reading_progress'),
      orderBy('updatedAt', 'desc'),
      limit(MAX_ENTRIES)
    );
    const snap = await getDocs(q);
    if (snap.empty) return;

    const merged = readLocalMap();
    let changed = false;

    snap.forEach((docSnap) => {
      const data = docSnap.data() as ReadingProgressEntry;
      if (!data || !data.seriesId || !data.chapterId) return;
      const normalized = normalizeEntry(data);
      const local = merged[normalized.seriesId];
      if (!local || (normalized.updatedAt || '') > (local.updatedAt || '')) {
        merged[normalized.seriesId] = normalized;
        changed = true;
      }
    });

    if (changed) {
      writeLocalMap(merged);
      notifyListeners();
    }
  } catch {
    syncedUids.delete(uid);
  }
}

export function resetReadingProgressSyncFlag(): void {
  syncedUids.clear();
}

export function subscribeReadingProgress(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useReadingProgressMap(): Record<string, ReadingProgressEntry> {
  const [map, setMap] = useState<Record<string, ReadingProgressEntry>>(() => readLocalMap());

  useEffect(() => {
    const sync = () => setMap(readLocalMap());
    const unsub = subscribeReadingProgress(sync);
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) sync();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      unsub();
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  return map;
}

export function useSeriesReadingProgress(seriesId?: string | null): ReadingProgressEntry | null {
  const map = useReadingProgressMap();
  if (!seriesId) return null;
  return map[seriesId] || null;
}

export function getDisplayProgressPercent(entry: ReadingProgressEntry | null | undefined): number {
  if (!entry) return 0;
  if (entry.isCompleted) return 100;
  if (entry.totalPages > 1) {
    return Math.round(clamp(((entry.pageIndex + 1) / entry.totalPages) * 100, 0, 100));
  }
  return Math.round(clamp(entry.scrollPercent, 0, 100));
}

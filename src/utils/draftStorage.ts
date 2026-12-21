import {
  AmbientAudioConfig,
  Series,
  SeriesGenre,
  SeriesShopItem,
  SeriesStatus
} from '../types';

export interface WorkDraft {
  draftKey: string;
  seriesId: string | null;
  updatedAt: string;
  format: 'webtoon' | 'manga' | 'roman';
  title: string;
  author: string;
  artist: string;
  authorPhotoUrl: string;
  authorBio: string;
  authorQuote: string;
  showAuthorBio?: boolean;
  showAuthorQuote?: boolean;
  genre: SeriesGenre;
  country: string;
  releaseYear: number;
  ageRating: Series['ageRating'];
  status: SeriesStatus;
  isExclusive: boolean;
  synopsis: string;
  coverUrl: string;
  mobileCoverUrl?: string;
  bannerUrl: string;
  tagsInput: string;
  shopArticles: SeriesShopItem[];
}

export interface ChapterDraft {
  draftKey: string;
  seriesId: string;
  chapterId: string | null;
  updatedAt: string;
  chapterNumber: number;
  title: string;
  summary: string;
  isFree: boolean;
  coinsRequired: number;
  readTimeMinutes: number;
  novelContent: string;
  pages: string[];
  thumbnailUrl: string;
  audioConfig: AmbientAudioConfig;
  customAudioUrl: string;
}

const NEW_WORK_DRAFT_KEY = 'ozi_work_draft_new_v1';
const EDIT_WORK_DRAFT_PREFIX = 'ozi_work_draft_edit_v1_';
const CHAPTER_DRAFT_PREFIX = 'ozi_chapter_draft_v1_';
const DRAFT_EVENT_NAME = 'ozi-drafts-changed';

export const DEFAULT_COVER_URL =
  'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=800&q=80';
export const DEFAULT_BANNER_URL =
  'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1200&q=80';

export function getWorkDraftKey(seriesId?: string | null): string {
  return seriesId ? `${EDIT_WORK_DRAFT_PREFIX}${seriesId}` : NEW_WORK_DRAFT_KEY;
}

export function getChapterDraftKey(seriesId: string, chapterId?: string | null): string {
  return `${CHAPTER_DRAFT_PREFIX}${seriesId}_${chapterId || 'new'}`;
}

function emitDraftChange(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DRAFT_EVENT_NAME));
  }
}

export function subscribeToDraftChanges(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => callback();
  window.addEventListener(DRAFT_EVENT_NAME, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(DRAFT_EVENT_NAME, handler);
    window.removeEventListener('storage', handler);
  };
}

export function hasMeaningfulNewWorkDraft(
  data: Omit<WorkDraft, 'draftKey' | 'seriesId' | 'updatedAt'>,
  defaultAuthorQuote: string
): boolean {
  const hasText =
    data.title.trim().length > 0 ||
    data.author.trim().length > 0 ||
    data.artist.trim().length > 0 ||
    data.authorPhotoUrl.trim().length > 0 ||
    data.authorBio.trim().length > 0 ||
    data.synopsis.trim().length > 0 ||
    data.shopArticles.length > 0;

  const hasCustomMedia =
    (data.coverUrl.trim().length > 0 && data.coverUrl.trim() !== DEFAULT_COVER_URL) ||
    ((data.mobileCoverUrl || '').trim().length > 0) ||
    (data.bannerUrl.trim().length > 0 && data.bannerUrl.trim() !== DEFAULT_BANNER_URL);

  const hasCustomQuote =
    data.authorQuote.trim().length > 0 && data.authorQuote.trim() !== defaultAuthorQuote;

  const hasCustomTags =
    data.tagsInput.trim() !== '' &&
    data.tagsInput.trim() !== 'Afro-Futurisme, Webtoon, Épique' &&
    data.tagsInput.trim() !== 'Manga, Action, Chapitres' &&
    data.tagsInput.trim() !== 'Roman, Littérature, Chapitres';

  const hasCustomMeta =
    data.format === 'roman' ||
    data.format === 'manga' ||
    data.genre !== 'Action & Shonen' ||
    data.status !== 'ongoing' ||
    data.ageRating !== 'Tous publics';

  return hasText || hasCustomMedia || hasCustomQuote || hasCustomTags || hasCustomMeta;
}

export function saveWorkDraft(
  seriesId: string | null,
  data: Omit<WorkDraft, 'draftKey' | 'seriesId' | 'updatedAt'>
): WorkDraft | null {
  try {
    const draftKey = getWorkDraftKey(seriesId);
    const payload: WorkDraft = {
      ...data,
      draftKey,
      seriesId,
      updatedAt: new Date().toISOString()
    };
    localStorage.setItem(draftKey, JSON.stringify(payload));
    emitDraftChange();
    return payload;
  } catch {
    return null;
  }
}

export function loadWorkDraft(seriesId?: string | null): WorkDraft | null {
  try {
    const raw = localStorage.getItem(getWorkDraftKey(seriesId || null));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed as WorkDraft;
  } catch {
    return null;
  }
}

export function clearWorkDraft(seriesId?: string | null): void {
  try {
    localStorage.removeItem(getWorkDraftKey(seriesId || null));
    emitDraftChange();
  } catch {}
}

export function saveChapterDraft(
  seriesId: string,
  chapterId: string | null,
  data: Omit<ChapterDraft, 'draftKey' | 'seriesId' | 'chapterId' | 'updatedAt'>
): ChapterDraft | null {
  try {
    const draftKey = getChapterDraftKey(seriesId, chapterId);
    const payload: ChapterDraft = {
      ...data,
      draftKey,
      seriesId,
      chapterId,
      updatedAt: new Date().toISOString()
    };
    localStorage.setItem(draftKey, JSON.stringify(payload));
    emitDraftChange();
    return payload;
  } catch {
    return null;
  }
}

export function loadChapterDraft(seriesId: string, chapterId?: string | null): ChapterDraft | null {
  try {
    const raw = localStorage.getItem(getChapterDraftKey(seriesId, chapterId || null));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed as ChapterDraft;
  } catch {
    return null;
  }
}

export function clearChapterDraft(seriesId: string, chapterId?: string | null): void {
  try {
    localStorage.removeItem(getChapterDraftKey(seriesId, chapterId || null));
    emitDraftChange();
  } catch {}
}

export function listChapterDrafts(): ChapterDraft[] {
  const results: ChapterDraft[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(CHAPTER_DRAFT_PREFIX)) {
        const raw = localStorage.getItem(key);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.seriesId) {
            results.push(parsed as ChapterDraft);
          }
        }
      }
    }
  } catch {}
  return results.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

export function formatDraftTime(isoString?: string | null): string {
  if (!isoString) return '';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch {
    return '';
  }
}

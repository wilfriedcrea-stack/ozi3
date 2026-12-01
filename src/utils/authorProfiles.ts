import { Artist, Series } from '../types';

export interface SavedAuthorProfile {
  key: string;
  name: string;
  artist: string;
  photoUrl: string;
  bio: string;
  quote: string;
  worksCount: number;
  updatedAt: string;
}

const SAVED_AUTHORS_STORAGE_KEY = 'ozi_dashboard_saved_authors_v1';

function normalizeAuthorKey(name: string): string {
  return (name || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function isPlaceholderAuthor(name: string): boolean {
  const key = normalizeAuthorKey(name);
  return !key || key === 'auteur ozi';
}

function readStoredAuthors(): SavedAuthorProfile[] {
  try {
    const raw = localStorage.getItem(SAVED_AUTHORS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedAuthorProfile =>
        Boolean(item && typeof item.name === 'string' && !isPlaceholderAuthor(item.name))
    );
  } catch {
    return [];
  }
}

export function saveAuthorProfileToDirectory(input: {
  name: string;
  artist?: string;
  photoUrl?: string;
  bio?: string;
  quote?: string;
}): void {
  const cleanName = (input.name || '').trim();
  if (isPlaceholderAuthor(cleanName)) return;

  const key = normalizeAuthorKey(cleanName);
  const existingList = readStoredAuthors();
  const prev = existingList.find((a) => normalizeAuthorKey(a.name) === key);

  const nextEntry: SavedAuthorProfile = {
    key,
    name: cleanName,
    artist: (input.artist || '').trim() || prev?.artist || cleanName,
    photoUrl: (input.photoUrl || '').trim() || prev?.photoUrl || '',
    bio: (input.bio || '').trim() || prev?.bio || '',
    quote: (input.quote || '').trim() || prev?.quote || '',
    worksCount: prev?.worksCount || 1,
    updatedAt: new Date().toISOString()
  };

  const filtered = existingList.filter((a) => normalizeAuthorKey(a.name) !== key);
  const updated = [nextEntry, ...filtered];

  try {
    localStorage.setItem(SAVED_AUTHORS_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // ignore quota errors
  }
}

export function getSavedAuthorProfiles(
  seriesList: Series[],
  artistsList: Artist[] = []
): SavedAuthorProfile[] {
  const map = new Map<string, SavedAuthorProfile>();

  // 1. Seed from saved local directory first
  for (const stored of readStoredAuthors()) {
    const key = normalizeAuthorKey(stored.name);
    if (isPlaceholderAuthor(stored.name)) continue;
    map.set(key, {
      key,
      name: stored.name.trim(),
      artist: (stored.artist || '').trim() || stored.name.trim(),
      photoUrl: (stored.photoUrl || '').trim(),
      bio: (stored.bio || '').trim(),
      quote: (stored.quote || '').trim(),
      worksCount: 0,
      updatedAt: stored.updatedAt || ''
    });
  }

  // 2. Collect & enrich from all existing series (newest first so latest non-empty details win)
  const sortedSeries = [...(seriesList || [])].sort((a, b) => {
    const ta = new Date(a.updatedAt || 0).getTime() || 0;
    const tb = new Date(b.updatedAt || 0).getTime() || 0;
    return tb - ta;
  });

  for (const s of sortedSeries) {
    const rawName = (s.author || '').trim();
    if (isPlaceholderAuthor(rawName)) continue;
    const key = normalizeAuthorKey(rawName);
    const existing = map.get(key);

    const seriesPhoto = (s.authorPhotoUrl || '').trim();
    const seriesBio = (s.authorBio || '').trim();
    const seriesQuote = (s.authorQuote || '').trim();
    const seriesArtist = (s.artist || '').trim();

    if (!existing) {
      map.set(key, {
        key,
        name: rawName,
        artist: seriesArtist || rawName,
        photoUrl: seriesPhoto,
        bio: seriesBio,
        quote: seriesQuote,
        worksCount: 1,
        updatedAt: s.updatedAt || ''
      });
    } else {
      map.set(key, {
        ...existing,
        artist: existing.artist || seriesArtist || rawName,
        photoUrl: existing.photoUrl || seriesPhoto,
        bio: existing.bio || seriesBio,
        quote: existing.quote || seriesQuote,
        worksCount: existing.worksCount + 1,
        updatedAt: existing.updatedAt || s.updatedAt || ''
      });
    }
  }

  // 3. Fallback enrichment from dedicated artists collection if matching name exists
  for (const artist of artistsList || []) {
    const rawName = (artist.name || '').trim();
    if (isPlaceholderAuthor(rawName)) continue;
    const key = normalizeAuthorKey(rawName);
    const existing = map.get(key);
    if (existing) {
      map.set(key, {
        ...existing,
        photoUrl: existing.photoUrl || (artist.photoUrl || '').trim(),
        bio: existing.bio || (artist.bio || '').trim()
      });
    }
  }

  return Array.from(map.values()).sort((a, b) =>
    a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' })
  );
}

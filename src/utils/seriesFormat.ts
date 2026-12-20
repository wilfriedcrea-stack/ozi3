import { Chapter, Series } from '../types';

export type WorkFormatType = 'webtoon' | 'manga' | 'roman';

export function isRomanWork(series?: Partial<Series> | null): boolean {
  if (!series) return false;
  const fmt = (series.format || '').toLowerCase().trim();
  if (fmt === 'roman' || fmt.includes('roman') || fmt.includes('novel')) {
    return true;
  }
  if (fmt === 'webtoon' || fmt === 'manga' || fmt.includes('manga')) {
    return false;
  }
  return Array.isArray(series.tags)
    ? series.tags.some((t) => (t || '').toLowerCase().includes('roman'))
    : false;
}

export function isMangaWork(series?: Partial<Series> | null): boolean {
  if (!series) return false;
  const fmt = (series.format || '').toLowerCase().trim();
  if (fmt === 'manga' || fmt.includes('manga')) {
    return true;
  }
  if (fmt === 'roman' || fmt.includes('roman') || fmt.includes('novel') || fmt === 'webtoon') {
    return false;
  }
  return Array.isArray(series.tags)
    ? series.tags.some((t) => (t || '').toLowerCase().includes('manga'))
    : false;
}

export function getWorkFormat(series?: Partial<Series> | null): WorkFormatType {
  if (isRomanWork(series)) return 'roman';
  if (isMangaWork(series)) return 'manga';
  return 'webtoon';
}

export function getWorkFormatLabel(series?: Partial<Series> | null): 'Roman' | 'Manga' | 'Webtoon' {
  const fmt = getWorkFormat(series);
  if (fmt === 'roman') return 'Roman';
  if (fmt === 'manga') return 'Manga';
  return 'Webtoon';
}

export function extractNovelImageUrls(text?: string | null): string[] {
  if (!text) return [];
  const urls: string[] = [];
  const regex = /!\[[^\]]*\]\(([^)\s]+)\)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const rawUrl = (match[1] || '').trim();
    if (
      rawUrl &&
      (rawUrl.startsWith('https://') ||
        rawUrl.startsWith('http://') ||
        rawUrl.startsWith('/') ||
        rawUrl.startsWith('data:image/'))
    ) {
      urls.push(rawUrl);
    }
  }
  return urls;
}

export function countNovelWords(text?: string | null): number {
  if (!text) return 0;
  const tokens = text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s+/gm, '')
    .replace(/^(\*{3,}|-{3,}|_{3,})$/gm, '')
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0 && !/^[—–\-*_✦]+$/.test(token));
  return tokens.length;
}

export function estimateNovelReadMinutes(wordCount: number): number {
  if (!wordCount || wordCount <= 0) return 1;
  return Math.max(1, Math.ceil(wordCount / 220));
}

export function isNovelChapterContent(
  chapter?: Partial<Chapter> | null,
  series?: Partial<Series> | null
): boolean {
  if (!chapter && !series) return false;
  if (chapter?.novelContent && chapter.novelContent.trim().length > 0) {
    return true;
  }
  const hasImagePages = Array.isArray(chapter?.pages) && chapter.pages.length > 0;
  return isRomanWork(series) && !hasImagePages;
}

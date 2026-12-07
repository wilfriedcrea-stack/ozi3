/**
 * Normalizes and sanitizes image, asset, and external links to block unsafe URI schemes
 * such as javascript:, vbscript:, or data:image/svg+xml.
 */

const SAFE_IMAGE_DATA_URL_RE = /^data:image\/(webp|png|jpeg|jpg|gif);base64,[a-z0-9+/=]+$/i;

export function sanitizeSafeHttpUrl(
  url: string | undefined | null,
  fallback = '',
  options: { allowMailto?: boolean } = {}
): string {
  if (!url || typeof url !== 'string') return fallback;
  const trimmed = url.trim().replace(/[\u0000-\u001F\u007F]/g, '');
  if (!trimmed) return fallback;

  if (
    trimmed.startsWith('/') && !trimmed.startsWith('//') ||
    trimmed.startsWith('./') ||
    trimmed.startsWith('../') ||
    trimmed.startsWith('#')
  ) {
    return trimmed;
  }

  if (options.allowMailto && /^mailto:/i.test(trimmed)) {
    return trimmed;
  }

  const lower = trimmed.toLowerCase();
  if (lower.startsWith('https://')) {
    return trimmed;
  }
  if (lower.startsWith('http://')) {
    return `https://${trimmed.slice(7)}`;
  }
  if (trimmed.startsWith('//')) {
    return `https:${trimmed}`;
  }

  return fallback;
}

export function normalizeImageUrl(url: string | undefined | null, fallback = ''): string {
  if (!url || typeof url !== 'string') return fallback;
  const trimmed = url.trim();
  if (!trimmed) return fallback;

  // Allow safe raster data URLs only (block SVG / HTML data payloads)
  if (/^data:/i.test(trimmed)) {
    return SAFE_IMAGE_DATA_URL_RE.test(trimmed) ? trimmed : fallback;
  }

  // Reject dangerous schemes
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:')
  ) {
    return fallback;
  }

  if (
    trimmed.startsWith('blob:') ||
    (trimmed.startsWith('/') && !trimmed.startsWith('//')) ||
    trimmed.startsWith('./') ||
    trimmed.startsWith('../')
  ) {
    return trimmed;
  }

  if (trimmed.startsWith('//')) {
    return `https:${trimmed}`;
  }

  if (lower.startsWith('http://')) {
    return `https://${trimmed.slice(7)}`;
  }

  if (lower.startsWith('https://')) {
    return trimmed;
  }

  const firstSegment = trimmed.split('/')[0] || '';
  if (firstSegment.includes('.') && !firstSegment.includes(':')) {
    return `https://${trimmed}`;
  }

  return `/${trimmed}`;
}

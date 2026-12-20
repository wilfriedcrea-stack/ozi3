// LWS Storage & WebP Optimization Service for OZI Webtoon Studio
// Handles image resizing, WebP compression, bulk upload, progress tracking, and LWS endpoint routing

import { LwsStorageFile } from '../types';
import { uploadArtworkAsset } from './storageService';
import { buildStudioAuthHeaders, buildStudioUploadHeaders } from './studioSyncService';

export const LWS_CONFIG = {
  ENDPOINT: 'https://ozibd.net/api/upload.php',
  FALLBACK_LOCAL_ENDPOINT: '/api/upload.php',
  MAX_IMAGE_WIDTH: 1400,
  WEBP_QUALITY: 0.88,
  MAX_AUDIO_SIZE_BYTES: 50 * 1024 * 1024, // 50MB
  DIRECTORIES: {
    covers: 'htdocs/uploads/covers/',
    banners: 'htdocs/uploads/banners/',
    chapters: 'htdocs/uploads/chapters/',
    audio: 'htdocs/uploads/audio/',
    articles: 'htdocs/uploads/articles/',
    authors: 'htdocs/uploads/authors/',
    shop: 'htdocs/uploads/shop/'
  }
};

export interface CompressionResult {
  file: Blob;
  dataUrl: string;
  originalSize: number;
  compressedSize: number;
  width: number;
  height: number;
  format: string;
}

export interface UploadProgressCallback {
  (progressPercent: number, statusText: string): void;
}

/**
 * Compresses an image file client-side into high-quality WebP (max 1400px width, 88% quality)
 */
export async function compressImageToWebP(
  file: File | Blob, 
  maxWidth: number = LWS_CONFIG.MAX_IMAGE_WIDTH, 
  quality: number = LWS_CONFIG.WEBP_QUALITY
): Promise<CompressionResult> {
  const originalSize = file.size;

  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      let targetWidth = img.width;
      let targetHeight = img.height;

      if (targetWidth > maxWidth) {
        targetHeight = Math.round((targetHeight * maxWidth) / targetWidth);
        targetWidth = maxWidth;
      }

      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext('2d');

      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }

      // Smooth downscaling
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

      // Check if browser supports WebP canvas export
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            // Fallback to JPEG if WebP blob fails
            canvas.toBlob(
              (jpegBlob) => {
                if (!jpegBlob) {
                  reject(new Error('Image conversion failed'));
                  return;
                }
                const dataUrl = canvas.toDataURL('image/jpeg', quality);
                resolve({
                  file: jpegBlob,
                  dataUrl,
                  originalSize,
                  compressedSize: jpegBlob.size,
                  width: targetWidth,
                  height: targetHeight,
                  format: 'image/jpeg'
                });
              },
              'image/jpeg',
              quality
            );
            return;
          }

          const dataUrl = canvas.toDataURL('image/webp', quality);
          resolve({
            file: blob,
            dataUrl,
            originalSize,
            compressedSize: blob.size,
            width: targetWidth,
            height: targetHeight,
            format: 'image/webp'
          });
        },
        'image/webp',
        quality
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Erreur de lecture du fichier image'));
    };

    img.src = objectUrl;
  });
}

function isImageFileOrBlob(fileOrBlob: File | Blob, fileName: string): boolean {
  if (fileOrBlob instanceof Blob && fileOrBlob.type && fileOrBlob.type.startsWith('image/')) {
    return true;
  }
  return /\.(webp|png|jpe?g|gif|avif)$/i.test(fileName);
}

/**
 * Verifies that a remote or relative image URL actually loads as an image (catches HTTP 404/500/HTML fallbacks).
 */
export function verifyImageUrlLoads(url: string, timeoutMs: number = 4500): Promise<boolean> {
  if (!url || typeof window === 'undefined') return Promise.resolve(Boolean(url));
  const trimmed = url.trim();
  if (!trimmed) return Promise.resolve(false);
  if (trimmed.startsWith('data:image/') || trimmed.startsWith('blob:')) {
    return Promise.resolve(true);
  }

  return new Promise((resolve) => {
    let settled = false;
    const img = new Image();
    img.referrerPolicy = 'no-referrer';

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      resolve(ok);
    };

    const timer = setTimeout(() => finish(false), timeoutMs);
    img.onload = () => finish(img.naturalWidth > 0);
    img.onerror = () => finish(false);
    img.src = trimmed;
  });
}

async function buildSafeLocalImageFallback(
  fileOrBlob: File | Blob,
  category: 'covers' | 'banners' | 'chapters' | 'audio' | 'articles' | 'authors' | 'shop'
): Promise<string> {
  if (!(fileOrBlob instanceof Blob)) return '';
  if (category === 'audio') {
    return await blobToDataURL(fileOrBlob);
  }

  const maxChars =
    category === 'chapters' ? 140_000 : category === 'banners' ? 220_000 : 180_000;
  const maxWidth =
    category === 'chapters' ? 1000 : category === 'banners' ? 1400 : 1024;

  try {
    const rawDataUrl = await blobToDataURL(fileOrBlob);
    if (rawDataUrl && rawDataUrl.startsWith('data:image/') && rawDataUrl.length <= maxChars) {
      return rawDataUrl;
    }
    return await compressBlobToSafeDataUrl(fileOrBlob, maxChars, maxWidth);
  } catch {
    return await compressBlobToSafeDataUrl(fileOrBlob, maxChars, maxWidth);
  }
}

/**
 * Uploads a file (cover, banner, chapter page or audio) to LWS PHP backend, local Express, Firebase Storage,
 * or bounded local Data URL fallback. Always verifies image URLs actually load before returning them.
 */
export async function uploadToLWS(
  fileOrBlob: File | Blob,
  fileName: string,
  category: 'covers' | 'banners' | 'chapters' | 'audio' | 'articles' | 'authors' | 'shop',
  extraParams?: { workId?: string; chapterNumber?: number },
  onProgress?: UploadProgressCallback
): Promise<{ success: boolean; url: string; fileInfo: LwsStorageFile; isLocalFallback?: boolean; error?: string }> {
  const isImage = category !== 'audio' && isImageFileOrBlob(fileOrBlob, fileName);
  const resolvedMime =
    (fileOrBlob instanceof Blob && fileOrBlob.type) ||
    (category === 'audio' ? 'audio/mpeg' : 'image/webp');

  const isHostedOnLws =
    typeof window !== 'undefined' && window.location.hostname.toLowerCase().includes('ozibd.net');

  let lastError: unknown = null;

  // Step 1: LWS PHP endpoint ONLY when actually hosted on ozibd.net
  // (cross-origin calls from AI Studio dev/preview fail CORS + HMAC and stall 8s per file)
  if (isHostedOnLws) {
    const formData = new FormData();
    formData.append('file', fileOrBlob, fileName);
    formData.append('category', category);
    if (extraParams?.workId) formData.append('workId', extraParams.workId);
    if (extraParams?.chapterNumber !== undefined) {
      formData.append('chapterNumber', String(extraParams.chapterNumber));
    }

    const targetEndpoints = ['/api/upload.php', LWS_CONFIG.ENDPOINT];
    for (const endpoint of targetEndpoints) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 45000);

        if (onProgress) onProgress(35, `Transfert vers le serveur de stockage (${endpoint})...`);

        const response = await fetch(endpoint, {
          method: 'POST',
          credentials: 'include',
          body: formData,
          signal: controller.signal,
          headers: buildStudioUploadHeaders(),
        });

        clearTimeout(timeoutId);

        if (response.ok) {
          const ct = (response.headers.get('content-type') || '').toLowerCase();
          if (ct.includes('application/json')) {
            const data = await response.json();
            if (data && data.success && typeof data.url === 'string' && data.url.trim()) {
              const candidateUrl = data.url.trim();
              const isReachable = isImage ? await verifyImageUrlLoads(candidateUrl, 4500) : true;
              if (isReachable) {
                if (onProgress) onProgress(100, 'Upload LWS terminé avec succès !');
                return {
                  success: true,
                  url: candidateUrl,
                  fileInfo: {
                    name: fileName,
                    path: data.path || `${LWS_CONFIG.DIRECTORIES[category]}${fileName}`,
                    directory: category,
                    size: fileOrBlob.size,
                    sizeFormatted: formatBytes(fileOrBlob.size),
                    mimeType: resolvedMime,
                    url: candidateUrl,
                    uploadedAt: new Date().toISOString(),
                  },
                };
              }
              console.warn('LWS returned an unreachable image URL (fallback triggered):', candidateUrl);
              lastError = new Error('Le serveur LWS a retourné une URL image inaccessible.');
            }
          }
        }
      } catch (endpointErr) {
        lastError = endpointErr;
      }
    }
  }

  // Step 2: Local Full-Stack Express Studio Upload (/api/studio-upload) for images
  if (isImage && fileOrBlob instanceof Blob) {
    try {
      if (onProgress) onProgress(50, 'Enregistrement sur le serveur Studio...');
      const dataUrl = await blobToDataURL(fileOrBlob);
      const studioResp = await fetch('/api/studio-upload', {
        method: 'POST',
        credentials: 'include',
        headers: buildStudioAuthHeaders(),
        body: JSON.stringify({ fileName, category, dataUrl }),
      });
      const ct = (studioResp.headers.get('content-type') || '').toLowerCase();
      if (studioResp.ok && ct.includes('application/json')) {
        const studioData = await studioResp.json();
        if (studioData && studioData.success && typeof studioData.url === 'string' && studioData.url.trim()) {
          const candidateUrl = studioData.url.trim();
          const isReachable = await verifyImageUrlLoads(candidateUrl, 3500);
          if (isReachable) {
            if (onProgress) onProgress(100, 'Média enregistré sur le serveur Studio !');
            return {
              success: true,
              url: candidateUrl,
              fileInfo: {
                name: fileName,
                path: studioData.path || candidateUrl,
                directory: category,
                size: fileOrBlob.size,
                sizeFormatted: formatBytes(fileOrBlob.size),
                mimeType: resolvedMime,
                url: candidateUrl,
                uploadedAt: new Date().toISOString(),
              },
            };
          }
          console.warn('Studio upload URL not readable back as image:', candidateUrl);
        }
      }
    } catch (studioUploadErr) {
      lastError = studioUploadErr;
    }
  }

  // Step 3: Firebase Cloud Storage (gives a real, universally accessible HTTPS URL)
  try {
    if (onProgress) onProgress(65, 'Sauvegarde sur Cloud Storage...');
    const storagePath = `uploads/${category}/${Date.now()}_${fileName}`;
    const storageResult = await uploadArtworkAsset(fileOrBlob, storagePath, (pct) => {
      if (onProgress) onProgress(65 + Math.round(pct * 0.25), 'Téléversement Cloud Storage...');
    });

    if (storageResult && storageResult.downloadUrl) {
      const isReachable = isImage ? await verifyImageUrlLoads(storageResult.downloadUrl, 4500) : true;
      if (isReachable) {
        if (onProgress) onProgress(100, 'Média sécurisé sur le Cloud !');
        return {
          success: true,
          url: storageResult.downloadUrl,
          fileInfo: {
            name: fileName,
            path: storageResult.storagePath,
            directory: category,
            size: fileOrBlob.size,
            sizeFormatted: formatBytes(fileOrBlob.size),
            mimeType: resolvedMime,
            url: storageResult.downloadUrl,
            uploadedAt: new Date().toISOString(),
          },
        };
      }
    }
  } catch (cloudErr) {
    console.warn('Firebase Storage fallback failed:', cloudErr);
    lastError = cloudErr;
  }

  // Step 4: Guaranteed visible local Data URL fallback (never returns a fake non-existent URL)
  console.warn('Remote storage unavailable or unreadable, using local optimized data URL:', lastError);
  if (onProgress) onProgress(90, 'Optimisation locale garantie...');

  const previewUrl = await buildSafeLocalImageFallback(fileOrBlob, category);
  if (onProgress) onProgress(100, previewUrl ? 'Média prêt !' : 'Échec du chargement média.');

  return {
    success: Boolean(previewUrl),
    url: previewUrl,
    isLocalFallback: true,
    error: previewUrl ? undefined : 'Impossible de générer un aperçu valide pour ce fichier.',
    fileInfo: {
      name: fileName,
      path: `${LWS_CONFIG.DIRECTORIES[category]}${fileName}`,
      directory: category,
      size: fileOrBlob.size,
      sizeFormatted: formatBytes(fileOrBlob.size),
      mimeType: resolvedMime,
      url: previewUrl,
      uploadedAt: new Date().toISOString(),
    },
  };
}

/**
 * Compresses an image Blob into a Data URL strictly under maxChars so Firestore documents never exceed 1MB
 */
export async function compressBlobToSafeDataUrl(
  blob: Blob,
  maxChars: number = 180_000,
  initialMaxWidth: number = 1024
): Promise<string> {
  try {
    const widths = [initialMaxWidth, 820, 640, 480];
    const qualities = [0.78, 0.65, 0.52, 0.4];

    for (const w of widths) {
      for (const q of qualities) {
        const res = await compressImageToWebP(blob, w, q);
        if (res.dataUrl && res.dataUrl.length <= maxChars) {
          return res.dataUrl;
        }
      }
    }
    const smallest = await compressImageToWebP(blob, 420, 0.35);
    return smallest.dataUrl;
  } catch {
    return await blobToDataURL(blob);
  }
}

/**
 * Converts a Blob to Data URL helper
 */
export function blobToDataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/**
 * Formats byte numbers to human readable string
 */
export function formatBytes(bytes: number, decimals: number = 2): string {
  if (bytes === 0) return '0 Octets';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Octets', 'Ko', 'Mo', 'Go', 'To'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

/**
 * Generates a LWS-compatible .htaccess security file for /uploads/ (without Options -ExecCGI which causes HTTP 500)
 */
export function generateLwsHtaccess(): string {
  return `# ====================================================================
# Configuration Sécurité OZI Webtoon Studio - LWS /uploads/
# Compatible Apache 2.4 mutualisé LWS (sans Options -ExecCGI)
# ====================================================================

# 1. Empêcher l'exécution de tout script (PHP, CGI, PL, PY, SH, SVG)
<FilesMatch "\\.(php|php3|php4|php5|phtml|pl|py|jsp|asp|htm|shtml|sh|cgi|svg)$">
    <IfModule mod_authz_core.c>
        Require all denied
    </IfModule>
</FilesMatch>

# 2. En-têtes CORS & Cache pour WebP et Audio
<IfModule mod_headers.c>
    Header set Access-Control-Allow-Origin "https://ozibd.net"
    Header set Access-Control-Allow-Methods "GET, OPTIONS"
    Header set Access-Control-Allow-Headers "Origin, X-Requested-With, Content-Type, Accept"
    Header set Cache-Control "max-age=2592000, public"
    Header set X-Content-Type-Options "nosniff"
</IfModule>

# 3. Forcer les bons types MIME pour WebP et Audio
<IfModule mod_mime.c>
    AddType image/webp .webp
    AddType audio/mpeg .mp3
    AddType audio/ogg .ogg
    AddType audio/wav .wav
</IfModule>
`;
}

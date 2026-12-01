import { storage } from '../lib/firebase';
import { ref, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage';

export interface UploadProgressCallback {
  (progressPercent: number, statusText: string): void;
}

export async function uploadArtworkAsset(
  file: File | Blob,
  path: string,
  onProgress?: UploadProgressCallback,
  options?: { stallTimeoutMs?: number }
): Promise<{ downloadUrl: string; storagePath: string }> {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'audio/mpeg', 'audio/mp3'];
  if (file.type && !allowedTypes.includes(file.type)) {
    throw new Error(`Format non supporté (${file.type}). Utilisez JPG, PNG, WEBP ou MP3.`);
  }

  const maxSizeBytes = 20 * 1024 * 1024;
  if (file.size > maxSizeBytes) {
    throw new Error(`Fichier trop volumineux (${(file.size / (1024 * 1024)).toFixed(1)} Mo). Maximum : 20 Mo.`);
  }

  const stallTimeoutMs = options?.stallTimeoutMs ?? 5000;
  const storageRef = ref(storage, path);
  const uploadTask = uploadBytesResumable(storageRef, file, {
    contentType: file.type || 'image/webp',
    cacheControl: 'public,max-age=31536000'
  });

  return new Promise((resolve, reject) => {
    let settled = false;
    let lastTransferred = -1;
    let stallTimer: ReturnType<typeof setTimeout> | null = null;

    const clearTimer = () => {
      if (stallTimer) {
        clearTimeout(stallTimer);
        stallTimer = null;
      }
    };

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      clearTimer();
      reject(err);
    };

    const resetStallTimer = () => {
      clearTimer();
      stallTimer = setTimeout(() => {
        if (settled) return;
        try {
          uploadTask.cancel();
        } catch {
          // ignore cancel errors
        }
        fail(new Error('Délai dépassé lors du téléversement Storage.'));
      }, stallTimeoutMs);
    };

    resetStallTimer();

    uploadTask.on(
      'state_changed',
      (snapshot) => {
        if (settled) return;
        if (snapshot.bytesTransferred > lastTransferred) {
          lastTransferred = snapshot.bytesTransferred;
          resetStallTimer();
        }
        const total = snapshot.totalBytes || file.size || 1;
        const progress = Math.min(100, Math.round((snapshot.bytesTransferred / total) * 100));
        if (onProgress) {
          onProgress(progress, `Téléversement : ${progress}%`);
        }
      },
      (error) => {
        fail(new Error(`Échec du téléversement Storage : ${error.message}`));
      },
      async () => {
        clearTimer();
        if (settled) return;
        try {
          const downloadUrl = await getDownloadURL(uploadTask.snapshot.ref);
          settled = true;
          resolve({ downloadUrl, storagePath: path });
        } catch (err) {
          fail(
            err instanceof Error
              ? err
              : new Error('Impossible de récupérer le lien du fichier.')
          );
        }
      }
    );
  });
}

export async function deleteStorageAsset(storagePath: string): Promise<void> {
  if (!storagePath) return;
  try {
    const storageRef = ref(storage, storagePath);
    await deleteObject(storageRef);
  } catch (err) {
    console.warn(`Asset Storage introuvable ou déjà supprimé : ${storagePath}`, err);
  }
}

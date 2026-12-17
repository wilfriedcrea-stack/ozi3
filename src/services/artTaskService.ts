import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { ArtTask } from '../types';
import { deleteStorageAsset, uploadArtworkAsset } from './storageService';

const ART_TASKS_COLLECTION = 'art_tasks';
const MAX_DATA_URL_LENGTH = 220_000;
const MAX_FIRESTORE_IMAGE_LENGTH = 880_000;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email
        })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;

export async function testArtTasksConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

// Real-time Firestore listener for /art_tasks (cross-device & cross-browser)

export function subscribeToArtTasks(
  onTasks: (tasks: ArtTask[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const ref = collection(db, ART_TASKS_COLLECTION);
  const q = query(ref, orderBy('createdAt', 'desc'), limit(250));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: ArtTask[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        if (!data || typeof data.title !== 'string') return;
        items.push({
          id: docSnap.id,
          title: data.title,
          deadline: typeof data.deadline === 'string' && data.deadline ? data.deadline : undefined,
          imageDataUrl:
            typeof data.imageDataUrl === 'string' && data.imageDataUrl
              ? data.imageDataUrl
              : undefined,
          storagePath:
            typeof data.storagePath === 'string' && data.storagePath
              ? data.storagePath
              : undefined,
          completedAt:
            typeof data.completedAt === 'string' && data.completedAt
              ? data.completedAt
              : undefined,
          authorId: typeof data.authorId === 'string' && data.authorId ? data.authorId : undefined,
          createdAt: typeof data.createdAt === 'string' && data.createdAt ? data.createdAt : new Date().toISOString(),
          updatedAt: typeof data.updatedAt === 'string' && data.updatedAt ? data.updatedAt : undefined
        });
      });
      onTasks(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, ART_TASKS_COLLECTION);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    }
  );
}

function renderCompressedCanvas(
  img: HTMLImageElement,
  maxSide: number,
  mime: 'image/webp' | 'image/jpeg',
  quality: number
): Promise<{ blob: Blob; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const naturalW = img.naturalWidth || img.width || 1;
    const naturalH = img.naturalHeight || img.height || 1;
    const scale = Math.min(1, maxSide / Math.max(naturalW, naturalH));
    const width = Math.max(1, Math.round(naturalW * scale));
    const height = Math.max(1, Math.round(naturalH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      reject(new Error("Impossible de traiter l'image."));
      return;
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Échec de l'optimisation de l'image."));
          return;
        }
        const dataUrl = canvas.toDataURL(mime, quality);
        resolve({ blob, dataUrl });
      },
      mime,
      quality
    );
  });
}

function loadHtmlImageFromSource(src: string, revokeAfter = false): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      if (revokeAfter) URL.revokeObjectURL(src);
      resolve(img);
    };
    img.onerror = () => {
      if (revokeAfter) URL.revokeObjectURL(src);
      reject(new Error("Impossible de lire l'image."));
    };
    img.src = src;
  });
}

async function compressImageElementForCloud(
  img: HTMLImageElement
): Promise<{ blob: Blob; compactDataUrl: string }> {
  const primary = await renderCompressedCanvas(img, 960, 'image/webp', 0.8);
  if (primary.dataUrl.length <= MAX_DATA_URL_LENGTH) {
    return { blob: primary.blob, compactDataUrl: primary.dataUrl };
  }

  const attempts: Array<{ side: number; mime: 'image/webp' | 'image/jpeg'; quality: number }> = [
    { side: 820, mime: 'image/webp', quality: 0.72 },
    { side: 700, mime: 'image/webp', quality: 0.65 },
    { side: 600, mime: 'image/jpeg', quality: 0.66 },
    { side: 480, mime: 'image/jpeg', quality: 0.6 }
  ];

  let smallest = primary;
  for (const step of attempts) {
    const attempt = await renderCompressedCanvas(img, step.side, step.mime, step.quality);
    if (attempt.dataUrl.length < smallest.dataUrl.length) {
      smallest = attempt;
    }
    if (attempt.dataUrl.length <= MAX_DATA_URL_LENGTH) {
      return { blob: attempt.blob, compactDataUrl: attempt.dataUrl };
    }
  }

  return { blob: smallest.blob, compactDataUrl: smallest.dataUrl };
}

export async function prepareArtTaskDataUrlFromFile(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  const img = await loadHtmlImageFromSource(objectUrl, true);
  const { compactDataUrl } = await compressImageElementForCloud(img);
  return compactDataUrl;
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const parts = dataUrl.split(',');
    if (parts.length !== 2) return null;
    const mimeMatch = parts[0].match(/data:([^;]+);base64/);
    const mime = mimeMatch?.[1] || 'image/webp';
    const binary = atob(parts[1]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

async function resolveCloudImageForTask(
  taskId: string,
  imageDataUrl: string,
  existingStoragePath?: string
): Promise<{ imageDataUrl: string; storagePath?: string }> {
  const trimmed = imageDataUrl.trim();
  if (!trimmed) return { imageDataUrl: '' };

  // Already a hosted HTTPS URL
  if (trimmed.startsWith('https://')) {
    return {
      imageDataUrl: trimmed,
      storagePath: existingStoragePath
    };
  }

  // Inline base64 data URL -> try Storage upload or ensure under Firestore 1MB limit
  if (trimmed.startsWith('data:image/')) {
    let finalDataUrl = trimmed;
    let blob: Blob | null = null;

    if (trimmed.length > MAX_DATA_URL_LENGTH) {
      try {
        const img = await loadHtmlImageFromSource(trimmed, false);
        const compressed = await compressImageElementForCloud(img);
        finalDataUrl = compressed.compactDataUrl;
        blob = compressed.blob;
      } catch {
        // Keep original if canvas compression fails (e.g. small SVG)
      }
    }

    if (!blob && auth.currentUser) {
      blob = dataUrlToBlob(finalDataUrl);
    }

    if (blob && auth.currentUser) {
      try {
        const ext = blob.type === 'image/jpeg' ? 'jpg' : blob.type === 'image/png' ? 'png' : 'webp';
        const targetPath = `art_tasks/${taskId}_${Date.now()}.${ext}`;
        const uploaded = await uploadArtworkAsset(blob, targetPath, undefined, {
          stallTimeoutMs: 3000
        });
        if (uploaded?.downloadUrl) {
          return {
            imageDataUrl: uploaded.downloadUrl,
            storagePath: uploaded.storagePath
          };
        }
      } catch {
        // Fall back to compact inline data URL in Firestore
      }
    }

    if (finalDataUrl.length > MAX_FIRESTORE_IMAGE_LENGTH) {
      throw new Error(
        "L'image reste trop lourde pour le cloud. Choisissez une image plus légère."
      );
    }

    return { imageDataUrl: finalDataUrl };
  }

  return { imageDataUrl: trimmed };
}

function sanitizeFirestoreDocId(rawId: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `task-${Date.now()}`;
}

export async function saveArtTaskToFirestore(
  task: ArtTask,
  operation: OperationType = OperationType.WRITE
): Promise<ArtTask> {
  const cleanId = sanitizeFirestoreDocId(task.id);
  const path = `${ART_TASKS_COLLECTION}/${cleanId}`;
  const nowIso = new Date().toISOString();

  let cloudImage = '';
  let cloudStoragePath: string | undefined;

  if (task.imageDataUrl) {
    const resolved = await resolveCloudImageForTask(
      cleanId,
      task.imageDataUrl,
      task.storagePath
    );
    cloudImage = resolved.imageDataUrl;
    cloudStoragePath = resolved.storagePath;
  }

  const payload: Record<string, unknown> = {
    id: cleanId,
    title: task.title.trim().slice(0, 200) || 'Tâche sans titre',
    createdAt: task.createdAt || nowIso,
    updatedAt: nowIso
  };

  if (auth.currentUser?.uid) {
    payload.authorId = auth.currentUser.uid;
  }
  if (task.deadline && task.deadline.trim()) {
    payload.deadline = task.deadline.trim().slice(0, 32);
  }
  if (cloudImage) {
    payload.imageDataUrl = cloudImage;
    if (cloudStoragePath) {
      payload.storagePath = cloudStoragePath.slice(0, 256);
    }
    if (task.completedAt && task.completedAt.trim()) {
      payload.completedAt = task.completedAt.trim().slice(0, 32);
    }
  }

  try {
    await setDoc(doc(db, ART_TASKS_COLLECTION, cleanId), payload);
  } catch (error) {
    handleFirestoreError(error, operation, path);
  }

  return {
    id: cleanId,
    title: String(payload.title),
    deadline: typeof payload.deadline === 'string' ? payload.deadline : undefined,
    imageDataUrl: typeof payload.imageDataUrl === 'string' ? payload.imageDataUrl : undefined,
    storagePath: typeof payload.storagePath === 'string' ? payload.storagePath : undefined,
    completedAt: typeof payload.completedAt === 'string' ? payload.completedAt : undefined,
    authorId: typeof payload.authorId === 'string' ? payload.authorId : undefined,
    createdAt: String(payload.createdAt),
    updatedAt: String(payload.updatedAt)
  };
}

export async function saveArtTasksInParallel(
  tasks: ArtTask[],
  onItemSaved?: (saved: ArtTask) => void,
  concurrency = 4
): Promise<{ succeeded: ArtTask[]; errors: Error[] }> {
  const succeeded: ArtTask[] = [];
  const errors: Error[] = [];
  let cursor = 0;

  const worker = async () => {
    while (cursor < tasks.length) {
      const idx = cursor++;
      const item = tasks[idx];
      if (!item) continue;
      try {
        const saved = await saveArtTaskToFirestore(item, OperationType.CREATE);
        succeeded.push(saved);
        onItemSaved?.(saved);
      } catch (err) {
        errors.push(err instanceof Error ? err : new Error(String(err)));
      }
    }
  };

  const workerCount = Math.min(Math.max(1, concurrency), tasks.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return { succeeded, errors };
}

export async function deleteArtTaskFromFirestore(task: ArtTask): Promise<void> {
  const cleanId = sanitizeFirestoreDocId(task.id);
  const path = `${ART_TASKS_COLLECTION}/${cleanId}`;
  try {
    await deleteDoc(doc(db, ART_TASKS_COLLECTION, cleanId));
    if (task.storagePath && auth.currentUser) {
      await deleteStorageAsset(task.storagePath);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { MemoryCategory, MemoryPhotoRecord, MemoryRecord, MemoryRenderSettings } from './types';

const PHOTOS_KEY_PREFIX = 'explore_pune_memory_photos_v1_';
const MEMORIES_KEY_PREFIX = 'explore_pune_saved_memories_v1_';

function photosKey(userId: string): string {
  return `${PHOTOS_KEY_PREFIX}${userId}`;
}

function memoriesKey(userId: string): string {
  return `${MEMORIES_KEY_PREFIX}${userId}`;
}

const MEMORY_STORE_FALLBACK = new Map<string, unknown[]>();

function readLocalArray<T>(key: string): T[] {
  if (typeof window === 'undefined') {
    return (MEMORY_STORE_FALLBACK.get(key) as T[]) || [];
  }
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalArray<T>(key: string, items: T[]): void {
  if (typeof window === 'undefined') {
    MEMORY_STORE_FALLBACK.set(key, items);
    return;
  }
  try {
    window.localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // Ignore quota errors cleanly
  }
}

/**
 * Lists memory photos strictly owned by `userId`.
 * Never returns rows belonging to another user.
 */
export async function listUserMemoryPhotos(userId: string): Promise<MemoryPhotoRecord[]> {
  if (!userId) return [];
  const local = readLocalArray<MemoryPhotoRecord>(photosKey(userId)).filter(
    (p) => p.user_id === userId
  );

  if (db) {
    try {
      const q = query(collection(db, 'memory_photos'), where('user_id', '==', userId));
      const snap = await getDocs(q);
      const remote: MemoryPhotoRecord[] = [];
      snap.forEach((d) => {
        const data = d.data() as MemoryPhotoRecord;
        if (data.user_id === userId) {
          remote.push({ ...data, id: d.id });
        }
      });
      if (remote.length > 0) {
        const mergedMap = new Map<string, MemoryPhotoRecord>();
        for (const item of [...local, ...remote]) {
          mergedMap.set(item.id, item);
        }
        return Array.from(mergedMap.values()).sort((a, b) =>
          b.created_at.localeCompare(a.created_at)
        );
      }
    } catch {
      // Fallback to owner-scoped local cache
    }
  }

  return local.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function saveUserMemoryPhoto(
  userId: string,
  photo: Omit<MemoryPhotoRecord, 'user_id' | 'created_at'>
): Promise<MemoryPhotoRecord> {
  if (!userId) throw new Error('User ID is required to save memory photos.');
  const record: MemoryPhotoRecord = {
    ...photo,
    user_id: userId,
    created_at: new Date().toISOString(),
  };

  const existing = readLocalArray<MemoryPhotoRecord>(photosKey(userId)).filter(
    (p) => p.user_id === userId && p.id !== record.id
  );
  writeLocalArray(photosKey(userId), [record, ...existing]);

  if (db) {
    try {
      await setDoc(doc(db, 'memory_photos', record.id), record);
    } catch {
      // Local copy preserved
    }
  }

  return record;
}

export async function deleteUserMemoryPhoto(userId: string, photoId: string): Promise<void> {
  if (!userId || !photoId) return;
  const existing = readLocalArray<MemoryPhotoRecord>(photosKey(userId));
  const target = existing.find((p) => p.id === photoId);
  // Enforce owner check even in local storage
  if (target && target.user_id !== userId) {
    throw new Error('Forbidden: cannot delete another user photo.');
  }
  writeLocalArray(
    photosKey(userId),
    existing.filter((p) => !(p.id === photoId && p.user_id === userId))
  );

  if (db) {
    try {
      await deleteDoc(doc(db, 'memory_photos', photoId));
    } catch {
      // Firestore rules enforce ownership server-side
    }
  }
}

export async function listUserMemories(userId: string): Promise<MemoryRecord[]> {
  if (!userId) return [];
  return readLocalArray<MemoryRecord>(memoriesKey(userId)).filter((m) => m.user_id === userId);
}

export async function saveUserMemory(
  userId: string,
  params: {
    category: MemoryCategory;
    period_key: string;
    destination_id: string | null;
    settings: MemoryRenderSettings;
    image_path?: string | null;
  }
): Promise<MemoryRecord> {
  if (!userId) throw new Error('User ID is required to save memories.');
  const id = `${userId}_${params.category}_${params.period_key}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  const record: MemoryRecord = {
    id,
    user_id: userId,
    category: params.category,
    period_key: params.period_key,
    destination_id: params.destination_id,
    settings: params.settings,
    image_path: params.image_path ?? null,
    updated_at: new Date().toISOString(),
  };

  const existing = readLocalArray<MemoryRecord>(memoriesKey(userId)).filter(
    (m) => m.user_id === userId && m.id !== id
  );
  writeLocalArray(memoriesKey(userId), [record, ...existing]);

  if (db) {
    try {
      await setDoc(doc(db, 'memories', id), record);
    } catch {
      // Local copy preserved
    }
  }

  return record;
}

export async function deleteUserMemory(userId: string, memoryId: string): Promise<void> {
  if (!userId || !memoryId) return;
  const existing = readLocalArray<MemoryRecord>(memoriesKey(userId));
  writeLocalArray(
    memoriesKey(userId),
    existing.filter((m) => !(m.id === memoryId && m.user_id === userId))
  );

  if (db) {
    try {
      await deleteDoc(doc(db, 'memories', memoryId));
    } catch {
      // Firestore rules enforce ownership server-side
    }
  }
}

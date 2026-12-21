import { useEffect, useState } from 'react';

const DB_NAME = 'directors-ghost-studio';
const DB_VERSION = 2;
const STORE_NAME = 'studio_state';
const BLOB_STORE_NAME = 'blob_assets';

const memoryBlobs = new Map<string, Blob>();

function openBlobDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
        if (!db.objectStoreNames.contains(BLOB_STORE_NAME)) {
          db.createObjectStore(BLOB_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function putAssetBlob(blobKey: string, blob: Blob): Promise<void> {
  memoryBlobs.set(blobKey, blob);
  const db = await openBlobDb();
  if (!db) return;

  await new Promise<void>((resolve, reject) => {
    try {
      const tx = db.transaction(BLOB_STORE_NAME, 'readwrite');
      const store = tx.objectStore(BLOB_STORE_NAME);
      const req = store.put(blob, blobKey);
      req.onsuccess = () => {
        db.close();
        resolve();
      };
      req.onerror = () => {
        db.close();
        reject(req.error ?? new Error('Failed to store blob in IndexedDB.'));
      };
    } catch (err) {
      db.close();
      reject(err);
    }
  });
}

export async function getAssetBlob(blobKey: string): Promise<Blob | null> {
  const cached = memoryBlobs.get(blobKey);
  if (cached) return cached;

  const db = await openBlobDb();
  if (!db) return null;

  return new Promise<Blob | null>((resolve) => {
    try {
      const tx = db.transaction(BLOB_STORE_NAME, 'readonly');
      const store = tx.objectStore(BLOB_STORE_NAME);
      const req = store.get(blobKey);
      req.onsuccess = () => {
        db.close();
        const result = req.result instanceof Blob ? req.result : null;
        if (result) memoryBlobs.set(blobKey, result);
        resolve(result);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function deleteAssetBlob(blobKey: string): Promise<void> {
  memoryBlobs.delete(blobKey);
  const db = await openBlobDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(BLOB_STORE_NAME, 'readwrite');
      const store = tx.objectStore(BLOB_STORE_NAME);
      const req = store.delete(blobKey);
      req.onsuccess = () => {
        db.close();
        resolve();
      };
      req.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export function clearMemoryBlobs(): void {
  memoryBlobs.clear();
}

export function getMemoryBlobCount(): number {
  return memoryBlobs.size;
}

export function useBlobAssetUrl(blobKey?: string): string | undefined {
  const [resolved, setResolved] = useState<{ key: string; url: string } | null>(null);

  useEffect(() => {
    if (!blobKey || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      return;
    }
    let cancelled = false;
    let createdUrl: string | null = null;

    void getAssetBlob(blobKey).then((blob) => {
      if (cancelled || !blob) return;
      createdUrl = URL.createObjectURL(blob);
      setResolved({ key: blobKey, url: createdUrl });
    });

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [blobKey]);

  if (!blobKey || resolved?.key !== blobKey) return undefined;
  return resolved.url;
}

import type { StateStorage } from 'zustand/middleware';

// Minimal IndexedDB-backed key/value store used as the persistence layer for
// the Zustand board store (DESIGN_DOC.md §13.8: state persisted to IndexedDB).
// A single object store holds JSON-serialised snapshots keyed by name, so the
// whole board survives reloads with no backend.

const DB_NAME = 'systems-builder';
const STORE_NAME = 'kv';
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      // Don't cache the rejection — allow a later call to retry after a
      // transient open failure.
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

async function withStore<T>(
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest,
): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, mode);
    const req = fn(tx.objectStore(STORE_NAME));
    req.onsuccess = () => resolve(req.result as T);
    req.onerror = () => reject(req.error);
  });
}

export const idbStorage: StateStorage = {
  getItem: (name) =>
    withStore<string | undefined>('readonly', (s) => s.get(name)).then(
      (v) => v ?? null,
    ),
  setItem: (name, value) =>
    withStore('readwrite', (s) => s.put(value, name)).then(() => undefined),
  removeItem: (name) =>
    withStore('readwrite', (s) => s.delete(name)).then(() => undefined),
};

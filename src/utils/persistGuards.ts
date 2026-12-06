import type { PersistStorage } from 'zustand/middleware';

/** Reads go through; writes and removals do nothing. For a tab that must not save. */
export function readOnly<S>(storage: PersistStorage<S>): PersistStorage<S> {
  return {
    getItem: (name) => storage.getItem(name),
    setItem: () => undefined,
    removeItem: () => undefined,
  };
}

/**
 * Writes go through, and every write reports its outcome: onResult(null) when it worked,
 * onResult(error) when it threw or rejected. The returned promise never rejects, so a failed
 * save (quota, private browsing, a blocked database) is never an unhandled rejection.
 */
export function reportWrites<S>(storage: PersistStorage<S>, onResult: (error: unknown) => void): PersistStorage<S> {
  return {
    getItem: (name) => storage.getItem(name),
    setItem: (name, value) => {
      try {
        return Promise.resolve(storage.setItem(name, value)).then(
          () => onResult(null),
          (e: unknown) => onResult(e ?? new Error('save failed')),
        );
      } catch (e) {
        onResult(e ?? new Error('save failed'));
      }
    },
    removeItem: (name) => storage.removeItem(name),
  };
}

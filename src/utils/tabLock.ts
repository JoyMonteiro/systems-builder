// One tab at a time may save. Every save writes the whole list of models, so a second tab
// holding an older copy would overwrite the first tab's edits. The first tab takes a Web Lock
// and keeps it until the tab closes; a later tab that can't get it saves nothing.

export type TabRole = 'writer' | 'reader';

/** The part of navigator.locks used here (narrow, so tests can stub it). */
export interface LockRequester {
  request(name: string, options: { ifAvailable: true }, callback: (lock: unknown) => Promise<void> | void): Promise<unknown>;
}

export const LOCK_NAME = 'systems-builder';

/** navigator.locks where it exists; undefined in old browsers and in node tests. */
export function browserLocks(): LockRequester | undefined {
  return typeof navigator === 'undefined' ? undefined : (navigator.locks ?? undefined);
}

/**
 * Try to become the tab that saves. Resolves 'writer' when this tab got the lock (and holds it for
 * the tab's lifetime), 'reader' when another tab holds it. Without a lock API, or if the request
 * fails, proceeds as the writer: that is how the app behaved before the lock existed.
 */
export function claimWriterLock(locks: LockRequester | undefined, name = LOCK_NAME): Promise<TabRole> {
  if (!locks) return Promise.resolve('writer');
  return new Promise<TabRole>((resolve) => {
    try {
      locks
        .request(name, { ifAvailable: true }, (lock) => {
          if (!lock) {
            resolve('reader');
            return;
          }
          resolve('writer');
          // Never settles, so the lock is released only when the tab closes.
          return new Promise<void>(() => undefined);
        })
        .catch(() => resolve('writer'));
    } catch {
      resolve('writer');
    }
  });
}

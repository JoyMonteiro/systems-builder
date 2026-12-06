import { describe, expect, test, vi } from 'vitest';
import { claimWriterLock, type LockRequester } from './tabLock';

// Stubs of navigator.locks.request with { ifAvailable: true }: the callback gets a lock or null.
const free = (): LockRequester & { held: () => boolean } => {
  let settled = false;
  return {
    request: (_name, _options, callback) => {
      const r = Promise.resolve(callback({ name: 'systems-builder' }));
      void r.then(() => (settled = true));
      return r;
    },
    held: () => !settled,
  };
};
const taken: LockRequester = { request: (_name, _options, callback) => Promise.resolve(callback(null)) };

describe('claimWriterLock', () => {
  test('got the lock → writer, and keeps holding it', async () => {
    const locks = free();
    expect(await claimWriterLock(locks)).toBe('writer');
    await new Promise((r) => setTimeout(r, 0));
    expect(locks.held()).toBe(true);
  });
  test('another tab holds it → reader', async () => {
    expect(await claimWriterLock(taken)).toBe('reader');
  });
  test('asks for the systems-builder lock without waiting for it', async () => {
    const request = vi.fn<LockRequester['request']>((_n, _o, cb) => Promise.resolve(cb(null)));
    await claimWriterLock({ request });
    expect(request).toHaveBeenCalledWith('systems-builder', { ifAvailable: true }, expect.any(Function));
  });
  test('no lock API → writer', async () => {
    expect(await claimWriterLock(undefined)).toBe('writer');
  });
  test('a failing lock API → writer', async () => {
    expect(await claimWriterLock({ request: () => Promise.reject(new Error('SecurityError')) })).toBe('writer');
    expect(
      await claimWriterLock({
        request: () => {
          throw new Error('nope');
        },
      }),
    ).toBe('writer');
  });
});

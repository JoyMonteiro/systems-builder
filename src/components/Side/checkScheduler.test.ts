import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { ModelEngine } from '../../core/engine';
import { energyBalance } from '../../core/fixtures';
import type { EngineIssue } from '../../core/issues';
import type { SbModel } from '../../core/model';
import {
  CHECK_DELAY_MS,
  CHECK_TIMEOUT_MS,
  type CheckState,
  checksFor,
  createCheckScheduler,
} from './checkScheduler';

/** An engine whose checks stay out until the test settles them, in the order they were sent. */
function fakeEngine() {
  const calls: { model: SbModel; resolve(i: EngineIssue[]): void; reject(e: Error): void }[] = [];
  const engine: ModelEngine = {
    check: (model) => new Promise((resolve, reject) => calls.push({ model, resolve, reject })),
    run: () => Promise.reject(new Error('not used')),
  };
  return { engine, calls };
}

const issue = (name: string): EngineIssue => ({ kind: 'units-equation', name, cameTo: 'watt', raw: name });
const model = (id: string, emitted = 'sigma*(H/C)^4'): SbModel => ({ ...energyBalance({ emitted }), id });

function setup() {
  const { engine, calls } = fakeEngine();
  const reports: CheckState[] = [];
  const scheduler = createCheckScheduler(engine, (s) => reports.push(s));
  return { calls, reports, scheduler };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('createCheckScheduler', () => {
  test('nothing is sent before 400 ms, and a second edit restarts the wait', async () => {
    const { calls, scheduler } = setup();
    const first = model('a');
    const second = model('a', 'sigma*(H/C)^3');
    scheduler.schedule(first);
    await vi.advanceTimersByTimeAsync(CHECK_DELAY_MS - 1);
    expect(calls).toHaveLength(0);
    scheduler.schedule(second);
    await vi.advanceTimersByTimeAsync(CHECK_DELAY_MS - 1);
    expect(calls).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(calls.map((c) => c.model)).toEqual([second]);
  });

  test('cancel drops a check that is still waiting', async () => {
    const { calls, scheduler } = setup();
    scheduler.schedule(model('a'));
    scheduler.cancel();
    await vi.advanceTimersByTimeAsync(CHECK_DELAY_MS * 2);
    expect(calls).toHaveLength(0);
  });

  test('a result that comes back after a newer check was sent is ignored', async () => {
    const { calls, reports, scheduler } = setup();
    const older = model('a');
    const newer = model('a', 'sigma*(H/C)^3');
    scheduler.schedule(older);
    await vi.advanceTimersByTimeAsync(CHECK_DELAY_MS);
    scheduler.schedule(newer);
    await vi.advanceTimersByTimeAsync(CHECK_DELAY_MS);
    expect(calls).toHaveLength(2);
    calls[1].resolve([issue('emitted')]);
    await vi.advanceTimersByTimeAsync(0);
    calls[0].resolve([]);
    await vi.advanceTimersByTimeAsync(0);
    expect(reports).toEqual([{ modelId: 'a', result: { model: newer, issues: [issue('emitted')] }, failed: false }]);
  });

  test('the latest check still applies while a newer edit waits to be sent', async () => {
    const { calls, reports, scheduler } = setup();
    const sent = model('a');
    scheduler.schedule(sent);
    await vi.advanceTimersByTimeAsync(CHECK_DELAY_MS);
    scheduler.schedule(model('a', 'sigma*(H/C)^3')); // not sent yet
    calls[0].resolve([]);
    await vi.advanceTimersByTimeAsync(0);
    expect(reports).toEqual([{ modelId: 'a', result: { model: sent, issues: [] }, failed: false }]);
  });

  test('a rejection reports failed; the next successful result clears it', async () => {
    const { calls, reports, scheduler } = setup();
    const m = model('a');
    scheduler.schedule(m);
    await vi.advanceTimersByTimeAsync(CHECK_DELAY_MS);
    calls[0].reject(new Error('Worker error'));
    await vi.advanceTimersByTimeAsync(0);
    expect(reports.at(-1)).toEqual({ modelId: 'a', result: null, failed: true });
    scheduler.schedule(m);
    await vi.advanceTimersByTimeAsync(CHECK_DELAY_MS);
    calls[1].resolve([]);
    await vi.advanceTimersByTimeAsync(0);
    expect(reports.at(-1)).toEqual({ modelId: 'a', result: { model: m, issues: [] }, failed: false });
  });

  test('no answer within the timeout reports failed; a late result still replaces it', async () => {
    const { calls, reports, scheduler } = setup();
    const m = model('a');
    scheduler.schedule(m);
    await vi.advanceTimersByTimeAsync(CHECK_DELAY_MS + CHECK_TIMEOUT_MS);
    expect(reports).toEqual([{ modelId: 'a', result: null, failed: true }]);
    calls[0].resolve([]);
    await vi.advanceTimersByTimeAsync(0);
    expect(reports.at(-1)).toEqual({ modelId: 'a', result: { model: m, issues: [] }, failed: false });
  });

  test('a check that settles in time leaves no timeout behind', async () => {
    const { calls, reports, scheduler } = setup();
    scheduler.schedule(model('a'));
    await vi.advanceTimersByTimeAsync(CHECK_DELAY_MS);
    calls[0].resolve([]);
    await vi.advanceTimersByTimeAsync(0);
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(CHECK_TIMEOUT_MS);
    expect(reports).toHaveLength(1);
  });
});

describe('checksFor', () => {
  const a = model('a');
  const b = model('b');
  test("a result for model A is not returned while model B is current", () => {
    const state: CheckState = { modelId: 'a', result: { model: a, issues: [issue('emitted')] }, failed: false };
    expect(checksFor(state, a)).toEqual({ result: state.result, failed: false });
    expect(checksFor(state, b)).toEqual({ result: null, failed: false });
  });
  test('a failure belongs to its model too: switching models clears the notice', () => {
    const state: CheckState = { modelId: 'a', result: null, failed: true };
    expect(checksFor(state, a)).toEqual({ result: null, failed: true });
    expect(checksFor(state, b)).toEqual({ result: null, failed: false });
  });
  test('nothing before the first check or without a model', () => {
    expect(checksFor(null, a)).toEqual({ result: null, failed: false });
    expect(checksFor({ modelId: 'a', result: null, failed: true }, null)).toEqual({ result: null, failed: false });
  });
});

import { useEffect, useRef, useState } from 'react';
import type { ModelEngine } from '../../core/engine';
import type { SbModel } from '../../core/model';
import type { CheckResult } from './itemChecks';

/** Wait this long after the last edit before asking the engine. */
export const CHECK_DELAY_MS = 400;
/**
 * A check still out after this long counts as failed, in case the engine's worker stops answering.
 * (A worker or wasm that can't be fetched makes the check reject at once; this is for a hang.) The
 * first check also loads the wasm (3.4 MB gzipped), hence the generous limit. A late result still
 * replaces it.
 */
export const CHECK_TIMEOUT_MS = 20000;

export interface Checks {
  /** The latest check of the current model, or null before the first one comes back. */
  result: CheckResult | null;
  /** The latest check failed or timed out (the engine didn't load, or couldn't read the model). */
  failed: boolean;
}

/**
 * Checks the model with the engine 400 ms after the last edit. The check runs in the engine's
 * worker, so typing never waits for it. A result that comes back after a newer check was sent is
 * dropped, so a stale result never replaces a newer one; until a new result arrives the last one
 * stays, so marks don't flicker while typing. A failed check shows no engine issues (the week-1
 * checks still show) and sets `failed`; the next edit tries again.
 */
export function useChecks(engine: ModelEngine | null, model: SbModel | null): Checks {
  const [state, setState] = useState<Checks>({ result: null, failed: false });
  const lastSent = useRef(0);

  useEffect(() => {
    if (!engine || !model) return;
    const timer = setTimeout(() => {
      const call = ++lastSent.current;
      let settled = false;
      const settle = (next: Checks) => {
        settled = true;
        if (call === lastSent.current) setState(next);
      };
      setTimeout(() => {
        if (!settled && call === lastSent.current) setState({ result: null, failed: true });
      }, CHECK_TIMEOUT_MS);
      engine.check(model).then(
        (issues) => settle({ result: { model, issues }, failed: false }),
        () => settle({ result: null, failed: true }),
      );
    }, CHECK_DELAY_MS);
    return () => clearTimeout(timer);
  }, [engine, model]);

  // A result belongs to the model it checked: none is shown for another model.
  const result = state.result !== null && model !== null && state.result.model.id === model.id ? state.result : null;
  return { result, failed: state.failed };
}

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

/** The outcome of the latest check, and the model (by id) it belongs to. */
export interface CheckState {
  modelId: string;
  result: CheckResult | null;
  failed: boolean;
}

export interface Checks {
  /** The latest check of the current model, or null before the first one comes back. */
  result: CheckResult | null;
  /** The latest check of the current model failed or timed out (the engine didn't load, or couldn't read it). */
  failed: boolean;
}

/** What to show for the current model: a state that belongs to another model shows nothing. */
export function checksFor(state: CheckState | null, model: SbModel | null): Checks {
  if (state === null || model === null || state.modelId !== model.id) return { result: null, failed: false };
  return { result: state.result, failed: state.failed };
}

export interface CheckScheduler {
  /** The model changed: check it once no further change has come for CHECK_DELAY_MS. */
  schedule(model: SbModel): void;
  /** Drop a check that is waiting to be sent. */
  cancel(): void;
}

/**
 * Sends `engine.check` CHECK_DELAY_MS after the last `schedule`, and reports each outcome. A result
 * that comes back after a newer check was sent is dropped, so a stale result never replaces a newer
 * one. A rejection, or no answer within CHECK_TIMEOUT_MS, reports `failed` with no result.
 */
export function createCheckScheduler(engine: ModelEngine, report: (s: CheckState) => void): CheckScheduler {
  let lastSent = 0;
  let waiting: ReturnType<typeof setTimeout> | undefined;

  const send = (model: SbModel) => {
    const call = ++lastSent;
    const latest = (s: CheckState) => {
      if (call === lastSent) report(s);
    };
    const failed: CheckState = { modelId: model.id, result: null, failed: true };
    const timeout = setTimeout(() => latest(failed), CHECK_TIMEOUT_MS);
    engine.check(model).then(
      (issues) => {
        clearTimeout(timeout);
        latest({ modelId: model.id, result: { model, issues }, failed: false });
      },
      () => {
        clearTimeout(timeout);
        latest(failed);
      },
    );
  };

  return {
    schedule(model) {
      clearTimeout(waiting);
      waiting = setTimeout(() => send(model), CHECK_DELAY_MS);
    },
    cancel() {
      clearTimeout(waiting);
      waiting = undefined;
    },
  };
}

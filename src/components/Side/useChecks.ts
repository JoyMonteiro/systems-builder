import { useEffect, useMemo, useState } from 'react';
import type { ModelEngine } from '../../core/engine';
import type { SbModel } from '../../core/model';
import { type Checks, type CheckState, checksFor, createCheckScheduler } from './checkScheduler';

/**
 * Checks the model with the engine 400 ms after the last edit (createCheckScheduler holds the
 * timing and the stale-result guard). The check runs in the engine's worker, so typing never waits
 * for it. Until a new result arrives the last one stays, so marks don't flicker while typing; a
 * result or failure for another model shows nothing.
 */
export function useChecks(engine: ModelEngine | null, model: SbModel | null): Checks {
  const [state, setState] = useState<CheckState | null>(null);
  const scheduler = useMemo(() => (engine ? createCheckScheduler(engine, setState) : null), [engine]);

  useEffect(() => {
    if (!scheduler || !model) return;
    scheduler.schedule(model);
    return () => scheduler.cancel();
  }, [scheduler, model]);

  return checksFor(state, model);
}

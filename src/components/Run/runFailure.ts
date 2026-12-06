export const RUN_FAILED = "The model can't run yet. Fix the items marked in amber first.";

/**
 * What the run panel says when a run fails: always the plain copy, never the engine's text. The
 * engine's text goes to the console (for the instructor) through `warn`.
 */
export function runFailure(e: unknown, warn: (message: string) => void = console.warn): string {
  warn(e instanceof Error ? e.message : String(e));
  return RUN_FAILED;
}

import { Project } from '@simlin/engine';
import type { SbModel } from './model';
import { type EngineIssue, itemForEngineName, parseEngineIssue } from './issues';
import { toXmile } from './xmile';

export interface RunResult { time: number[]; series: Record<string, number[]> } // keyed by normalised stock name
export interface ModelEngine { check(m: SbModel): Promise<EngineIssue[]>; run(m: SbModel): Promise<RunResult> }

/** The part of the engine's Project this module uses; tests pass a fake. */
export interface EngineProject {
  mainModel(): Promise<{
    check(): Promise<{ severity: string; message: string; variable?: string }[]>;
    run(): Promise<{ time: ArrayLike<number>; results: ReadonlyMap<string, ArrayLike<number>> }>;
  }>;
  dispose(): Promise<void>;
}
export type OpenProject = (xmile: string) => Promise<EngineProject>;

type EngineModel = Awaited<ReturnType<EngineProject['mainModel']>>;

const text = (e: unknown): string =>
  e instanceof Error ? e.message : typeof (e as { message?: unknown })?.message === 'string' ? (e as { message: string }).message : String(e);

/**
 * Opens a Project from the model's XMILE, runs `f` on its main model and disposes it. Every failure on
 * the way (writing the XMILE, opening, the worker, `f`, disposing) rejects with an Error whose message
 * is `${what}: ` and the engine's text: that text is for the console, not for students.
 */
async function withModel<T>(open: OpenProject, m: SbModel, what: string, f: (model: EngineModel) => Promise<T>): Promise<T> {
  try {
    const project = await open(toXmile(m));
    try {
      return await f(await project.mainModel());
    } finally {
      await project.dispose();
    }
  } catch (e) {
    throw new Error(`${what}: ${text(e)}`, { cause: e });
  }
}

/** One engine Project per call, opened from the model's XMILE and disposed afterwards. */
export function createSimlinEngine(open: OpenProject = (xmile) => Project.open(xmile)): ModelEngine {
  return {
    check: (m) =>
      withModel(open, m, 'The model could not be checked', async (model) => {
        const out: EngineIssue[] = [];
        for (const raw of await model.check()) {
          const issue = parseEngineIssue(raw);
          if (issue !== null) out.push(issue);
        }
        return out;
      }),
    run: (m) =>
      withModel(open, m, 'The model could not run', async (model) => {
        const run = await model.run();
        const series: Record<string, number[]> = {};
        for (const [key, values] of run.results) {
          const hit = itemForEngineName(m, key);
          if (hit?.type === 'stock') series[key] = Array.from(values);
        }
        return { time: Array.from(run.time), series };
      }),
  };
}

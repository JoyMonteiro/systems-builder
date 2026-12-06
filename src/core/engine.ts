import { Project } from '@simlin/engine';
import type { SbModel } from './model';
import { type EngineIssue, itemForEngineName, parseEngineIssue } from './issues';
import { toXmile } from './xmile';

export interface RunResult { time: number[]; series: Record<string, number[]> } // keyed by normalised stock name
export interface ModelEngine { check(m: SbModel): Promise<EngineIssue[]>; run(m: SbModel): Promise<RunResult> }

async function withModel<T>(m: SbModel, f: (model: Awaited<ReturnType<Project['mainModel']>>) => Promise<T>): Promise<T> {
  const project = await Project.open(toXmile(m));
  try {
    return await f(await project.mainModel());
  } finally {
    await project.dispose();
  }
}

/** One engine Project per call, opened from the model's XMILE and disposed afterwards. */
export function createSimlinEngine(): ModelEngine {
  return {
    check: (m) =>
      withModel(m, async (model) => {
        const out: EngineIssue[] = [];
        for (const raw of await model.check()) {
          const issue = parseEngineIssue(raw);
          if (issue !== null) out.push(issue);
        }
        return out;
      }),
    run: (m) =>
      withModel(m, async (model) => {
        let run;
        try {
          run = await model.run();
        } catch (e) {
          throw new Error(`The model could not run: ${e instanceof Error ? e.message : String(e)}`);
        }
        const series: Record<string, number[]> = {};
        for (const [key, values] of run.results) {
          const hit = itemForEngineName(m, key);
          if (hit?.type === 'stock') series[key] = Array.from(values);
        }
        return { time: Array.from(run.time), series };
      }),
  };
}

import type { Polarity, SbModel } from './model';

export type LoopType = 'reinforcing' | 'balancing' | 'unknown';
export interface Loop { id: string; nodeIds: string[]; stockIds: string[]; type: LoopType }

interface Edge { to: string; polarity: Polarity }

function buildGraph(m: SbModel): Map<string, Edge[]> {
  const adj = new Map<string, Edge[]>();
  for (const n of [...m.stocks, ...m.flows, ...m.parameters]) adj.set(n.id, []);
  const add = (from: string, to: string, polarity: Polarity) => {
    if (adj.has(from) && adj.has(to)) adj.get(from)!.push({ to, polarity });
  };
  for (const l of m.links) add(l.fromId, l.toId, l.polarity);
  for (const f of m.flows) {
    if (f.to.kind === 'stock') add(f.id, f.to.stockId, 'same');
    if (f.from.kind === 'stock') add(f.id, f.from.stockId, 'opposite');
  }
  return adj;
}

/**
 * All elementary cycles of the stock-and-flow graph. Each cycle is found once:
 * the DFS only visits nodes greater than its start, so a cycle closes only on
 * its smallest member.
 */
export function findLoops(m: SbModel): Loop[] {
  const adj = buildGraph(m);
  const stockSet = new Set(m.stocks.map((s) => s.id));
  const loops: Loop[] = [];
  const seen = new Set<string>();
  const path: string[] = [];
  const pols: Polarity[] = [];
  const onPath = new Set<string>();

  function dfs(u: string, start: string) {
    path.push(u);
    onPath.add(u);
    for (const e of adj.get(u) ?? []) {
      if (e.to === start) {
        const all = [...pols, e.polarity];
        const type: LoopType = all.includes('unset')
          ? 'unknown'
          : all.filter((p) => p === 'opposite').length % 2 === 0
            ? 'reinforcing'
            : 'balancing';
        const nodeIds = [...path];
        const id = [...nodeIds].sort().join('|');
        if (!seen.has(id + type)) {
          seen.add(id + type);
          loops.push({ id, nodeIds, stockIds: nodeIds.filter((n) => stockSet.has(n)), type });
        }
      } else if (!onPath.has(e.to) && e.to > start) {
        pols.push(e.polarity);
        dfs(e.to, start);
        pols.pop();
      }
    }
    path.pop();
    onPath.delete(u);
  }

  for (const start of adj.keys()) dfs(start, start);
  return loops;
}

const LABEL: Record<LoopType, string> = { reinforcing: 'Reinforcing', balancing: 'Balancing', unknown: 'Sign unknown' };

export function describeLoop(m: SbModel, loop: Loop): string {
  const names = loop.stockIds.map((id) => m.stocks.find((s) => s.id === id)?.name ?? id);
  const joined = names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return names.length ? `${LABEL[loop.type]}, through ${joined}` : LABEL[loop.type];
}

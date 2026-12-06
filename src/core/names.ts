import type { SbModel } from './model';

export function normaliseName(name: string): string {
  const n = name
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/[^a-z0-9_]/g, '_');
  return /^[0-9]/.test(n) ? `_${n}` : n;
}

export interface NameIssue { ids: string[]; name: string; kind: 'duplicate' | 'empty' }

export function nameIssues(m: SbModel): NameIssue[] {
  const nodes = [...m.stocks, ...m.flows, ...m.parameters];
  const empty: string[] = [];
  const byName = new Map<string, string[]>();
  for (const n of nodes) {
    const key = normaliseName(n.name);
    if (key === '') {
      empty.push(n.id);
      continue;
    }
    byName.set(key, [...(byName.get(key) ?? []), n.id]);
  }
  const issues: NameIssue[] = [];
  if (empty.length > 0) issues.push({ ids: [...empty].sort(), name: '', kind: 'empty' });
  for (const [name, ids] of byName) {
    if (ids.length > 1) issues.push({ ids: [...ids].sort(), name, kind: 'duplicate' });
  }
  return issues;
}

import type { SbModel } from './model';
import { normaliseName } from './names';

export const BUILTINS: ReadonlySet<string> = new Set([
  'min', 'max', 'if', 'then', 'else', 'sin', 'cos', 'tan', 'exp', 'ln', 'log10', 'sqrt', 'abs', 'and', 'or', 'not', 'pi', 'time', 'dt',
]);

export const DECIMAL = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;
const NUMBER = /(?<![A-Za-z0-9_.])(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?/g;

export function identifiers(equation: string): string[] {
  const stripped = equation.replace(NUMBER, ' ');
  const out: string[] = [];
  for (const tok of stripped.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? []) {
    if (BUILTINS.has(tok.toLowerCase())) continue;
    const n = normaliseName(tok);
    if (!out.includes(n)) out.push(n);
  }
  return out;
}

export type RefIssue =
  | { kind: 'unknown-name'; targetId: string; name: string }
  | { kind: 'unlinked-reference'; targetId: string; fromId: string }
  | { kind: 'unused-link'; targetId: string; linkId: string }
  | { kind: 'fixed-not-number'; targetId: string }
  | { kind: 'empty-equation'; targetId: string };

export function referenceIssues(m: SbModel): RefIssue[] {
  const byName = new Map<string, string>();
  for (const n of [...m.stocks, ...m.flows, ...m.parameters]) byName.set(normaliseName(n.name), n.id);
  const issues: RefIssue[] = [];

  for (const s of m.stocks) {
    for (const name of identifiers(s.initial)) {
      if (!byName.has(name)) issues.push({ kind: 'unknown-name', targetId: s.id, name });
    }
  }

  const targets = [...m.flows, ...m.parameters.filter((p) => p.kind === 'relationship')];
  for (const p of m.parameters) {
    if (p.kind !== 'fixed') continue;
    const eq = p.equation.trim();
    if (eq === '') issues.push({ kind: 'empty-equation', targetId: p.id });
    else if (!DECIMAL.test(eq) || !Number.isFinite(Number(eq))) issues.push({ kind: 'fixed-not-number', targetId: p.id });
    for (const l of m.links) if (l.toId === p.id) issues.push({ kind: 'unused-link', targetId: p.id, linkId: l.id });
  }
  for (const st of m.stocks) {
    for (const l of m.links) if (l.toId === st.id) issues.push({ kind: 'unused-link', targetId: st.id, linkId: l.id });
  }
  const flowIds = new Set(m.flows.map((f) => f.id));

  for (const t of targets) {
    if (t.equation.trim() === '') {
      issues.push({ kind: 'empty-equation', targetId: t.id });
      continue;
    }
    const used = new Set<string>();
    for (const name of identifiers(t.equation)) {
      const id = byName.get(name);
      if (id === undefined) issues.push({ kind: 'unknown-name', targetId: t.id, name });
      else used.add(id);
    }
    const incoming = m.links.filter((l) => l.toId === t.id);
    for (const id of used) {
      if (flowIds.has(id) || !incoming.some((l) => l.fromId === id)) issues.push({ kind: 'unlinked-reference', targetId: t.id, fromId: id });
    }
    for (const l of incoming) {
      if (flowIds.has(l.fromId) || !used.has(l.fromId)) issues.push({ kind: 'unused-link', targetId: t.id, linkId: l.id });
    }
  }
  return issues;
}

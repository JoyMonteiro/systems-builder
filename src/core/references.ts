import type { SbModel } from './model';
import { normaliseName } from './names';

export const BUILTINS: ReadonlySet<string> = new Set([
  'min', 'max', 'if', 'then', 'else', 'sin', 'cos', 'tan', 'exp', 'ln', 'log10', 'sqrt', 'abs', 'and', 'or', 'not', 'pi', 'time', 'dt',
]);

const DECIMAL = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;

/** True when the text (outer spaces aside) is one plain decimal number that is finite: what a fixed parameter holds. */
export function isNumberText(s: string): boolean {
  const t = s.trim();
  return DECIMAL.test(t) && Number.isFinite(Number(t));
}

// A number not inside an identifier: letters of any script count as identifier characters, so the
// 2 in "τ2" stays part of the name.
const NUMBER = /(?<![\p{L}\p{Nd}_.])(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?/gu;
/** An identifier, tokenised as normaliseName keeps it: letters of any script, decimal digits, `_`. */
const IDENTIFIER = /[\p{L}_][\p{L}\p{Nd}_]*/gu;

export function identifiers(equation: string): string[] {
  const stripped = equation.replace(NUMBER, ' ');
  const out: string[] = [];
  for (const tok of stripped.match(IDENTIFIER) ?? []) {
    if (BUILTINS.has(tok.toLowerCase())) continue;
    const n = normaliseName(tok);
    if (!out.includes(n)) out.push(n);
  }
  return out;
}

export type RefIssue =
  | { kind: 'unknown-name'; targetId: string; name: string }
  | { kind: 'unlinked-reference'; targetId: string; fromId: string }
  | { kind: 'flow-reference'; targetId: string; flowId: string }
  | { kind: 'unused-link'; targetId: string; linkId: string }
  | { kind: 'fixed-not-number'; targetId: string }
  | { kind: 'empty-equation'; targetId: string };

export function referenceIssues(m: SbModel): RefIssue[] {
  const byName = new Map<string, string>();
  for (const n of [...m.stocks, ...m.flows, ...m.parameters]) byName.set(normaliseName(n.name), n.id);
  const flowIds = new Set(m.flows.map((f) => f.id));
  const issues: RefIssue[] = [];

  // A start value needs no links, but it may not name a flow (neither may any equation).
  for (const s of m.stocks) {
    for (const name of identifiers(s.initial)) {
      const id = byName.get(name);
      if (id === undefined) issues.push({ kind: 'unknown-name', targetId: s.id, name });
      else if (flowIds.has(id)) issues.push({ kind: 'flow-reference', targetId: s.id, flowId: id });
    }
  }

  const targets = [...m.flows, ...m.parameters.filter((p) => p.kind === 'relationship')];
  for (const p of m.parameters) {
    if (p.kind !== 'fixed') continue;
    const eq = p.equation.trim();
    if (eq === '') issues.push({ kind: 'empty-equation', targetId: p.id });
    else if (!isNumberText(eq)) issues.push({ kind: 'fixed-not-number', targetId: p.id });
    for (const l of m.links) if (l.toId === p.id) issues.push({ kind: 'unused-link', targetId: p.id, linkId: l.id });
  }
  for (const st of m.stocks) {
    for (const l of m.links) if (l.toId === st.id) issues.push({ kind: 'unused-link', targetId: st.id, linkId: l.id });
  }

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
      // A link can't start at a flow, so naming one is its own error, not a missing link.
      if (flowIds.has(id)) issues.push({ kind: 'flow-reference', targetId: t.id, flowId: id });
      else if (!incoming.some((l) => l.fromId === id)) issues.push({ kind: 'unlinked-reference', targetId: t.id, fromId: id });
    }
    for (const l of incoming) {
      if (flowIds.has(l.fromId) || !used.has(l.fromId)) issues.push({ kind: 'unused-link', targetId: t.id, linkId: l.id });
    }
  }
  return issues;
}

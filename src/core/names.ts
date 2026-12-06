import type { SbModel } from './model';

// Control characters XML 1.0 forbids (tab, newline and carriage return are allowed).
// eslint-disable-next-line no-control-regex
const XML_ILLEGAL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g;

/** Drop the control characters XML can't hold. The export writes every text through this. */
export const stripControl = (s: string): string => s.replace(XML_ILLEGAL, '');

/**
 * The name written into the file (name attributes, references, equations) and so the name the
 * engine knows the item by. Lowercase; letters and decimal digits of any script are kept (the engine
 * keeps them), runs of spaces and hyphens become one `_`, anything else becomes `_`, and a leading
 * digit gets a `_` in front. Superscript and subscript digits (the ₂ in CO₂) are not decimal digits:
 * the engine's equation parser refuses them, so they become `_` too. Control characters are dropped first, as the export drops them, so two names
 * that would be written the same are also detected as the same.
 */
export function normaliseName(name: string): string {
  const n = stripControl(name)
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/[^\p{L}\p{Nd}_]/gu, '_');
  return /^\p{Nd}/u.test(n) ? `_${n}` : n;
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

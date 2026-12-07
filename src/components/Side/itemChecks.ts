import { type EngineIssue, isEmptyEquation, itemForEngineName, studentMessage } from '../../core/issues';
import type { SbModel } from '../../core/model';
import { nameIssues } from '../../core/names';
import { referenceIssues } from '../../core/references';
import { weekOneNotes } from './issueMessages';

export interface Note {
  text: string;
  /** Shown only after a deliberate click (what a unit check came to). */
  detail?: string;
  /** For "you drew no link from it": the item the missing link would start at. */
  addLinkFrom?: string;
  /** For a flow whose units don't match its stock per time unit: offer to show the model's time units. */
  showTimeUnits?: boolean;
}

export interface ItemCheck {
  /** Name notes, then reference notes, then engine notes. */
  notes: Note[];
  /** The equation (a stock's start value, a fixed parameter's value) is still empty: "no equation yet", not an error. */
  noEquation: boolean;
}

/** The engine's issues and the model it checked to find them. */
export interface CheckResult {
  model: SbModel;
  issues: EngineIssue[];
}

const UNKNOWN_DEPENDENCY = /:\s*unknown_dependency\b/;

/**
 * Engine notes by item id. Each issue is read against the model the engine checked, so an item
 * renamed since keeps its notes until the next result; items deleted since get none.
 *
 * - An empty equation is not an error: those issues are dropped (noEquation covers them).
 * - Issues the engine gives no item for (a summary, an unnamed item) are dropped.
 * - With two items sharing a name the engine keeps only one of them, so its issues describe a
 *   different model from the student's: all are dropped until the names differ.
 * - The engine's unknown_dependency restates "nothing in the model has that name", which the
 *   reference check already says in plainer words: dropped for items that have that note.
 * - A fixed parameter whose value isn't a number has its note ("a single number"); whatever the
 *   engine makes of the text (an unknown name, a parse error, units) restates it: all dropped.
 * - With a blank time unit the engine says every flow into or out of a stock has the wrong units:
 *   those units-stock issues are dropped (the run panel asks for a time unit instead).
 * - At most one note per item and issue kind (the engine repeats some issues).
 */
function engineNotes(m: SbModel, checked: CheckResult): Map<string, Note[]> {
  const out = new Map<string, Note[]>();
  const cm = checked.model;
  if (nameIssues(cm).some((n) => n.kind === 'duplicate')) return out;
  const refs = referenceIssues(cm);
  const unknownNameIn = new Set(refs.filter((r) => r.kind === 'unknown-name').map((r) => r.targetId));
  const notNumber = new Set(refs.filter((r) => r.kind === 'fixed-not-number').map((r) => r.targetId));
  const live = new Set([...m.stocks, ...m.flows, ...m.parameters].map((n) => n.id));
  const seen = new Set<string>();
  const noTimeUnit = cm.sim.timeUnits.trim() === '';
  for (const issue of checked.issues) {
    if (issue.name === undefined || isEmptyEquation(issue)) continue;
    if (noTimeUnit && issue.kind === 'units-stock') continue;
    const id = itemForEngineName(cm, issue.name)?.item.id;
    if (id === undefined || !live.has(id) || notNumber.has(id)) continue;
    if (UNKNOWN_DEPENDENCY.test(issue.raw) && unknownNameIn.has(id)) continue;
    const key = `${id}\n${issue.kind}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const note: Note = studentMessage(issue, cm);
    if (issue.kind === 'units-stock') note.showTimeUnits = true;
    out.set(id, [...(out.get(id) ?? []), note]);
  }
  return out;
}

/**
 * What each item shows: its notes (week-1 name and reference checks on the current model, then the
 * engine's, if a check has come back) and whether its equation is still empty. Items with nothing to
 * show are left out.
 */
export function itemChecks(m: SbModel, checked: CheckResult | null): Map<string, ItemCheck> {
  const out = new Map<string, ItemCheck>();
  const at = (id: string): ItemCheck => {
    let c = out.get(id);
    if (!c) {
      c = { notes: [], noEquation: false };
      out.set(id, c);
    }
    return c;
  };
  for (const [id, notes] of weekOneNotes(m)) at(id).notes.push(...notes);
  if (checked) for (const [id, notes] of engineNotes(m, checked)) at(id).notes.push(...notes);
  for (const r of referenceIssues(m)) if (r.kind === 'empty-equation') at(r.targetId).noEquation = true;
  for (const s of m.stocks) if (s.initial.trim() === '') at(s.id).noEquation = true;
  return out;
}

/** Items with at least one note: these get the amber mark on the canvas. */
export function flaggedIds(checks: Map<string, ItemCheck>): Set<string> {
  return new Set([...checks].filter(([, c]) => c.notes.length > 0).map(([id]) => id));
}

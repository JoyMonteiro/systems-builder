import type { SbModel } from '../../core/model';
import { nodeById } from '../../core/model';
import { nameIssues } from '../../core/names';
import { referenceIssues } from '../../core/references';

export const MSG = {
  duplicate: 'Another item already has this name.',
  empty: 'This needs a name.',
  unknown: (name: string) => `This equation uses ${name}, but nothing in the model has that name.`,
  unlinked: (name: string) => `This equation uses ${name}, but you drew no link from it.`,
  flowReference: (name: string) => `${name} is a flow. Equations use stocks and parameters, not flows.`,
  unused: (name: string) => `You drew a link from ${name}, but the equation doesn't use it.`,
  fixedNotNumber: 'A fixed parameter is a single number.',
};

/** A week-1 message; a missing link also names where the link would start, so the note can offer to draw it. */
export interface WeekOneNote {
  text: string;
  addLinkFrom?: string;
}

/**
 * Week-1 notes (names, then references) for every item that has any, each list in display order.
 * Empty equations give no note.
 */
export function weekOneNotes(m: SbModel): Map<string, WeekOneNote[]> {
  const out = new Map<string, WeekOneNote[]>();
  const add = (id: string, text: string, addLinkFrom?: string) =>
    out.set(id, [...(out.get(id) ?? []), addLinkFrom === undefined ? { text } : { text, addLinkFrom }]);
  for (const n of nameIssues(m)) {
    for (const id of n.ids) add(id, n.kind === 'duplicate' ? MSG.duplicate : MSG.empty);
  }
  const nameOf = (nodeId: string) => nodeById(m, nodeId)?.name ?? nodeId;
  for (const r of referenceIssues(m)) {
    switch (r.kind) {
      case 'unknown-name':
        add(r.targetId, MSG.unknown(r.name));
        break;
      case 'unlinked-reference':
        // A relationship naming itself can't be fixed by a link.
        add(r.targetId, MSG.unlinked(nameOf(r.fromId)), r.fromId === r.targetId ? undefined : r.fromId);
        break;
      case 'flow-reference':
        add(r.targetId, MSG.flowReference(nameOf(r.flowId)));
        break;
      case 'unused-link': {
        const link = m.links.find((l) => l.id === r.linkId);
        add(r.targetId, MSG.unused(link ? nameOf(link.fromId) : r.linkId));
        break;
      }
      case 'fixed-not-number':
        add(r.targetId, MSG.fixedNotNumber);
        break;
      case 'empty-equation':
        break;
    }
  }
  return out;
}

/** Week-1 messages (the notes' text) for every item that has any, each list in display order. */
export function weekOneMessages(m: SbModel): Map<string, string[]> {
  return new Map([...weekOneNotes(m)].map(([id, notes]) => [id, notes.map((n) => n.text)]));
}

/** Week-1 messages for one item, in display order. Empty equations give no message. */
export function issuesFor(m: SbModel, id: string): string[] {
  return weekOneMessages(m).get(id) ?? [];
}

/** True when the item's equation (or a fixed value) is still empty. */
export function hasEmptyEquation(m: SbModel, id: string): boolean {
  return referenceIssues(m).some((r) => r.kind === 'empty-equation' && r.targetId === id);
}

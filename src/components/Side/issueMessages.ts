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

/** Week-1 messages for one item, in display order. Empty equations give no message. */
export function issuesFor(m: SbModel, id: string): string[] {
  const out: string[] = [];
  for (const n of nameIssues(m)) {
    if (!n.ids.includes(id)) continue;
    out.push(n.kind === 'duplicate' ? MSG.duplicate : MSG.empty);
  }
  const nameOf = (nodeId: string) => nodeById(m, nodeId)?.name ?? nodeId;
  for (const r of referenceIssues(m)) {
    if (r.targetId !== id) continue;
    switch (r.kind) {
      case 'unknown-name':
        out.push(MSG.unknown(r.name));
        break;
      case 'unlinked-reference':
        out.push(MSG.unlinked(nameOf(r.fromId)));
        break;
      case 'flow-reference':
        out.push(MSG.flowReference(nameOf(r.flowId)));
        break;
      case 'unused-link': {
        const link = m.links.find((l) => l.id === r.linkId);
        out.push(MSG.unused(link ? nameOf(link.fromId) : r.linkId));
        break;
      }
      case 'fixed-not-number':
        out.push(MSG.fixedNotNumber);
        break;
      case 'empty-equation':
        break;
    }
  }
  return out;
}

/** True when the item's equation (or a fixed value) is still empty. */
export function hasEmptyEquation(m: SbModel, id: string): boolean {
  return referenceIssues(m).some((r) => r.kind === 'empty-equation' && r.targetId === id);
}

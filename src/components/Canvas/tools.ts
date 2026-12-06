import type { FlowEnd, Position, SbModel } from '../../core/model';

export type Tool = 'select' | 'stock' | 'fixed' | 'relationship' | 'flow' | 'link';

export const TOOLS: { id: Tool; label: string; title: string }[] = [
  { id: 'select', label: 'Select', title: 'Select and move' },
  { id: 'stock', label: 'Stock', title: 'Place a stock' },
  { id: 'fixed', label: 'Parameter', title: 'Place a fixed parameter (a number)' },
  { id: 'relationship', label: 'Relationship', title: 'Place a relationship parameter (an equation)' },
  { id: 'flow', label: 'Flow', title: 'Draw a flow' },
  { id: 'link', label: 'Link', title: 'Draw a link' },
];

/**
 * What a press landed on. A flow's valve and its pipe are both `flow`. A link's line and its
 * polarity badge carry the press point, because outside Select they count as empty canvas.
 */
export type Target =
  | { kind: 'canvas'; at: Position }
  | { kind: 'stock'; id: string }
  | { kind: 'parameter'; id: string }
  | { kind: 'flow'; id: string }
  | { kind: 'cloud'; flowId: string; side: 'from' | 'to' }
  | { kind: 'link'; id: string; at: Position }
  | { kind: 'badge'; id: string; at: Position };

/** The first click of a two-click tool. */
export type Pending = { tool: 'flow'; from: FlowEnd } | { tool: 'link'; fromId: string } | null;

/** What the canvas should do with a press. */
export type Step =
  | { do: 'none' }
  | { do: 'select'; id: string | null; drag?: string }
  | { do: 'place'; kind: 'stock' | 'fixed' | 'relationship'; at: Position }
  | { do: 'pending'; pending: Pending }
  | { do: 'addFlow'; from: FlowEnd; to: FlowEnd }
  | { do: 'addLink'; fromId: string; toId: string }
  | { do: 'cycle'; id: string }
  | { do: 'refuse'; hint: string };

export const REFUSE = {
  linkTarget: 'A link goes into a flow or a relationship parameter',
  linkSource: 'A link starts at a stock or a parameter',
  linkDuplicate: 'That link is already drawn',
  flowStart: 'A flow starts at a stock, or on empty canvas for a cloud',
  flowEnd: 'A flow ends at a stock, or on empty canvas for a cloud',
  flowSameStock: "A flow can't start and end at the same stock",
  flowNoStock: 'A flow needs a stock at one end',
} as const;

export function toolHint(tool: Tool, pending: Pending): string {
  switch (tool) {
    case 'select':
      return 'Drag to move · click to select · Delete removes the selection · click a sign to change it';
    case 'stock':
      return 'Click on the canvas to place a stock';
    case 'fixed':
      return 'Click on the canvas to place a fixed parameter (a number)';
    case 'relationship':
      return 'Click on the canvas to place a relationship parameter (an equation)';
    case 'flow':
      return pending
        ? 'Now click a stock, or empty canvas for a cloud, where the flow ends · Esc cancels'
        : 'Click a stock, or empty canvas for a cloud, where the flow starts';
    case 'link':
      return pending
        ? "Now click a flow's valve or a relationship parameter · Esc cancels"
        : 'Click the stock or parameter the link comes from';
  }
}

/** Selecting (and, for movable things, starting a drag) — what a press on an item does outside the drawing tools. */
function selectStep(target: Target): Step {
  switch (target.kind) {
    case 'canvas':
      return { do: 'select', id: null };
    case 'stock':
    case 'parameter':
      return { do: 'select', id: target.id, drag: target.id };
    case 'flow':
      return { do: 'select', id: target.id };
    case 'cloud':
      return { do: 'select', id: target.flowId, drag: `${target.flowId}:${target.side}` };
    case 'link':
      return { do: 'select', id: target.id };
    case 'badge':
      return { do: 'cycle', id: target.id };
  }
}

function flowStep(pending: Pending, target: Target): Step {
  const end: FlowEnd | null =
    target.kind === 'stock'
      ? { kind: 'stock', stockId: target.id }
      : target.kind === 'canvas'
        ? { kind: 'cloud', position: target.at }
        : null;
  if (!pending || pending.tool !== 'flow') {
    return end ? { do: 'pending', pending: { tool: 'flow', from: end } } : { do: 'refuse', hint: REFUSE.flowStart };
  }
  if (!end) return { do: 'refuse', hint: REFUSE.flowEnd };
  const from = pending.from;
  if (from.kind === 'cloud' && end.kind === 'cloud') return { do: 'refuse', hint: REFUSE.flowNoStock };
  if (from.kind === 'stock' && end.kind === 'stock' && from.stockId === end.stockId) {
    return { do: 'refuse', hint: REFUSE.flowSameStock };
  }
  return { do: 'addFlow', from, to: end };
}

function linkStep(pending: Pending, target: Target, m: SbModel): Step {
  if (!pending || pending.tool !== 'link') {
    if (target.kind === 'stock' || target.kind === 'parameter') {
      return { do: 'pending', pending: { tool: 'link', fromId: target.id } };
    }
    if (target.kind === 'canvas') return { do: 'none' };
    return { do: 'refuse', hint: REFUSE.linkSource };
  }
  const fromId = pending.fromId;
  // Clicking empty canvas or the source again drops the half-drawn link.
  if (target.kind === 'canvas') return { do: 'pending', pending: null };
  if ((target.kind === 'stock' || target.kind === 'parameter') && target.id === fromId) {
    return { do: 'pending', pending: null };
  }
  const intoFlow = target.kind === 'flow';
  const intoRelationship =
    target.kind === 'parameter' && m.parameters.some((p) => p.id === target.id && p.kind === 'relationship');
  if (!intoFlow && !intoRelationship) return { do: 'refuse', hint: REFUSE.linkTarget };
  const toId = target.id;
  if (m.links.some((l) => l.fromId === fromId && l.toId === toId)) return { do: 'refuse', hint: REFUSE.linkDuplicate };
  return { do: 'addLink', fromId, toId };
}

/** The canvas's click rules, kept pure so they can be tested without a browser. */
export function decide(tool: Tool, pending: Pending, target: Target, m: SbModel): Step {
  // Links lie over everything; while drawing they are transparent, so a press on one acts on the canvas.
  if (tool !== 'select' && (target.kind === 'link' || target.kind === 'badge')) {
    return decide(tool, pending, { kind: 'canvas', at: target.at }, m);
  }
  if (tool === 'flow') return flowStep(pending, target);
  if (tool === 'link') return linkStep(pending, target, m);
  if (target.kind === 'canvas' && tool !== 'select') return { do: 'place', kind: tool, at: target.at };
  return selectStep(target);
}

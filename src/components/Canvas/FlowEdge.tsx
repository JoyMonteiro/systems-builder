import type { PointerEvent as ReactPointerEvent } from 'react';
import type { Flow, Position } from '../../core/model';
import { MARK_COLOUR } from './IssueMark';
import { VALVE_R, type FlowShape } from './layout';

export type FlowPart = 'flow' | 'from' | 'to';

interface Props {
  flow: Flow;
  shape: FlowShape;
  /** Cloud glyph centres at the ends that are clouds. */
  clouds: { from: Position | null; to: Position | null };
  selected: boolean;
  dimmed?: boolean;
  /** Something to check: the valve is filled amber (a dot beside it would sit under the links' arrowheads). */
  flagged?: boolean;
  cursor?: string;
  /** 'flow' for the pipe or valve, 'from'/'to' for a cloud. */
  onPointerDown: (part: FlowPart, e: ReactPointerEvent<SVGElement>) => void;
}

// Overlapping puffs: drawn once with a thick stroke, then again filled without one,
// so only the outline of their union shows.
const PUFFS = [
  { x: -10, y: 3, r: 7 },
  { x: 0, y: -3, r: 9 },
  { x: 10, y: 3, r: 7 },
  { x: 0, y: 5, r: 7 },
];

function Cloud({ at, colour, cursor, onPointerDown }: {
  at: Position;
  colour: string;
  cursor?: string;
  onPointerDown: (e: ReactPointerEvent<SVGElement>) => void;
}) {
  return (
    <g transform={`translate(${at.x} ${at.y})`} style={{ pointerEvents: 'auto', cursor, touchAction: 'none' }} onPointerDown={onPointerDown}>
      {PUFFS.map((p, i) => (
        <circle key={`o${i}`} cx={p.x} cy={p.y} r={p.r} fill={colour} stroke={colour} strokeWidth={3} />
      ))}
      {PUFFS.map((p, i) => (
        <circle key={`i${i}`} cx={p.x} cy={p.y} r={p.r} fill="#fff" />
      ))}
    </g>
  );
}

/** A flow: a thick double-line pipe with an arrowhead, a valve at the midpoint with the name beside it, and clouds at free ends. */
export function FlowEdge({ flow, shape, clouds, selected, dimmed = false, flagged = false, cursor, onPointerDown }: Props) {
  const colour = selected ? '#1565C0' : '#334155';
  const d = `M ${shape.start.x} ${shape.start.y} L ${shape.end.x} ${shape.end.y}`;
  const press = (part: FlowPart) => (e: ReactPointerEvent<SVGElement>) => onPointerDown(part, e);
  return (
    <g data-flow-id={flow.id} style={{ opacity: dimmed ? 0.25 : 1, transition: 'opacity .2s ease' }}>
      <path d={d} stroke={colour} strokeWidth={9} fill="none" />
      <path d={d} stroke="#fff" strokeWidth={4} fill="none" />
      {shape.head && <polygon points={shape.head} fill={colour} />}
      <path
        d={`M ${shape.start.x} ${shape.start.y} L ${shape.tip.x} ${shape.tip.y}`}
        stroke="transparent"
        strokeWidth={16}
        fill="none"
        style={{ pointerEvents: 'stroke', cursor }}
        onPointerDown={press('flow')}
      />
      <circle
        cx={shape.valve.x}
        cy={shape.valve.y}
        r={VALVE_R}
        fill={flagged ? MARK_COLOUR : '#fff'}
        role={flagged ? 'img' : undefined}
        aria-label={flagged ? 'Something to check' : undefined}
        stroke={colour}
        strokeWidth={2}
        style={{ pointerEvents: 'auto', cursor }}
        onPointerDown={press('flow')}
      />
      <text
        x={shape.label.x}
        y={shape.label.y}
        textAnchor={shape.label.anchor}
        fontSize={12}
        fill={selected ? '#1565C0' : '#0f172a'}
        style={{ userSelect: 'none', pointerEvents: 'auto', cursor }}
        onPointerDown={press('flow')}
      >
        {flow.name}
      </text>
      {clouds.from && <Cloud at={clouds.from} colour={colour} cursor={cursor} onPointerDown={press('from')} />}
      {clouds.to && <Cloud at={clouds.to} colour={colour} cursor={cursor} onPointerDown={press('to')} />}
    </g>
  );
}

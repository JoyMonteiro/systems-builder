import type { PointerEvent as ReactPointerEvent } from 'react';
import type { Parameter } from '../../core/model';
import { formatUnits } from '../../core/units';
import { IssueMark } from './IssueMark';

interface Props {
  parameter: Parameter;
  selected: boolean;
  /** The start of a link being drawn. */
  pending?: boolean;
  dimmed?: boolean;
  /** Something to check: draw the amber mark. */
  flagged?: boolean;
  cursor?: string;
  onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void;
}

/**
 * A fixed parameter is a plain label, "name = value units"; a relationship
 * parameter is a rounded tag with its name over its equation.
 */
export function ParameterNode({
  parameter: p,
  selected,
  pending = false,
  dimmed = false,
  flagged = false,
  cursor,
  onPointerDown,
}: Props) {
  const ring = pending ? '0 0 0 2px #1565C0' : selected ? '0 0 0 2px #90CAF9' : undefined;
  const units = p.units ? formatUnits(p.units) : '';
  const isFixed = p.kind === 'fixed';
  return (
    <div
      data-node-id={p.id}
      className={`absolute select-none whitespace-nowrap ${
        isFixed ? 'rounded px-1.5 py-0.5' : 'rounded-full border border-violet-400 bg-violet-50 px-3 py-1 text-center'
      }`}
      style={{
        left: p.position.x,
        top: p.position.y,
        transform: 'translate(-50%, -50%)',
        zIndex: 2,
        boxShadow: ring,
        opacity: dimmed ? 0.25 : 1,
        transition: 'opacity .2s ease',
        cursor,
        touchAction: 'none',
      }}
      onPointerDown={onPointerDown}
    >
      {isFixed ? (
        <span className="text-sm text-slate-800">
          <span className="font-medium">{p.name}</span>
          {p.equation && <span> = {p.equation}</span>}
          {units && <span className="text-slate-500"> {units}</span>}
        </span>
      ) : (
        <>
          <div className="text-sm font-medium text-violet-900">{p.name}</div>
          {p.equation && (
            <div className="max-w-[240px] truncate font-mono text-xs text-violet-700" title={p.equation}>
              {p.equation}
            </div>
          )}
        </>
      )}
      {flagged && <IssueMark />}
    </div>
  );
}

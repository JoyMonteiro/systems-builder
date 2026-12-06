import type { PointerEvent as ReactPointerEvent } from 'react';
import type { Stock } from '../../core/model';
import { formatUnits } from '../../core/units';
import { IssueMark } from './IssueMark';

interface Props {
  stock: Stock;
  selected: boolean;
  /** The start of a flow or link being drawn. */
  pending?: boolean;
  dimmed?: boolean;
  /** Something to check: draw the amber mark. */
  flagged?: boolean;
  cursor?: string;
  onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void;
}

/** A stock: a box with its name and formatted units, centred on its position. */
export function StockNode({ stock, selected, pending = false, dimmed = false, flagged = false, cursor, onPointerDown }: Props) {
  const ring = pending ? '0 0 0 3px #1565C0' : selected ? '0 0 0 3px #90CAF9' : undefined;
  return (
    <div
      data-node-id={stock.id}
      className="absolute select-none whitespace-nowrap border-2 border-slate-700 bg-white px-4 py-2 text-center"
      style={{
        left: stock.position.x,
        top: stock.position.y,
        transform: 'translate(-50%, -50%)',
        minWidth: 96,
        zIndex: 2,
        boxShadow: ring,
        opacity: dimmed ? 0.25 : 1,
        transition: 'opacity .2s ease',
        cursor,
        touchAction: 'none',
      }}
      onPointerDown={onPointerDown}
    >
      <div className="text-sm font-semibold text-slate-900">{stock.name}</div>
      {stock.units && <div className="text-xs text-slate-500">{formatUnits(stock.units)}</div>}
      {flagged && <IssueMark />}
    </div>
  );
}

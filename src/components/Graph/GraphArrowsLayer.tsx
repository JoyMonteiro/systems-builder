import type { ReactNode } from 'react';

export interface GraphArrow {
  id: string;
  d: string;
  mid: { x: number; y: number };
  p75: { x: number; y: number };
  polarity: 'same' | 'opposite' | 'unset';
  loopColours: string[];      // colours of loops this arrow belongs to (CLD only)
  selected: boolean;
  dimmed: boolean;
  showBadge: boolean;
  pulse: boolean;             // amber pulse for unset (systems/CLD)
  marker?: string;            // id of a marker (e.g. from extraDefs) for the unselected arrow's end
}

export interface GraphLoopRing {
  id: string;
  colour: string;
  boundingBox: { x: number; y: number; w: number; h: number };
  centroid: { x: number; y: number };
  label: string;
  name: string;
  type: 'reinforcing' | 'balancing' | 'unknown';
  focused: boolean;
  dimmed: boolean;
}

interface Props {
  arrows: GraphArrow[];
  loops?: GraphLoopRing[];
  onSelectArrow?: (id: string) => void;
  onCycleArrowPolarity?: (id: string) => void;
  onDeleteArrow?: (id: string) => void;
  onHoverLoop?: (id: string | null) => void;
  onSelectLoop?: (id: string) => void;
  extraDefs?: ReactNode;
}

const polarityFill = (p: GraphArrow['polarity']) =>
  p === 'same' ? '#4CAF50' : p === 'opposite' ? '#E53935' : '#FFB300';
const polaritySymbol = (p: GraphArrow['polarity']) =>
  p === 'same' ? '+' : p === 'opposite' ? '−' : '?';

export function GraphArrowsLayer({
  arrows, loops = [], onSelectArrow, onCycleArrowPolarity, onDeleteArrow, onHoverLoop, onSelectLoop, extraDefs,
}: Props) {
  return (
    <svg className="pointer-events-none absolute inset-0 w-full h-full"
         width="100%" height="100%" style={{ zIndex: 5, overflow: 'visible' }}>
      <defs>
        <marker id="arrowhead" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 Z" fill="#555555" />
        </marker>
        <marker id="arrowhead-sel" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 Z" fill="#1565C0" />
        </marker>
        {extraDefs}
        <style>{`
          @keyframes softPulse { 0%{stroke-opacity:.3;stroke-width:6px}50%{stroke-opacity:.7;stroke-width:10px}100%{stroke-opacity:.3;stroke-width:6px} }
          .pulse-link { animation: softPulse 2s infinite ease-in-out; }
        `}</style>
      </defs>

      {/* Loop rings */}
      {loops.map((l) => (
        <rect key={`ring-${l.id}`} x={l.boundingBox.x} y={l.boundingBox.y}
              width={l.boundingBox.w} height={l.boundingBox.h} rx={24} fill="none"
              stroke={l.colour} strokeWidth={l.focused ? 4 : 2}
              strokeDasharray={l.focused ? 'none' : '8 6'}
              opacity={l.dimmed ? 0.05 : l.focused ? 0.5 : 0.15}
              className="transition-all duration-300" />
      ))}

      {/* Arrows */}
      {arrows.map((a) => (
        <g key={a.id} className="transition-all duration-300" style={{ opacity: a.dimmed ? 0.22 : 1 }}>
          {a.loopColours.map((c, i) => (
            <path key={`tint-${i}`} d={a.d} fill="none" stroke={c} strokeWidth={7} opacity={0.4} strokeLinecap="round" />
          ))}
          {a.pulse && (
            <path d={a.d} fill="none" stroke="#FFB300" strokeWidth={7} strokeLinecap="round" className="pulse-link" />
          )}
          <path d={a.d} fill="none" stroke="transparent" strokeWidth={16}
                className="pointer-events-auto cursor-pointer"
                onPointerDown={(e) => { e.stopPropagation(); onSelectArrow?.(a.id); }} />
          <path d={a.d} fill="none" stroke={a.selected ? '#1565C0' : '#555555'}
                strokeWidth={a.selected ? 3.5 : 2}
                markerEnd={`url(#${a.selected ? 'arrowhead-sel' : (a.marker ?? 'arrowhead')})`} />
          {a.showBadge && (
            <g className="pointer-events-auto cursor-pointer"
               onPointerDown={(e) => { e.stopPropagation(); onCycleArrowPolarity?.(a.id); }}>
              <circle cx={a.p75.x} cy={a.p75.y} r={8.5} fill={polarityFill(a.polarity)} stroke="#fff" strokeWidth={1} />
              <text x={a.p75.x} y={a.p75.y + 3.5} textAnchor="middle" fontSize={10} fontWeight="bold" fill="#fff"
                    style={{ userSelect: 'none' }}>{polaritySymbol(a.polarity)}</text>
            </g>
          )}
          {a.selected && onDeleteArrow && (
            <g className="pointer-events-auto cursor-pointer"
               onPointerDown={(e) => { e.stopPropagation(); onDeleteArrow(a.id); }}>
              <circle cx={a.mid.x} cy={a.mid.y} r={9} fill="#fff" stroke="#E53935" strokeWidth={1.5} />
              <text x={a.mid.x} y={a.mid.y + 3.5} textAnchor="middle" fontSize={12} fontWeight="bold" fill="#E53935">×</text>
            </g>
          )}
        </g>
      ))}

      {/* Loop centroid badges */}
      {loops.map((l) => (
        <foreignObject key={`badge-${l.id}`} x={l.centroid.x - 70} y={l.centroid.y - 22} width={140} height={44}
                       className="pointer-events-auto" style={{ opacity: l.dimmed ? 0.25 : 1, transition: 'all .3s ease' }}>
          <div className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1 shadow-sm bg-white select-none cursor-pointer"
               style={{ borderColor: l.colour }}
               onMouseEnter={() => onHoverLoop?.(l.id)} onMouseLeave={() => onHoverLoop?.(null)}
               onPointerDown={(e) => { e.stopPropagation(); onSelectLoop?.(l.id); }}>
            <div className="flex h-5 w-5 items-center justify-center rounded-full text-white font-black text-[12px]"
                 style={{ backgroundColor: l.colour }}>
              {l.type === 'reinforcing' ? '⟳' : l.type === 'balancing' ? '⟲' : '?'}
            </div>
            <div className="flex flex-col min-w-0 leading-none">
              <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider">{l.label}</span>
              <span className="truncate text-[11px] font-bold text-gray-800" title={l.name}>{l.name}</span>
            </div>
          </div>
        </foreignObject>
      ))}
    </svg>
  );
}

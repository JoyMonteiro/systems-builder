import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { findLoops } from '../../core/loops';
import { linkHasSign, type Position, type SbModel } from '../../core/model';
import { current, useModelStore } from '../../store/modelStore';
import { arrowBetween, type Rect } from '../../utils/arrowGeometry';
import { GraphArrowsLayer, type GraphArrow } from '../Graph/GraphArrowsLayer';
import { FlowEdge, type FlowPart } from './FlowEdge';
import {
  bowedArrow,
  CLOUD_SIZE,
  DEFAULT_PARAMETER_SIZE,
  DEFAULT_STOCK_SIZE,
  diagramSize,
  endRect,
  flowShape,
  loopParts,
  positionOf,
  rectAt,
  valveRect,
  withPosition,
  type FlowShape,
  type Size,
} from './layout';
import { ParameterNode } from './ParameterNode';
import { StockNode } from './StockNode';
import { Toolbar } from './Toolbar';
import { decide, toolHint, type Pending, type Target, type Tool } from './tools';

interface Props {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** When set, everything outside this loop (an id from findLoops) is dimmed. */
  activeLoopId?: string | null;
  /** Items with something to check: each gets a small amber mark. */
  flaggedIds?: ReadonlySet<string>;
  /** True while the canvas is hidden (help open): its keyboard shortcuts do nothing. */
  inert?: boolean;
}

/** Id of the element that holds the whole drawing (for PNG export). */
export const DIAGRAM_ID = 'diagram';

const LINK_HEAD = 'sb-link-head';
const DRAG_THRESHOLD = 3;

const sameSizes = (a: Record<string, Size>, b: Record<string, Size>) => {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => b[k] && a[k].w === b[k].w && a[k].h === b[k].h);
};

/** Rects of stocks and parameters, centred on their positions, at their rendered sizes. */
function nodeRects(m: SbModel, sizes: Record<string, Size>): Map<string, Rect> {
  const rects = new Map<string, Rect>();
  for (const s of m.stocks) rects.set(s.id, rectAt(s.position, sizes[s.id] ?? DEFAULT_STOCK_SIZE));
  for (const p of m.parameters) rects.set(p.id, rectAt(p.position, sizes[p.id] ?? DEFAULT_PARAMETER_SIZE));
  return rects;
}

export function Canvas({ selectedId, onSelect, activeLoopId = null, flaggedIds, inert = false }: Props) {
  const stored = useModelStore(current);
  const diagramRef = useRef<HTMLDivElement>(null);
  /** Where the last press landed, in diagram coordinates (link presses arrive without an event). */
  const lastDown = useRef<Position>({ x: 0, y: 0 });
  const [tool, setToolState] = useState<Tool>('select');
  const [pending, setPending] = useState<Pending>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pointer, setPointer] = useState<Position | null>(null);
  const [sizes, setSizes] = useState<Record<string, Size>>({});
  // A drag in progress is drawn from local state and written to the store once, when it ends.
  const [drag, setDrag] = useState<{ key: string; position: Position } | null>(null);
  const model = useMemo(
    () => (stored && drag ? withPosition(stored, drag.key, drag.position) : stored),
    [stored, drag],
  );

  // Measure rendered nodes whenever the model changes (node sizes depend only on its content);
  // only a real change of size triggers another render.
  useLayoutEffect(() => {
    const root = diagramRef.current;
    if (!root) return;
    const next: Record<string, Size> = {};
    root.querySelectorAll<HTMLElement>('[data-node-id]').forEach((el) => {
      next[el.dataset.nodeId as string] = { w: el.offsetWidth, h: el.offsetHeight };
    });
    setSizes((prev) => (sameSizes(prev, next) ? prev : next));
  }, [stored]);

  // Esc cancels a half-drawn flow or link, then leaves the tool, then clears the selection.
  // Delete/Backspace removes the selection (but not while typing in a field or on a focused button).
  useEffect(() => {
    if (inert) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (e.key === 'Escape') {
        setNotice(null);
        if (pending) setPending(null);
        else if (tool !== 'select') setToolState('select');
        else onSelect(null);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId && t?.tagName !== 'BUTTON') {
        // Not from a focused button (a toolbar tool just clicked); Esc still works there.
        e.preventDefault();
        useModelStore.getState().remove(selectedId);
        onSelect(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pending, tool, selectedId, onSelect, inert]);

  const rects = useMemo(() => (model ? nodeRects(model, sizes) : new Map<string, Rect>()), [model, sizes]);

  const flows = useMemo(() => {
    const out = new Map<string, FlowShape>();
    if (!model) return out;
    for (const f of model.flows) {
      const a = endRect(model, f.from, sizes);
      const b = endRect(model, f.to, sizes);
      if (a && b) out.set(f.id, flowShape(a, b));
    }
    return out;
  }, [model, sizes]);

  const parts = useMemo(
    () => (stored && activeLoopId ? loopParts(findLoops(stored).find((l) => l.id === activeLoopId)) : null),
    [stored, activeLoopId],
  );

  const arrows = useMemo<GraphArrow[]>(() => {
    if (!model) return [];
    const out: GraphArrow[] = [];
    for (const l of model.links) {
      const source = rects.get(l.fromId);
      const shape = flows.get(l.toId);
      const target = shape ? valveRect(shape.valve) : rects.get(l.toId);
      if (!source || !target) continue;
      // A link from a stock into its own flow would run along the pipe, so it bows to one side.
      const flow = shape && model.flows.find((f) => f.id === l.toId);
      const alongPipe = !!flow && [flow.from, flow.to].some((e) => e.kind === 'stock' && e.stockId === l.fromId);
      const { d, mid, p75 } = alongPipe ? bowedArrow(source, target) : arrowBetween(source, target);
      out.push({
        id: l.id,
        d,
        mid,
        p75,
        polarity: l.polarity,
        loopColours: [],
        selected: l.id === selectedId,
        dimmed: parts !== null && !parts.hasLink(l.fromId, l.toId),
        showBadge: linkHasSign(model, l),
        pulse: false,
        marker: LINK_HEAD,
      });
    }
    return out;
  }, [model, rects, flows, selectedId, parts]);

  if (!model) {
    return <div className="flex h-full items-center justify-center text-slate-500">No model open</div>;
  }

  const size = diagramSize(model, sizes);
  const toLocal = (e: { clientX: number; clientY: number }): Position => {
    const r = diagramRef.current!.getBoundingClientRect();
    return { x: Math.round(e.clientX - r.left), y: Math.round(e.clientY - r.top) };
  };

  const setTool = (t: Tool) => {
    setToolState(t);
    setPending(null);
    setNotice(null);
  };

  const startDrag = (key: string, e: ReactPointerEvent<Element>) => {
    const origin = positionOf(model, key);
    if (!origin) return;
    const box = sizes[key] ?? CLOUD_SIZE; // a cloud has no measured size
    const start = { x: e.clientX, y: e.clientY };
    let last: Position | null = null;
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - start.x;
      const dy = ev.clientY - start.y;
      if (!last && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      last = {
        x: Math.round(Math.max(box.w / 2 + 4, origin.x + dx)),
        y: Math.round(Math.max(box.h / 2 + 4, origin.y + dy)),
      };
      setDrag({ key, position: last });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      if (last) useModelStore.getState().move(key, last);
      setDrag(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  /** Act on a press. Link and badge presses come from GraphArrowsLayer without an event. */
  const press = (target: Target, e?: ReactPointerEvent<Element>) => {
    if (e) {
      if (e.button !== 0) return;
      e.stopPropagation();
    }
    const step = decide(tool, pending, target, model);
    const store = useModelStore.getState();
    switch (step.do) {
      case 'none':
        return;
      case 'select':
        setNotice(null);
        onSelect(step.id);
        if (step.drag && e) startDrag(step.drag, e);
        return;
      case 'place':
        // A placed item is selected so it can be named; the tool returns to Select.
        onSelect(step.kind === 'stock' ? store.addStock(step.at) : store.addParameter(step.at, step.kind));
        setTool('select');
        return;
      case 'pending':
        setPending(step.pending);
        setNotice(null);
        setPointer(e ? toLocal(e) : lastDown.current);
        return;
      case 'addFlow':
      case 'addLink': {
        const id = step.do === 'addFlow' ? store.addFlow(step.from, step.to) : store.addLink(step.fromId, step.toId);
        if (!id) {
          setNotice(step.do === 'addFlow' ? "That flow can't be drawn" : "That link can't be drawn");
          return;
        }
        // Flow and Link stay active, so several can be drawn in a row.
        onSelect(id);
        setPending(null);
        setNotice(null);
        return;
      }
      case 'cycle':
        setNotice(null);
        store.cycleLinkPolarity(step.id);
        return;
      case 'refuse':
        setNotice(step.hint);
        return;
    }
  };

  const pressFlow = (flowId: string) => (part: FlowPart, e: ReactPointerEvent<Element>) =>
    press(part === 'flow' ? { kind: 'flow', id: flowId } : { kind: 'cloud', flowId, side: part }, e);

  const drawing = tool !== 'select';
  const moveCursor = drawing ? 'crosshair' : 'move';
  const pickCursor = drawing ? 'crosshair' : 'pointer';
  const pendingStockId = pending?.tool === 'flow' && pending.from.kind === 'stock' ? pending.from.stockId : null;
  const pendingNodeId = pending?.tool === 'link' ? pending.fromId : pendingStockId;
  const dim = (id: string) => parts !== null && !parts.nodes.has(id);

  // Preview of a half-drawn flow or link, from its start to the pointer.
  let previewFrom: Position | null = null;
  if (pending?.tool === 'flow') {
    previewFrom = pending.from.kind === 'cloud' ? pending.from.position : (positionOf(model, pending.from.stockId) ?? null);
  } else if (pending?.tool === 'link') {
    previewFrom = positionOf(model, pending.fromId);
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-3 border-b bg-slate-50 px-3 py-2">
        <Toolbar tool={tool} onTool={setTool} />
      </div>
      <div className="relative min-h-0 flex-1 overflow-auto bg-slate-100">
        <div
          id={DIAGRAM_ID}
          ref={diagramRef}
          className="relative bg-white"
          style={{ width: size.w, height: size.h, minWidth: '100%', minHeight: '100%', cursor: drawing ? 'crosshair' : 'default' }}
          onPointerDownCapture={(e) => {
            lastDown.current = toLocal(e);
          }}
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) press({ kind: 'canvas', at: toLocal(e) }, e);
          }}
          onPointerMove={(e) => {
            if (pending) setPointer(toLocal(e));
          }}
        >
          <svg
            className="pointer-events-none absolute inset-0"
            width="100%"
            height="100%"
            style={{ zIndex: 1, overflow: 'visible' }}
          >
            {model.flows.map((f) => {
              const shape = flows.get(f.id);
              if (!shape) return null;
              return (
                <FlowEdge
                  key={f.id}
                  flow={f}
                  shape={shape}
                  clouds={{
                    from: f.from.kind === 'cloud' ? f.from.position : null,
                    to: f.to.kind === 'cloud' ? f.to.position : null,
                  }}
                  selected={f.id === selectedId}
                  dimmed={dim(f.id)}
                  flagged={flaggedIds?.has(f.id)}
                  cursor={pickCursor}
                  onPointerDown={pressFlow(f.id)}
                />
              );
            })}
            {previewFrom && pointer && (
              <g>
                <line
                  x1={previewFrom.x}
                  y1={previewFrom.y}
                  x2={pointer.x}
                  y2={pointer.y}
                  stroke="#1565C0"
                  strokeWidth={pending?.tool === 'flow' ? 4 : 1.5}
                  strokeDasharray="6 4"
                />
                {pending?.tool === 'flow' && pending.from.kind === 'cloud' && (
                  <circle cx={previewFrom.x} cy={previewFrom.y} r={10} fill="none" stroke="#1565C0" strokeDasharray="3 3" />
                )}
              </g>
            )}
          </svg>

          {model.stocks.map((s) => (
            <StockNode
              key={s.id}
              stock={s}
              selected={s.id === selectedId}
              pending={s.id === pendingNodeId}
              dimmed={dim(s.id)}
              flagged={flaggedIds?.has(s.id)}
              cursor={moveCursor}
              onPointerDown={(e) => press({ kind: 'stock', id: s.id }, e)}
            />
          ))}
          {model.parameters.map((p) => (
            <ParameterNode
              key={p.id}
              parameter={p}
              selected={p.id === selectedId}
              pending={p.id === pendingNodeId}
              dimmed={dim(p.id)}
              flagged={flaggedIds?.has(p.id)}
              cursor={moveCursor}
              onPointerDown={(e) => press({ kind: 'parameter', id: p.id }, e)}
            />
          ))}

          <GraphArrowsLayer
            arrows={arrows}
            onSelectArrow={(id) => press({ kind: 'link', id, at: lastDown.current })}
            onCycleArrowPolarity={(id) => press({ kind: 'badge', id, at: lastDown.current })}
            // The × on a selected link only shows in Select; while drawing, links are transparent.
            onDeleteArrow={
              drawing
                ? undefined
                : (id) => {
                    useModelStore.getState().remove(id);
                    onSelect(null);
                  }
            }
            extraDefs={
              <marker id={LINK_HEAD} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
                <path d="M0,0 L7,3.5 L0,7 Z" fill="#555555" />
              </marker>
            }
          />
        </div>
      </div>
      <div
        role="status"
        className={`border-t px-3 py-1.5 text-sm ${notice ? 'bg-amber-50 text-amber-900' : 'bg-slate-50 text-slate-600'}`}
      >
        {notice ?? toolHint(tool, pending)}
      </div>
    </div>
  );
}

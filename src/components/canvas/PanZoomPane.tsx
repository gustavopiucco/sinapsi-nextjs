"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { useViewport, type Point } from "./viewport";

/** Movement (in screen px) below which a press counts as a click instead of a drag. */
const DRAG_THRESHOLD = 3;

export interface PanZoomPaneProps {
  children: ReactNode;
  /** The element that receives the pan/zoom transform (used e.g. for image export). */
  viewportRef?: RefObject<HTMLDivElement | null>;
  /** Hides the content (e.g. until the first fit). */
  hidden?: boolean;
  /** World position of a node, used as the drag origin. Nodes are elements with `data-node-id`. */
  getNodePosition: (id: string) => Point | undefined;
  isNodeDraggable?: (id: string) => boolean;
  onNodeClick?: (id: string) => void;
  onNodeDoubleClick?: (id: string) => void;
  onNodeDragStart?: (id: string) => void;
  onNodeDrag?: (id: string, position: Point) => void;
  /** Called once a drag that started (see onNodeDragStart) is over. */
  onNodeDragEnd?: (id: string) => void;
  onPaneClick?: () => void;
}

type Gesture =
  | { kind: "pan"; start: Point; origin: Point; moved: boolean }
  | { kind: "node"; id: string; start: Point; origin: Point; draggable: boolean; moved: boolean }
  | { kind: "pinch"; distance: number; zoom: number; world: Point };

/**
 * Infinite canvas surface: drag the background to pan, scroll (or pinch) to zoom, Ctrl/⌘ + scroll to pan vertically,
 * Shift + scroll to pan horizontally,
 * and drag nodes. Elements inside nodes marked with `.nodrag` don't start a drag, `.nowheel` keep native scrolling.
 */
export function PanZoomPane(props: PanZoomPaneProps) {
  const vp = useViewport();
  const paneRef = useRef<HTMLDivElement>(null);
  const ownInnerRef = useRef<HTMLDivElement>(null);
  const innerRef = props.viewportRef ?? ownInnerRef;
  // Latest props, read by the native listeners below without re-subscribing them.
  const propsRef = useRef(props);
  useEffect(() => {
    propsRef.current = props;
  });

  // Keep the transform in sync without re-rendering React children on every frame.
  useEffect(() => {
    const apply = () => {
      const { x, y, zoom } = vp.get();
      if (innerRef.current) innerRef.current.style.transform = `translate(${x}px, ${y}px) scale(${zoom})`;
    };
    apply();
    return vp.store.subscribe(apply);
  }, [vp, innerRef]);

  // Track the pane size.
  useEffect(() => {
    const el = paneRef.current!;
    const ro = new ResizeObserver(() => vp.setSize(el.clientWidth, el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [vp]);

  // Wheel: zoom around the cursor, Ctrl/⌘ pans vertically, Shift pans horizontally. A trackpad pinch also arrives as
  // ctrl + wheel, but the browser sets ctrlKey without a real Control keydown, so we track the physical key to tell
  // them apart: a pinch still zooms. Needs a non-passive listener.
  useEffect(() => {
    const el = paneRef.current!;
    let ctrlHeld = false;
    const onKey = (e: KeyboardEvent) => {
      ctrlHeld = e.ctrlKey;
    };
    const onBlur = () => {
      ctrlHeld = false;
    };
    const onWheel = (e: WheelEvent) => {
      if ((e.target as Element).closest(".nowheel")) return;
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 20 : e.deltaMode === 2 ? el.clientHeight : 1;
      const dx = e.deltaX * unit;
      const dy = e.deltaY * unit;
      const s = vp.get();
      const pinch = e.ctrlKey && !ctrlHeld && !e.metaKey;
      if (e.shiftKey) {
        vp.set({ x: s.x - (dx || dy) });
      } else if ((e.ctrlKey || e.metaKey) && !pinch) {
        vp.set({ y: s.y - dy });
      } else {
        const rect = el.getBoundingClientRect();
        vp.zoomSmooth(2 ** (-dy * (pinch ? 0.01 : 0.002)), { x: e.clientX - rect.left, y: e.clientY - rect.top });
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    window.addEventListener("blur", onBlur);
    return () => {
      el.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      window.removeEventListener("blur", onBlur);
    };
  }, [vp]);

  // Pointer gestures: pan, node drag, two-finger pinch.
  useEffect(() => {
    const el = paneRef.current!;
    const pointers = new Map<number, Point>();
    let gesture: Gesture | null = null;

    const local = (e: PointerEvent): Point => {
      const rect = el.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    /** Ends a node drag in progress (released, cancelled or turned into a pinch). */
    const endDrag = (g: Gesture | null) => {
      if (g?.kind === "node" && g.draggable && g.moved) propsRef.current.onNodeDragEnd?.(g.id);
    };

    const startPinch = () => {
      endDrag(gesture);
      const [a, b] = [...pointers.values()];
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      gesture = { kind: "pinch", distance: Math.hypot(a.x - b.x, a.y - b.y), zoom: vp.get().zoom, world: vp.screenToWorld(mid) };
    };

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      const target = e.target as Element;
      if (target.closest(".nodrag")) return;
      const p = local(e);
      pointers.set(e.pointerId, p);
      if (pointers.size === 2) {
        startPinch();
        return;
      }
      if (pointers.size > 2) return;

      const nodeEl = target.closest<HTMLElement>("[data-node-id]");
      const { getNodePosition, isNodeDraggable } = propsRef.current;
      if (nodeEl) {
        const id = nodeEl.dataset.nodeId!;
        const pos = getNodePosition(id);
        if (!pos) return;
        gesture = { kind: "node", id, start: p, origin: pos, draggable: isNodeDraggable?.(id) ?? true, moved: false };
      } else {
        const { x, y } = vp.get();
        gesture = { kind: "pan", start: p, origin: { x, y }, moved: false };
      }
    };

    const onMove = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId) || !gesture) return;
      const p = local(e);
      pointers.set(e.pointerId, p);

      if (gesture.kind === "pinch") {
        if (pointers.size < 2) return;
        const [a, b] = [...pointers.values()];
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const zoom = Math.min(vp.maxZoom, Math.max(vp.minZoom, gesture.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / gesture.distance)));
        vp.set({ zoom, x: mid.x - gesture.world.x * zoom, y: mid.y - gesture.world.y * zoom });
        return;
      }

      const dx = p.x - gesture.start.x;
      const dy = p.y - gesture.start.y;
      if (!gesture.moved) {
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
        gesture.moved = true;
        if (gesture.kind === "node" && gesture.draggable) propsRef.current.onNodeDragStart?.(gesture.id);
      }
      if (gesture.kind === "pan") {
        vp.set({ x: gesture.origin.x + dx, y: gesture.origin.y + dy });
      } else if (gesture.draggable) {
        const zoom = vp.get().zoom;
        propsRef.current.onNodeDrag?.(gesture.id, { x: gesture.origin.x + dx / zoom, y: gesture.origin.y + dy / zoom });
      }
    };

    const onUp = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId)) return;
      const g = gesture;
      if (g?.kind === "pinch") {
        // Lifting one finger ends the pinch; the remaining one doesn't start a pan.
        if (pointers.size < 2) gesture = null;
        return;
      }
      gesture = null;
      endDrag(g);
      if (!g || g.moved || e.type === "pointercancel") return;
      if (g.kind === "node") propsRef.current.onNodeClick?.(g.id);
      else propsRef.current.onPaneClick?.();
    };

    el.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [vp]);

  return (
    <div
      ref={paneRef}
      className="absolute inset-0 touch-none select-none overflow-hidden"
      onDoubleClick={(e) => {
        const target = e.target as Element;
        if (target.closest(".nodrag")) return;
        const id = target.closest<HTMLElement>("[data-node-id]")?.dataset.nodeId;
        if (id) props.onNodeDoubleClick?.(id);
      }}
    >
      <div
        ref={innerRef}
        className="absolute left-0 top-0 origin-top-left"
        style={{ visibility: props.hidden ? "hidden" : undefined }}
      >
        {props.children}
      </div>
    </div>
  );
}

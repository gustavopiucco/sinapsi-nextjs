"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { useViewport, type Point } from "./viewport";

// On macOS Ctrl + click is a right click (it opens the context menu), so only Shift and ⌘ add there.
const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const additive = (e: MouseEvent) => e.shiftKey || e.metaKey || (e.ctrlKey && !isMac);

/** Click/drag modifiers that extend a selection instead of replacing it. */
export type SelectModifiers = { additive: boolean };
/** Selection rectangle, in world units. */
export type WorldRect = { x: number; y: number; w: number; h: number };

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
  onNodeClick?: (id: string, mods: SelectModifiers) => void;
  onNodeDoubleClick?: (id: string) => void;
  /** Middle button pressed and released on a node without dragging (a drag pans instead). */
  onNodeMiddleClick?: (id: string) => void;
  onNodeDragStart?: (id: string) => void;
  onNodeDrag?: (id: string, position: Point) => void;
  /** Called once a drag that started (see onNodeDragStart) is over. */
  onNodeDragEnd?: (id: string) => void;
  onPaneClick?: (mods: SelectModifiers) => void;
  /**
   * A node that a press on the background grabs (world units), e.g. inside a selected zone, whose inside
   * otherwise lets presses through. Dragging it is a node drag; a click without moving stays a pane click.
   */
  grabAt?: (world: Point) => string | undefined;
  /**
   * Selection rectangle drawn by dragging the background with the left mouse button (world units), reported on every
   * move and once more with `done` on release. Without it, the left button pans the background like the middle one.
   */
  onMarquee?: (rect: WorldRect, mods: SelectModifiers & { done: boolean }) => void;
}

type Gesture =
  | { kind: "pan"; start: Point; origin: Point; moved: boolean; silent: boolean; node?: string }
  | { kind: "marquee"; start: Point; end: Point; moved: boolean; additive: boolean }
  | { kind: "node"; id: string; start: Point; origin: Point; draggable: boolean; moved: boolean; grabbed?: boolean }
  | { kind: "pinch"; distance: number; zoom: number; world: Point };

/**
 * Infinite canvas surface: drag with the middle mouse button (anywhere) to pan, drag the background with the left
 * button to draw a selection rectangle (see onMarquee; one finger on touch pans), scroll (or pinch) to zoom, Ctrl/⌘ +
 * scroll to pan vertically, Shift + scroll to pan horizontally, and drag nodes. Elements inside nodes marked with
 * `.nodrag` don't start a drag, `.nowheel` keep native scrolling.
 */
export function PanZoomPane(props: PanZoomPaneProps) {
  const vp = useViewport();
  const paneRef = useRef<HTMLDivElement>(null);
  const ownInnerRef = useRef<HTMLDivElement>(null);
  /** The selection rectangle, drawn in screen space (outside the transformed content). */
  const marqueeRef = useRef<HTMLDivElement>(null);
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
      if (!innerRef.current) return;
      innerRef.current.style.transform = `translate(${x}px, ${y}px) scale(${zoom})`;
      // Lets elements inside keep a constant size on screen (e.g. resize handles): calc(10px / var(--zoom)).
      innerRef.current.style.setProperty("--zoom", String(zoom));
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

    const showMarquee = (a: Point, b: Point | null) => {
      const box = marqueeRef.current;
      if (!box) return;
      box.style.display = b ? "block" : "none";
      if (!b) return;
      Object.assign(box.style, {
        left: `${Math.min(a.x, b.x)}px`,
        top: `${Math.min(a.y, b.y)}px`,
        width: `${Math.abs(a.x - b.x)}px`,
        height: `${Math.abs(a.y - b.y)}px`,
      });
    };
    const reportMarquee = (a: Point, b: Point, additive: boolean, done: boolean) => {
      const p = vp.screenToWorld({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y) });
      const q = vp.screenToWorld({ x: Math.max(a.x, b.x), y: Math.max(a.y, b.y) });
      propsRef.current.onMarquee?.({ x: p.x, y: p.y, w: q.x - p.x, h: q.y - p.y }, { additive, done });
    };

    const onDown = (e: PointerEvent) => {
      const mouse = e.pointerType === "mouse";
      // The middle button pans from anywhere, nodes included.
      if (mouse && e.button === 1) {
        if (gesture || (e.target as Element).closest("input, textarea, select, [contenteditable='true']")) return;
        e.preventDefault();
        pointers.set(e.pointerId, local(e));
        const { x, y } = vp.get();
        const node = (e.target as Element).closest(".nodrag") ? undefined : (e.target as Element).closest<HTMLElement>("[data-node-id]")?.dataset.nodeId;
        gesture = { kind: "pan", start: local(e), origin: { x, y }, moved: false, silent: true, node };
        return;
      }
      if (e.button !== 0 && mouse) return;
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
      const { getNodePosition, isNodeDraggable, grabAt } = propsRef.current;
      const s = vp.get();
      const grab = nodeEl ? undefined : grabAt?.({ x: (p.x - s.x) / s.zoom, y: (p.y - s.y) / s.zoom });
      const grabPos = grab ? getNodePosition(grab) : undefined;
      if (nodeEl) {
        const id = nodeEl.dataset.nodeId!;
        const pos = getNodePosition(id);
        if (!pos) return;
        gesture = { kind: "node", id, start: p, origin: pos, draggable: isNodeDraggable?.(id) ?? true, moved: false };
      } else if (grab && grabPos) {
        gesture = { kind: "node", id: grab, start: p, origin: grabPos, draggable: isNodeDraggable?.(grab) ?? true, moved: false, grabbed: true };
      } else if (mouse && propsRef.current.onMarquee) {
        gesture = { kind: "marquee", start: p, end: p, moved: false, additive: additive(e) };
      } else {
        const { x, y } = vp.get();
        gesture = { kind: "pan", start: p, origin: { x, y }, moved: false, silent: false };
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
      } else if (gesture.kind === "marquee") {
        gesture.end = p;
        showMarquee(gesture.start, p);
        reportMarquee(gesture.start, p, gesture.additive, false);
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
      if (g?.kind === "marquee" && g.moved) {
        showMarquee(g.start, null);
        reportMarquee(g.start, g.end, g.additive, true);
        return;
      }
      if (!g || g.moved || e.type === "pointercancel") return;
      if (g.kind === "pan" && g.silent) {
        if (g.node) propsRef.current.onNodeMiddleClick?.(g.node);
        return;
      }
      const mods = { additive: additive(e) };
      if (g.kind === "node" && !g.grabbed) propsRef.current.onNodeClick?.(g.id, mods);
      else propsRef.current.onPaneClick?.(mods);
    };
    // Keeps the browser from starting its middle-click autoscroll (or pasting, on Linux).
    const onMouseDown = (e: MouseEvent) => {
      if (e.button === 1) e.preventDefault();
    };
    const onAuxClick = (e: MouseEvent) => {
      if (e.button === 1) e.preventDefault();
    };
    // A context menu opening mid-press (e.g. Ctrl + click on macOS) ends the gesture: the release isn't a click.
    const onContextMenu = () => {
      const g = gesture;
      if (!g || g.kind === "pinch") return;
      gesture = null;
      endDrag(g);
      if (g.kind === "marquee") showMarquee(g.start, null);
    };

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("mousedown", onMouseDown);
    el.addEventListener("auxclick", onAuxClick);
    el.addEventListener("contextmenu", onContextMenu);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("mousedown", onMouseDown);
      el.removeEventListener("auxclick", onAuxClick);
      el.removeEventListener("contextmenu", onContextMenu);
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
      <div ref={marqueeRef} className="marquee pointer-events-none absolute hidden" />
    </div>
  );
}

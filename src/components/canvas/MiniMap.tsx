"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { boundsOf, useViewport, useViewportState, type Rect } from "./viewport";
import { Panel } from "./widgets";

const W = 200;
const H = 150;
const PAD = 5;

/**
 * Overview of the whole canvas. Drag it to pan, scroll on it to zoom.
 * `children` draws the board in world coordinates and gets the current world units per minimap pixel;
 * `content` is the board's bounds (null when empty).
 */
export function MiniMap({ content, children }: { content: Rect | null; children: (px: number) => ReactNode }) {
  const vp = useViewport();
  const { x, y, zoom, width, height } = useViewportState((s) => s);
  const svgRef = useRef<SVGSVGElement>(null);

  const view: Rect = { x: -x / zoom, y: -y / zoom, w: width / zoom, h: height / zoom };
  const b = boundsOf(content ? [content, view] : [view]) ?? view;
  // World units per minimap px.
  const scale = Math.max(b.w / W, b.h / H) || 1;
  const vw = W * scale;
  const vh = H * scale;
  const pad = PAD * scale;
  const vx = b.x - (vw - b.w) / 2 - pad;
  const vy = b.y - (vh - b.h) / 2 - pad;
  const scaleRef = useRef(scale);
  useEffect(() => {
    scaleRef.current = scale;
  });

  useEffect(() => {
    const el = svgRef.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      vp.zoomSmooth(2 ** (-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [vp]);

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const target = e.currentTarget;
    try {
      target.setPointerCapture(e.pointerId);
    } catch {
      // Pointer already released.
    }
    let last = { x: e.clientX, y: e.clientY };
    // Scale at the start of the drag: it changes as the view moves past the content bounds.
    const s = scaleRef.current;
    const move = (ev: PointerEvent) => {
      const cur = vp.get();
      vp.set({ x: cur.x - (ev.clientX - last.x) * s * cur.zoom, y: cur.y - (ev.clientY - last.y) * s * cur.zoom });
      last = { x: ev.clientX, y: ev.clientY };
    };
    const up = () => {
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", up);
      target.removeEventListener("pointercancel", up);
    };
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", up);
    target.addEventListener("pointercancel", up);
  };

  return (
    <Panel position="bottom-right">
      <svg
        ref={svgRef}
        width={W + 2 * PAD}
        height={H + 2 * PAD}
        viewBox={`${vx} ${vy} ${vw + 2 * pad} ${vh + 2 * pad}`}
        className="touch-none cursor-grab rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm active:cursor-grabbing"
        onPointerDown={onPointerDown}
      >
        {/* Rounded to a power of two: the board isn't redrawn on every pan that changes the scale a little. */}
        {children(2 ** Math.round(Math.log2(scale)))}
        <path
          d={`M${vx - pad},${vy - pad}h${vw + 4 * pad}v${vh + 4 * pad}h${-vw - 4 * pad}z M${view.x},${view.y}h${view.w}v${view.h}h${-view.w}z`}
          style={{ fill: "var(--canvas-mask)", stroke: "var(--canvas-mask-stroke)" }}
          fillRule="evenodd"
          strokeWidth={scale}
        />
      </svg>
    </Panel>
  );
}

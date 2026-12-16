"use client";

import { useCallback, useId, useLayoutEffect, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { useViewport, useViewportState } from "./viewport";

/** Dotted grid that follows the pan and zoom. */
export function Background({ gap = 24, size = 1.2, color = "var(--canvas-dot)" }: { gap?: number; size?: number; color?: string }) {
  const id = useId();
  const x = useViewportState((s) => s.x);
  const y = useViewportState((s) => s.y);
  const zoom = useViewportState((s) => s.zoom);
  const g = gap * zoom;
  const r = Math.max(0.4, (size * zoom) / 2);
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full">
      <pattern id={id} x={x % g} y={y % g} width={g} height={g} patternUnits="userSpaceOnUse">
        <circle cx={r} cy={r} r={r} style={{ fill: color }} />
      </pattern>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

const POSITIONS = {
  "top-left": "left-4 top-4",
  "top-center": "left-1/2 top-4 -translate-x-1/2",
  "top-right": "right-4 top-4",
  "bottom-left": "bottom-4 left-4",
  "bottom-right": "bottom-4 right-4",
} as const;

/**
 * Which panel is in front: the one opened or interacted with last. Panels
 * overlap (e.g. the top-right toolbar's dropdowns and the selection panel
 * below it), so the last one the user reached for is raised above the rest.
 */
let frontPanel: string | null = null;
const frontListeners = new Set<() => void>();
function bringToFront(id: string) {
  if (frontPanel === id) return;
  frontPanel = id;
  frontListeners.forEach((l) => l());
}
function subscribeFront(l: () => void) {
  frontListeners.add(l);
  return () => frontListeners.delete(l);
}

/** Overlay anchored to a corner/edge of the canvas. */
export function Panel({ position, style, children }: { position: keyof typeof POSITIONS; style?: CSSProperties; children: ReactNode }) {
  const id = useId();
  const front = useSyncExternalStore(
    subscribeFront,
    () => frontPanel === id,
    () => false,
  );
  const raise = useCallback(() => bringToFront(id), [id]);
  // A panel that just opened is the newest window: put it in front.
  useLayoutEffect(raise, [raise]);
  return (
    <div className={`absolute ${front ? "z-[11]" : "z-10"} ${POSITIONS[position]}`} style={style} onPointerDownCapture={raise} onFocusCapture={raise}>
      {children}
    </div>
  );
}

const ctrlBtn = "flex h-8 w-8 items-center justify-center text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800";

export function Controls({ onFit, labels }: { onFit: () => void; labels: { zoomIn: string; zoomOut: string; fit: string } }) {
  const vp = useViewport();
  return (
    <Panel position="bottom-left">
      <div className="flex flex-col divide-y divide-slate-200 dark:divide-slate-700 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm">
        <button className={ctrlBtn} title={labels.zoomIn} aria-label={labels.zoomIn} onClick={() => vp.zoomBy(1.2, undefined, 200)}>
          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor">
            <path d="M7 2h2v5h5v2H9v5H7V9H2V7h5z" />
          </svg>
        </button>
        <button className={ctrlBtn} title={labels.zoomOut} aria-label={labels.zoomOut} onClick={() => vp.zoomBy(1 / 1.2, undefined, 200)}>
          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor">
            <path d="M2 7h12v2H2z" />
          </svg>
        </button>
        <button className={ctrlBtn} title={labels.fit} aria-label={labels.fit} onClick={onFit}>
          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" />
          </svg>
        </button>
      </div>
    </Panel>
  );
}

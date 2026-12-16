"use client";

import { createContext, useContext } from "react";
import { createStore, useStore, type StoreApi } from "zustand";

export type Point = { x: number; y: number };
export type Rect = { x: number; y: number; w: number; h: number };

export interface ViewportState {
  /** Screen position of the world origin, in px. */
  x: number;
  y: number;
  zoom: number;
  /** Size of the canvas element on screen, in px. */
  width: number;
  height: number;
  /** True once the view was fitted to the content at least once. */
  fitted: boolean;
}

export interface FitOptions {
  padding?: number;
  maxZoom?: number;
  duration?: number;
}

export interface Viewport {
  store: StoreApi<ViewportState>;
  minZoom: number;
  maxZoom: number;
  get: () => ViewportState;
  /** Moves the view immediately (cancels any running animation). */
  set: (next: Partial<Pick<ViewportState, "x" | "y" | "zoom">>) => void;
  setSize: (width: number, height: number) => void;
  /** Scales the zoom by `factor`, keeping the screen point `at` (default: center) fixed. */
  zoomBy: (factor: number, at?: Point, duration?: number) => void;
  /**
   * Like zoomBy, but for a stream of wheel steps: the factors pile up on a target zoom that the view eases toward
   * frame by frame, so discrete mouse-wheel notches feel continuous.
   */
  zoomSmooth: (factor: number, at?: Point) => void;
  fitBounds: (bounds: Rect, opts?: FitOptions) => void;
  screenToWorld: (p: Point) => Point;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export function createViewport({ minZoom = 0.1, maxZoom = 2.5 } = {}): Viewport {
  const store = createStore<ViewportState>(() => ({ x: 0, y: 0, zoom: 1, width: 0, height: 0, fitted: false }));
  let frame = 0;
  // Smooth wheel zoom in progress: the zoom it's heading to and the screen point that stays fixed.
  let smooth: { zoom: number; at: Point; last: number } | null = null;

  const stop = () => {
    cancelAnimationFrame(frame);
    smooth = null;
  };

  const animateTo = (target: Pick<ViewportState, "x" | "y" | "zoom">, duration = 0) => {
    stop();
    if (duration <= 0) {
      store.setState(target);
      return;
    }
    const from = store.getState();
    const start = performance.now();
    const step = (now: number) => {
      const t = ease(Math.min(1, (now - start) / duration));
      store.setState({
        x: from.x + (target.x - from.x) * t,
        y: from.y + (target.y - from.y) * t,
        zoom: from.zoom + (target.zoom - from.zoom) * t,
      });
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  };

  const zoomTarget = (zoom: number, at: Point) => {
    const s = store.getState();
    const z = clamp(zoom, minZoom, maxZoom);
    const wx = (at.x - s.x) / s.zoom;
    const wy = (at.y - s.y) / s.zoom;
    return { x: at.x - wx * z, y: at.y - wy * z, zoom: z };
  };

  const smoothStep = (now: number) => {
    if (!smooth) return;
    const s = store.getState();
    // Frame-rate independent exponential approach (~90% of the way in 120ms).
    const k = 1 - Math.exp(-Math.min(64, now - smooth.last) / 52);
    smooth.last = now;
    // Interpolate in log space so zooming in and out feel the same.
    const done = Math.abs(Math.log(smooth.zoom / s.zoom)) < 0.001;
    const z = done ? smooth.zoom : s.zoom * (smooth.zoom / s.zoom) ** k;
    const { at } = smooth;
    const wx = (at.x - s.x) / s.zoom;
    const wy = (at.y - s.y) / s.zoom;
    store.setState({ x: at.x - wx * z, y: at.y - wy * z, zoom: z });
    if (done) smooth = null;
    else frame = requestAnimationFrame(smoothStep);
  };

  return {
    store,
    minZoom,
    maxZoom,
    get: store.getState,
    set: (next) => {
      stop();
      const s = store.getState();
      store.setState({
        x: next.x ?? s.x,
        y: next.y ?? s.y,
        zoom: next.zoom === undefined ? s.zoom : clamp(next.zoom, minZoom, maxZoom),
      });
    },
    setSize: (width, height) => store.setState({ width, height }),
    zoomBy: (factor, at, duration) => {
      const s = store.getState();
      animateTo(zoomTarget(s.zoom * factor, at ?? { x: s.width / 2, y: s.height / 2 }), duration);
    },
    zoomSmooth: (factor, at) => {
      const s = store.getState();
      const anchor = at ?? { x: s.width / 2, y: s.height / 2 };
      if (smooth) {
        smooth.zoom = clamp(smooth.zoom * factor, minZoom, maxZoom);
        smooth.at = anchor;
        return;
      }
      cancelAnimationFrame(frame);
      const zoom = clamp(s.zoom * factor, minZoom, maxZoom);
      if (zoom === s.zoom) return;
      smooth = { zoom, at: anchor, last: performance.now() };
      frame = requestAnimationFrame(smoothStep);
    },
    fitBounds: (b, { padding = 0.1, maxZoom: fitMax = maxZoom, duration } = {}) => {
      const { width, height } = store.getState();
      if (!width || !height || b.w <= 0 || b.h <= 0) return;
      const zoom = clamp(
        Math.min(width / (b.w * (1 + padding)), height / (b.h * (1 + padding))),
        minZoom,
        Math.min(maxZoom, fitMax),
      );
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;
      store.setState({ fitted: true });
      animateTo({ x: width / 2 - cx * zoom, y: height / 2 - cy * zoom, zoom }, duration);
    },
    screenToWorld: (p) => {
      const s = store.getState();
      return { x: (p.x - s.x) / s.zoom, y: (p.y - s.y) / s.zoom };
    },
  };
}

export function boundsOf(rects: Iterable<Rect>): Rect | null {
  let x1 = Infinity;
  let y1 = Infinity;
  let x2 = -Infinity;
  let y2 = -Infinity;
  for (const r of rects) {
    x1 = Math.min(x1, r.x);
    y1 = Math.min(y1, r.y);
    x2 = Math.max(x2, r.x + r.w);
    y2 = Math.max(y2, r.y + r.h);
  }
  return x1 === Infinity ? null : { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

export const ViewportContext = createContext<Viewport | null>(null);

export function useViewport(): Viewport {
  const vp = useContext(ViewportContext);
  if (!vp) throw new Error("useViewport must be used inside <ViewportContext>");
  return vp;
}

export function useViewportState<T>(selector: (s: ViewportState) => T): T {
  return useStore(useViewport().store, selector);
}

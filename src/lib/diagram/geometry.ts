import type { EdgeRouting } from "../types";

export type Pt = { x: number; y: number };
export type Box = { x: number; y: number; w: number; h: number };
type Dir = Pt; // unit vector pointing out of a box side

const center = (b: Box): Pt => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

/** Middle of the side of `b` that faces `toward`, and the outward direction of that side. */
function anchor(b: Box, toward: Pt): { p: Pt; dir: Dir } {
  const c = center(b);
  const nx = (toward.x - c.x) / Math.max(1, b.w / 2);
  const ny = (toward.y - c.y) / Math.max(1, b.h / 2);
  if (Math.abs(nx) >= Math.abs(ny)) {
    const s = nx >= 0 ? 1 : -1;
    return { p: { x: c.x + (s * b.w) / 2, y: c.y }, dir: { x: s, y: 0 } };
  }
  const s = ny >= 0 ? 1 : -1;
  return { p: { x: c.x, y: c.y + (s * b.h) / 2 }, dir: { x: 0, y: s } };
}

/** Point at half the length of a polyline. */
function polylineMid(pts: Pt[]): Pt {
  const lens = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y));
  let half = lens.reduce((a, b) => a + b, 0) / 2;
  for (let i = 0; i < lens.length; i++) {
    if (half <= lens[i] && lens[i] > 0) {
      const t = half / lens[i];
      return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * t, y: pts[i].y + (pts[i + 1].y - pts[i].y) * t };
    }
    half -= lens[i];
  }
  return pts[pts.length - 1];
}

/** Orthogonal path with rounded corners through `pts`. */
function roundedPolyline(pts: Pt[], r = 10): string {
  let d = `M${pts[0].x},${pts[0].y}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]];
    const l1 = Math.hypot(b.x - a.x, b.y - a.y);
    const l2 = Math.hypot(c.x - b.x, c.y - b.y);
    const rr = Math.min(r, l1 / 2, l2 / 2);
    if (rr < 0.5) {
      d += ` L${b.x},${b.y}`;
      continue;
    }
    const p1 = { x: b.x + ((a.x - b.x) / l1) * rr, y: b.y + ((a.y - b.y) / l1) * rr };
    const p2 = { x: b.x + ((c.x - b.x) / l2) * rr, y: b.y + ((c.y - b.y) / l2) * rr };
    d += ` L${p1.x},${p1.y} Q${b.x},${b.y} ${p2.x},${p2.y}`;
  }
  const last = pts[pts.length - 1];
  return `${d} L${last.x},${last.y}`;
}

/** SVG path of a connection between two boxes, plus the point where its label goes. */
export function edgePath(from: Box, to: Box, routing: EdgeRouting = "curved"): { d: string; mid: Pt } {
  const s = anchor(from, center(to));
  const t = anchor(to, center(from));
  const a = s.p;
  const b = t.p;

  if (routing === "straight") {
    return { d: `M${a.x},${a.y} L${b.x},${b.y}`, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  }

  if (routing === "orthogonal") {
    const sh = s.dir.x !== 0;
    const th = t.dir.x !== 0;
    let pts: Pt[];
    if (sh && th) {
      const mx = (a.x + b.x) / 2;
      pts = [a, { x: mx, y: a.y }, { x: mx, y: b.y }, b];
    } else if (!sh && !th) {
      const my = (a.y + b.y) / 2;
      pts = [a, { x: a.x, y: my }, { x: b.x, y: my }, b];
    } else if (sh) {
      pts = [a, { x: b.x, y: a.y }, b];
    } else {
      pts = [a, { x: a.x, y: b.y }, b];
    }
    return { d: roundedPolyline(pts), mid: polylineMid(pts) };
  }

  const dist = Math.hypot(b.x - a.x, b.y - a.y);
  const k = Math.max(30, dist / 2.5);
  const c1 = { x: a.x + s.dir.x * k, y: a.y + s.dir.y * k };
  const c2 = { x: b.x + t.dir.x * k, y: b.y + t.dir.y * k };
  // Cubic bezier at t = 0.5.
  const mid = { x: (a.x + 3 * c1.x + 3 * c2.x + b.x) / 8, y: (a.y + 3 * c1.y + 3 * c2.y + b.y) / 8 };
  return { d: `M${a.x},${a.y} C${c1.x},${c1.y} ${c2.x},${c2.y} ${b.x},${b.y}`, mid };
}

/** Bezier from `a` to `b` that leaves and enters along one axis (`dir` is the way from `a` to `b` on it). */
function axisBezier(a: Pt, b: Pt, horizontal: boolean, dir: 1 | -1): string {
  const d = (horizontal ? b.x - a.x : b.y - a.y) * dir;
  const k = dir * (d >= 0 ? d / 2 : 6.25 * Math.sqrt(-d));
  const c1 = horizontal ? { x: a.x + k, y: a.y } : { x: a.x, y: a.y + k };
  const c2 = horizontal ? { x: b.x - k, y: b.y } : { x: b.x, y: b.y - k };
  return `M${a.x},${a.y} C${c1.x},${c1.y} ${c2.x},${c2.y} ${b.x},${b.y}`;
}

/**
 * Path of the link from a node to its child in a tree, between the sides that face each other:
 * top and bottom when the child sits above or below its parent (their widths overlap), left and
 * right otherwise.
 */
export function branchPath(parent: Box, child: Box): string {
  const pc = center(parent);
  const cc = center(child);
  const overlapX = child.x < parent.x + parent.w && parent.x < child.x + child.w;
  const overlapY = child.y < parent.y + parent.h && parent.y < child.y + child.h;
  if (overlapX && !overlapY) {
    const dir = cc.y >= pc.y ? 1 : -1;
    return axisBezier({ x: pc.x, y: pc.y + (dir * parent.h) / 2 }, { x: cc.x, y: cc.y - (dir * child.h) / 2 }, false, dir);
  }
  const dir = cc.x >= pc.x ? 1 : -1;
  return axisBezier({ x: pc.x + (dir * parent.w) / 2, y: pc.y }, { x: cc.x - (dir * child.w) / 2, y: cc.y }, true, dir);
}

/** Path from a box to a free point (while dragging a new connection). */
export function pendingPath(from: Box, to: Pt): string {
  const s = anchor(from, to);
  const dist = Math.hypot(to.x - s.p.x, to.y - s.p.y);
  const k = Math.max(20, dist / 3);
  return `M${s.p.x},${s.p.y} C${s.p.x + s.dir.x * k},${s.p.y + s.dir.y * k} ${to.x},${to.y} ${to.x},${to.y}`;
}

export const contains = (outer: Box, inner: Box) =>
  inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h;

/** Whether two boxes overlap. */
export const intersects = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

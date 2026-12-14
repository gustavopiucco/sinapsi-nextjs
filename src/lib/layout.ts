import { BRANCH_COLORS, ROOT_COLOR } from "./colors";
import type { MindMap, MindNode, Side } from "./types";

export type Size = { w: number; h: number };

export interface LayoutBox {
  /** Final top-left position (auto layout + offsets). */
  x: number;
  y: number;
  /** Position without this node's own offset (but with ancestors' offsets). */
  baseX: number;
  baseY: number;
  w: number;
  h: number;
  side: Side | "center";
  depth: number;
  color: string;
}

const H_GAP = 48;
const ROOT_H_GAP = 72;
const V_GAP = 14;

function estimateSize(node: MindNode, isRoot: boolean): Size {
  const charW = isRoot ? 11 : 8;
  const w = Math.min(isRoot ? 320 : 280, Math.max(60, node.text.length * charW + 32));
  return { w, h: isRoot ? 52 : 38 };
}

/** Horizontal tree layout with root in the center and branches to the left and right. */
export function computeLayout(map: MindMap, sizes: Record<string, Size>) {
  const out: Record<string, LayoutBox> = {};
  const root = map.nodes[map.rootId];
  if (!root) return out;

  const size = (id: string): Size => sizes[id] ?? estimateSize(map.nodes[id], id === map.rootId);
  const visibleChildren = (n: MindNode) =>
    n.collapsed ? [] : n.children.filter((c) => map.nodes[c]);

  const shCache = new Map<string, number>();
  const subtreeH = (id: string): number => {
    const cached = shCache.get(id);
    if (cached !== undefined) return cached;
    const kids = visibleChildren(map.nodes[id]);
    const own = size(id).h;
    const total = kids.reduce((acc, k) => acc + subtreeH(k), 0) + V_GAP * Math.max(0, kids.length - 1);
    const result = Math.max(own, total);
    shCache.set(id, result);
    return result;
  };

  const place = (
    id: string,
    xEdge: number,
    yCenter: number,
    side: Side,
    depth: number,
    inherited: string,
    acc: { x: number; y: number },
  ) => {
    const n = map.nodes[id];
    const { w, h } = size(id);
    const off = n.offset ?? { x: 0, y: 0 };
    const color = n.color ?? inherited;
    const rawX = side === "right" ? xEdge : xEdge - w;
    const rawY = yCenter - h / 2;
    out[id] = {
      baseX: rawX + acc.x,
      baseY: rawY + acc.y,
      x: rawX + acc.x + off.x,
      y: rawY + acc.y + off.y,
      w,
      h,
      side,
      depth,
      color,
    };
    const kids = visibleChildren(n);
    const total = kids.reduce((a, k) => a + subtreeH(k), 0) + V_GAP * Math.max(0, kids.length - 1);
    let y = yCenter - total / 2;
    const nextAcc = { x: acc.x + off.x, y: acc.y + off.y };
    const childEdge = side === "right" ? rawX + w + H_GAP : rawX - H_GAP;
    for (const k of kids) {
      const sh = subtreeH(k);
      place(k, childEdge, y + sh / 2, side, depth + 1, color, nextAcc);
      y += sh + V_GAP;
    }
  };

  const rs = size(root.id);
  out[root.id] = {
    x: -rs.w / 2,
    y: -rs.h / 2,
    baseX: -rs.w / 2,
    baseY: -rs.h / 2,
    w: rs.w,
    h: rs.h,
    side: "center",
    depth: 0,
    color: root.color ?? ROOT_COLOR,
  };

  const rootKids = visibleChildren(root);
  const sideOf = (id: string, i: number): Side =>
    map.nodes[id].side ?? (i % 2 === 0 ? "right" : "left");

  for (const side of ["right", "left"] as const) {
    const kids = rootKids.filter((id, i) => sideOf(id, i) === side);
    const total = kids.reduce((a, k) => a + subtreeH(k), 0) + V_GAP * 2 * Math.max(0, kids.length - 1);
    let y = -total / 2;
    const edge = side === "right" ? rs.w / 2 + ROOT_H_GAP : -rs.w / 2 - ROOT_H_GAP;
    for (const k of kids) {
      const sh = subtreeH(k);
      const color = BRANCH_COLORS[root.children.indexOf(k) % BRANCH_COLORS.length];
      place(k, edge, y + sh / 2, side, 1, color, { x: 0, y: 0 });
      y += sh + V_GAP * 2;
    }
  }

  return out;
}

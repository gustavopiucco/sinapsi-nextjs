import { BRANCH_COLORS, ROOT_COLOR } from "./colors";
import { estimateSize, isZone, rootCorner, type Size } from "./nodes";
import { isTopic, type MindMap, type BoardNode, type Side } from "./types";

export type { Size };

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
  /** Branch color: of the link to the parent, and of a topic's box. */
  color: string;
}

const H_GAP = 48;
const ROOT_H_GAP = 72;
const V_GAP = 14;

/** Roots of the board (nodes without a parent): each one is placed freely, with its tree around it. */
export function treeRoots(map: MindMap): string[] {
  return Object.values(map.nodes)
    .filter((n) => !n.parentId || !map.nodes[n.parentId])
    .map((n) => n.id);
}

/** Size of a node: measured when it has been rendered (zones always use their own size). */
export function sizeOf(n: BoardNode, sizes: Record<string, Size>, depth: number): Size {
  if (isZone(n)) return estimateSize(n, depth);
  return sizes[n.id] ?? estimateSize(n, depth);
}

/**
 * Boxes of every visible node. Each root sits at its own position (a topic's x/y is its center,
 * any other node's its top-left corner); its descendants are laid out around it as a tree, with
 * branches to the left and right.
 */
export function computeLayout(map: MindMap, sizes: Record<string, Size>) {
  const out: Record<string, LayoutBox> = {};
  for (const rootId of treeRoots(map)) layoutTree(map, rootId, sizes, out);
  return out;
}

function layoutTree(map: MindMap, rootId: string, sizes: Record<string, Size>, out: Record<string, LayoutBox>) {
  const root = map.nodes[rootId];
  if (!root) return;

  const size = (id: string, depth: number): Size => sizeOf(map.nodes[id], sizes, depth);
  const visibleChildren = (n: BoardNode) => (n.collapsed ? [] : n.children.filter((c) => map.nodes[c] && c !== n.id));

  const shCache = new Map<string, number>();
  const subtreeH = (id: string): number => {
    const cached = shCache.get(id);
    if (cached !== undefined) return cached;
    const kids = visibleChildren(map.nodes[id]);
    const own = size(id, 1).h;
    const total = kids.reduce((acc, k) => acc + subtreeH(k), 0) + V_GAP * Math.max(0, kids.length - 1);
    const result = Math.max(own, total);
    shCache.set(id, result);
    return result;
  };

  const place = (id: string, xEdge: number, yCenter: number, side: Side, depth: number, inherited: string, acc: { x: number; y: number }) => {
    // Guards against a corrupt board where a node would be its own ancestor.
    if (out[id]) return;
    const n = map.nodes[id];
    const { w, h } = size(id, depth);
    const off = n.offset ?? { x: 0, y: 0 };
    // A topic's color is inherited by its branch; an element's color is only its own look.
    const color = (isTopic(n) && n.color) || inherited;
    const rawX = side === "right" ? xEdge : xEdge - w;
    const rawY = yCenter - h / 2;
    out[id] = { baseX: rawX + acc.x, baseY: rawY + acc.y, x: rawX + acc.x + off.x, y: rawY + acc.y + off.y, w, h, side, depth, color };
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

  const rs = size(root.id, 0);
  const corner = rootCorner(root, rs);
  out[root.id] = {
    x: corner.x,
    y: corner.y,
    baseX: corner.x,
    baseY: corner.y,
    w: rs.w,
    h: rs.h,
    side: "center",
    depth: 0,
    color: (isTopic(root) && root.color) || ROOT_COLOR,
  };

  const rootKids = visibleChildren(root);
  const sideOf = (id: string, i: number): Side => map.nodes[id].side ?? (i % 2 === 0 ? "right" : "left");
  const cy = corner.y + rs.h / 2;
  for (const side of ["right", "left"] as const) {
    const kids = rootKids.filter((id, i) => sideOf(id, i) === side);
    const total = kids.reduce((a, k) => a + subtreeH(k), 0) + V_GAP * 2 * Math.max(0, kids.length - 1);
    let y = cy - total / 2;
    const edge = side === "right" ? corner.x + rs.w + ROOT_H_GAP : corner.x - ROOT_H_GAP;
    for (const k of kids) {
      const sh = subtreeH(k);
      const color = BRANCH_COLORS[root.children.indexOf(k) % BRANCH_COLORS.length];
      place(k, edge, y + sh / 2, side, 1, color, { x: 0, y: 0 });
      y += sh + V_GAP * 2;
    }
  }
}

/** Finds the node reached by an arrow key from `id`, along its tree. */
export function navigateTree(map: MindMap, layout: Record<string, LayoutBox>, id: string, key: string): string | null {
  const node = map.nodes[id];
  const box = layout[id];
  if (!node || !box) return null;
  const visibleKids = (side?: string) => (node.collapsed ? [] : node.children.filter((c) => layout[c] && (!side || layout[c].side === side)));

  if (key === "ArrowRight" || key === "ArrowLeft") {
    const dir = key === "ArrowRight" ? "right" : "left";
    if (box.side === "center") return visibleKids(dir)[0] ?? null;
    if (box.side === dir) return visibleKids()[0] ?? null;
    return node.parentId;
  }
  if (!node.parentId || !map.nodes[node.parentId]) return null;
  const parent = map.nodes[node.parentId];
  const siblings = parent.children.filter((c) => layout[c] && layout[c].side === box.side);
  const i = siblings.indexOf(id);
  const next = key === "ArrowUp" ? siblings[i - 1] : siblings[i + 1];
  return next ?? null;
}

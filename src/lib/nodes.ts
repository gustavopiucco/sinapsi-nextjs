import { CODE_WIDTH, COMPONENT_WIDTH, NOTE_WIDTH, shapeDef, ZONE_SIZE } from "./diagram/catalog";
import { plainText } from "./richtext";
import { isTopic, type BoardNode, type DiagramEdge, type Side } from "./types";

/**
 * Pure helpers on a board's nodes, shared by the store (browser), the AI operations (browser and
 * server) and the migration of old boards. Functions named `…In` change the records they are given
 * (copies made by the caller) and never the nodes inside them.
 */

export type Size = { w: number; h: number };
type Nodes = Record<string, BoardNode>;

export const kindOf = (n: Pick<BoardNode, "type">) => shapeDef(n.type).kind;
export const isZone = (n: Pick<BoardNode, "type"> | undefined) => !!n && kindOf(n) === "zone";
/** Whether a node can have a background of its own (`bg`): zones and components. */
export const hasBackground = (n: Pick<BoardNode, "type">) => kindOf(n) === "zone" || kindOf(n) === "component";

/** Size of a node before it is measured (and the size of a zone, which is never measured). `depth` 0 = a root. */
export function estimateSize(n: Pick<BoardNode, "type" | "text" | "w" | "h">, depth = 1): Size {
  const len = plainText(n.text).length;
  // A zone's w/h is its size; any other node's own w is its width and its own h a minimum height.
  const own = (s: Size): Size => ({ w: n.w ?? s.w, h: Math.max(n.h ?? 0, s.h) });
  switch (kindOf(n)) {
    case "topic":
      return own(depth === 0 ? { w: Math.min(320, Math.max(60, len * 11 + 32)), h: 52 } : { w: Math.min(280, Math.max(60, len * 8 + 32)), h: 38 });
    case "zone":
      return { w: n.w ?? ZONE_SIZE.w, h: n.h ?? ZONE_SIZE.h };
    case "note":
      return own({ w: NOTE_WIDTH, h: 100 });
    case "code":
      return own({ w: CODE_WIDTH, h: 140 });
    case "text":
      return own({ w: Math.min(420, Math.max(64, len * 12 + 16)), h: 40 });
    default:
      return own({ w: COMPONENT_WIDTH, h: 104 });
  }
}

/** Top-left corner of a root of the given size: topics are positioned by their center, other nodes by their corner. */
export function rootCorner(n: Pick<BoardNode, "type" | "x" | "y">, size: Size) {
  const x = n.x ?? 0;
  const y = n.y ?? 0;
  return isTopic(n) ? { x: x - size.w / 2, y: y - size.h / 2 } : { x, y };
}

/** The `x`/`y` a root of type `type` needs so that its box (of `size`) has its top-left corner at `corner`. */
export function rootPosition(type: string, corner: { x: number; y: number }, size: Size) {
  return isTopic({ type }) ? { x: corner.x + size.w / 2, y: corner.y + size.h / 2 } : { x: corner.x, y: corner.y };
}

/** The first root topic (the board's primary tree), if any: the title falls back to its text. */
export function primaryRoot(nodes: Nodes, keep?: string): string {
  if (keep && nodes[keep] && !nodes[keep].parentId && isTopic(nodes[keep])) return keep;
  return Object.values(nodes).find((n) => !n.parentId && isTopic(n))?.id ?? "";
}

/** The side of a root a new child goes on: the one with fewer children. */
export function pickRootSide(nodes: Nodes, root: BoardNode): Side {
  let left = 0;
  let right = 0;
  for (const c of root.children) {
    if (nodes[c]?.side === "left") left++;
    else right++;
  }
  return right <= left ? "right" : "left";
}

/** A node and all of its descendants. */
export function subtreeOf(nodes: Nodes, id: string): string[] {
  const out: string[] = [];
  for (const stack = [id]; stack.length; ) {
    const cur = stack.pop()!;
    if (!nodes[cur]) continue;
    out.push(cur);
    stack.push(...nodes[cur].children);
  }
  return out;
}

/** The given nodes that no other given node contains (an ancestor already carries its subtree). */
export function topNodes(nodes: Nodes, ids: string[]): string[] {
  const set = new Set(ids);
  return ids.filter((id) => {
    if (!nodes[id]) return false;
    for (let p = nodes[id].parentId; p && nodes[p]; p = nodes[p].parentId) if (set.has(p)) return false;
    return true;
  });
}

/** Why `childId` can't go under `parentId`, or null if it can. */
export function attachError(nodes: Nodes, childId: string, parentId: string): string | null {
  const child = nodes[childId];
  if (!child) return `element ${childId} not found`;
  if (!nodes[parentId]) return `parent ${parentId} not found`;
  if (isZone(child)) return "a zone can't be a child";
  for (let p: string | null = parentId; p && nodes[p]; p = nodes[p].parentId) {
    if (p === childId) return "can't move an element under its own subtree";
  }
  return null;
}

/** Appends a new node `node` (with its `parentId` already set) to its parent, picking its side under a root. */
export function addNodeIn(nodes: Nodes, node: BoardNode) {
  const parent = node.parentId ? nodes[node.parentId] : undefined;
  if (parent) {
    nodes[node.id] = { ...node, side: parent.parentId ? undefined : (node.side ?? pickRootSide(nodes, parent)) };
    nodes[parent.id] = { ...parent, collapsed: false, children: [...parent.children, node.id] };
  } else {
    nodes[node.id] = { ...node, parentId: null };
  }
}

/**
 * Moves a node (with its subtree) under `parentId`, or makes it a root at `at` (its `x`/`y`) when
 * `parentId` is null. Check `attachError` first.
 */
export function moveNodeIn(nodes: Nodes, id: string, parentId: string | null, at?: { x: number; y: number }) {
  const n = nodes[id];
  if (!n) return;
  if (n.parentId && nodes[n.parentId]) {
    const old = nodes[n.parentId];
    nodes[old.id] = { ...old, children: old.children.filter((c) => c !== id) };
  }
  const next: BoardNode = { ...n };
  delete next.offset;
  delete next.side;
  delete next.x;
  delete next.y;
  if (parentId && nodes[parentId]) {
    const parent = nodes[parentId];
    next.parentId = parentId;
    if (!parent.parentId) next.side = pickRootSide(nodes, parent);
    nodes[parentId] = { ...parent, collapsed: false, children: [...parent.children, id] };
  } else {
    next.parentId = null;
    next.x = at?.x ?? 0;
    next.y = at?.y ?? 0;
  }
  nodes[id] = next;
}

/**
 * Removes nodes (each with its subtree) and connections, plus every connection touching a removed
 * node. Returns every id removed.
 */
export function removeIn(nodes: Nodes, edges: Record<string, DiagramEdge>, nodeIds: string[], edgeIds: string[] = []): Set<string> {
  const gone = new Set<string>();
  for (const id of nodeIds) {
    const n = nodes[id];
    if (!n) continue;
    for (const d of subtreeOf(nodes, id)) {
      gone.add(d);
      delete nodes[d];
    }
    if (n.parentId && nodes[n.parentId]) {
      const parent = nodes[n.parentId];
      nodes[parent.id] = { ...parent, children: parent.children.filter((c) => c !== id) };
    }
  }
  for (const id of edgeIds) {
    if (edges[id]) {
      delete edges[id];
      gone.add(id);
    }
  }
  for (const [id, e] of Object.entries(edges)) {
    if (gone.has(e.source) || gone.has(e.target)) {
      delete edges[id];
      gone.add(id);
    }
  }
  return gone;
}

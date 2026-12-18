import { isNodeType, ZONE_SIZE } from "../diagram/catalog";
import { addNodeIn, attachError, estimateSize, hasBackground, isZone, moveNodeIn, primaryRoot, removeIn, rootCorner, rootPosition, topNodes } from "../nodes";
import { TOPIC, type BoardNode, type DiagramEdge, type EdgeArrow, type EdgeRouting, type EdgeStyle, type MindMap, type Side, type TopicFill } from "../types";

/**
 * Board changes made by the AI, with real element ids. The server checks each one against its
 * own copy of the board (so Claude gets an error it can fix), then streams it to the browser,
 * which applies the same function to the preview copy of the board.
 */
export type AIOp =
  /** A root (`parentId` null, placed by its x/y) or a child of any node (laid out in its tree). */
  | { op: "add_node"; node: BoardNode }
  | { op: "connect"; edge: DiagramEdge }
  | { op: "update"; id: string; patch: AIPatch }
  | { op: "delete"; ids: string[] }
  /** Shifts roots (each with its tree) by dx/dy. */
  | { op: "move"; ids: string[]; dx: number; dy: number }
  | { op: "rename_board"; title: string };

export interface AIPatch {
  /** A node's text, or a connection's label. */
  text?: string;
  detail?: string;
  /** Any node type, TOPIC included. */
  type?: string;
  /** null clears the manual color / icon / backgrounds. */
  color?: string | null;
  icon?: string | null;
  bg?: string | null;
  iconBg?: string | null;
  /** Topics: filled or outlined box, text color and outline color; null goes back to the default. */
  fill?: TopicFill | null;
  ink?: string | null;
  border?: string | null;
  /** Roots: new position (a topic's center, another node's top-left corner). Also where a detached node goes. */
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  /** Moves the node (with its subtree) under another node; null makes it a root at x/y. */
  parentId?: string | null;
  /** Direct children of a root: the side of the root they hang on. */
  side?: Side;
  /** Children: position among the siblings (on the same side, under a root), 0 = first. */
  index?: number;
  routing?: EdgeRouting;
  style?: EdgeStyle;
  arrow?: EdgeArrow;
  animated?: boolean;
}

/** Ids touched by a change, for highlighting the preview. */
export interface Touched {
  added: string[];
  changed: string[];
  removed: string[];
}

export class OpError extends Error {}

const ROUTINGS: readonly string[] = ["curved", "straight", "orthogonal"];
const STYLES: readonly string[] = ["solid", "dashed", "dotted"];
const ARROWS: readonly string[] = ["none", "end", "both"];
const FILLS: readonly string[] = ["solid", "outline"];
const HEX = /^#[0-9a-fA-F]{6}$/;

function checkColor(c: string | null | undefined) {
  if (c != null && !HEX.test(c)) throw new OpError(`invalid color "${c}", use #rrggbb`);
}
function checkNumber(n: unknown, name: string) {
  if (n !== undefined && (typeof n !== "number" || !Number.isFinite(n))) throw new OpError(`${name} must be a number`);
}
/** A node type the board can hold. */
function checkType(type: string) {
  if (!isNodeType(type)) throw new OpError(`unknown type "${type}"`);
}

/** The keys of a node that only some types keep: dropped when the node becomes a type that has no use for them. */
function fitToType(n: BoardNode) {
  if (isZone(n)) {
    n.w ??= ZONE_SIZE.w;
    n.h ??= ZONE_SIZE.h;
  }
  if (!hasBackground(n)) delete n.bg;
  if (n.type !== "component") delete n.iconBg;
  if (n.type !== TOPIC) {
    delete n.fill;
    delete n.ink;
    delete n.border;
  }
}

/** The side a direct child of a root is laid out on (as `computeLayout` decides it). */
function sideIn(nodes: Record<string, BoardNode>, root: BoardNode, id: string): Side {
  return nodes[id]?.side ?? (root.children.indexOf(id) % 2 === 0 ? "right" : "left");
}

/**
 * Applies an update's `side` and `index` to `n` (a copy, saved by the caller) and to its parent's
 * children: the side of a root it hangs on, and its place among the siblings on that side.
 */
function placeAmongSiblings(nodes: Record<string, BoardNode>, n: BoardNode, p: AIPatch) {
  const parent = n.parentId ? nodes[n.parentId] : undefined;
  if (!parent) throw new OpError("side and index only apply to an element with a parent");
  const underRoot = !parent.parentId || !nodes[parent.parentId];
  if (p.side !== undefined) {
    if (!underRoot) throw new OpError("side only applies to the direct children of a root; deeper elements follow their branch");
    if (p.side !== "left" && p.side !== "right") throw new OpError('side must be "left" or "right"');
    n.side = p.side;
  }
  const side = underRoot ? (n.side ?? sideIn(nodes, parent, n.id)) : undefined;
  // Pinned, so reordering can't flip a side that came from the position.
  if (side) n.side = side;
  const others = parent.children.filter((c) => c !== n.id);
  let at = others.length;
  if (p.index !== undefined) {
    checkNumber(p.index, "index");
    const siblings = others.filter((c) => !underRoot || sideIn(nodes, parent, c) === side);
    const i = Math.max(0, Math.round(p.index));
    if (i < siblings.length) at = others.indexOf(siblings[i]);
  } else {
    // Only the side changes: keep its place in the order.
    at = Math.min(parent.children.indexOf(n.id), others.length);
  }
  others.splice(at, 0, n.id);
  nodes[parent.id] = { ...parent, children: others };
}

/** Applies one change to a copy of the board. Throws OpError when it can't be applied. */
export function applyOp(map: MindMap, op: AIOp): { map: MindMap; touched: Touched } {
  const nodes = { ...map.nodes };
  const edges = { ...map.edges };
  const touched: Touched = { added: [], changed: [], removed: [] };
  let { title } = map;

  switch (op.op) {
    case "add_node": {
      const n: BoardNode = { ...op.node, children: [] };
      if (nodes[n.id] || edges[n.id]) throw new OpError(`id ${n.id} already exists`);
      checkType(n.type);
      if (n.type === TOPIC && !n.text.trim()) throw new OpError("text is empty");
      for (const c of [n.color, n.bg, n.iconBg, n.ink, n.border]) checkColor(c);
      if (n.fill && !FILLS.includes(n.fill)) throw new OpError("invalid fill");
      for (const k of ["x", "y", "w", "h"] as const) checkNumber(n[k], k);
      fitToType(n);
      if (n.parentId) {
        if (!nodes[n.parentId]) throw new OpError(`parent ${n.parentId} not found`);
        const err = attachError({ ...nodes, [n.id]: n }, n.id, n.parentId);
        if (err) throw new OpError(err);
        delete n.x;
        delete n.y;
      } else {
        n.x ??= 0;
        n.y ??= 0;
      }
      addNodeIn(nodes, n);
      touched.added.push(n.id);
      break;
    }

    case "connect": {
      const e = op.edge;
      if (!nodes[e.source]) throw new OpError(`source ${e.source} not found`);
      if (!nodes[e.target]) throw new OpError(`target ${e.target} not found`);
      if (e.source === e.target) throw new OpError("source and target are the same element");
      if (edges[e.id]) throw new OpError(`id ${e.id} already exists`);
      const dup = Object.values(edges).find((x) => x.source === e.source && x.target === e.target);
      if (dup) throw new OpError(`already connected (${dup.id}); use update to change it`);
      if (e.routing && !ROUTINGS.includes(e.routing)) throw new OpError("invalid routing");
      if (e.style && !STYLES.includes(e.style)) throw new OpError("invalid style");
      if (e.arrow && !ARROWS.includes(e.arrow)) throw new OpError("invalid arrow");
      checkColor(e.color);
      edges[e.id] = e;
      touched.added.push(e.id);
      break;
    }

    case "update": {
      const p = op.patch;
      for (const c of [p.color, p.bg, p.iconBg, p.ink, p.border]) checkColor(c);
      if (p.fill && !FILLS.includes(p.fill)) throw new OpError("invalid fill");
      for (const k of ["x", "y", "w", "h"] as const) checkNumber(p[k], k);
      if (nodes[op.id]) {
        // Moving first: x/y then apply to the node where it ends up.
        let detached = false;
        if (p.parentId !== undefined && p.parentId !== nodes[op.id].parentId) {
          if (p.parentId === null) {
            if (p.x === undefined || p.y === undefined) throw new OpError("detaching (parent null) needs x and y");
            moveNodeIn(nodes, op.id, null, { x: p.x, y: p.y });
            detached = true;
          } else {
            const err = attachError(nodes, op.id, p.parentId);
            if (err) throw new OpError(err);
            moveNodeIn(nodes, op.id, p.parentId);
          }
        }
        const n = { ...nodes[op.id] };
        if (p.side !== undefined || p.index !== undefined) placeAmongSiblings(nodes, n, p);
        if (p.type !== undefined && p.type !== n.type) {
          checkType(p.type);
          const next = { ...n, type: p.type };
          if (n.parentId && isZone(next)) throw new OpError("a zone can't be a child");
          if (!n.parentId) {
            // Topics are placed by their center, other nodes by their corner: keep the box where it was.
            const corner = rootCorner(n, estimateSize(n, 0));
            Object.assign(n, rootPosition(p.type, corner, estimateSize(next, 0)));
          }
          // A background is the old type's look: it doesn't carry over between a topic and an element.
          if ((n.type === TOPIC) !== (p.type === TOPIC)) delete n.bg;
          n.type = p.type;
          fitToType(n);
        }
        if (p.text !== undefined) n.text = p.text;
        if (p.detail !== undefined) {
          if (p.detail) n.detail = p.detail;
          else delete n.detail;
        }
        for (const k of ["color", "icon", "bg", "iconBg", "ink", "border"] as const) {
          if (p[k] === undefined) continue;
          if (p[k]) n[k] = p[k];
          else delete n[k];
        }
        if (p.fill !== undefined) {
          if (p.fill) n.fill = p.fill;
          else delete n.fill;
        }
        if ((p.x !== undefined || p.y !== undefined) && !detached) {
          if (n.parentId) throw new OpError("x/y only apply to roots: this element is laid out in its tree");
          n.x = p.x ?? n.x ?? 0;
          n.y = p.y ?? n.y ?? 0;
        }
        if (p.w !== undefined) n.w = p.w;
        if (p.h !== undefined) n.h = p.h;
        fitToType(n);
        nodes[n.id] = n;
      } else if (edges[op.id]) {
        const e = { ...edges[op.id] };
        if (p.text !== undefined) e.label = p.text || undefined;
        if (p.routing !== undefined) {
          if (!ROUTINGS.includes(p.routing)) throw new OpError("invalid routing");
          e.routing = p.routing;
        }
        if (p.style !== undefined) {
          if (!STYLES.includes(p.style)) throw new OpError("invalid style");
          e.style = p.style;
        }
        if (p.arrow !== undefined) {
          if (!ARROWS.includes(p.arrow)) throw new OpError("invalid arrow");
          e.arrow = p.arrow;
        }
        if (p.animated !== undefined) e.animated = p.animated || undefined;
        if (p.color !== undefined) e.color = p.color ?? undefined;
        edges[e.id] = e;
      } else {
        throw new OpError(`element ${op.id} not found`);
      }
      touched.changed.push(op.id);
      break;
    }

    case "delete": {
      for (const id of op.ids) if (!nodes[id] && !edges[id] && !map.nodes[id] && !map.edges?.[id]) throw new OpError(`element ${id} not found`);
      const gone = removeIn(nodes, edges, op.ids.filter((id) => nodes[id]), op.ids.filter((id) => edges[id]));
      touched.removed.push(...gone);
      break;
    }

    case "move": {
      checkNumber(op.dx, "dx");
      checkNumber(op.dy, "dy");
      for (const id of op.ids) if (!nodes[id]) throw new OpError(`element ${id} not found`);
      for (const id of topNodes(nodes, op.ids)) {
        const n = nodes[id];
        if (n.parentId && nodes[n.parentId]) {
          throw new OpError("an element in a tree is laid out by it: move its root, or change its parent, side or index");
        }
        nodes[id] = { ...n, x: (n.x ?? 0) + op.dx, y: (n.y ?? 0) + op.dy };
        touched.changed.push(id);
      }
      break;
    }

    case "rename_board": {
      if (!op.title.trim()) throw new OpError("title is empty");
      title = op.title.trim();
      break;
    }
  }

  return { map: { ...map, title, rootId: primaryRoot(nodes, map.rootId), nodes, edges }, touched };
}

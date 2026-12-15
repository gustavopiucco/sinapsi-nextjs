import { isShapeType } from "../diagram/catalog";
import type { DiagramEdge, DiagramShape, EdgeArrow, EdgeRouting, EdgeStyle, MindMap, MindNode } from "../types";

/**
 * Board changes made by the AI, with real element ids. The server checks each one against its
 * own copy of the board (so Claude gets an error it can fix), then streams it to the browser,
 * which applies the same function to the preview copy of the board.
 */
export type AIOp =
  | {
      op: "add_topic";
      id: string;
      /** null starts a new tree; `at` is then the root's center. */
      parentId: string | null;
      text: string;
      at?: { x: number; y: number };
      color?: string;
      icon?: string;
    }
  | { op: "add_shape"; shape: DiagramShape }
  | { op: "connect"; edge: DiagramEdge }
  | { op: "update"; id: string; patch: AIPatch }
  | { op: "delete"; ids: string[] }
  | { op: "rename_board"; title: string };

export interface AIPatch {
  text?: string;
  label?: string;
  detail?: string;
  type?: string;
  /** null clears the manual color / icon. */
  color?: string | null;
  icon?: string | null;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  /** Topics only: moves the topic (with its subtree) under another topic. */
  parentId?: string;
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
const HEX = /^#[0-9a-fA-F]{6}$/;

function checkColor(c: string | null | undefined) {
  if (c != null && !HEX.test(c)) throw new OpError(`invalid color "${c}", use #rrggbb`);
}
function checkNumber(n: unknown, name: string) {
  if (n !== undefined && (typeof n !== "number" || !Number.isFinite(n))) throw new OpError(`${name} must be a number`);
}

/** Applies one change to a copy of the board. Throws OpError when it can't be applied. */
export function applyOp(map: MindMap, op: AIOp): { map: MindMap; touched: Touched } {
  const nodes = { ...map.nodes };
  const shapes = { ...map.shapes };
  const edges = { ...map.edges };
  const touched: Touched = { added: [], changed: [], removed: [] };
  const exists = (id: string) => !!nodes[id] || !!shapes[id];
  let { rootId, title } = map;

  switch (op.op) {
    case "add_topic": {
      if (exists(op.id) || edges[op.id]) throw new OpError(`id ${op.id} already exists`);
      if (!op.text.trim()) throw new OpError("text is empty");
      checkColor(op.color);
      if (op.parentId === null) {
        const at = op.at ?? { x: 0, y: 0 };
        checkNumber(at.x, "x");
        checkNumber(at.y, "y");
        nodes[op.id] = { id: op.id, text: op.text, parentId: null, children: [], offset: { x: at.x, y: at.y }, color: op.color, icon: op.icon };
        if (!nodes[rootId]) rootId = op.id;
      } else {
        const parent = nodes[op.parentId];
        if (!parent) throw new OpError(`parent ${op.parentId} is not a mind map topic`);
        let side: MindNode["side"];
        if (!parent.parentId) {
          let left = 0;
          let right = 0;
          for (const c of parent.children) {
            if (nodes[c]?.side === "left") left++;
            else right++;
          }
          side = right <= left ? "right" : "left";
        }
        nodes[op.id] = { id: op.id, text: op.text, parentId: parent.id, children: [], side, color: op.color, icon: op.icon };
        nodes[parent.id] = { ...parent, collapsed: false, children: [...parent.children, op.id] };
      }
      touched.added.push(op.id);
      break;
    }

    case "add_shape": {
      const s = op.shape;
      if (exists(s.id) || edges[s.id]) throw new OpError(`id ${s.id} already exists`);
      if (!isShapeType(s.type) || s.type === "mindmap") throw new OpError(`unknown shape type "${s.type}"`);
      checkNumber(s.x, "x");
      checkNumber(s.y, "y");
      checkNumber(s.w, "w");
      checkNumber(s.h, "h");
      checkColor(s.color);
      shapes[s.id] = s;
      touched.added.push(s.id);
      break;
    }

    case "connect": {
      const e = op.edge;
      if (!exists(e.source)) throw new OpError(`source ${e.source} not found`);
      if (!exists(e.target)) throw new OpError(`target ${e.target} not found`);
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
      checkColor(p.color);
      for (const k of ["x", "y", "w", "h"] as const) checkNumber(p[k], k);
      const color = p.color === null ? undefined : p.color;
      if (nodes[op.id]) {
        const n = { ...nodes[op.id] };
        if (p.text !== undefined || p.label !== undefined) n.text = (p.text ?? p.label)!;
        if (p.color !== undefined) n.color = color;
        if (p.icon !== undefined) n.icon = p.icon ?? undefined;
        if (!n.parentId && (p.x !== undefined || p.y !== undefined)) {
          n.offset = { x: p.x ?? n.offset?.x ?? 0, y: p.y ?? n.offset?.y ?? 0 };
        }
        if (p.parentId !== undefined && p.parentId !== n.parentId) {
          const parent = nodes[p.parentId];
          if (!parent) throw new OpError(`new parent ${p.parentId} is not a mind map topic`);
          for (let cur: MindNode | undefined = parent; cur; cur = cur.parentId ? nodes[cur.parentId] : undefined) {
            if (cur.id === n.id) throw new OpError("cannot move a topic under its own subtree");
          }
          if (n.parentId && nodes[n.parentId]) {
            const old = nodes[n.parentId];
            nodes[old.id] = { ...old, children: old.children.filter((c) => c !== n.id) };
          } else if (rootId === n.id) {
            rootId = "";
          }
          const fresh = nodes[parent.id];
          nodes[parent.id] = { ...fresh, collapsed: false, children: [...fresh.children, n.id] };
          n.parentId = parent.id;
          n.offset = undefined;
          n.side = fresh.parentId ? undefined : n.side;
          if (!rootId) rootId = Object.values(nodes).find((x) => !x.parentId && x.id !== n.id)?.id ?? "";
        }
        nodes[n.id] = n;
      } else if (shapes[op.id]) {
        const s = { ...shapes[op.id] };
        if (p.type !== undefined) {
          if (!isShapeType(p.type) || p.type === "mindmap") throw new OpError(`unknown shape type "${p.type}"`);
          s.type = p.type;
        }
        if (p.label !== undefined || p.text !== undefined) s.label = (p.label ?? p.text)!;
        if (p.detail !== undefined) s.detail = p.detail || undefined;
        if (p.color !== undefined) s.color = color;
        if (p.x !== undefined) s.x = p.x;
        if (p.y !== undefined) s.y = p.y;
        if (p.w !== undefined) s.w = p.w;
        if (p.h !== undefined) s.h = p.h;
        shapes[s.id] = s;
      } else if (edges[op.id]) {
        const e = { ...edges[op.id] };
        if (p.label !== undefined || p.text !== undefined) e.label = (p.label ?? p.text) || undefined;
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
        if (p.color !== undefined) e.color = color;
        edges[e.id] = e;
      } else {
        throw new OpError(`element ${op.id} not found`);
      }
      touched.changed.push(op.id);
      break;
    }

    case "delete": {
      const gone = new Set<string>();
      for (const id of op.ids) {
        if (shapes[id]) {
          delete shapes[id];
          gone.add(id);
        } else if (edges[id]) {
          delete edges[id];
          gone.add(id);
        } else if (nodes[id]) {
          const node = nodes[id];
          const stack = [id];
          while (stack.length) {
            const cur = stack.pop()!;
            stack.push(...(nodes[cur]?.children ?? []));
            delete nodes[cur];
            gone.add(cur);
          }
          if (node.parentId && nodes[node.parentId]) {
            const parent = nodes[node.parentId];
            nodes[parent.id] = { ...parent, children: parent.children.filter((c) => c !== id) };
          }
        } else if (!gone.has(id)) {
          throw new OpError(`element ${id} not found`);
        }
      }
      for (const [id, e] of Object.entries(edges)) {
        if (gone.has(e.source) || gone.has(e.target)) {
          delete edges[id];
          gone.add(id);
        }
      }
      if (gone.has(rootId)) rootId = Object.values(nodes).find((n) => !n.parentId)?.id ?? "";
      touched.removed.push(...gone);
      break;
    }

    case "rename_board": {
      if (!op.title.trim()) throw new OpError("title is empty");
      title = op.title.trim();
      break;
    }
  }

  return { map: { ...map, title, rootId, nodes, shapes, edges }, touched };
}

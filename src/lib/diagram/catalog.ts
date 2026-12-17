import { TOPIC, type BoardNode } from "../types";

/**
 * The node types of a board. Components and zones are generic: each one picks its icon, colors and
 * size (see `BoardNode`). Type names are translated under `diagram.shapes.<type>` (topics: `search.topic`).
 */

/** How a node is drawn: a mind map topic, a card with an icon, a zone that frames others, a sticky note, a code block or free text. */
export type ShapeKind = "topic" | "component" | "zone" | "note" | "code" | "text";

/** The types offered to create elements, in palette order. */
export const NODE_TYPES = [TOPIC, "component", "zone", "note", "code", "text"] as const satisfies readonly ShapeKind[];
export type NodeType = (typeof NODE_TYPES)[number];

/** Element types (every type but topics). */
export const ELEMENT_TYPES = NODE_TYPES.filter((t) => t !== TOPIC) as Exclude<NodeType, typeof TOPIC>[];

export interface ShapeDef {
  /** Default icon and color, used while the node has none of its own. */
  icon: string;
  color: string;
  kind: ShapeKind;
}

const DEFS: Record<ShapeKind, Omit<ShapeDef, "kind">> = {
  topic: { icon: "lightbulb", color: "#1e293b" },
  component: { icon: "grid", color: "#475569" },
  zone: { icon: "frame", color: "#64748b" },
  note: { icon: "note", color: "#eab308" },
  code: { icon: "code", color: "#0f172a" },
  text: { icon: "text", color: "#334155" },
};

export const isNodeType = (t: string): t is NodeType => (NODE_TYPES as readonly string[]).includes(t);

/** Definition of a node type; unknown types (e.g. from a newer file) are drawn as a component. */
export function shapeDef(type: string): ShapeDef {
  const kind: ShapeKind = isNodeType(type) ? type : "component";
  return { ...DEFS[kind], kind };
}

/** The icon a node shows: its own, or its type's. */
export const iconOf = (n: Pick<BoardNode, "type" | "icon">) => n.icon ?? shapeDef(n.type).icon;

/** The main color of a node (a component's icon, a zone's frame…): its own, or its type's. */
export const colorOf = (n: Pick<BoardNode, "type" | "color">) => n.color ?? shapeDef(n.type).color;

/** Default size of a newly created zone. */
export const ZONE_SIZE = { w: 480, h: 320 };

/** Default width of a component card (its height follows its content). */
export const COMPONENT_WIDTH = 128;

/** Default widths of a sticky note and a code block (their height follows their content). */
export const NOTE_WIDTH = 208;
export const CODE_WIDTH = 340;

/** Smallest size each kind of node can be given (by the resize handles or the inspector). */
export const MIN_SIZE: Record<ShapeKind, { w: number; h: number }> = {
  topic: { w: 48, h: 28 },
  component: { w: 72, h: 48 },
  zone: { w: 160, h: 96 },
  note: { w: 96, h: 48 },
  code: { w: 160, h: 64 },
  text: { w: 32, h: 24 },
};

/** Colors offered for diagram elements and connections. */
export const DIAGRAM_COLORS = [
  "#475569",
  "#2563eb",
  "#0891b2",
  "#16a34a",
  "#ca8a04",
  "#ea580c",
  "#dc2626",
  "#db2777",
  "#9333ea",
];

export type Side = "left" | "right";

/** Type of the mind map topics; every other node type is an element of the catalog (see lib/diagram/catalog). */
export const TOPIC = "topic";

/**
 * One element of a board. Every element is a node: mind map topics (`type` "topic") and diagram
 * elements (components, zones, notes, code blocks, free text) alike. Any node can be the parent of
 * any other (but zones are never children): a node without a parent is a root, placed freely on the
 * board; its descendants are laid out automatically around it, as a mind map tree.
 */
export interface BoardNode {
  id: string;
  /** TOPIC, or a catalog id (unknown ids are drawn as a generic component). */
  type: string;
  /** Rich text (see lib/richtext): a topic's text, an element's name, a note's text. A code block's file name. */
  text: string;
  /** Secondary line of a component or zone (technology, version, CIDR…), or the body of a code block. */
  detail?: string;
  parentId: string | null;
  children: string[];
  /** Only meaningful for direct children of a root: the side of the root they grow on. */
  side?: Side;
  /** Manual color. On a topic it is inherited by its branch; on an element it is only its own look. */
  color?: string;
  /** Topics: optional icon from the tech catalog. */
  icon?: string;
  /** Children hidden (a view preference, not recorded in the history). */
  collapsed?: boolean;
  /** Roots only: position on the board. The center of a topic; the top-left corner of any other element. */
  x?: number;
  y?: number;
  /** Children only: manual offset from the auto-layout position, applied to the whole subtree. */
  offset?: { x: number; y: number };
  /** Zones only (other elements are sized by their content). */
  w?: number;
  h?: number;
}

export const isTopic = (n: Pick<BoardNode, "type"> | undefined | null): boolean => n?.type === TOPIC;

export type EdgeRouting = "curved" | "straight" | "orthogonal";
export type EdgeStyle = "solid" | "dashed" | "dotted";
export type EdgeArrow = "none" | "end" | "both";

/** A connection between any two nodes of the board. */
export interface DiagramEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  routing?: EdgeRouting;
  style?: EdgeStyle;
  arrow?: EdgeArrow;
  /** Animated dashes showing the direction of the flow. */
  animated?: boolean;
  color?: string;
}

/** A board (the name is historical): nodes of every type on one canvas, plus free connections between them. */
export interface MindMap {
  id: string;
  /** Board title; when missing, the primary tree's root text is used. */
  title?: string;
  /** Primary tree: a root topic, used as the title fallback. Empty when the board has no root topic. */
  rootId: string;
  /** Every element of the board. */
  nodes: Record<string, BoardNode>;
  edges?: Record<string, DiagramEdge>;
  createdAt: number;
  updatedAt: number;
  /** Place in the home list's custom order (lower first); boards without one come first, newest first. */
  position?: number;
}

/** One entity's value before and after a change (null = it didn't exist / was removed). */
export interface Change<T> {
  before: T | null;
  after: T | null;
}

/** Board-level fields tracked by the undo history. */
export interface BoardMeta {
  title?: string;
  rootId: string;
}

/** One undoable step: only the entities it touched, with their values before and after. */
export interface HistoryEntry {
  at: number;
  nodes?: Record<string, Change<BoardNode>>;
  edges?: Record<string, Change<DiagramEdge>>;
  meta?: Change<BoardMeta>;
}

/** Undo/redo stacks of one board (most recent step last in each). */
export interface MapHistory {
  past: HistoryEntry[];
  future: HistoryEntry[];
}

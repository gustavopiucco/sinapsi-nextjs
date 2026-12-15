export type Side = "left" | "right";

export interface MindNode {
  id: string;
  text: string;
  parentId: string | null;
  children: string[];
  /** Only meaningful for direct children of the root. */
  side?: Side;
  /** Manual color override (otherwise inherited from the branch). */
  color?: string;
  /** Optional icon from the tech catalog (see lib/diagram/catalog). */
  icon?: string;
  collapsed?: boolean;
  /**
   * Manual offset from the auto-layout position, applied to the whole subtree.
   * For a root (no parent) it is the tree's position on the board.
   */
  offset?: { x: number; y: number };
}

/**
 * Legacy marker of what a map was created as. Every map is now a board that can hold
 * mind map trees (`nodes`) and diagram elements (`shapes` + `edges`) together.
 */
export type MapKind = "mind" | "diagram";

export type EdgeRouting = "curved" | "straight" | "orthogonal";
export type EdgeStyle = "solid" | "dashed" | "dotted";
export type EdgeArrow = "none" | "end" | "both";

/** One element of a tech diagram: a component, a zone (group), a note, a code block or free text. */
export interface DiagramShape {
  id: string;
  /** Catalog id (see lib/diagram/catalog). */
  type: string;
  /** Top-left corner in world coordinates. */
  x: number;
  y: number;
  /** Only for zones (groups); other shapes are sized by their content. */
  w?: number;
  h?: number;
  label: string;
  /** Secondary line (technology, version, CIDR…) — or the body of a code block. */
  detail?: string;
  color?: string;
}

/** A connection between any two elements of the board: shapes and/or mind map topics. */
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

export interface MindMap {
  id: string;
  kind?: MapKind;
  /** Board title; when missing, the primary tree's root text is used. */
  title?: string;
  /** Primary tree (used as the title fallback). Empty when the board has no tree. Other trees are nodes without a parent. */
  rootId: string;
  /** Topics of every mind map tree on the board. */
  nodes: Record<string, MindNode>;
  /** Diagram elements and connections. */
  shapes?: Record<string, DiagramShape>;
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
  nodes?: Record<string, Change<MindNode>>;
  shapes?: Record<string, Change<DiagramShape>>;
  edges?: Record<string, Change<DiagramEdge>>;
  meta?: Change<BoardMeta>;
}

/** Undo/redo stacks of one board (most recent step last in each). */
export interface MapHistory {
  past: HistoryEntry[];
  future: HistoryEntry[];
}

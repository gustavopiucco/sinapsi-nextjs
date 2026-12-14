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
  collapsed?: boolean;
  /** Manual offset from the auto-layout position, applied to the whole subtree. */
  offset?: { x: number; y: number };
}

export interface MindMap {
  id: string;
  rootId: string;
  nodes: Record<string, MindNode>;
  createdAt: number;
  updatedAt: number;
}

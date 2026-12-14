import type { MindMap, MindNode } from "./types";

/** Minimal structural validation for a mind map (imported JSON or API payloads). */
export function isMindMap(value: unknown): value is MindMap {
  if (!value || typeof value !== "object") return false;
  const v = value as Partial<MindMap>;
  return (
    typeof v.rootId === "string" &&
    !!v.nodes &&
    typeof v.nodes === "object" &&
    !!(v.nodes as Record<string, MindNode>)[v.rootId]
  );
}

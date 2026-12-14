import type { MindMap, MindNode } from "./types";

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** Minimal structural validation for a map (imported JSON or API payloads), mind map or diagram. */
export function isMindMap(value: unknown): value is MindMap {
  if (!isRecord(value)) return false;
  const v = value as Partial<MindMap>;
  if (v.kind === "diagram") {
    return (
      typeof v.rootId === "string" &&
      isRecord(v.nodes) &&
      isRecord(v.shapes) &&
      isRecord(v.edges) &&
      Object.values(v.shapes).every((s) => isRecord(s) && typeof s.id === "string" && typeof s.x === "number" && typeof s.y === "number") &&
      Object.values(v.edges).every((e) => isRecord(e) && typeof e.source === "string" && typeof e.target === "string")
    );
  }
  return (
    (v.kind === undefined || v.kind === "mind") &&
    typeof v.rootId === "string" &&
    isRecord(v.nodes) &&
    !!(v.nodes as Record<string, MindNode>)[v.rootId]
  );
}

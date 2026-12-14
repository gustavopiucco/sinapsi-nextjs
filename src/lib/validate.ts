import type { MindMap } from "./types";

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** Minimal structural validation for a board (imported JSON or API payloads). */
export function isMindMap(value: unknown): value is MindMap {
  if (!isRecord(value)) return false;
  const v = value as Partial<MindMap>;
  return (
    (v.kind === undefined || v.kind === "mind" || v.kind === "diagram") &&
    typeof v.rootId === "string" &&
    isRecord(v.nodes) &&
    // A board may have no tree at all; if it names a primary root, that node must exist.
    (v.rootId === "" || isRecord(v.nodes[v.rootId])) &&
    Object.values(v.nodes).every((n) => isRecord(n) && typeof n.id === "string" && Array.isArray(n.children)) &&
    (v.shapes === undefined ||
      (isRecord(v.shapes) &&
        Object.values(v.shapes).every((s) => isRecord(s) && typeof s.id === "string" && typeof s.x === "number" && typeof s.y === "number"))) &&
    (v.edges === undefined ||
      (isRecord(v.edges) && Object.values(v.edges).every((e) => isRecord(e) && typeof e.source === "string" && typeof e.target === "string")))
  );
}

import { migrateHistory, migrateMap } from "./migrate";
import type { BoardNode, MapHistory, MindMap } from "./types";

export const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

export const isNode = (n: unknown): n is BoardNode =>
  isRecord(n) &&
  typeof n.id === "string" &&
  typeof n.type === "string" &&
  typeof n.text === "string" &&
  (n.parentId === null || typeof n.parentId === "string") &&
  Array.isArray(n.children) &&
  n.children.every((c) => typeof c === "string");

/** Minimal structural validation of a board in the current format (see `parseBoard` for any format). */
export function isMindMap(value: unknown): value is MindMap {
  if (!isRecord(value)) return false;
  const v = value as Partial<MindMap>;
  return (
    typeof v.rootId === "string" &&
    isRecord(v.nodes) &&
    // A board may have no tree at all; if it names a primary root, that node must exist.
    (v.rootId === "" || isRecord(v.nodes[v.rootId])) &&
    Object.values(v.nodes).every(isNode) &&
    (v.edges === undefined ||
      (isRecord(v.edges) && Object.values(v.edges).every((e) => isRecord(e) && typeof e.source === "string" && typeof e.target === "string")))
  );
}

/** A board from outside (API, imported file), in any format: in the current one, or null if it isn't valid. */
export function parseBoard(value: unknown): MindMap | null {
  const map = migrateMap(value);
  return isMindMap(map) ? map : null;
}

/** Maximum undo steps kept per board (on each stack). */
export const HISTORY_LIMIT = 100;

const isChanges = (v: unknown) =>
  v === undefined ||
  (isRecord(v) && Object.values(v).every((c) => isRecord(c) && "before" in c && "after" in c));

/** Minimal structural validation of a board's undo/redo history in the current format. */
export function isMapHistory(value: unknown): value is MapHistory {
  if (!isRecord(value)) return false;
  const isEntries = (list: unknown) =>
    Array.isArray(list) &&
    list.length <= HISTORY_LIMIT &&
    list.every(
      (e) =>
        isRecord(e) &&
        typeof e.at === "number" &&
        isChanges(e.nodes) &&
        isChanges(e.edges) &&
        (e.meta === undefined || (isRecord(e.meta) && "before" in e.meta && "after" in e.meta)),
    );
  return isEntries(value.past) && isEntries(value.future);
}

/** A history from outside (API, imported file), in any format: in the current one, or null if it isn't valid. */
export function parseHistory(value: unknown): MapHistory | null {
  const history = migrateHistory(value);
  return isMapHistory(history) ? history : null;
}

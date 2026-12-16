import { isPresetId, PRESETS } from "./diagram/presets";
import { TOPIC, type BoardNode, type HistoryEntry, type MapHistory, type MindMap } from "./types";

/**
 * Reads boards and histories saved before every element became a node (`BoardNode`): mind map
 * topics then had no `type`, and a root topic's position was its `offset` (its center); diagram
 * elements lived apart, in `map.shapes`, with their name in `label`. Later, components and zones
 * had one type per kind of thing (`database`, `server`, `vpc`…), each with its own icon and color:
 * they are now `component` or `zone`, with that icon and color written on the node.
 *
 * Pure, idempotent and per entity: a value already in the current format comes back unchanged, and
 * the same old value always becomes the same new one, so a board and the undo steps that touch it
 * stay in step. Runs wherever old data can come in: the database, the API and imported files.
 */

type Rec = Record<string, unknown>;
const isRecord = (v: unknown): v is Rec => !!v && typeof v === "object" && !Array.isArray(v);

/** Whether a node value is in an old format: a topic without `type`, or an element with a preset type. */
export const isLegacyNode = (v: unknown) => isRecord(v) && (typeof v.type !== "string" || isPresetId(v.type));

/** An old topic (no `type`), an element with a preset type, or a node already in the current format. */
export function migrateNode(raw: unknown): BoardNode {
  const n = { ...(raw as Rec) } as Rec & Partial<BoardNode>;
  if (typeof n.type === "string") {
    if (!isPresetId(n.type)) return n as BoardNode;
    // The preset's icon and default color now live on the node. Such elements always showed their
    // type's icon (an `icon` left from a topic or set by the AI was not drawn), so it replaces any other.
    const preset = PRESETS[n.type];
    n.type = preset.zone ? "zone" : "component";
    n.icon = preset.icon;
    if (typeof n.color !== "string") n.color = preset.color;
    return n as BoardNode;
  }
  n.type = TOPIC;
  if (typeof n.text !== "string") n.text = "";
  if (!n.parentId) {
    // A root topic's offset was its center: now its x/y.
    const offset = isRecord(n.offset) ? (n.offset as { x?: unknown; y?: unknown }) : {};
    n.x = typeof offset.x === "number" ? offset.x : 0;
    n.y = typeof offset.y === "number" ? offset.y : 0;
    delete n.offset;
  }
  return n as BoardNode;
}

/** An old diagram element (`label`, no tree fields). */
export function migrateShape(raw: unknown): BoardNode {
  const s = { ...(raw as Rec) };
  const label = s.label;
  delete s.label;
  return migrateNode({ ...s, text: typeof label === "string" ? label : "", parentId: null, children: [] });
}

/** A board in any format, in the current one (non-records are returned as they are, for validation to reject). */
export function migrateMap(raw: unknown): unknown {
  if (!isRecord(raw)) return raw;
  const legacy = "shapes" in raw || "kind" in raw || (isRecord(raw.nodes) && Object.values(raw.nodes).some(isLegacyNode));
  if (!legacy) return raw;
  const map = { ...raw } as Rec;
  const nodes: Record<string, BoardNode> = {};
  for (const [id, n] of Object.entries(isRecord(raw.nodes) ? raw.nodes : {})) if (isRecord(n)) nodes[id] = migrateNode(n);
  for (const [id, s] of Object.entries(isRecord(raw.shapes) ? raw.shapes : {})) if (isRecord(s) && !nodes[id]) nodes[id] = migrateShape(s);
  map.nodes = nodes;
  delete map.shapes;
  delete map.kind;
  return map as unknown as MindMap;
}

function migrateEntry(raw: unknown): unknown {
  if (!isRecord(raw) || !("shapes" in raw || (isRecord(raw.nodes) && Object.values(raw.nodes).some(legacyChange)))) return raw;
  const entry = { ...raw } as Rec;
  const nodes: Record<string, unknown> = {};
  const change = (c: unknown, convert: (v: unknown) => BoardNode) => {
    if (!isRecord(c)) return c;
    return { before: c.before ? convert(c.before) : null, after: c.after ? convert(c.after) : null };
  };
  for (const [id, c] of Object.entries(isRecord(raw.nodes) ? raw.nodes : {})) nodes[id] = change(c, migrateNode);
  for (const [id, c] of Object.entries(isRecord(raw.shapes) ? raw.shapes : {})) if (!(id in nodes)) nodes[id] = change(c, migrateShape);
  delete entry.shapes;
  if (Object.keys(nodes).length) entry.nodes = nodes;
  else delete entry.nodes;
  return entry as unknown as HistoryEntry;
}

const legacyChange = (c: unknown) => isRecord(c) && [c.before, c.after].some(isLegacyNode);

/** An undo/redo history in any format, in the current one. */
export function migrateHistory(raw: unknown): unknown {
  if (!isRecord(raw)) return raw;
  const list = (v: unknown) => (Array.isArray(v) ? v.map(migrateEntry) : v);
  return { ...raw, past: list(raw.past), future: list(raw.future) } as unknown as MapHistory;
}

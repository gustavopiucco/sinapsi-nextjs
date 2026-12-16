import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { isLegacyNode, migrateHistory, migrateNode, migrateShape } from "./migrate";
import type { BoardNode, MapHistory, MindMap } from "./types";

/**
 * Local JSON database: a single file holding every table.
 *
 * {
 *   "maps":  { [mapId]:  MapRow },
 *   "nodes":   { [nodeId]: NodeRow },     // every element of every board (ids are unique across boards)
 *   "history": { [mapId]:  MapHistory }   // undo/redo steps of each board
 * }
 */
export type MapRow = Omit<MindMap, "nodes">;
export type NodeRow = BoardNode & { mapId: string };

export interface Database {
  maps: Record<string, MapRow>;
  nodes: Record<string, NodeRow>;
  history: Record<string, MapHistory>;
}

const DB_FILE = path.join(process.cwd(), "data", "db.json");

const empty = (): Database => ({ maps: {}, nodes: {}, history: {} });

async function load(): Promise<Database> {
  let db: Database;
  try {
    const raw = JSON.parse(await readFile(DB_FILE, "utf8")) as Partial<Database>;
    db = { ...empty(), ...raw };
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return empty();
    throw err;
  }
  // Older files are read in the current format (see lib/migrate.ts): only in memory, so merely reading
  // never rewrites the file; the first write (any transaction) saves it converted.
  migrate(db);
  return db;
}

/**
 * Converts a database written in an old format (see lib/migrate): topics get their type, elements
 * with a preset type become generic components and zones, and the diagram elements kept in each
 * board row (`shapes`) move to the nodes table. Returns whether anything changed.
 */
function migrate(db: Database): boolean {
  let changed = false;
  for (const [id, row] of Object.entries(db.nodes)) {
    if (!isLegacyNode(row)) continue;
    db.nodes[id] = { ...migrateNode(row), mapId: row.mapId };
    changed = true;
  }
  for (const [mapId, row] of Object.entries(db.maps) as [string, MapRow & { shapes?: Record<string, unknown>; kind?: unknown }][]) {
    if (!("shapes" in row) && !("kind" in row)) continue;
    for (const [id, shape] of Object.entries(row.shapes ?? {})) {
      // Element ids were only unique within their board: one taken by another board's node keeps its old place.
      if (db.nodes[id] && db.nodes[id].mapId !== mapId) {
        console.warn(`db: element ${id} of board ${mapId} clashes with another board's node; skipped`);
        continue;
      }
      db.nodes[id] = { ...migrateShape(shape), mapId };
    }
    const next = { ...row };
    delete next.shapes;
    delete next.kind;
    db.maps[mapId] = next;
    changed = true;
  }
  for (const [mapId, history] of Object.entries(db.history)) {
    const next = migrateHistory(history) as MapHistory;
    if (JSON.stringify(next) === JSON.stringify(history)) continue;
    db.history[mapId] = next;
    changed = true;
  }
  return changed;
}

async function save(db: Database) {
  await mkdir(path.dirname(DB_FILE), { recursive: true });
  // Write to a temp file and rename, so a crash mid-write never leaves a corrupted db.
  const tmp = `${DB_FILE}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(db, null, 2));
  await rename(tmp, DB_FILE);
}

// Serializes all access so concurrent requests never interleave read-modify-write cycles.
let queue: Promise<unknown> = Promise.resolve();

function run<T>(fn: () => Promise<T>): Promise<T> {
  const next = queue.then(fn, fn);
  queue = next.catch(() => {});
  return next;
}

export function read<T>(fn: (db: Database) => T): Promise<T> {
  return run(async () => fn(await load()));
}

export function transaction<T>(fn: (db: Database) => T): Promise<T> {
  return run(async () => {
    const db = await load();
    const result = fn(db);
    await save(db);
    return result;
  });
}

// ---- Mind map helpers (join / split between the nested MindMap shape and the tables) ----

function toMindMap(row: MapRow, nodes: NodeRow[]): MindMap {
  const map: MindMap = { ...row, nodes: {} };
  for (const row of nodes) {
    const node: BoardNode & { mapId?: string } = { ...row };
    delete node.mapId;
    map.nodes[node.id] = node;
  }
  return map;
}

export function listMaps(): Promise<MindMap[]> {
  return read((db) => {
    const byMap = new Map<string, NodeRow[]>();
    for (const node of Object.values(db.nodes)) {
      const list = byMap.get(node.mapId);
      if (list) list.push(node);
      else byMap.set(node.mapId, [node]);
    }
    return Object.values(db.maps).map((row) => toMindMap(row, byMap.get(row.id) ?? []));
  });
}

function removeNodesOf(db: Database, mapId: string) {
  for (const [id, node] of Object.entries(db.nodes)) {
    if (node.mapId === mapId) delete db.nodes[id];
  }
}

/** Inserts or replaces a whole map (its row and all of its nodes). */
export function saveMap(map: MindMap): Promise<void> {
  return transaction((db) => {
    const { nodes, ...row } = map;
    removeNodesOf(db, map.id);
    db.maps[map.id] = row;
    for (const node of Object.values(nodes)) db.nodes[node.id] = { ...node, mapId: map.id };
  });
}

export function deleteMap(mapId: string): Promise<void> {
  return transaction((db) => {
    removeNodesOf(db, mapId);
    delete db.maps[mapId];
    delete db.history[mapId];
  });
}

// ---- Undo/redo history (one row per board) ----

export function loadHistory(mapId: string): Promise<MapHistory> {
  return read((db) => db.history[mapId] ?? { past: [], future: [] });
}

export function saveHistory(mapId: string, history: MapHistory): Promise<void> {
  return transaction((db) => {
    // A board that was deleted meanwhile keeps no history.
    if (!db.maps[mapId]) return;
    if (!history.past.length && !history.future.length) delete db.history[mapId];
    else db.history[mapId] = history;
  });
}

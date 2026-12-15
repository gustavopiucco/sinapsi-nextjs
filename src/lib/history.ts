"use client";

import { create } from "zustand";
import { useMaps } from "./store";
import type { BoardMeta, Change, HistoryEntry, MapHistory, MindMap, MindNode } from "./types";
import { HISTORY_LIMIT } from "./validate";

/**
 * Undo/redo for boards, saved in the database (see /api/maps/:id/history).
 *
 * Every change to a board in `useMaps` is recorded automatically: the previous and the new
 * board are diffed per entity (topics, shapes, connections, title/primary root) and the
 * touched entities are kept with their values before and after. Undo writes the `before`
 * values back, redo the `after` values.
 *
 * Continuous changes become one step: everything between `beginStep` and `endStep` (a drag,
 * a resize), and changes to the same entities less than MERGE_WINDOW apart (typing, arrow keys).
 */

const MERGE_WINDOW = 800;
const SAVE_DELAY = 600;
const EMPTY: MapHistory = { past: [], future: [] };

export const useHistory = create<{ boards: Record<string, MapHistory> }>()(() => ({ boards: {} }));

const historyOf = (mapId: string) => useHistory.getState().boards[mapId] ?? EMPTY;

function setHistory(mapId: string, history: MapHistory, save = true) {
  useHistory.setState((s) => ({ boards: { ...s.boards, [mapId]: history } }));
  if (save) persist(mapId);
}

// ---- Diffing ----

type Rec = Record<string, unknown>;

/** Deep equality where a key holding `undefined` counts as missing (as it is once saved as JSON). */
function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => equal(v, b[i]));
  }
  const keys = (o: object) => Object.keys(o).filter((k) => (o as Rec)[k] !== undefined);
  const ka = keys(a);
  return ka.length === keys(b).length && ka.every((k) => equal((a as Rec)[k], (b as Rec)[k]));
}

/** Collapsing a topic is a view preference: it is neither recorded nor undone. */
function viewless(node: MindNode | null): MindNode | null {
  if (!node || node.collapsed === undefined) return node;
  const copy = { ...node };
  delete copy.collapsed;
  return copy;
}
const same = <T>(v: T) => v;

function diffRecords<T>(a: Record<string, T> | undefined, b: Record<string, T> | undefined, norm: (v: T | null) => T | null) {
  if (a === b) return undefined;
  let out: Record<string, Change<T>> | undefined;
  for (const id of new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])) {
    const before = a?.[id] ?? null;
    const after = b?.[id] ?? null;
    if (before === after || equal(norm(before), norm(after))) continue;
    (out ??= {})[id] = { before, after };
  }
  return out;
}

const metaOf = (map: MindMap): BoardMeta => ({ title: map.title, rootId: map.rootId });

function diffMaps(prev: MindMap, next: MindMap): HistoryEntry | null {
  const entry: HistoryEntry = { at: Date.now() };
  const nodes = diffRecords(prev.nodes, next.nodes, viewless);
  const shapes = diffRecords(prev.shapes, next.shapes, same);
  const edges = diffRecords(prev.edges, next.edges, same);
  if (nodes) entry.nodes = nodes;
  if (shapes) entry.shapes = shapes;
  if (edges) entry.edges = edges;
  const before = metaOf(prev);
  const after = metaOf(next);
  if (!equal(before, after)) entry.meta = { before, after };
  return nodes || shapes || edges || entry.meta ? entry : null;
}

/** Which entities a step touches, to tell whether two steps can be merged. */
function signature(e: HistoryEntry) {
  const ids = (prefix: string, r?: Record<string, unknown>) => Object.keys(r ?? {}).map((k) => prefix + k);
  return [...ids("n:", e.nodes), ...ids("s:", e.shapes), ...ids("e:", e.edges), ...(e.meta ? ["meta"] : [])].sort().join(",");
}

function mergeRecords<T>(a: Record<string, Change<T>> | undefined, b: Record<string, Change<T>> | undefined, norm: (v: T | null) => T | null) {
  const out: Record<string, Change<T>> = { ...a };
  for (const [id, c] of Object.entries(b ?? {})) out[id] = out[id] ? { before: out[id].before, after: c.after } : c;
  // A change that went back to where it started (e.g. dragged and dropped in place) is no change.
  for (const [id, c] of Object.entries(out)) if (equal(norm(c.before), norm(c.after))) delete out[id];
  return Object.keys(out).length ? out : undefined;
}

/** One step doing `a` then `b`; null if together they change nothing. */
function merge(a: HistoryEntry, b: HistoryEntry): HistoryEntry | null {
  const entry: HistoryEntry = { at: b.at };
  const nodes = mergeRecords(a.nodes, b.nodes, viewless);
  const shapes = mergeRecords(a.shapes, b.shapes, same);
  const edges = mergeRecords(a.edges, b.edges, same);
  if (nodes) entry.nodes = nodes;
  if (shapes) entry.shapes = shapes;
  if (edges) entry.edges = edges;
  const meta = a.meta && b.meta ? { before: a.meta.before, after: b.meta.after } : (a.meta ?? b.meta);
  if (meta && !equal(meta.before, meta.after)) entry.meta = meta;
  return nodes || shapes || edges || entry.meta ? entry : null;
}

// ---- Recording ----

/** Boards with an open step (a drag or resize in progress): every change joins it. */
const open = new Set<string>();
/** Boards whose last step is closed: the next change starts a new one. */
const sealed = new Set<string>();
/** Set while undo/redo writes to the board, so that write isn't recorded as a new step. */
let applying = false;

function record(mapId: string, entry: HistoryEntry) {
  const { past } = historyOf(mapId);
  const last = past.at(-1);
  const joins =
    !!last && !sealed.has(mapId) && (open.has(mapId) || (entry.at - last.at < MERGE_WINDOW && signature(last) === signature(entry)));
  sealed.delete(mapId);
  if (joins) {
    const merged = merge(last, entry);
    // Back where the step started (e.g. a drag passing over its origin): the step is gone, and the
    // next change must start a new one instead of joining the unrelated step now on top.
    if (!merged) sealed.add(mapId);
    setHistory(mapId, { past: merged ? [...past.slice(0, -1), merged] : past.slice(0, -1), future: [] });
  } else {
    setHistory(mapId, { past: [...past, entry].slice(-HISTORY_LIMIT), future: [] });
  }
}

/** Starts a step that groups every change until `endStep` (e.g. on pointer down of a drag). */
export function beginStep(mapId: string) {
  open.add(mapId);
  sealed.add(mapId);
}

export function endStep(mapId: string) {
  open.delete(mapId);
  sealed.add(mapId);
}

// ---- Undo / redo ----

function apply(mapId: string, entry: HistoryEntry, dir: "undo" | "redo"): boolean {
  const map = useMaps.getState().maps[mapId];
  if (!map) return false;
  const from = <T>(c: Change<T>) => (dir === "undo" ? c.after : c.before);
  const to = <T>(c: Change<T>) => (dir === "undo" ? c.before : c.after);

  // The board must still be exactly as this step left it; otherwise replaying it would corrupt it.
  const fits = <T>(cur: Record<string, T> | undefined, changes: Record<string, Change<T>> | undefined, norm: (v: T | null) => T | null) =>
    !changes || Object.entries(changes).every(([id, c]) => equal(norm(cur?.[id] ?? null), norm(from(c))));
  if (
    !fits(map.nodes, entry.nodes, viewless) ||
    !fits(map.shapes, entry.shapes, same) ||
    !fits(map.edges, entry.edges, same) ||
    (entry.meta && !equal(metaOf(map), from(entry.meta)))
  ) {
    return false;
  }

  const patch = <T>(cur: Record<string, T> | undefined, changes: Record<string, Change<T>> | undefined, keep?: (v: T, cur: T | undefined) => T) => {
    if (!changes) return cur;
    const out = { ...cur };
    for (const [id, c] of Object.entries(changes)) {
      const v = to(c);
      if (v === null) delete out[id];
      else out[id] = keep ? keep(v, out[id]) : v;
    }
    return out;
  };
  const next: MindMap = {
    ...map,
    nodes: patch(map.nodes, entry.nodes, (v, cur) => (cur ? { ...v, collapsed: cur.collapsed } : v)) ?? {},
    shapes: patch(map.shapes, entry.shapes),
    edges: patch(map.edges, entry.edges),
    // Assigned field by field: a saved `title: undefined` comes back from JSON without the key.
    ...(entry.meta ? { title: to(entry.meta)?.title, rootId: to(entry.meta)?.rootId ?? map.rootId } : {}),
    updatedAt: Date.now(),
  };
  applying = true;
  try {
    useMaps.setState((s) => ({ maps: { ...s.maps, [mapId]: next } }));
  } finally {
    applying = false;
  }
  return true;
}

function step(mapId: string, dir: "undo" | "redo"): boolean {
  const h = historyOf(mapId);
  const stack = dir === "undo" ? h.past : h.future;
  const entry = stack.at(-1);
  if (!entry) return false;
  open.delete(mapId);
  sealed.add(mapId);
  if (!apply(mapId, entry, dir)) {
    // The board no longer matches this step (e.g. it was edited in another tab): the stack can't be replayed.
    setHistory(mapId, dir === "undo" ? { ...h, past: [] } : { ...h, future: [] });
    return false;
  }
  const rest = stack.slice(0, -1);
  setHistory(mapId, dir === "undo" ? { past: rest, future: [...h.future, entry] } : { past: [...h.past, entry], future: rest });
  return true;
}

export const undo = (mapId: string) => step(mapId, "undo");
export const redo = (mapId: string) => step(mapId, "redo");

export const useCanUndo = (mapId: string) => useHistory((s) => !!s.boards[mapId]?.past.length);
export const useCanRedo = (mapId: string) => useHistory((s) => !!s.boards[mapId]?.future.length);

// ---- Import ----

/**
 * Gives a board just imported from a file the edit history that came with it (already
 * rewritten to the board's ids). Call it once the board itself is saved: the server keeps no
 * history for a board it doesn't have.
 */
export function importHistory(mapId: string, history: MapHistory) {
  // A new board has no saved history to read first: this one may be written right away.
  loaded.add(mapId);
  setHistory(mapId, { past: history.past.slice(-HISTORY_LIMIT), future: history.future.slice(-HISTORY_LIMIT) });
}

// ---- Database ----

const url = (mapId: string) => `/api/maps/${encodeURIComponent(mapId)}/history`;
/** Boards whose saved history was loaded: only those are written back (never overwrite what wasn't read). */
const loaded = new Set<string>();
const loading = new Set<string>();

/** Loads a board's history from the database (once); steps recorded meanwhile are kept on top. */
export async function loadHistory(mapId: string) {
  if (loaded.has(mapId) || loading.has(mapId)) return;
  loading.add(mapId);
  try {
    const res = await fetch(url(mapId), { cache: "no-store" });
    if (!res.ok) throw new Error(`GET ${url(mapId)} ${res.status}`);
    const saved = (await res.json()) as MapHistory;
    loaded.add(mapId);
    const local = useHistory.getState().boards[mapId];
    if (local?.past.length) setHistory(mapId, { past: [...saved.past, ...local.past].slice(-HISTORY_LIMIT), future: local.future });
    else setHistory(mapId, saved, false);
  } catch (err) {
    console.error(err);
  } finally {
    loading.delete(mapId);
  }
}

const pending = new Set<string>();
let timer: ReturnType<typeof setTimeout> | undefined;
let chain: Promise<unknown> = Promise.resolve();

function persist(mapId: string, delay = SAVE_DELAY) {
  if (!loaded.has(mapId)) return;
  pending.add(mapId);
  clearTimeout(timer);
  timer = setTimeout(flush, delay);
}

function flush(keepalive = false) {
  clearTimeout(timer);
  timer = undefined;
  const batch = [...pending].flatMap((id) => {
    const h = useHistory.getState().boards[id];
    return h ? [[id, JSON.stringify(h)] as const] : [];
  });
  pending.clear();
  // Chained so writes reach the server in the same order they happened.
  chain = chain.then(() =>
    Promise.all(
      batch.map(async ([id, body]) => {
        try {
          // keepalive requests are limited to 64 KiB.
          const res = await fetch(url(id), {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body,
            keepalive: keepalive && body.length < 60_000,
          });
          if (!res.ok) throw new Error(`PUT ${url(id)} ${res.status}`);
        } catch (err) {
          console.error(err);
          persist(id, 2000);
        }
      }),
    ),
  );
}

if (typeof window !== "undefined") {
  useMaps.subscribe((state, prev) => {
    if (state.maps === prev.maps) return;
    // A deleted board takes its history with it (the server drops it along with the board).
    for (const id of Object.keys(prev.maps)) {
      if (id in state.maps) continue;
      pending.delete(id);
      loaded.delete(id);
      useHistory.setState((s) => {
        const boards = { ...s.boards };
        delete boards[id];
        return { boards };
      });
    }
    // Ignore the initial load and our own undo/redo writes; new boards start with no history.
    if (applying || prev.status !== "ready") return;
    for (const [id, map] of Object.entries(state.maps)) {
      const old = prev.maps[id];
      if (!old || old === map) continue;
      const entry = diffMaps(old, map);
      if (entry) record(id, entry);
    }
  });
  window.addEventListener("pagehide", () => flush(true));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush(true);
  });
}

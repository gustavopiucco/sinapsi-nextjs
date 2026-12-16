"use client";

import { useEffect } from "react";
import { create } from "zustand";
import type { BoardMeta, DiagramEdge, DiagramShape, HistoryEntry, MapHistory, MindMap, MindNode, Side } from "./types";
import { plainText } from "./richtext";

export { isMindMap } from "./validate";

const uid = () => crypto.randomUUID();

interface MapsState {
  maps: Record<string, MindMap>;
  /** "ready" once the maps were loaded from the local JSON database (see /api/maps). */
  status: "idle" | "loading" | "ready" | "error";
  load: () => Promise<void>;
  /** New mind map board: a single root topic titled `title`, or the given tree (e.g. from a mind map template). */
  createMap: (title: string, tree?: Pick<MindMap, "rootId" | "nodes">) => string;
  deleteMap: (mapId: string) => void;
  renameMap: (mapId: string, title: string) => void;
  /** Replaces a whole board (e.g. with the accepted AI preview). */
  replaceMap: (map: MindMap) => void;
  /** Sets the home list's custom order (ids first to last); not an edit, so updatedAt is kept. */
  reorderMaps: (ids: string[]) => void;
  /**
   * Adds an imported board under a new id. Its edit history, when given, is rewritten to the
   * board's new node ids and returned along with the id (see `importHistory` in history.ts).
   */
  importMap: (map: MindMap, history?: MapHistory) => { id: string; history?: MapHistory };
  createDiagram: (title: string, content?: Pick<MindMap, "shapes" | "edges">) => string;
  /** Adds a new mind map tree to the board, its root centered on `at`. */
  addTree: (mapId: string, text: string, at: { x: number; y: number }) => string | null;

  addChild: (mapId: string, parentId: string, text: string) => string | null;
  addSibling: (mapId: string, nodeId: string, text: string) => string | null;
  updateText: (mapId: string, nodeId: string, text: string) => void;
  deleteNode: (mapId: string, nodeId: string) => void;
  toggleCollapse: (mapId: string, nodeId: string, value?: boolean) => void;
  /**
   * Expands or collapses every branch of the board (or of the subtree under `scopeId`). Collapsing keeps the
   * top (each tree's root, or `scopeId`) open, so its direct children stay visible.
   */
  setCollapsedAll: (mapId: string, collapsed: boolean, scopeId?: string) => void;
  setOffset: (mapId: string, nodeId: string, offset: { x: number; y: number }) => void;
  setColor: (mapId: string, nodeId: string, color: string | undefined) => void;
  setIcon: (mapId: string, nodeId: string, icon: string | undefined) => void;
  resetLayout: (mapId: string) => void;

  // ---- Diagrams ----
  addShape: (mapId: string, shape: Omit<DiagramShape, "id">) => string | null;
  updateShape: (mapId: string, shapeId: string, patch: Partial<Omit<DiagramShape, "id">>) => void;
  moveShapes: (mapId: string, positions: Record<string, { x: number; y: number }>) => void;
  /** Moves shapes and tree roots (by their offset) in one change. */
  moveBoard: (
    mapId: string,
    shapes: Record<string, { x: number; y: number }>,
    rootOffsets: Record<string, { x: number; y: number }>,
  ) => void;
  /**
   * Adds topics (whole trees, already linked by their own ids), shapes and connections in one change, e.g. when
   * pasting or duplicating a selection. Ids must be new; connections to missing ends are dropped.
   */
  addElements: (mapId: string, content: { nodes?: MindNode[]; shapes?: DiagramShape[]; edges?: DiagramEdge[] }) => void;
  /** Removes shapes (with every connection touching them) and connections. */
  deleteElements: (mapId: string, shapeIds: string[], edgeIds?: string[]) => void;
  addEdge: (mapId: string, source: string, target: string, init?: Partial<Omit<DiagramEdge, "id" | "source" | "target">>) => string | null;
  updateEdge: (mapId: string, edgeId: string, patch: Partial<Omit<DiagramEdge, "id">>) => void;
}

/** Applies a mutation to a copy of one map's nodes and bumps updatedAt. */
function mutate(
  state: MapsState,
  mapId: string,
  fn: (nodes: Record<string, MindNode>, map: MindMap) => void,
): Partial<MapsState> {
  const map = state.maps[mapId];
  if (!map) return {};
  const nodes = { ...map.nodes };
  fn(nodes, map);
  return { maps: { ...state.maps, [mapId]: { ...map, nodes, updatedAt: Date.now() } } };
}

/** Like `mutate`, for a diagram's shapes and edges. */
function mutateDiagram(
  state: MapsState,
  mapId: string,
  fn: (shapes: Record<string, DiagramShape>, edges: Record<string, DiagramEdge>) => void,
): Partial<MapsState> {
  const map = state.maps[mapId];
  if (!map) return {};
  const shapes = { ...map.shapes };
  const edges = { ...map.edges };
  fn(shapes, edges);
  return { maps: { ...state.maps, [mapId]: { ...map, shapes, edges, updatedAt: Date.now() } } };
}

/** The topics `setCollapsedAll` would change, for expanding and for collapsing (to enable its buttons). */
export function collapseTargets(map: MindMap | undefined, scopeId?: string): { expand: number; collapse: number } {
  const out = { expand: 0, collapse: 0 };
  if (!map) return out;
  forEachBranch(map.nodes, scopeId, (n, top) => {
    if (n.collapsed) out.expand++;
    if (!top && !n.collapsed) out.collapse++;
  });
  return out;
}

/** Calls `fn` for every topic with children in the scope (each tree, or the subtree under `scopeId`); `top` marks its top. */
function forEachBranch(nodes: Record<string, MindNode>, scopeId: string | undefined, fn: (n: MindNode, top: boolean) => void) {
  const tops = scopeId ? (nodes[scopeId] ? [scopeId] : []) : Object.values(nodes).filter((n) => !n.parentId).map((n) => n.id);
  const stack = tops.map((id) => ({ id, top: true }));
  while (stack.length) {
    const { id, top } = stack.pop()!;
    const n = nodes[id];
    if (!n?.children.length) continue;
    fn(n, top);
    for (const c of n.children) stack.push({ id: c, top: false });
  }
}

function pickRootSide(nodes: Record<string, MindNode>, root: MindNode): Side {
  let left = 0;
  let right = 0;
  for (const c of root.children) {
    if (nodes[c]?.side === "left") left++;
    else right++;
  }
  return right <= left ? "right" : "left";
}

export function getTitle(map: MindMap, fallback: string) {
  return map.title || plainText(map.nodes[map.rootId]?.text ?? "") || fallback;
}

export const useMaps = create<MapsState>()(
  (set, get) => ({
    maps: {},
    status: "idle",

    load: async () => {
      if (get().status === "loading" || get().status === "ready") return;
      set({ status: "loading" });
      try {
        const res = await fetch("/api/maps", { cache: "no-store" });
        if (!res.ok) throw new Error(`GET /api/maps ${res.status}`);
        const list = (await res.json()) as MindMap[];
        set({ maps: Object.fromEntries(list.map((m) => [m.id, m])), status: "ready" });
      } catch (err) {
        console.error(err);
        set({ status: "error" });
      }
    },

    createMap: (title, tree) => {
      const id = uid();
      const rootId = tree?.rootId ?? uid();
      const now = Date.now();
      const map: MindMap = {
        id,
        rootId,
        nodes: tree?.nodes ?? { [rootId]: { id: rootId, text: title, parentId: null, children: [] } },
        createdAt: now,
        updatedAt: now,
      };
      set((s) => ({ maps: { ...s.maps, [id]: map } }));
      return id;
    },

    deleteMap: (mapId) =>
      set((s) => {
        const maps = { ...s.maps };
        delete maps[mapId];
        return { maps };
      }),

    renameMap: (mapId, title) =>
      set((s) => {
        const map = s.maps[mapId];
        return map ? { maps: { ...s.maps, [mapId]: { ...map, title, updatedAt: Date.now() } } } : {};
      }),

    replaceMap: (map) =>
      set((s) => (s.maps[map.id] ? { maps: { ...s.maps, [map.id]: { ...map, updatedAt: Date.now() } } } : {})),

    reorderMaps: (ids) =>
      set((s) => {
        const maps = { ...s.maps };
        ids.forEach((id, position) => {
          if (maps[id] && maps[id].position !== position) maps[id] = { ...maps[id], position };
        });
        return { maps };
      }),

    importMap: (incoming, history) => {
      const id = uid();
      const now = Date.now();
      // Fresh node ids: the database keeps every node in one table, so ids must be unique across maps.
      // Topics that exist only in the history (deleted ones an undo would bring back) get fresh ids too.
      const ids = new Map(Object.keys(incoming.nodes).map((k) => [k, uid()]));
      for (const e of [...(history?.past ?? []), ...(history?.future ?? [])]) {
        for (const k of Object.keys(e.nodes ?? {})) if (!ids.has(k)) ids.set(k, uid());
      }
      const re = (k: string) => ids.get(k) ?? k;
      const node = (n: MindNode, keep: (c: string) => boolean = () => true): MindNode => ({
        ...n,
        id: re(n.id),
        parentId: n.parentId && re(n.parentId),
        children: (n.children ?? []).filter(keep).map(re),
      });
      const nodes: Record<string, MindNode> = {};
      for (const n of Object.values(incoming.nodes)) {
        const copy = node(n, (c) => c in incoming.nodes);
        nodes[copy.id] = copy;
      }
      // Connections may point at tree nodes, whose ids just changed.
      const edge = (e: DiagramEdge): DiagramEdge => ({ ...e, source: re(e.source), target: re(e.target) });
      const edges = Object.fromEntries(Object.entries(incoming.edges ?? {}).map(([k, e]) => [k, edge(e)]));
      // An exported file may carry its history next to the board: it is not part of the board.
      const board: MindMap & { history?: unknown } = { ...incoming };
      delete board.history;
      // A copy or import starts at the top of the custom order, not next to the original.
      delete board.position;
      const map: MindMap = { ...board, id, rootId: re(incoming.rootId), nodes, edges, createdAt: now, updatedAt: now };
      set((s) => ({ maps: { ...s.maps, [id]: map } }));
      if (!history) return { id };

      const changes = <T,>(r: Record<string, { before: T | null; after: T | null }> | undefined, key: (k: string) => string, value: (v: T) => T) =>
        r &&
        Object.fromEntries(
          Object.entries(r).map(([k, c]) => [key(k), { before: c.before && value(c.before), after: c.after && value(c.after) }]),
        );
      const entry = (e: HistoryEntry): HistoryEntry => {
        const out: HistoryEntry = { at: e.at };
        if (e.nodes) out.nodes = changes(e.nodes, re, (n) => node(n));
        if (e.shapes) out.shapes = e.shapes;
        if (e.edges) out.edges = changes(e.edges, (k) => k, edge);
        if (e.meta) {
          const meta = (m: BoardMeta | null) => m && { ...m, rootId: re(m.rootId) };
          out.meta = { before: meta(e.meta.before), after: meta(e.meta.after) };
        }
        return out;
      };
      return { id, history: { past: history.past.map(entry), future: history.future.map(entry) } };
    },

    createDiagram: (title, content) => {
      const id = uid();
      const now = Date.now();
      const map: MindMap = {
        id,
        kind: "diagram",
        title,
        rootId: "",
        nodes: {},
        shapes: content?.shapes ?? {},
        edges: content?.edges ?? {},
        createdAt: now,
        updatedAt: now,
      };
      set((s) => ({ maps: { ...s.maps, [id]: map } }));
      return id;
    },

    addTree: (mapId, text, at) => {
      const map = get().maps[mapId];
      if (!map) return null;
      const id = uid();
      set((s) => {
        const m = s.maps[mapId];
        const nodes = { ...m.nodes, [id]: { id, text, parentId: null, children: [], offset: { x: at.x, y: at.y } } };
        return { maps: { ...s.maps, [mapId]: { ...m, nodes, rootId: m.nodes[m.rootId] ? m.rootId : id, updatedAt: Date.now() } } };
      });
      return id;
    },

    addChild: (mapId, parentId, text) => {
      const map = get().maps[mapId];
      const parent = map?.nodes[parentId];
      if (!map || !parent) return null;
      const id = uid();
      set((s) =>
        mutate(s, mapId, (nodes) => {
          nodes[id] = {
            id,
            text,
            parentId,
            children: [],
            side: !parent.parentId ? pickRootSide(nodes, parent) : undefined,
          };
          nodes[parentId] = { ...parent, collapsed: false, children: [...parent.children, id] };
        }),
      );
      return id;
    },

    addSibling: (mapId, nodeId, text) => {
      const map = get().maps[mapId];
      const node = map?.nodes[nodeId];
      if (!map || !node) return null;
      if (!node.parentId) return get().addChild(mapId, nodeId, text);
      const parent = map.nodes[node.parentId];
      const id = uid();
      set((s) =>
        mutate(s, mapId, (nodes) => {
          nodes[id] = { id, text, parentId: parent.id, children: [], side: node.side };
          const children = [...parent.children];
          children.splice(children.indexOf(nodeId) + 1, 0, id);
          nodes[parent.id] = { ...parent, children };
        }),
      );
      return id;
    },

    updateText: (mapId, nodeId, text) =>
      set((s) =>
        mutate(s, mapId, (nodes) => {
          if (nodes[nodeId]) nodes[nodeId] = { ...nodes[nodeId], text };
        }),
      ),

    deleteNode: (mapId, nodeId) =>
      set((s) => {
        const map = s.maps[mapId];
        const node = map?.nodes[nodeId];
        if (!map || !node) return {};
        const nodes = { ...map.nodes };
        const gone = new Set<string>();
        const stack = [nodeId];
        while (stack.length) {
          const cur = stack.pop()!;
          stack.push(...(nodes[cur]?.children ?? []));
          gone.add(cur);
          delete nodes[cur];
        }
        if (node.parentId && nodes[node.parentId]) {
          const parent = nodes[node.parentId];
          nodes[parent.id] = { ...parent, children: parent.children.filter((c) => c !== nodeId) };
        }
        const edges = Object.fromEntries(Object.entries(map.edges ?? {}).filter(([, e]) => !gone.has(e.source) && !gone.has(e.target)));
        // Deleting a whole tree: another tree (if any) becomes the primary one.
        const rootId = gone.has(map.rootId) ? (Object.values(nodes).find((n) => !n.parentId)?.id ?? "") : map.rootId;
        return { maps: { ...s.maps, [mapId]: { ...map, nodes, edges, rootId, updatedAt: Date.now() } } };
      }),

    toggleCollapse: (mapId, nodeId, value) =>
      set((s) =>
        mutate(s, mapId, (nodes) => {
          const n = nodes[nodeId];
          if (n && n.children.length) nodes[nodeId] = { ...n, collapsed: value ?? !n.collapsed };
        }),
      ),

    setCollapsedAll: (mapId, collapsed, scopeId) =>
      set((s) => {
        const map = s.maps[mapId];
        if (!map) return {};
        const changes: Record<string, boolean> = {};
        forEachBranch(map.nodes, scopeId, (n, top) => {
          const value = collapsed && !top;
          if (!!n.collapsed !== value) changes[n.id] = value;
        });
        if (!Object.keys(changes).length) return {};
        return mutate(s, mapId, (nodes) => {
          for (const [id, value] of Object.entries(changes)) {
            // Expanded is the default: drop the flag rather than store `false`.
            const next = { ...nodes[id], collapsed: true };
            if (!value) delete (next as Partial<MindNode>).collapsed;
            nodes[id] = next;
          }
        });
      }),

    setOffset: (mapId, nodeId, offset) =>
      set((s) =>
        mutate(s, mapId, (nodes) => {
          if (nodes[nodeId]) nodes[nodeId] = { ...nodes[nodeId], offset };
        }),
      ),

    setColor: (mapId, nodeId, color) =>
      set((s) =>
        mutate(s, mapId, (nodes) => {
          if (nodes[nodeId]) nodes[nodeId] = { ...nodes[nodeId], color };
        }),
      ),

    setIcon: (mapId, nodeId, icon) =>
      set((s) =>
        mutate(s, mapId, (nodes) => {
          if (nodes[nodeId]) nodes[nodeId] = { ...nodes[nodeId], icon };
        }),
      ),

    addShape: (mapId, shape) => {
      if (!get().maps[mapId]) return null;
      const id = uid();
      set((s) =>
        mutateDiagram(s, mapId, (shapes) => {
          shapes[id] = { ...shape, id };
        }),
      );
      return id;
    },

    updateShape: (mapId, shapeId, patch) =>
      set((s) =>
        mutateDiagram(s, mapId, (shapes) => {
          if (shapes[shapeId]) shapes[shapeId] = { ...shapes[shapeId], ...patch };
        }),
      ),

    moveShapes: (mapId, positions) =>
      set((s) =>
        mutateDiagram(s, mapId, (shapes) => {
          for (const [id, p] of Object.entries(positions)) {
            if (shapes[id]) shapes[id] = { ...shapes[id], x: p.x, y: p.y };
          }
        }),
      ),

    moveBoard: (mapId, shapePositions, rootOffsets) =>
      set((s) => {
        const map = s.maps[mapId];
        if (!map) return {};
        const shapes = { ...map.shapes };
        for (const [id, p] of Object.entries(shapePositions)) {
          if (shapes[id]) shapes[id] = { ...shapes[id], x: p.x, y: p.y };
        }
        const nodes = { ...map.nodes };
        for (const [id, p] of Object.entries(rootOffsets)) {
          if (nodes[id]) nodes[id] = { ...nodes[id], offset: p };
        }
        return { maps: { ...s.maps, [mapId]: { ...map, shapes, nodes, updatedAt: Date.now() } } };
      }),

    addElements: (mapId, content) =>
      set((s) => {
        const map = s.maps[mapId];
        if (!map) return {};
        const nodes = { ...map.nodes };
        const shapes = { ...map.shapes };
        const edges = { ...map.edges };
        for (const n of content.nodes ?? []) nodes[n.id] = n;
        for (const sh of content.shapes ?? []) shapes[sh.id] = sh;
        for (const e of content.edges ?? []) {
          if ((nodes[e.source] || shapes[e.source]) && (nodes[e.target] || shapes[e.target])) edges[e.id] = e;
        }
        const rootId = nodes[map.rootId] ? map.rootId : (Object.values(nodes).find((n) => !n.parentId)?.id ?? "");
        return { maps: { ...s.maps, [mapId]: { ...map, nodes, shapes, edges, rootId, updatedAt: Date.now() } } };
      }),

    deleteElements: (mapId, shapeIds, edgeIds = []) =>
      set((s) =>
        mutateDiagram(s, mapId, (shapes, edges) => {
          const gone = new Set(shapeIds);
          for (const id of shapeIds) delete shapes[id];
          for (const id of edgeIds) delete edges[id];
          for (const [id, e] of Object.entries(edges)) {
            if (gone.has(e.source) || gone.has(e.target)) delete edges[id];
          }
        }),
      ),

    addEdge: (mapId, source, target, init) => {
      const map = get().maps[mapId];
      const exists = (id: string) => !!map?.shapes?.[id] || !!map?.nodes[id];
      if (!map || source === target || !exists(source) || !exists(target)) return null;
      const existing = Object.values(map.edges ?? {}).find((e) => e.source === source && e.target === target);
      if (existing) return existing.id;
      const id = uid();
      set((s) =>
        mutateDiagram(s, mapId, (_shapes, edges) => {
          edges[id] = { ...init, id, source, target };
        }),
      );
      return id;
    },

    updateEdge: (mapId, edgeId, patch) =>
      set((s) =>
        mutateDiagram(s, mapId, (_shapes, edges) => {
          if (edges[edgeId]) edges[edgeId] = { ...edges[edgeId], ...patch };
        }),
      ),

    resetLayout: (mapId) =>
      set((s) =>
        mutate(s, mapId, (nodes) => {
          // Roots keep their offset: it is their position on the board.
          for (const id of Object.keys(nodes)) {
            if (nodes[id].offset && nodes[id].parentId) nodes[id] = { ...nodes[id], offset: undefined };
          }
        }),
      ),
  }),
);

// ---- Sync with the local JSON database ----
// Every change to `maps` is diffed per map and written (debounced) to the API:
// PUT /api/maps/:id for created/changed maps, DELETE /api/maps/:id for removed ones.

const SAVE_DELAY = 400;
const pending = new Map<string, MindMap | null>(); // null = delete
let timer: ReturnType<typeof setTimeout> | undefined;
let chain: Promise<unknown> = Promise.resolve();

function send(id: string, map: MindMap | null, keepalive = false) {
  const url = `/api/maps/${encodeURIComponent(id)}`;
  return map
    ? fetch(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(map),
        keepalive,
      })
    : fetch(url, { method: "DELETE", keepalive });
}

function flush(keepalive = false) {
  clearTimeout(timer);
  timer = undefined;
  if (!pending.size) return;
  const batch = [...pending];
  pending.clear();
  // Chained so writes reach the server in the same order they happened.
  chain = chain.then(() =>
    Promise.all(
      batch.map(async ([id, map]) => {
        try {
          const res = await send(id, map, keepalive);
          if (!res.ok) throw new Error(`${map ? "PUT" : "DELETE"} /api/maps/${id} ${res.status}`);
        } catch (err) {
          console.error(err);
          // Retry later unless a newer change for this map is already queued.
          if (!pending.has(id)) pending.set(id, map);
          schedule(2000);
        }
      }),
    ),
  );
}

/** Sends the pending board changes now; resolves once the server has them. */
export function saveNow(): Promise<unknown> {
  flush();
  return chain;
}

function schedule(delay = SAVE_DELAY) {
  clearTimeout(timer);
  timer = setTimeout(flush, delay);
}

if (typeof window !== "undefined") {
  useMaps.subscribe((state, prev) => {
    // Ignore the initial load from the database and anything before it.
    if (prev.status !== "ready" || state.maps === prev.maps) return;
    for (const [id, map] of Object.entries(state.maps)) {
      if (map !== prev.maps[id]) pending.set(id, map);
    }
    for (const id of Object.keys(prev.maps)) {
      if (!(id in state.maps)) pending.set(id, null);
    }
    if (pending.size) schedule();
  });
  // Don't lose the last edits when the tab is closed or hidden.
  window.addEventListener("pagehide", () => flush(true));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush(true);
  });
}

/** Loads the maps from the database on first use; returns the load status. */
export function useMapsStatus() {
  const status = useMaps((s) => s.status);
  useEffect(() => {
    useMaps.getState().load();
  }, []);
  return status;
}

/** Ephemeral editor UI state (not persisted). */
interface EditorState {
  selectedId: string | null;
  editing: { id: string; seed?: string } | null;
  select: (id: string | null) => void;
  startEdit: (id: string, seed?: string) => void;
  stopEdit: () => void;
  reset: () => void;
}

export const useEditor = create<EditorState>()((set) => ({
  selectedId: null,
  editing: null,
  select: (id) => set({ selectedId: id }),
  startEdit: (id, seed) => set({ selectedId: id, editing: { id, seed } }),
  stopEdit: () => set({ editing: null }),
  reset: () => set({ selectedId: null, editing: null }),
}));

"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { addNodeIn, attachError, moveNodeIn, primaryRoot, removeIn } from "./nodes";
import { TOPIC, type BoardMeta, type BoardNode, type DiagramEdge, type HistoryEntry, type MapHistory, type MindMap } from "./types";
import { plainText } from "./richtext";

const uid = () => crypto.randomUUID();

type Pt = { x: number; y: number };
/** What a new node is made of (its tree fields are filled in by the store). */
export type NodeInit = Omit<BoardNode, "id" | "parentId" | "children">;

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
  /** New board with the given nodes and connections (e.g. from a diagram template). */
  createDiagram: (title: string, content?: Pick<MindMap, "nodes" | "edges">) => string;

  /** Adds a node: a root when `parentId` is null (placed by its x/y), or the last child of `parentId`. */
  addNode: (mapId: string, init: NodeInit, parentId?: string | null) => string | null;
  /** Adds a new mind map tree to the board, its root topic centered on `at`. */
  addTree: (mapId: string, text: string, at: Pt) => string | null;
  /** Adds a topic as the last child of any node. */
  addChild: (mapId: string, parentId: string, text: string) => string | null;
  /** Adds a topic right after `nodeId` among its siblings (a root gets a child instead). */
  addSibling: (mapId: string, nodeId: string, text: string) => string | null;
  updateNode: (mapId: string, nodeId: string, patch: Partial<Omit<BoardNode, "id" | "parentId" | "children">>) => void;
  updateText: (mapId: string, nodeId: string, text: string) => void;
  /**
   * Moves a node (with its subtree) under another node, or makes it a root at `at` (its x/y) when
   * `parentId` is null. Returns false when it can't go there (see `attachError`).
   */
  setParent: (mapId: string, nodeId: string, parentId: string | null, at?: Pt) => boolean;
  /** Deletes a node with its subtree. */
  deleteNode: (mapId: string, nodeId: string) => void;
  toggleCollapse: (mapId: string, nodeId: string, value?: boolean) => void;
  /**
   * Expands or collapses every branch of the board (or of the subtree under `scopeId`). Collapsing keeps the
   * top (each tree's root, or `scopeId`) open, so its direct children stay visible.
   */
  setCollapsedAll: (mapId: string, collapsed: boolean, scopeId?: string) => void;
  setOffset: (mapId: string, nodeId: string, offset: Pt) => void;
  setColor: (mapId: string, nodeId: string, color: string | undefined) => void;
  setIcon: (mapId: string, nodeId: string, icon: string | undefined) => void;
  resetLayout: (mapId: string) => void;
  /** Moves roots (to new x/y) and children (to new offsets) in one change. */
  moveBoard: (mapId: string, positions: Record<string, Pt>, offsets: Record<string, Pt>) => void;
  /**
   * Adds nodes (whole subtrees, already linked by their own ids) and connections in one change, e.g. when
   * pasting or duplicating a selection. Ids must be new; connections to missing ends are dropped.
   */
  addElements: (mapId: string, content: { nodes?: BoardNode[]; edges?: DiagramEdge[] }) => void;
  /** Removes nodes (each with its subtree, and every connection touching them) and connections. */
  deleteElements: (mapId: string, nodeIds: string[], edgeIds?: string[]) => void;
  addEdge: (mapId: string, source: string, target: string, init?: Partial<Omit<DiagramEdge, "id" | "source" | "target">>) => string | null;
  updateEdge: (mapId: string, edgeId: string, patch: Partial<Omit<DiagramEdge, "id">>) => void;
}

/** Applies a mutation to copies of one map's nodes and connections, and bumps updatedAt. */
function mutate(
  state: MapsState,
  mapId: string,
  fn: (nodes: Record<string, BoardNode>, edges: Record<string, DiagramEdge>, map: MindMap) => void,
): Partial<MapsState> {
  const map = state.maps[mapId];
  if (!map) return {};
  const nodes = { ...map.nodes };
  const edges = { ...map.edges };
  fn(nodes, edges, map);
  const rootId = primaryRoot(nodes, map.rootId);
  return { maps: { ...state.maps, [mapId]: { ...map, nodes, edges, rootId, updatedAt: Date.now() } } };
}

/** The nodes `setCollapsedAll` would change, for expanding and for collapsing (to enable its buttons). */
export function collapseTargets(map: MindMap | undefined, scopeId?: string): { expand: number; collapse: number } {
  const out = { expand: 0, collapse: 0 };
  if (!map) return out;
  forEachBranch(map.nodes, scopeId, (n, top) => {
    if (n.collapsed) out.expand++;
    if (!top && !n.collapsed) out.collapse++;
  });
  return out;
}

/** Calls `fn` for every node with children in the scope (each tree, or the subtree under `scopeId`); `top` marks its top. */
function forEachBranch(nodes: Record<string, BoardNode>, scopeId: string | undefined, fn: (n: BoardNode, top: boolean) => void) {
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
        nodes: tree?.nodes ?? { [rootId]: { id: rootId, type: TOPIC, text: title, parentId: null, children: [], x: 0, y: 0 } },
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
      // Nodes that exist only in the history (deleted ones an undo would bring back) get fresh ids too.
      const ids = new Map(Object.keys(incoming.nodes).map((k) => [k, uid()]));
      for (const e of [...(history?.past ?? []), ...(history?.future ?? [])]) {
        for (const k of Object.keys(e.nodes ?? {})) if (!ids.has(k)) ids.set(k, uid());
      }
      const re = (k: string) => ids.get(k) ?? k;
      const node = (n: BoardNode, keep: (c: string) => boolean = () => true): BoardNode => ({
        ...n,
        id: re(n.id),
        parentId: n.parentId && re(n.parentId),
        children: (n.children ?? []).filter(keep).map(re),
      });
      const nodes: Record<string, BoardNode> = {};
      for (const n of Object.values(incoming.nodes)) {
        const copy = node(n, (c) => c in incoming.nodes);
        nodes[copy.id] = copy;
      }
      // Connections point at nodes, whose ids just changed.
      const edge = (e: DiagramEdge): DiagramEdge => ({ ...e, source: re(e.source), target: re(e.target) });
      const edges = Object.fromEntries(Object.entries(incoming.edges ?? {}).map(([k, e]) => [k, edge(e)]));
      // An exported file may carry its history next to the board: it is not part of the board.
      const board: MindMap & { history?: unknown } = { ...incoming };
      delete board.history;
      // A copy or import starts at the top of the custom order, not next to the original.
      delete board.position;
      const map: MindMap = { ...board, id, rootId: incoming.rootId ? re(incoming.rootId) : "", nodes, edges, createdAt: now, updatedAt: now };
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
        if (e.edges) out.edges = changes(e.edges, (k) => k, edge);
        if (e.meta) {
          const meta = (m: BoardMeta | null) => m && { ...m, rootId: m.rootId ? re(m.rootId) : "" };
          out.meta = { before: meta(e.meta.before), after: meta(e.meta.after) };
        }
        return out;
      };
      return { id, history: { past: history.past.map(entry), future: history.future.map(entry) } };
    },

    createDiagram: (title, content) => {
      const id = uid();
      const now = Date.now();
      const map: MindMap = { id, title, rootId: "", nodes: content?.nodes ?? {}, edges: content?.edges ?? {}, createdAt: now, updatedAt: now };
      set((s) => ({ maps: { ...s.maps, [id]: map } }));
      return id;
    },

    addNode: (mapId, init, parentId = null) => {
      const map = get().maps[mapId];
      if (!map || (parentId && !map.nodes[parentId])) return null;
      const id = uid();
      const node: BoardNode = { ...init, id, parentId, children: [] };
      if (parentId) {
        delete node.x;
        delete node.y;
      }
      // A zone is never a child: it is placed freely instead.
      if (parentId && attachError({ ...map.nodes, [id]: node }, id, parentId)) return null;
      set((s) => mutate(s, mapId, (nodes) => addNodeIn(nodes, node)));
      return id;
    },

    // A root topic's x/y is its center.
    addTree: (mapId, text, at) => get().addNode(mapId, { type: TOPIC, text, x: at.x, y: at.y }),

    addChild: (mapId, parentId, text) => get().addNode(mapId, { type: TOPIC, text }, parentId),

    addSibling: (mapId, nodeId, text) => {
      const map = get().maps[mapId];
      const node = map?.nodes[nodeId];
      if (!map || !node) return null;
      if (!node.parentId || !map.nodes[node.parentId]) return get().addChild(mapId, nodeId, text);
      const parent = map.nodes[node.parentId];
      const id = uid();
      set((s) =>
        mutate(s, mapId, (nodes) => {
          nodes[id] = { id, type: TOPIC, text, parentId: parent.id, children: [], side: node.side };
          const children = [...parent.children];
          children.splice(children.indexOf(nodeId) + 1, 0, id);
          nodes[parent.id] = { ...parent, children };
        }),
      );
      return id;
    },

    updateNode: (mapId, nodeId, patch) =>
      set((s) =>
        mutate(s, mapId, (nodes) => {
          if (!nodes[nodeId]) return;
          const next = { ...nodes[nodeId], ...patch };
          // Undefined means "remove": the history compares nodes as saved JSON, without such keys.
          for (const k of Object.keys(patch) as (keyof typeof patch)[]) if (patch[k] === undefined) delete next[k];
          nodes[nodeId] = next;
        }),
      ),

    updateText: (mapId, nodeId, text) => get().updateNode(mapId, nodeId, { text }),

    setParent: (mapId, nodeId, parentId, at) => {
      const map = get().maps[mapId];
      if (!map?.nodes[nodeId]) return false;
      if (parentId && attachError(map.nodes, nodeId, parentId)) return false;
      if ((map.nodes[nodeId].parentId ?? null) === parentId && parentId) return false;
      set((s) => mutate(s, mapId, (nodes) => moveNodeIn(nodes, nodeId, parentId, at)));
      return true;
    },

    deleteNode: (mapId, nodeId) => get().deleteElements(mapId, [nodeId]),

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
            if (!value) delete (next as Partial<BoardNode>).collapsed;
            nodes[id] = next;
          }
        });
      }),

    setOffset: (mapId, nodeId, offset) => get().updateNode(mapId, nodeId, { offset }),
    setColor: (mapId, nodeId, color) => get().updateNode(mapId, nodeId, { color }),
    setIcon: (mapId, nodeId, icon) => get().updateNode(mapId, nodeId, { icon }),

    moveBoard: (mapId, positions, offsets) =>
      set((s) =>
        mutate(s, mapId, (nodes) => {
          for (const [id, p] of Object.entries(positions)) if (nodes[id]) nodes[id] = { ...nodes[id], x: p.x, y: p.y };
          for (const [id, p] of Object.entries(offsets)) if (nodes[id]) nodes[id] = { ...nodes[id], offset: p };
        }),
      ),

    addElements: (mapId, content) =>
      set((s) =>
        mutate(s, mapId, (nodes, edges) => {
          for (const n of content.nodes ?? []) nodes[n.id] = n;
          for (const e of content.edges ?? []) if (nodes[e.source] && nodes[e.target]) edges[e.id] = e;
        }),
      ),

    deleteElements: (mapId, nodeIds, edgeIds = []) =>
      set((s) =>
        mutate(s, mapId, (nodes, edges) => {
          removeIn(nodes, edges, nodeIds, edgeIds);
        }),
      ),

    addEdge: (mapId, source, target, init) => {
      const map = get().maps[mapId];
      if (!map || source === target || !map.nodes[source] || !map.nodes[target]) return null;
      const existing = Object.values(map.edges ?? {}).find((e) => e.source === source && e.target === target);
      if (existing) return existing.id;
      const id = uid();
      set((s) =>
        mutate(s, mapId, (_nodes, edges) => {
          edges[id] = { ...init, id, source, target };
        }),
      );
      return id;
    },

    updateEdge: (mapId, edgeId, patch) =>
      set((s) =>
        mutate(s, mapId, (_nodes, edges) => {
          if (edges[edgeId]) edges[edgeId] = { ...edges[edgeId], ...patch };
        }),
      ),

    resetLayout: (mapId) =>
      set((s) =>
        mutate(s, mapId, (nodes) => {
          // Roots keep their position; children lose their manual offsets.
          for (const id of Object.keys(nodes)) {
            if (nodes[id].offset && nodes[id].parentId) {
              const next = { ...nodes[id] };
              delete next.offset;
              nodes[id] = next;
            }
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

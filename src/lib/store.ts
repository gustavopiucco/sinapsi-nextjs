"use client";

import { useEffect } from "react";
import { create } from "zustand";
import type { MindMap, MindNode, Side } from "./types";

export { isMindMap } from "./validate";

const uid = () => crypto.randomUUID();

interface MapsState {
  maps: Record<string, MindMap>;
  /** "ready" once the maps were loaded from the local JSON database (see /api/maps). */
  status: "idle" | "loading" | "ready" | "error";
  load: () => Promise<void>;
  createMap: (title: string) => string;
  deleteMap: (mapId: string) => void;
  renameMap: (mapId: string, title: string) => void;
  importMap: (map: MindMap) => string;

  addChild: (mapId: string, parentId: string, text: string) => string | null;
  addSibling: (mapId: string, nodeId: string, text: string) => string | null;
  updateText: (mapId: string, nodeId: string, text: string) => void;
  deleteNode: (mapId: string, nodeId: string) => void;
  toggleCollapse: (mapId: string, nodeId: string, value?: boolean) => void;
  setOffset: (mapId: string, nodeId: string, offset: { x: number; y: number }) => void;
  setColor: (mapId: string, nodeId: string, color: string | undefined) => void;
  resetLayout: (mapId: string) => void;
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
  return map.nodes[map.rootId]?.text || fallback;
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

    createMap: (title) => {
      const id = uid();
      const rootId = uid();
      const now = Date.now();
      const map: MindMap = {
        id,
        rootId,
        nodes: { [rootId]: { id: rootId, text: title, parentId: null, children: [] } },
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
      set((s) =>
        mutate(s, mapId, (nodes, map) => {
          nodes[map.rootId] = { ...nodes[map.rootId], text: title };
        }),
      ),

    importMap: (incoming) => {
      const id = uid();
      const now = Date.now();
      // Fresh node ids: the database keeps every node in one table, so ids must be unique across maps.
      const ids = new Map(Object.keys(incoming.nodes).map((k) => [k, uid()]));
      const re = (k: string) => ids.get(k) ?? k;
      const nodes: Record<string, MindNode> = {};
      for (const n of Object.values(incoming.nodes)) {
        const nid = re(n.id);
        nodes[nid] = {
          ...n,
          id: nid,
          parentId: n.parentId && re(n.parentId),
          children: (n.children ?? []).filter((c) => ids.has(c)).map(re),
        };
      }
      const map: MindMap = { ...incoming, id, rootId: re(incoming.rootId), nodes, createdAt: now, updatedAt: now };
      set((s) => ({ maps: { ...s.maps, [id]: map } }));
      return id;
    },

    addChild: (mapId, parentId, text) => {
      const map = get().maps[mapId];
      const parent = map?.nodes[parentId];
      if (!map || !parent) return null;
      const id = uid();
      set((s) =>
        mutate(s, mapId, (nodes) => {
          const isRoot = parentId === map.rootId;
          nodes[id] = {
            id,
            text,
            parentId,
            children: [],
            side: isRoot ? pickRootSide(nodes, parent) : undefined,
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
      set((s) =>
        mutate(s, mapId, (nodes, map) => {
          const node = nodes[nodeId];
          if (!node || nodeId === map.rootId || !node.parentId) return;
          const stack = [nodeId];
          while (stack.length) {
            const cur = stack.pop()!;
            stack.push(...(nodes[cur]?.children ?? []));
            delete nodes[cur];
          }
          const parent = nodes[node.parentId];
          nodes[parent.id] = { ...parent, children: parent.children.filter((c) => c !== nodeId) };
        }),
      ),

    toggleCollapse: (mapId, nodeId, value) =>
      set((s) =>
        mutate(s, mapId, (nodes) => {
          const n = nodes[nodeId];
          if (n && n.children.length) nodes[nodeId] = { ...n, collapsed: value ?? !n.collapsed };
        }),
      ),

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

    resetLayout: (mapId) =>
      set((s) =>
        mutate(s, mapId, (nodes) => {
          for (const id of Object.keys(nodes)) {
            if (nodes[id].offset) nodes[id] = { ...nodes[id], offset: undefined };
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

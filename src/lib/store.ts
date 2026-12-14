"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { MindMap, MindNode, Side } from "./types";

const uid = () => crypto.randomUUID();

export const DEFAULT_TOPIC = "Novo tópico";

interface MapsState {
  maps: Record<string, MindMap>;
  createMap: (title?: string) => string;
  deleteMap: (mapId: string) => void;
  renameMap: (mapId: string, title: string) => void;
  importMap: (map: MindMap) => string;

  addChild: (mapId: string, parentId: string) => string | null;
  addSibling: (mapId: string, nodeId: string) => string | null;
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

export function getTitle(map: MindMap) {
  return map.nodes[map.rootId]?.text || "Sem título";
}

export const useMaps = create<MapsState>()(
  persist(
    (set, get) => ({
      maps: {},

      createMap: (title = "Ideia central") => {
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
        set((s) => ({
          maps: { ...s.maps, [id]: { ...incoming, id, createdAt: now, updatedAt: now } },
        }));
        return id;
      },

      addChild: (mapId, parentId) => {
        const map = get().maps[mapId];
        const parent = map?.nodes[parentId];
        if (!map || !parent) return null;
        const id = uid();
        set((s) =>
          mutate(s, mapId, (nodes) => {
            const isRoot = parentId === map.rootId;
            nodes[id] = {
              id,
              text: DEFAULT_TOPIC,
              parentId,
              children: [],
              side: isRoot ? pickRootSide(nodes, parent) : undefined,
            };
            nodes[parentId] = { ...parent, collapsed: false, children: [...parent.children, id] };
          }),
        );
        return id;
      },

      addSibling: (mapId, nodeId) => {
        const map = get().maps[mapId];
        const node = map?.nodes[nodeId];
        if (!map || !node) return null;
        if (!node.parentId) return get().addChild(mapId, nodeId);
        const parent = map.nodes[node.parentId];
        const id = uid();
        set((s) =>
          mutate(s, mapId, (nodes) => {
            nodes[id] = { id, text: DEFAULT_TOPIC, parentId: parent.id, children: [], side: node.side };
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
    { name: "sinapsi-maps", version: 1, partialize: (s) => ({ maps: s.maps }) },
  ),
);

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

/** Minimal validation for imported JSON. */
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

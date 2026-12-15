"use client";

import { create } from "zustand";
import { useMaps } from "../store";
import type { MindMap } from "../types";
import { applyOp, OpError } from "./ops";
import type { AIEvent, AIRequest } from "./protocol";

export interface AIDiff {
  added: Set<string>;
  changed: Set<string>;
  removed: Set<string>;
}

const EMPTY: AIDiff = { added: new Set(), changed: new Set(), removed: new Set() };

/** Elements added, changed and removed between two versions of a board. */
function diff(base: MindMap, next: MindMap): AIDiff {
  const out: AIDiff = { added: new Set(), changed: new Set(), removed: new Set() };
  const tables = [
    [base.nodes, next.nodes],
    [base.shapes ?? {}, next.shapes ?? {}],
    [base.edges ?? {}, next.edges ?? {}],
  ] as [Record<string, unknown>, Record<string, unknown>][];
  for (const [a, b] of tables) {
    for (const id of Object.keys(b)) {
      if (!(id in a)) out.added.add(id);
      else if (a[id] !== b[id] && !sameTopic(a[id], b[id])) out.changed.add(id);
    }
    for (const id of Object.keys(a)) if (!(id in b)) out.removed.add(id);
  }
  return out;
}

/** A parent topic only gaining or losing children isn't shown as changed. */
function sameTopic(a: unknown, b: unknown) {
  const x = { ...(a as Record<string, unknown>), children: undefined, collapsed: undefined };
  const y = { ...(b as Record<string, unknown>), children: undefined, collapsed: undefined };
  return JSON.stringify(x) === JSON.stringify(y);
}

export type AIStatus = "idle" | "running" | "review";

interface AIState {
  /** The command bar is open. */
  open: boolean;
  status: AIStatus;
  mapId: string | null;
  /** The board when the request started, and with the AI's changes applied. */
  base: MindMap | null;
  preview: MindMap | null;
  diff: AIDiff;
  /** Claude's closing message. */
  message: string;
  /** Error code (see the ai.errors translations). */
  error: string | null;
  controller: AbortController | null;
  openBar: () => void;
  closeBar: () => void;
  run: (mapId: string, input: Omit<AIRequest, "map">) => Promise<void>;
  stop: () => void;
  accept: () => void;
  discard: () => void;
}

export const useAI = create<AIState>()((set, get) => ({
  open: false,
  status: "idle",
  mapId: null,
  base: null,
  preview: null,
  diff: EMPTY,
  message: "",
  error: null,
  controller: null,

  openBar: () => {
    if (get().status === "idle") set({ open: true });
  },
  closeBar: () => set({ open: false }),

  run: async (mapId, input) => {
    const base = useMaps.getState().maps[mapId];
    if (!base || get().status !== "idle") return;
    const controller = new AbortController();
    set({ open: false, status: "running", mapId, base, preview: base, diff: EMPTY, message: "", error: null, controller });

    const onEvent = (e: AIEvent) => {
      if (e.type === "op") {
        const current = get().preview;
        if (!current) return;
        try {
          const next = applyOp(current, e.op).map;
          set({ preview: next, diff: diff(base, next) });
        } catch (err) {
          if (!(err instanceof OpError)) throw err;
          console.warn("AI change skipped:", err.message);
        }
      } else if (e.type === "message") {
        set({ message: e.text });
      } else if (e.type === "error") {
        set({ error: e.message });
      }
    };

    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...input, map: base } satisfies AIRequest),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) throw new Error(`POST /api/ai ${res.status}`);
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        let nl: number;
        while ((nl = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, nl).trim();
          buffer = buffer.slice(nl + 1);
          if (line) onEvent(JSON.parse(line) as AIEvent);
        }
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        console.error(err);
        set({ error: "network" });
      }
    }
    if (get().controller === controller) set({ status: "review", controller: null });
  },

  stop: () => {
    const { controller } = get();
    controller?.abort();
    set({ status: "review", controller: null });
  },

  accept: () => {
    const { preview, diff: d } = get();
    if (preview && (d.added.size || d.changed.size || d.removed.size || preview.title !== get().base?.title)) {
      useMaps.getState().replaceMap(preview);
    }
    get().discard();
  },

  discard: () => {
    get().controller?.abort();
    set({ status: "idle", mapId: null, base: null, preview: null, diff: EMPTY, message: "", error: null, controller: null });
  },
}));

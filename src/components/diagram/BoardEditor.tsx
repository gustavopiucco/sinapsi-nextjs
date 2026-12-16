"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { create, useStore } from "zustand";
import { collapseTargets, getTitle, useEditor, useMaps } from "@/lib/store";
import { exportJson, exportPng, printDiagram } from "@/lib/export";
import { computeLayout, navigateTree, treeRoots } from "@/lib/layout";
import { DIAGRAM_COLORS, isShapeType, shapeDef, ZONE_SIZE, type ShapeType } from "@/lib/diagram/catalog";
import { BRANCH_COLORS } from "@/lib/colors";
import { contains, intersects, type Box, type Pt } from "@/lib/diagram/geometry";
import type { DiagramEdge, DiagramShape, MindMap, MindNode } from "@/lib/types";
import { Link } from "@/i18n/navigation";
import LocaleSwitcher from "@/components/LocaleSwitcher";
import ThemeToggle from "@/components/ThemeToggle";
import { PanZoomPane, type SelectModifiers, type WorldRect } from "@/components/canvas/PanZoomPane";
import { MiniMap } from "@/components/canvas/MiniMap";
import { BoardScene } from "@/components/BoardPreview";
import { ContextMenu, type MenuEntry } from "@/components/canvas/ContextMenu";
import { Background, Controls, Panel } from "@/components/canvas/widgets";
import { NodeFrame, useMeasuredSizes } from "@/components/canvas/NodeFrame";
import { boundsOf, createViewport, ViewportContext } from "@/components/canvas/viewport";
import { MindNodeView } from "@/components/editor/MindNodeView";
import { MindEdges } from "@/components/editor/MindEdges";
import { Handles, ShapeView, type ShapeViewProps } from "./ShapeView";
import { DiagramEdges } from "./DiagramEdges";
import { DRAG_MIME, Palette, QuickAdd } from "./Palette";
import { EdgeInspector, NodeInspector, ShapeInspector } from "./Inspector";
import { TechIcon } from "./icons";
import { BoardSearch, type SearchItem } from "./BoardSearch";
import { contextOf, useAI } from "@/lib/ai/client";
import { beginStep, endStep, loadHistory, redo, undo, useCanRedo, useCanUndo, useHistory } from "@/lib/history";
import { CommandBar, QuickActions, ReviewBar, type AIContext, type AISubject } from "@/components/ai/CommandBar";
import { DEFAULT_EDGE_COLOR } from "./DiagramEdges";
import { plainText } from "@/lib/richtext";

const FIT = { padding: 0.25, maxZoom: 1 };
const GRID = 12;
const snap = (v: number) => Math.round(v / GRID) * GRID;


const SHORTCUTS = ["search", "undo", "redo", "tab", "enter", "shiftEnter", "f2", "doubleClick", "delete", "space", "arrows", "connect", "select", "shiftClick", "selectAll", "duplicate", "copyPaste", "rightClick", "esc", "drag", "zoom"] as const;

/** Size used before an element has been measured. */
function estimate(type: string, shape?: Pick<DiagramShape, "w" | "h">): { w: number; h: number } {
  switch (shapeDef(type).kind) {
    case "zone":
      return { w: shape?.w ?? ZONE_SIZE.w, h: shape?.h ?? ZONE_SIZE.h };
    case "note":
      return { w: 208, h: 100 };
    case "code":
      return { w: 340, h: 140 };
    case "text":
      return { w: 160, h: 40 };
    case "tree":
      return { w: 320, h: 160 };
    default:
      return { w: 128, h: 104 };
  }
}

/** Selected diagram element. Mind map topics use the `useEditor` store (shared with their node view). */
type Selection = { kind: "shape" | "edge"; id: string } | null;

/** Ephemeral board UI state (not persisted). */
const useBoardUI = create<{
  selection: Selection;
  editing: Selection;
  /** Several topics and elements selected together (two or more; one is a regular selection). */
  multi: string[];
  select: (s: Selection) => void;
  edit: (s: Selection) => void;
}>()((set) => ({
  selection: null,
  editing: null,
  multi: [],
  select: (selection) => set({ selection, multi: [] }),
  edit: (editing) => set(editing ? { editing, selection: editing, multi: [] } : { editing: null }),
}));

// A single topic and a single diagram element are never selected at the same time; a multiple selection
// (`multi`) replaces both.
const selectTopic = (id: string | null) => {
  useBoardUI.setState({ selection: null, editing: null, multi: [] });
  useEditor.getState().select(id);
};
const selectElement = (sel: Selection) => {
  useEditor.setState({ selectedId: null, editing: null });
  useBoardUI.getState().select(sel);
};
const editElement = (sel: Selection) => {
  useEditor.setState({ selectedId: null, editing: null });
  useBoardUI.getState().edit(sel);
};
const clearSelection = () => selectElement(null);

/** Selects topics and elements together; one falls back to the single selection, none clears it. */
const selectMany = (ids: string[], isTopic: (id: string) => boolean) => {
  if (ids.length <= 1) {
    const id = ids[0];
    if (!id) return clearSelection();
    return isTopic(id) ? selectTopic(id) : selectElement({ kind: "shape", id });
  }
  useEditor.setState({ selectedId: null, editing: null });
  useBoardUI.setState({ selection: null, editing: null, multi: ids });
};

/** The selected topics and elements (not connections). */
const selectedIds = (): string[] => {
  const ui = useBoardUI.getState();
  if (ui.multi.length) return ui.multi;
  const topic = useEditor.getState().selectedId;
  if (topic) return [topic];
  return ui.selection?.kind === "shape" ? [ui.selection.id] : [];
};

const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((id, i) => id === b[i]);

/**
 * Topics and elements copied with ⌘C / the context menu (shared by every board, kept for the session). Each copied
 * topic carries its subtree and becomes a tree of its own when pasted (`tops`, with its center as the root offset).
 */
type Snapshot = { nodes: MindNode[]; tops: string[]; shapes: DiagramShape[]; edges: DiagramEdge[]; bounds: Box };
let clipboard: Snapshot | null = null;

/** The selected topics that no other selected topic contains (an ancestor already carries its subtree). */
function topTopics(map: MindMap, ids: string[]): string[] {
  const set = new Set(ids);
  return ids.filter((id) => {
    if (!map.nodes[id]) return false;
    for (let p = map.nodes[id].parentId; p && map.nodes[p]; p = map.nodes[p].parentId) if (set.has(p)) return false;
    return true;
  });
}

/** What a right click landed on. */
type MenuTarget = { kind: "canvas" } | { kind: "multi" } | { kind: "shape" | "topic" | "edge"; id: string };

/** Quick-create buttons at the top of the canvas menu. */
const QUICK_CREATE: ShapeType[] = ["mindmap", "note", "text", "zone", "code"];

const ROUTING_ICONS = { curved: "M2 13C10 13 14 3 22 3", straight: "M2 13 22 3", orthogonal: "M2 13h10V3h10" } as const;

/**
 * The board: mind map trees and diagram elements (components, zones, notes, code) on one canvas,
 * with free connections between any of them.
 */
export default function BoardEditor({ mapId }: { mapId: string }) {
  const savedMap = useMaps((s) => s.maps[mapId]);
  /** While the AI works on this board (and until its changes are accepted or discarded), its preview is shown read-only. */
  const aiPreview = useAI((s) => (s.mapId === mapId ? s.preview : null));
  const aiDiff = useAI((s) => s.diff);
  /** Elements pinned as the AI context (see useAI.context). */
  const pinnedIds = useAI((s) => s.context[mapId]);
  const pinned = useMemo(() => new Set(contextOf(savedMap, pinnedIds)), [savedMap, pinnedIds]);
  const previewing = !!aiPreview;
  const map = aiPreview ?? savedMap;
  const selection = useBoardUI((s) => s.selection);
  const editing = useBoardUI((s) => s.editing);
  const multi = useBoardUI((s) => s.multi);
  const multiSet = useMemo(() => new Set(multi), [multi]);
  const topicId = useEditor((s) => s.selectedId);
  const editingTopic = useEditor((s) => s.editing);
  const { sizes, observer } = useMeasuredSizes();
  const [vp] = useState(() => createViewport({ minZoom: 0.1, maxZoom: 2.5 }));
  const viewportRef = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [snapOn, setSnapOn] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  /** Whether the JSON export carries the board's edit (undo/redo) history. */
  const [exportHistory, setExportHistory] = useState(false);
  /** The JSON export's options (shown only when there is a history to include). */
  const [jsonOptions, setJsonOptions] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  // Close the export menu on a click anywhere outside it (its toolbar button toggles it on its own).
  useEffect(() => {
    if (!exportOpen) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as Element;
      if (exportMenuRef.current?.contains(target) || target.closest?.("[data-export-toggle]")) return;
      setExportOpen(false);
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [exportOpen]);
  // The history belongs to the saved board, not to an AI preview.
  const hasHistory = useHistory((s) => !!(s.boards[mapId]?.past.length || s.boards[mapId]?.future.length)) && !previewing;
  const [showHelp, setShowHelp] = useState(false);
  const [showMiniMap, setShowMiniMap] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  /** Search result being looked at (outlined on the canvas). */
  const [searchActive, setSearchActive] = useState<string | null>(null);
  /** Presentation mode: only the board is shown, read-only. */
  const [presenting, setPresenting] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  /** Presentation controls are shown while the mouse moves, then fade out. */
  const [controlsAwake, setControlsAwake] = useState(true);
  const [renaming, setRenaming] = useState(false);
  const [connect, setConnect] = useState<{ source: string; to: Pt; target: string | null } | null>(null);
  /** Element picker at a point: creates an element (connected to `source`), or changes the type of `retype`. */
  const [quickAdd, setQuickAdd] = useState<{ screen: Pt; world: Pt; source: string | null; retype?: string } | null>(null);
  /** Open context menu: where, and its entries (built when it opens). */
  const [menu, setMenu] = useState<{ screen: Pt; entries: MenuEntry[] } | null>(null);
  /** Element whose panel (inspector, rich text, AI actions) was opened with its button; selecting doesn't open it. */
  const [panelFor, setPanelFor] = useState<string | null>(null);
  // Selecting something else closes the panel: it opens only from the button.
  useEffect(() => {
    const current = () => useEditor.getState().selectedId ?? useBoardUI.getState().selection?.id ?? null;
    let last = current();
    const check = () => {
      const now = current();
      if (now === last) return;
      last = now;
      setPanelFor(null);
    };
    const offEditor = useEditor.subscribe(check);
    const offBoard = useBoardUI.subscribe(check);
    // Selecting or editing a single topic (from anywhere) ends a multiple selection.
    const offMulti = useEditor.subscribe((s) => {
      if (s.selectedId && useBoardUI.getState().multi.length) useBoardUI.setState({ multi: [] });
    });
    return () => {
      offEditor();
      offBoard();
      offMulti();
    };
  }, []);
  const closeMenu = useCallback(() => setMenu(null), []);
  /** Last pointer position over the board (client px), where ⌘V pastes. */
  const lastPointer = useRef<Pt | null>(null);
  /** Routing/style of the last edited connection, reused for new ones. */
  const [edgeDefaults, setEdgeDefaults] = useState<Partial<DiagramEdge>>({});
  const t = useTranslations("diagram");
  const tEditor = useTranslations("editor");
  const tShortcuts = useTranslations("shortcuts");
  const tAI = useTranslations("ai");
  const tm = useTranslations("diagram.menu");
  const ti = useTranslations("diagram.inspector");
  const tDefaults = useTranslations("defaults");
  const tSearch = useTranslations("search");
  const newTopic = tDefaults("newTopic");

  const shapes = useMemo(() => map?.shapes ?? {}, [map?.shapes]);
  const edges = useMemo(() => Object.values(map?.edges ?? {}), [map?.edges]);
  const typeName = useCallback((type: string) => (isShapeType(type) ? t(`shapes.${type}`) : type), [t]);

  // ---- Geometry: tree layout + shape boxes, in one id space ----
  const layout = useMemo(() => (map ? computeLayout(map, sizes) : {}), [map, sizes]);
  const boxes = useMemo(() => {
    const out: Record<string, Box> = {};
    for (const s of Object.values(shapes)) {
      const size = shapeDef(s.type).kind === "zone" ? estimate(s.type, s) : (sizes[s.id] ?? estimate(s.type));
      out[s.id] = { x: s.x, y: s.y, w: size.w, h: size.h };
    }
    for (const [id, b] of Object.entries(layout)) out[id] = { x: b.x, y: b.y, w: b.w, h: b.h };
    return out;
  }, [shapes, sizes, layout]);
  const boxesRef = useRef(boxes);
  const layoutRef = useRef(layout);
  useEffect(() => {
    boxesRef.current = boxes;
    layoutRef.current = layout;
  }, [boxes, layout]);

  // Zones behind (largest first), then everything else.
  const ordered = useMemo(() => {
    const list = Object.values(shapes);
    const area = (s: DiagramShape) => (s.w ?? 0) * (s.h ?? 0);
    const zones = list.filter((s) => shapeDef(s.type).kind === "zone").sort((a, b) => area(b) - area(a));
    return { zones, others: list.filter((s) => shapeDef(s.type).kind !== "zone") };
  }, [shapes]);

  // ---- Search ----
  const searchItems = useMemo<SearchItem[]>(() => {
    if (!map) return [];
    const topicName = tSearch("topic");
    return [
      ...Object.values(map.nodes).map((n) => ({ id: n.id, title: plainText(n.text), typeName: topicName, icon: n.icon ?? "lightbulb", color: n.color })),
      ...Object.values(shapes).map((s) => {
        const def = shapeDef(s.type);
        return { id: s.id, title: plainText(s.label), detail: s.detail, typeName: typeName(s.type), icon: def.icon, color: s.color ?? def.color };
      }),
    ];
  }, [map, shapes, typeName, tSearch]);

  /** Centers the view on a box, zooming in only if it's too far out to read. */
  const centerOn = useCallback(
    (b: Box) => {
      const { width, height, zoom } = vp.get();
      const z = Math.min(vp.maxZoom, Math.max(zoom, 0.8));
      if (b.w * z > width * 0.8 || b.h * z > height * 0.8) return vp.fitBounds(b, { padding: 0.3, maxZoom: z, duration: 350 });
      const w = width / z;
      const h = height / z;
      vp.fitBounds({ x: b.x + b.w / 2 - w / 2, y: b.y + b.h / 2 - h / 2, w, h }, { padding: 0, maxZoom: z, duration: 350 });
    },
    [vp],
  );
  /** Element to center once it has a box (a topic inside a branch just expanded has none yet). */
  const focusTarget = useRef<string | null>(null);
  const focusOn = useCallback(
    (id: string) => {
      const b = boxesRef.current[id];
      focusTarget.current = b ? null : id;
      if (b) centerOn(b);
    },
    [centerOn],
  );
  useEffect(() => {
    const b = focusTarget.current ? boxes[focusTarget.current] : undefined;
    if (!b) return;
    focusTarget.current = null;
    centerOn(b);
  }, [boxes, centerOn]);

  /** The topmost collapsed ancestor of a topic (what's shown in its place), or null if the topic is visible. */
  const hiddenBy = useCallback(
    (id: string) => {
      const nodes = map?.nodes ?? {};
      let shown: string | null = null;
      for (let p = nodes[id]?.parentId; p && nodes[p]; p = nodes[p].parentId) if (nodes[p].collapsed) shown = p;
      return shown;
    },
    [map?.nodes],
  );
  const onSearchActive = useCallback(
    (id: string | null) => {
      // Just looking: show (and outline) the collapsed branch that holds the topic, without expanding it.
      const shown = id && (hiddenBy(id) ?? id);
      setSearchActive(shown || null);
      if (shown) focusOn(shown);
    },
    [hiddenBy, focusOn],
  );
  const onSearchPick = useCallback(
    (id: string) => {
      setSearchOpen(false);
      if (previewing) return focusOn(hiddenBy(id) ?? id);
      const nodes = useMaps.getState().maps[mapId]?.nodes ?? {};
      if (nodes[id]) {
        // Open every collapsed branch above the topic.
        for (let p = nodes[id].parentId; p && nodes[p]; p = nodes[p].parentId) {
          if (nodes[p].collapsed) useMaps.getState().toggleCollapse(mapId, p, false);
        }
        selectTopic(id);
      } else selectElement({ kind: "shape", id });
      // A topic inside a branch just expanded has no box yet: it's centered once laid out.
      focusOn(id);
    },
    [previewing, mapId, hiddenBy, focusOn],
  );

  useEffect(() => {
    useBoardUI.setState({ selection: null, editing: null, multi: [] });
    useEditor.getState().reset();
    void loadHistory(mapId);
    return () => {
      if (useAI.getState().mapId === mapId) useAI.getState().discard();
      useAI.getState().closeBar();
      useAI.getState().clearContext(mapId);
    };
  }, [mapId]);

  // ---- Fitting ----
  /** Screen px on the left covered by the palette, kept clear when fitting. */
  const leftInset = paletteOpen && !presenting ? 270 : 0;
  const fitView = useCallback(
    (duration?: number) => {
      const b = boundsOf(Object.values(boxesRef.current));
      const { width, height } = vp.get();
      if (b) {
        // Fit into the area right of the palette: widen the bounds to the left by the inset, in world units.
        const avail = Math.max(200, width - leftInset);
        const z = Math.min(FIT.maxZoom, avail / (b.w * (1 + FIT.padding)), height / (b.h * (1 + FIT.padding)));
        const extra = leftInset / Math.max(z, vp.minZoom);
        vp.fitBounds({ ...b, x: b.x - extra, w: b.w + extra }, { ...FIT, duration });
      } else {
        vp.store.setState({ fitted: true });
        vp.set({ x: width / 2, y: height / 2, zoom: 1 });
      }
    },
    [vp, leftInset],
  );
  const paneWidth = useStore(vp.store, (s) => s.width);
  const fitted = useStore(vp.store, (s) => s.fitted);
  useEffect(() => {
    if (vp.get().fitted || !paneWidth) return;
    const measured = ordered.others.every((s) => sizes[s.id]) && Object.keys(layout).every((id) => sizes[id]);
    if (measured) fitView();
  }, [vp, paneWidth, ordered, layout, sizes, fitView]);

  // ---- Expand / collapse all ----
  /** After expanding/collapsing all, what to fit once the new layout is measured: the board, or a subtree's top. */
  const refit = useRef<{ scope?: string } | null>(null);
  const collapseAll = useCallback(
    (collapsed: boolean, scopeId?: string) => {
      const store = useMaps.getState();
      store.setCollapsedAll(mapId, collapsed, scopeId);
      // A selected topic that got hidden hands the selection to the branch now shown in its place.
      const nodes = store.maps[mapId]?.nodes ?? {};
      const sel = useEditor.getState().selectedId;
      if (sel && nodes[sel]) {
        let shown: string | null = null;
        for (let p = nodes[sel].parentId; p && nodes[p]; p = nodes[p].parentId) if (nodes[p].collapsed) shown = p;
        if (shown) selectTopic(shown);
      }
      refit.current = { scope: scopeId };
    },
    [mapId],
  );
  useEffect(() => {
    const pending = refit.current;
    if (!pending || !Object.keys(layout).every((id) => sizes[id])) return;
    refit.current = null;
    if (!pending.scope) return fitView(300);
    // A subtree: fit its visible topics (the layout only holds visible ones).
    const nodes = map?.nodes ?? {};
    const ids: string[] = [];
    for (const stack = [pending.scope]; stack.length; ) {
      const id = stack.pop()!;
      if (!layout[id]) continue;
      ids.push(id);
      stack.push(...(nodes[id]?.children ?? []));
    }
    const b = boundsOf(ids.map((id) => boxes[id]));
    if (b) vp.fitBounds(b, { ...FIT, duration: 300 });
  }, [layout, sizes, boxes, map?.nodes, fitView, vp]);
  const collapsible = useMemo(() => collapseTargets(map), [map]);

  // ---- Presentation mode ----
  const paneHeight = useStore(vp.store, (s) => s.height);
  const presentingRef = useRef(presenting);
  useEffect(() => {
    presentingRef.current = presenting;
  }, [presenting]);
  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(() => {});
  }, []);
  const startPresenting = () => {
    clearSelection();
    useEditor.setState({ selectedId: null, editing: null });
    setQuickAdd(null);
    setExportOpen(false);
    setRenaming(false);
    setPresenting(true);
  };
  const stopPresenting = useCallback(() => {
    setPresenting(false);
    if (document.fullscreenElement) void document.exitFullscreen();
  }, []);
  useEffect(() => {
    const onChange = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  // Entering/leaving presentation and resizing (e.g. full screen) refit the board.
  useEffect(() => {
    if (vp.get().fitted && paneWidth) fitView(300);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presenting]);
  useEffect(() => {
    if (presentingRef.current && vp.get().fitted && paneWidth) fitView(300);
  }, [vp, paneWidth, paneHeight, fitView]);
  // Controls and cursor hide after a moment without mouse movement.
  useEffect(() => {
    if (!presenting) return;
    let timer = window.setTimeout(() => setControlsAwake(false), 2500);
    const wake = () => {
      setControlsAwake(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setControlsAwake(false), 2500);
    };
    window.addEventListener("pointermove", wake);
    window.addEventListener("pointerdown", wake);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointermove", wake);
      window.removeEventListener("pointerdown", wake);
      setControlsAwake(true);
    };
  }, [presenting]);

  // ---- Coordinates ----
  const toLocal = useCallback((clientX: number, clientY: number): Pt => {
    const r = surfaceRef.current!.getBoundingClientRect();
    return { x: clientX - r.left, y: clientY - r.top };
  }, []);
  const toWorld = useCallback((clientX: number, clientY: number) => vp.screenToWorld(toLocal(clientX, clientY)), [vp, toLocal]);
  const viewCenter = () => {
    const { width, height } = vp.get();
    return vp.screenToWorld({ x: width / 2, y: height / 2 });
  };

  // ---- Creating elements ----
  const addShapeAt = useCallback(
    (type: ShapeType, center: Pt, connectFrom?: string | null) => {
      const def = shapeDef(type);
      const store = useMaps.getState();
      if (def.kind === "tree") {
        const id = store.addTree(mapId, tDefaults("rootTopic"), { x: snap(center.x), y: snap(center.y) });
        if (!id) return;
        if (connectFrom) store.addEdge(mapId, connectFrom, id, edgeDefaults);
        useBoardUI.setState({ selection: null, editing: null, multi: [] });
        useEditor.getState().startEdit(id);
        return;
      }
      const base: Omit<DiagramShape, "id" | "x" | "y"> = { type, label: typeName(type) };
      if (def.kind === "note") base.label = "";
      if (def.kind === "code") {
        base.label = t("defaults.codeFile");
        base.detail = t("defaults.code");
      }
      if (def.kind === "zone") Object.assign(base, ZONE_SIZE);
      const size = estimate(type, base);
      const id = store.addShape(mapId, { ...base, x: snap(center.x - size.w / 2), y: snap(center.y - size.h / 2) });
      if (!id) return;
      if (connectFrom) store.addEdge(mapId, connectFrom, id, edgeDefaults);
      if (def.kind === "note" || def.kind === "text") editElement({ kind: "shape", id });
      else selectElement({ kind: "shape", id });
    },
    [mapId, t, tDefaults, typeName, edgeDefaults],
  );

  /** Nearest point to `c` (spiralling out) where an element of `type` doesn't overlap anything but zones. */
  const freeSpot = (type: ShapeType, c: Pt): Pt => {
    if (shapeDef(type).kind === "zone") return c;
    const size = estimate(type);
    const zoneIds = new Set(ordered.zones.map((z) => z.id));
    const others = Object.entries(boxes)
      .filter(([id]) => !zoneIds.has(id))
      .map(([, b]) => b);
    const gap = 24;
    const free = (p: Pt) => {
      const r = { x: p.x - size.w / 2 - gap, y: p.y - size.h / 2 - gap, w: size.w + 2 * gap, h: size.h + 2 * gap };
      return others.every((b) => b.x >= r.x + r.w || b.x + b.w <= r.x || b.y >= r.y + r.h || b.y + b.h <= r.y);
    };
    const step = 60;
    for (let ring = 0; ring < 25; ring++) {
      for (let i = -ring; i <= ring; i++) {
        for (const [dx, dy] of [[i, -ring], [i, ring], [-ring, i], [ring, i]]) {
          const p = { x: c.x + dx * step * 1.5, y: c.y + dy * step };
          if (free(p)) return p;
        }
      }
    }
    return c;
  };
  const addFromPalette = (type: ShapeType) => addShapeAt(type, freeSpot(type, viewCenter()));

  /** Copies topics (with their subtrees) and elements, plus the connections between them. */
  const snapshot = useCallback(
    (ids: string[]): Snapshot | null => {
      const current = useMaps.getState().maps[mapId];
      if (!current) return null;
      const boxes = boxesRef.current;
      const layout = layoutRef.current;
      const shapes = ids.map((id) => current.shapes?.[id]).filter((s): s is DiagramShape => !!s).map((s) => ({ ...s }));
      const tops = topTopics(current, ids);
      const nodes: MindNode[] = [];
      const shown: Box[] = shapes.map((s) => boxes[s.id]).filter(Boolean);
      for (const top of tops) {
        const box = layout[top];
        const side = box?.side;
        for (const stack = [top]; stack.length; ) {
          const id = stack.pop()!;
          const n = current.nodes[id];
          if (!n) continue;
          stack.push(...n.children);
          if (boxes[id]) shown.push(boxes[id]);
          const copy: MindNode = { ...n, children: [...n.children] };
          if (id === top) {
            // The top becomes a root: its offset is its position (center) on the board.
            copy.parentId = null;
            delete copy.side;
            copy.offset = box ? { x: box.x + box.w / 2, y: box.y + box.h / 2 } : { x: 0, y: 0 };
          } else if (n.parentId === top && current.nodes[top].parentId && (side === "left" || side === "right")) {
            // A branch keeps the side it grew on.
            copy.side = side;
          }
          nodes.push(copy);
        }
      }
      const inside = new Set([...nodes.map((n) => n.id), ...shapes.map((s) => s.id)]);
      const edges = Object.values(current.edges ?? {}).filter((e) => inside.has(e.source) && inside.has(e.target)).map((e) => ({ ...e }));
      const bounds = boundsOf(shown);
      if (!bounds || (!shapes.length && !nodes.length)) return null;
      return { nodes, tops, shapes, edges, bounds };
    },
    [mapId],
  );
  /** Adds a copy (new ids) of a snapshot, moved by `delta`, and selects it. */
  const insertSnapshot = useCallback(
    (snap: Snapshot, delta: Pt) => {
      const ids = new Map<string, string>();
      const fresh = (id: string) => {
        if (!ids.has(id)) ids.set(id, crypto.randomUUID());
        return ids.get(id)!;
      };
      const tops = new Set(snap.tops);
      const nodes = snap.nodes.map((n) => ({
        ...n,
        id: fresh(n.id),
        parentId: n.parentId && !tops.has(n.id) ? fresh(n.parentId) : null,
        children: n.children.map(fresh),
        ...(tops.has(n.id) && n.offset ? { offset: { x: n.offset.x + delta.x, y: n.offset.y + delta.y } } : {}),
      }));
      const shapes = snap.shapes.map((s) => ({ ...s, id: fresh(s.id), x: s.x + delta.x, y: s.y + delta.y }));
      const edges = snap.edges.map((e) => ({ ...e, id: crypto.randomUUID(), source: fresh(e.source), target: fresh(e.target) }));
      useMaps.getState().addElements(mapId, { nodes, shapes, edges });
      const added = [...snap.tops.map(fresh), ...shapes.map((s) => s.id)];
      selectMany(added, (id) => nodes.some((n) => n.id === id));
    },
    [mapId],
  );
  const duplicate = useCallback(
    (ids: string[]) => {
      const snap = snapshot(ids);
      if (snap) insertSnapshot(snap, { x: 24, y: 24 });
    },
    [snapshot, insertSnapshot],
  );
  const copyItems = useCallback(
    (ids: string[]) => {
      const snap = snapshot(ids);
      if (snap) clipboard = snap;
    },
    [snapshot],
  );
  /** Pastes the copied items centered on `at` (world), or next to where they were copied from. */
  const paste = useCallback(
    (at?: Pt) => {
      if (!clipboard) return;
      const b = clipboard.bounds;
      const delta = at ? { x: snap(at.x - (b.x + b.w / 2)), y: snap(at.y - (b.y + b.h / 2)) } : { x: 24, y: 24 };
      insertSnapshot(clipboard, delta);
    },
    [insertSnapshot],
  );

  /** Deletes a topic (a root takes its whole tree, after confirmation if it has topics). */
  const deleteTopic = useCallback(
    (id: string, confirmTree: boolean) => {
      const current = useMaps.getState().maps[mapId];
      const node = current?.nodes[id];
      if (!node) return;
      if (!node.parentId && node.children.length && confirmTree && !window.confirm(t("confirmDeleteTree"))) return;
      const parent = node.parentId ? current.nodes[node.parentId] : undefined;
      const idx = parent ? parent.children.indexOf(id) : -1;
      const next = parent ? (parent.children[idx + 1] ?? parent.children[idx - 1] ?? parent.id) : null;
      useMaps.getState().deleteNode(mapId, id);
      selectTopic(next);
    },
    [mapId, t],
  );

  /** Deletes several topics (with their subtrees) and elements, as one undo step. */
  const deleteMany = useCallback(
    (ids: string[]) => {
      const current = useMaps.getState().maps[mapId];
      if (!current) return;
      const tops = topTopics(current, ids);
      if (tops.some((id) => !current.nodes[id].parentId && current.nodes[id].children.length) && !window.confirm(t("confirmDeleteTree"))) return;
      beginStep(mapId);
      useMaps.getState().deleteElements(mapId, ids.filter((id) => current.shapes?.[id]));
      for (const id of tops) useMaps.getState().deleteNode(mapId, id);
      endStep(mapId);
      clearSelection();
    },
    [mapId, t],
  );

  const deleteSelection = useCallback(() => {
    const multi = useBoardUI.getState().multi;
    if (multi.length) return deleteMany(multi);
    const topic = useEditor.getState().selectedId;
    if (topic) return deleteTopic(topic, true);
    const sel = useBoardUI.getState().selection;
    if (!sel) return;
    if (sel.kind === "shape") useMaps.getState().deleteElements(mapId, [sel.id]);
    else useMaps.getState().deleteElements(mapId, [], [sel.id]);
    selectElement(null);
  }, [mapId, deleteTopic, deleteMany]);

  // ---- Undo / redo ----
  const canUndo = useCanUndo(mapId);
  const canRedo = useCanRedo(mapId);
  const stepHistory = useCallback(
    (dir: "undo" | "redo") => {
      if (!(dir === "undo" ? undo : redo)(mapId)) return;
      // Drop a selection whose element the step removed.
      const current = useMaps.getState().maps[mapId];
      const topic = useEditor.getState().selectedId;
      if (topic && !current?.nodes[topic]) selectTopic(null);
      const sel = useBoardUI.getState().selection;
      if (sel && !(sel.kind === "shape" ? current?.shapes?.[sel.id] : current?.edges?.[sel.id])) selectElement(null);
      const multi = useBoardUI.getState().multi;
      const kept = multi.filter((id) => current?.nodes[id] || current?.shapes?.[id]);
      if (kept.length !== multi.length) selectMany(kept, (id) => !!current?.nodes[id]);
    },
    [mapId],
  );

  // ---- Dragging (zones carry the shapes and trees inside them; a root carries its tree; a multiple selection moves together) ----
  /** What a drag moves: shapes (by position) and topics (by offset), from where they were when it started. */
  const dragGroup = useRef<{ id: string; origin: Pt; shapes: Record<string, Pt>; offsets: Record<string, Pt> } | null>(null);
  /** The shapes and topic offsets that move with `ids`: zones carry what's inside them, a topic its subtree. */
  const collectGroup = useCallback(
    (ids: string[]) => {
      const current = useMaps.getState().maps[mapId];
      const shapes: Record<string, Pt> = {};
      const topics = new Set<string>();
      if (!current) return { shapes, offsets: {} as Record<string, Pt> };
      const boxes = boxesRef.current;
      for (const id of ids) {
        if (current.nodes[id]) topics.add(id);
        const self = current.shapes?.[id];
        if (!self) continue;
        shapes[id] = { x: self.x, y: self.y };
        if (shapeDef(self.type).kind !== "zone" || !boxes[id]) continue;
        for (const s of Object.values(current.shapes ?? {})) {
          if (s.id !== id && boxes[s.id] && contains(boxes[id], boxes[s.id])) shapes[s.id] = { x: s.x, y: s.y };
        }
        for (const r of treeRoots(current)) if (boxes[r] && contains(boxes[id], boxes[r])) topics.add(r);
      }
      const offsets: Record<string, Pt> = {};
      for (const id of topTopics(current, [...topics])) offsets[id] = current.nodes[id].offset ?? { x: 0, y: 0 };
      return { shapes, offsets };
    },
    [mapId],
  );
  const getNodePosition = useCallback(
    (id: string) => useMaps.getState().maps[mapId]?.shapes?.[id] ?? layoutRef.current[id],
    [mapId],
  );
  const onNodeDragStart = useCallback(
    (id: string) => {
      dragGroup.current = null;
      const current = useMaps.getState().maps[mapId];
      if (!current) return;
      // The whole drag is one undo step.
      beginStep(mapId);
      // Dragging one of several selected items moves them all.
      const multi = useBoardUI.getState().multi;
      if (multi.includes(id)) {
        const origin = getNodePosition(id);
        if (origin) dragGroup.current = { id, origin: { x: origin.x, y: origin.y }, ...collectGroup(multi) };
        return;
      }
      if (current.nodes[id]) {
        selectTopic(id);
        return;
      }
      selectElement({ kind: "shape", id });
      const self = current.shapes?.[id];
      if (!self) return;
      dragGroup.current = { id, origin: { x: self.x, y: self.y }, ...collectGroup([id]) };
    },
    [mapId, getNodePosition, collectGroup],
  );
  const onNodeDragEnd = useCallback(() => endStep(mapId), [mapId]);
  const onNodeDrag = useCallback(
    (id: string, pos: Pt) => {
      const store = useMaps.getState();
      const g = dragGroup.current;
      if (!g || g.id !== id) {
        // A single topic: its offset follows the pointer.
        const box = layoutRef.current[id];
        if (box && store.maps[mapId]?.nodes[id]) store.setOffset(mapId, id, { x: pos.x - box.baseX, y: pos.y - box.baseY });
        return;
      }
      const p = snapOn ? { x: snap(pos.x), y: snap(pos.y) } : pos;
      const dx = p.x - g.origin.x;
      const dy = p.y - g.origin.y;
      const positions: Record<string, Pt> = {};
      const offsets: Record<string, Pt> = {};
      for (const [sid, o] of Object.entries(g.shapes)) positions[sid] = { x: o.x + dx, y: o.y + dy };
      for (const [nid, o] of Object.entries(g.offsets)) offsets[nid] = { x: o.x + dx, y: o.y + dy };
      store.moveBoard(mapId, positions, offsets);
    },
    [mapId, snapOn],
  );

  // ---- Resizing zones ----
  const onResizeStart = useCallback(
    (id: string, e: React.PointerEvent) => {
      e.preventDefault();
      const s = useMaps.getState().maps[mapId]?.shapes?.[id];
      if (!s) return;
      selectElement({ kind: "shape", id });
      const start = { x: e.clientX, y: e.clientY };
      const size = { w: s.w ?? ZONE_SIZE.w, h: s.h ?? ZONE_SIZE.h };
      beginStep(mapId);
      const move = (ev: PointerEvent) => {
        const z = vp.get().zoom;
        const w = Math.max(160, size.w + (ev.clientX - start.x) / z);
        const h = Math.max(96, size.h + (ev.clientY - start.y) / z);
        useMaps.getState().updateShape(mapId, id, { w: snapOn ? snap(w) : w, h: snapOn ? snap(h) : h });
      };
      const up = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", up);
        endStep(mapId);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", up);
    },
    [mapId, vp, snapOn],
  );

  // ---- Drawing connections (from shapes or topics, to shapes or topics) ----
  const onConnectStart = useCallback(
    (source: string, e: Pick<React.PointerEvent, "clientX" | "clientY" | "preventDefault" | "stopPropagation">) => {
      e.preventDefault();
      e.stopPropagation();
      if (useMaps.getState().maps[mapId]?.nodes[source]) selectTopic(source);
      else selectElement({ kind: "shape", id: source });
      const targetAt = (ev: PointerEvent) => {
        const id = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null)?.closest<HTMLElement>("[data-node-id]")?.dataset.nodeId;
        return id && id !== source ? id : null;
      };
      const start = { x: e.clientX, y: e.clientY };
      setConnect({ source, to: toWorld(e.clientX, e.clientY), target: null });
      const move = (ev: PointerEvent) => setConnect({ source, to: toWorld(ev.clientX, ev.clientY), target: targetAt(ev) });
      const up = (ev: PointerEvent) => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", up);
        setConnect(null);
        if (ev.type === "pointercancel") return;
        const target = targetAt(ev);
        if (target) {
          const id = useMaps.getState().addEdge(mapId, source, target, edgeDefaults);
          if (id) selectElement({ kind: "edge", id });
          return;
        }
        // Dropped on empty canvas: pick an element to create there, already connected.
        if (Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 12) return;
        setQuickAdd({ screen: toLocal(ev.clientX, ev.clientY), world: toWorld(ev.clientX, ev.clientY), source });
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", up);
    },
    [mapId, toWorld, toLocal, edgeDefaults],
  );

  // ---- Editing ----
  const onShapeEditDone = useCallback(
    (id: string, patch: Partial<DiagramShape> | null) => {
      if (patch) useMaps.getState().updateShape(mapId, id, patch);
      useBoardUI.getState().edit(null);
    },
    [mapId],
  );
  const onEdgeEditDone = useCallback(
    (id: string, label: string | null) => {
      if (label !== null) useMaps.getState().updateEdge(mapId, id, { label: label.trim() || undefined });
      useBoardUI.getState().edit(null);
    },
    [mapId],
  );
  const selectEdge = useCallback((id: string) => selectElement({ kind: "edge", id }), []);
  const editEdge = useCallback((id: string) => editElement({ kind: "edge", id }), []);
  const isTopic = useCallback((id: string) => !!useMaps.getState().maps[mapId]?.nodes[id], [mapId]);
  const onNodeClick = useCallback(
    (id: string, mods: SelectModifiers) => {
      // Shift/⌘ + click adds the item to the selection, or takes it out.
      if (mods.additive) {
        const ids = selectedIds();
        return selectMany(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id], isTopic);
      }
      if (isTopic(id)) selectTopic(id);
      else selectElement({ kind: "shape", id });
    },
    [isTopic],
  );
  const onPaneClick = useCallback((mods: SelectModifiers) => {
    if (!mods.additive) clearSelection();
  }, []);
  /** Selection when the rectangle started (kept with Shift/⌘), reset once it's released. */
  const marqueeBase = useRef<string[] | null>(null);
  const onMarquee = useCallback(
    (r: WorldRect, { additive, done }: SelectModifiers & { done: boolean }) => {
      marqueeBase.current ??= additive ? selectedIds() : [];
      const base = marqueeBase.current;
      if (done) marqueeBase.current = null;
      const shapes = useMaps.getState().maps[mapId]?.shapes ?? {};
      const hit = new Set(base);
      for (const [id, b] of Object.entries(boxesRef.current)) {
        // A zone only when fully inside: its body is where rectangles start.
        const zone = shapes[id] && shapeDef(shapes[id].type).kind === "zone";
        if (zone ? contains(r, b) : intersects(r, b)) hit.add(id);
      }
      const ids = [...hit];
      if (!sameIds(ids, selectedIds())) selectMany(ids, isTopic);
    },
    [mapId, isTopic],
  );
  const onNodeDoubleClick = useCallback((id: string) => {
    if (useMaps.getState().maps[mapId]?.nodes[id]) {
      useBoardUI.setState({ selection: null, editing: null, multi: [] });
      useEditor.getState().startEdit(id);
    } else editElement({ kind: "shape", id });
  }, [mapId]);

  const sharedProps = useMemo<Pick<ShapeViewProps, "placeholders" | "connectTitle" | "onConnectStart" | "onEditDone">>(
    () => ({
      placeholders: { note: t("defaults.note"), code: t("defaults.code") },
      connectTitle: t("connectTitle"),
      onConnectStart,
      onEditDone: onShapeEditDone,
    }),
    [t, onConnectStart, onShapeEditDone],
  );

  // ---- Keyboard ----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return;
      const ed = useEditor.getState();
      const ui = useBoardUI.getState();
      if (ui.editing || ed.editing) return;
      const store = useMaps.getState();
      const current = store.maps[mapId];
      if (!current) return;
      const mod = e.metaKey || e.ctrlKey;

      if (presentingRef.current) {
        if (e.key === "Escape") stopPresenting();
        else if (e.key.toLowerCase() === "f" && !mod && !e.altKey) toggleFullscreen();
        return;
      }
      if ((mod && e.key.toLowerCase() === "f" && !e.shiftKey && !e.altKey) || (e.key === "/" && !mod && !e.altKey)) {
        e.preventDefault();
        setSearchOpen(true);
        return;
      }
      const ai = useAI.getState();
      if (ai.mapId === mapId) {
        if (e.key === "Escape") {
          if (ai.status === "running") ai.stop();
          else ai.discard();
        }
        else if (e.key === "Enter" && ai.status === "review") ai.accept();
        return;
      }
      if (mod && (e.key.toLowerCase() === "z" || e.key.toLowerCase() === "y")) {
        e.preventDefault();
        if (e.key.toLowerCase() === "y" || e.shiftKey) stepHistory("redo");
        else stepHistory("undo");
        return;
      }
      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (ai.open) ai.closeBar();
        else ai.openBar();
        return;
      }
      if (mod && e.key.toLowerCase() === "v" && clipboard) {
        e.preventDefault();
        const p = lastPointer.current;
        paste(p ? toWorld(p.x, p.y) : undefined);
        return;
      }
      const chosen = selectedIds();
      if (mod && e.key.toLowerCase() === "c" && chosen.length && !window.getSelection()?.toString()) {
        e.preventDefault();
        copyItems(chosen);
        return;
      }
      if (mod && e.key.toLowerCase() === "d" && chosen.length) {
        e.preventDefault();
        duplicate(chosen);
        return;
      }
      if (mod && e.key.toLowerCase() === "a" && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        selectMany([...Object.keys(current.shapes ?? {}), ...Object.keys(layoutRef.current)], (id) => !!current.nodes[id]);
        return;
      }
      if (e.key === "?") {
        setShowHelp((v) => !v);
        return;
      }
      if (e.key === "Escape") {
        clearSelection();
        setQuickAdd(null);
        return;
      }

      // Several items selected: delete or nudge them together.
      if (ui.multi.length) {
        if (e.key === "Delete" || e.key === "Backspace") {
          e.preventDefault();
          deleteSelection();
        } else if (e.key.startsWith("Arrow")) {
          e.preventDefault();
          const step = e.shiftKey ? GRID * 2 : 1;
          const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
          const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
          const g = collectGroup(ui.multi);
          const move = (r: Record<string, Pt>) => Object.fromEntries(Object.entries(r).map(([id, p]) => [id, { x: p.x + dx, y: p.y + dy }]));
          store.moveBoard(mapId, move(g.shapes), move(g.offsets));
        }
        return;
      }

      // Mind map topic selected: tree editing keys.
      const topic = ed.selectedId && current.nodes[ed.selectedId] ? ed.selectedId : null;
      if (topic) {
        const node = current.nodes[topic];
        if (e.key === "Tab") {
          e.preventDefault();
          const id = store.addChild(mapId, topic, newTopic);
          if (id) ed.startEdit(id);
        } else if (e.key === "Enter") {
          if (e.isComposing) return;
          e.preventDefault();
          const id = store.addSibling(mapId, topic, newTopic);
          if (id) ed.startEdit(id);
        } else if (e.key === "Delete" || e.key === "Backspace") {
          e.preventDefault();
          // A whole tree is only deleted from the button/inspector, never by a stray key press.
          if (!node.parentId && node.children.length) return;
          deleteTopic(topic, false);
        } else if (e.key === "F2") {
          e.preventDefault();
          ed.startEdit(topic);
        } else if (e.key === " ") {
          e.preventDefault();
          store.toggleCollapse(mapId, topic);
        } else if (e.key.startsWith("Arrow")) {
          e.preventDefault();
          const next = navigateTree(current, layoutRef.current, topic, e.key);
          if (next) ed.select(next);
        } else if (e.key.length === 1 && !mod && !e.altKey) {
          e.preventDefault();
          ed.startEdit(topic, e.key);
        }
        return;
      }

      const sel = ui.selection;
      if (!sel) {
        // Nothing selected: Tab/Enter/arrows start on the primary tree, if there is one.
        if ((e.key === "Tab" || e.key === "Enter" || e.key.startsWith("Arrow")) && current.nodes[current.rootId]) {
          e.preventDefault();
          selectTopic(current.rootId);
        }
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        deleteSelection();
      } else if (e.key === "Enter" || e.key === "F2") {
        e.preventDefault();
        ui.edit(sel);
      } else if (e.key.startsWith("Arrow") && sel.kind === "shape") {
        e.preventDefault();
        const s = current.shapes?.[sel.id];
        if (!s) return;
        const step = e.shiftKey ? GRID * 2 : 1;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        store.moveShapes(mapId, { [sel.id]: { x: s.x + dx, y: s.y + dy } });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mapId, newTopic, deleteSelection, deleteTopic, duplicate, copyItems, paste, collectGroup, toWorld, stopPresenting, toggleFullscreen, stepHistory]);

  if (!map) return null;
  const title = getTitle(map, tDefaults("untitled"));
  const locked = presenting || previewing;

  const aiSubject: AISubject = topicId && map.nodes[topicId] ? "topic" : selection?.kind === "shape" && shapes[selection.id] ? "shape" : selection?.kind === "edge" ? "edge" : "board";
  const aiContext: AIContext = () => {
    const { width, height } = vp.get();
    const a = vp.screenToWorld({ x: leftInset, y: 0 });
    const b = vp.screenToWorld({ x: width, y: height });
    const multi = useBoardUI.getState().multi;
    const sel = useEditor.getState().selectedId ?? useBoardUI.getState().selection?.id;
    return { boxes: boxesRef.current, selection: multi.length ? multi : sel ? [sel] : [], view: { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y } };
  };

  const selectedShape = selection?.kind === "shape" ? shapes[selection.id] : undefined;
  const selectedEdge = selection?.kind === "edge" ? map.edges?.[selection.id] : undefined;
  const selectedTopic = topicId ? map.nodes[topicId] : undefined;
  /** Selected box (topic or element) that shows the button opening its panel. */
  const panelTarget = selectedTopic?.id ?? selectedShape?.id ?? null;
  const labelOf = (id: string) => plainText(shapes[id]?.label ?? "") || plainText(map.nodes[id]?.text ?? "") || typeName(shapes[id]?.type ?? "");

  const doExportPng = async () => {
    setExportOpen(false);
    const bounds = boundsOf(Object.values(boxesRef.current));
    if (!viewportRef.current || !bounds) return;
    clearSelection();
    // Zone headers stick out above their box.
    await exportPng(viewportRef.current, { ...bounds, y: bounds.y - 16, h: bounds.h + 16 }, title);
  };

  const doPrint = async () => {
    setExportOpen(false);
    const bounds = boundsOf(Object.values(boxesRef.current));
    if (!viewportRef.current || !bounds) return;
    clearSelection();
    await printDiagram(viewportRef.current, { ...bounds, y: bounds.y - 16, h: bounds.h + 16 }, title);
  };

  /** Updates a connection and remembers its look for the next ones. */
  const changeEdge = (id: string, patch: Partial<DiagramEdge>) => {
    useMaps.getState().updateEdge(mapId, id, patch);
    const remembered: Partial<DiagramEdge> = {};
    if (patch.routing) remembered.routing = patch.routing;
    if (patch.style) remembered.style = patch.style;
    if (patch.arrow) remembered.arrow = patch.arrow;
    if ("animated" in patch) remembered.animated = patch.animated || undefined;
    if (Object.keys(remembered).length) setEdgeDefaults((d) => ({ ...d, ...remembered }));
  };

  // ---- Context menu ----
  const openMenu = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    // Shift + right click, text fields and menus keep the browser's own menu.
    if (e.shiftKey || target.closest("input, textarea, [contenteditable='true'], [role='menu']")) return;
    e.preventDefault();
    if (locked) return;
    setQuickAdd(null);
    const edgeId = target.closest<HTMLElement>("[data-edge-id]")?.dataset.edgeId;
    const nodeId = target.closest<HTMLElement>("[data-node-id]")?.dataset.nodeId;
    let menuTarget: MenuTarget = { kind: "canvas" };
    if (nodeId && !edgeId && multiSet.has(nodeId)) {
      // On one of several selected items: a menu for all of them, keeping the selection.
      menuTarget = { kind: "multi" };
    } else if (edgeId && map.edges?.[edgeId]) {
      menuTarget = { kind: "edge", id: edgeId };
      selectElement({ kind: "edge", id: edgeId });
    } else if (nodeId && map.nodes[nodeId]) {
      menuTarget = { kind: "topic", id: nodeId };
      selectTopic(nodeId);
    } else if (nodeId && shapes[nodeId]) {
      menuTarget = { kind: "shape", id: nodeId };
      selectElement({ kind: "shape", id: nodeId });
    } else clearSelection();
    useEditor.getState().stopEdit();
    useBoardUI.getState().edit(null);
    const screen = toLocal(e.clientX, e.clientY);
    setMenu({ screen, entries: menuEntries(menuTarget, screen, toWorld(e.clientX, e.clientY)) });
  };

  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
  const mod = isMac ? "⌘" : "Ctrl+";
  const pinItem = (id: string): MenuEntry => ({
    type: "item",
    label: pinned.has(id) ? tm("unpinAI") : tm("pinAI"),
    icon: <span className="text-violet-500 dark:text-violet-400">{pinned.has(id) ? "⊖" : "⊕"}</span>,
    onSelect: () => useAI.getState().toggleContext(mapId, id),
  });
  /** Starts drawing a connection from `id` that follows the mouse until the next click. */
  const connectFrom = (id: string, at: Pt) => {
    const r = surfaceRef.current!.getBoundingClientRect();
    onConnectStart(id, { clientX: at.x + r.left, clientY: at.y + r.top, preventDefault() {}, stopPropagation() {} });
  };
  const swatch = (c: string, active: boolean) => (
    <span className={`h-4 w-4 rounded-full ${active ? "ring-2 ring-slate-400 dark:ring-slate-500 ring-offset-1" : ""}`} style={{ background: c }} />
  );
  const autoSwatch = (active: boolean) => (
    <span className={`h-4 w-4 rounded-full border border-dashed border-slate-400 dark:border-slate-500 ${active ? "ring-2 ring-slate-400 dark:ring-slate-500 ring-offset-1" : ""}`} />
  );
  const colorTiles = (palette: string[], value: string | undefined, onPick: (c: string | undefined) => void): MenuEntry => ({
    type: "tiles",
    items: [
      ...palette.map((c) => ({ key: c, title: c, node: swatch(c, value === c), onSelect: () => onPick(c) })),
      { key: "auto", title: tEditor("autoColorTitle"), node: autoSwatch(!value), onSelect: () => onPick(undefined) },
    ],
  });

  const menuEntries = (target: MenuTarget, screen: Pt, world: Pt): MenuEntry[] => {
    if (target.kind === "canvas") {
      return [
        {
          type: "tiles",
          items: QUICK_CREATE.map((type) => {
            const def = shapeDef(type);
            return {
              key: type,
              title: typeName(type),
              node: <TechIcon name={def.icon} className="h-[18px] w-[18px]" style={{ color: def.color }} />,
              onSelect: () => addShapeAt(type, world),
            };
          }),
        },
        { type: "item", label: tm("addComponent"), icon: "+", hint: tm("doubleClick"), onSelect: () => setQuickAdd({ screen, world, source: null }) },
        { type: "item", label: tm("paste"), disabled: !clipboard, hint: `${mod}V`, onSelect: () => paste(world) },
        { type: "sep" },
        { type: "item", label: tEditor("undo"), disabled: !canUndo, hint: `${mod}Z`, onSelect: () => stepHistory("undo") },
        { type: "item", label: tEditor("redo"), disabled: !canRedo, hint: `⇧${mod}Z`, onSelect: () => stepHistory("redo") },
        { type: "item", label: tEditor("centerTitle"), onSelect: () => fitView(300) },
        { type: "item", label: tEditor("reorganize"), onSelect: () => useMaps.getState().resetLayout(mapId) },
        { type: "item", label: tEditor("expandAll"), icon: "▸", disabled: !collapsible.expand, onSelect: () => collapseAll(false) },
        { type: "item", label: tEditor("collapseAll"), icon: "▾", disabled: !collapsible.collapse, onSelect: () => collapseAll(true) },
        { type: "sep" },
        { type: "item", label: tm("askAI"), icon: <span className="text-violet-500 dark:text-violet-400">✦</span>, hint: `${mod}K`, onSelect: () => useAI.getState().openBar() },
        ...(pinned.size ? [{ type: "item" as const, label: tm("clearAIContext", { count: pinned.size }), icon: "⊖", onSelect: () => useAI.getState().clearContext(mapId) }] : []),
      ];
    }
    if (target.kind === "multi") {
      const ids = multi;
      const allPinned = ids.every((id) => pinned.has(id));
      return [
        { type: "header", label: tm("selected", { count: ids.length }) },
        { type: "item", label: ti("duplicate"), icon: "⧉", hint: `${mod}D`, onSelect: () => duplicate(ids) },
        { type: "item", label: tm("copy"), hint: `${mod}C`, onSelect: () => copyItems(ids) },
        { type: "sep" },
        {
          type: "item",
          label: allPinned ? tm("unpinAI") : tm("pinAI"),
          icon: <span className="text-violet-500 dark:text-violet-400">{allPinned ? "⊖" : "⊕"}</span>,
          onSelect: () => {
            for (const id of ids) if (pinned.has(id) === allPinned) useAI.getState().toggleContext(mapId, id);
          },
        },
        { type: "sep" },
        { type: "item", label: tEditor("delete"), danger: true, hint: "Del", onSelect: deleteSelection },
      ];
    }
    if (target.kind === "topic") {
      const node = map.nodes[target.id];
      if (!node) return [];
      const wholeTree = !node.parentId && node.children.length > 0;
      return [
        { type: "header", label: plainText(node.text) || newTopic },
        colorTiles(BRANCH_COLORS, node.color, (c) => useMaps.getState().setColor(mapId, node.id, c)),
        {
          type: "item",
          label: tm("addChild"),
          icon: "↳",
          hint: "Tab",
          onSelect: () => {
            const id = useMaps.getState().addChild(mapId, node.id, newTopic);
            if (id) useEditor.getState().startEdit(id);
          },
        },
        ...(node.parentId
          ? [
              {
                type: "item" as const,
                label: tm("addSibling"),
                icon: "↓",
                hint: "Enter",
                onSelect: () => {
                  const id = useMaps.getState().addSibling(mapId, node.id, newTopic);
                  if (id) useEditor.getState().startEdit(id);
                },
              },
            ]
          : []),
        { type: "item", label: tm("edit"), icon: "✎", hint: "F2", onSelect: () => useEditor.getState().startEdit(node.id) },
        ...(node.children.length
          ? [
              {
                type: "item" as const,
                label: node.collapsed ? tEditor("expand") : tEditor("collapse"),
                icon: node.collapsed ? "▸" : "▾",
                hint: tm("space"),
                onSelect: () => useMaps.getState().toggleCollapse(mapId, node.id),
              },
            ]
          : []),
        ...(() => {
          // Whole branch, when it has branches of its own below.
          const c = collapseTargets(map, node.id);
          const entries: MenuEntry[] = [];
          if (c.expand && (c.expand > 1 || !node.collapsed)) entries.push({ type: "item", label: tm("expandBranch"), icon: "▸", onSelect: () => collapseAll(false, node.id) });
          if (c.collapse) entries.push({ type: "item", label: tm("collapseBranch"), icon: "▾", onSelect: () => collapseAll(true, node.id) });
          return entries;
        })(),
        { type: "item", label: tm("connect"), icon: "→", onSelect: () => connectFrom(node.id, screen) },
        { type: "sep" },
        pinItem(node.id),
        { type: "sep" },
        { type: "item", label: wholeTree ? ti("deleteTree") : tEditor("delete"), danger: true, hint: wholeTree ? undefined : "Del", onSelect: () => deleteTopic(node.id, true) },
      ];
    }
    if (target.kind === "shape") {
      const s = shapes[target.id];
      if (!s) return [];
      const def = shapeDef(s.type);
      return [
        { type: "header", label: plainText(s.label) || typeName(s.type), icon: <TechIcon name={def.icon} className="h-3.5 w-3.5" style={{ color: s.color ?? def.color }} /> },
        colorTiles(DIAGRAM_COLORS, s.color, (color) => useMaps.getState().updateShape(mapId, s.id, { color })),
        { type: "item", label: tm("edit"), icon: "✎", hint: "Enter", onSelect: () => editElement({ kind: "shape", id: s.id }) },
        { type: "item", label: tm("connect"), icon: "→", onSelect: () => connectFrom(s.id, screen) },
        ...(def.kind === "component" || def.kind === "zone"
          ? [{ type: "item" as const, label: tm("changeType"), icon: "⇄", onSelect: () => setQuickAdd({ screen, world, source: null, retype: s.id }) }]
          : []),
        { type: "item", label: ti("duplicate"), icon: "⧉", hint: `${mod}D`, onSelect: () => duplicate([s.id]) },
        { type: "item", label: tm("copy"), hint: `${mod}C`, onSelect: () => copyItems([s.id]) },
        { type: "sep" },
        pinItem(s.id),
        { type: "sep" },
        { type: "item", label: tEditor("delete"), danger: true, hint: "Del", onSelect: deleteSelection },
      ];
    }
    const edge = map.edges?.[target.id];
    if (!edge) return [];
    const routing = edge.routing ?? "curved";
    return [
      { type: "header", label: `${labelOf(edge.source)} → ${labelOf(edge.target)}` },
      {
        type: "tiles",
        items: (Object.keys(ROUTING_ICONS) as (keyof typeof ROUTING_ICONS)[]).map((r) => ({
          key: r,
          title: ti(r),
          active: routing === r,
          node: (
            <svg viewBox="0 0 24 16" className="h-3.5 w-6 text-slate-600 dark:text-slate-400" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden>
              <path d={ROUTING_ICONS[r]} />
            </svg>
          ),
          onSelect: () => changeEdge(edge.id, { routing: r }),
        })),
      },
      colorTiles(DIAGRAM_COLORS, edge.color === DEFAULT_EDGE_COLOR ? undefined : edge.color, (color) => changeEdge(edge.id, { color })),
      { type: "item", label: tm("editLabel"), icon: "✎", hint: "Enter", onSelect: () => editElement({ kind: "edge", id: edge.id }) },
      { type: "item", label: ti("reverse"), icon: "⇆", onSelect: () => changeEdge(edge.id, { source: edge.target, target: edge.source }) },
      { type: "item", label: ti("animated"), checked: !!edge.animated, onSelect: () => changeEdge(edge.id, { animated: !edge.animated }) },
      {
        type: "item",
        label: ti("dashed"),
        checked: edge.style === "dashed",
        onSelect: () => changeEdge(edge.id, { style: edge.style === "dashed" ? "solid" : "dashed" }),
      },
      { type: "sep" },
      { type: "item", label: tEditor("delete"), danger: true, hint: "Del", onSelect: deleteSelection },
    ];
  };

  const ghost = (id: string) =>
    `${previewing && aiDiff.added.has(id) ? "ai-added" : previewing && aiDiff.changed.has(id) ? "ai-changed" : pinned.has(id) ? "ai-pinned" : ""}${searchOpen && searchActive === id ? " search-hit" : ""}${multiSet.has(id) ? " multi-selected" : ""}`;

  const renderShape = (s: DiagramShape) => {
    const zone = shapeDef(s.type).kind === "zone";
    return (
      <NodeFrame key={s.id} id={s.id} x={s.x} y={s.y} observer={zone ? null : observer} className={`${zone ? "pointer-events-none" : ""} ${ghost(s.id)}`}>
        <ShapeView
          shape={s}
          selected={selection?.kind === "shape" && selection.id === s.id}
          targeted={connect?.target === s.id}
          editing={editing?.kind === "shape" && editing.id === s.id}
          typeName={typeName(s.type)}
          onResizeStart={zone ? onResizeStart : undefined}
          {...sharedProps}
        />
      </NodeFrame>
    );
  };

  const btn = "inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2 2xl:px-3 py-1.5 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:hover:bg-transparent";
  const lbl = "hidden 2xl:inline";
  const toggle = (on: boolean) => `${btn} ${on ? "bg-slate-100 dark:bg-slate-800 font-medium text-slate-900 dark:text-slate-100" : ""}`;
  const empty = Object.keys(shapes).length === 0 && Object.keys(map.nodes).length === 0;
  const anySelected = !!(selection || selectedTopic || multi.length);
  const panelButtonBox = panelTarget && !locked && !previewing && !connect && !editing && !editingTopic ? boxes[panelTarget] : undefined;

  return (
    <ViewportContext value={vp}>
      <div className={`relative h-screen w-screen overflow-hidden bg-slate-50 dark:bg-slate-950 ${presenting ? "presenting" : ""} ${presenting && !controlsAwake ? "cursor-none" : ""} ${previewing ? "ai-preview" : ""}`}>
        <Background gap={24} size={1.2} />
        <div
          ref={surfaceRef}
          className="absolute inset-0"
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes(DRAG_MIME)) {
              e.preventDefault();
              e.dataTransfer.dropEffect = "copy";
            }
          }}
          onDrop={(e) => {
            if (locked) return;
            const type = e.dataTransfer.getData(DRAG_MIME);
            if (!isShapeType(type)) return;
            e.preventDefault();
            addShapeAt(type, toWorld(e.clientX, e.clientY));
          }}
          onContextMenu={openMenu}
          onPointerMove={(e) => {
            lastPointer.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerLeave={() => {
            lastPointer.current = null;
          }}
          onDoubleClick={(e) => {
            if (locked) return;
            const target = e.target as Element;
            if (target.closest("[data-node-id], .nodrag")) return;
            setQuickAdd({ screen: toLocal(e.clientX, e.clientY), world: toWorld(e.clientX, e.clientY), source: null });
          }}
        >
          <PanZoomPane
            viewportRef={viewportRef}
            hidden={!fitted}
            getNodePosition={getNodePosition}
            isNodeDraggable={locked ? () => false : undefined}
            onNodeClick={locked ? undefined : onNodeClick}
            onNodeDragStart={locked ? undefined : onNodeDragStart}
            onNodeDoubleClick={locked ? undefined : onNodeDoubleClick}
            onNodeDrag={locked ? undefined : onNodeDrag}
            onNodeDragEnd={onNodeDragEnd}
            onPaneClick={locked ? undefined : onPaneClick}
            onMarquee={locked ? undefined : onMarquee}
          >
            {ordered.zones.map(renderShape)}
            <MindEdges map={map} layout={layout} />
            <DiagramEdges
              edges={edges}
              boxes={boxes}
              selectedId={selection?.kind === "edge" ? selection.id : null}
              editingId={editing?.kind === "edge" ? editing.id : null}
              pending={connect && boxes[connect.source] ? { from: boxes[connect.source], to: connect.to } : null}
              onSelect={selectEdge}
              onEdit={editEdge}
              onEditDone={onEdgeEditDone}
            />
            {ordered.others.map(renderShape)}
            {Object.entries(layout).map(([id, b]) => {
              const n = map.nodes[id];
              return (
                <NodeFrame key={id} id={id} x={b.x} y={b.y} observer={observer} className={ghost(id)}>
                  <div className={`group relative rounded-2xl ${connect?.target === id ? "ring-2 ring-sky-300 ring-offset-4" : ""}`}>
                    <MindNodeView
                      id={id}
                      mapId={mapId}
                      text={n.text}
                      icon={n.icon}
                      depth={b.depth}
                      side={b.side}
                      color={b.color}
                      childCount={n.children.length}
                      collapsed={!!n.collapsed}
                    />
                    <Handles id={id} visible={topicId === id} onConnectStart={onConnectStart} title={t("connectTitle")} sides={["top", "bottom"]} />
                  </div>
                </NodeFrame>
              );
            })}
            {panelButtonBox && (
              <button
                type="button"
                title={t("openPanel")}
                aria-label={t("openPanel")}
                aria-expanded={panelFor === panelTarget}
                onClick={() => setPanelFor((cur) => (cur === panelTarget ? null : panelTarget))}
                className={`nodrag absolute z-20 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white dark:border-slate-900 shadow-md transition-colors ${
                  panelFor === panelTarget ? "bg-sky-600 text-white" : "bg-white text-slate-600 hover:bg-sky-50 hover:text-sky-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                }`}
                style={{ left: panelButtonBox.x + panelButtonBox.w - 10, top: panelButtonBox.y - 14 }}
              >
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round">
                  <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
                  <circle cx="16" cy="7" r="2" />
                  <circle cx="10" cy="17" r="2" />
                </svg>
              </button>
            )}
          </PanZoomPane>

          {quickAdd && !locked && (
            <QuickAdd
              x={quickAdd.screen.x}
              y={quickAdd.screen.y}
              onClose={() => setQuickAdd(null)}
              accept={(() => {
                const kind = quickAdd.retype && shapes[quickAdd.retype] ? shapeDef(shapes[quickAdd.retype].type).kind : null;
                return kind ? (type: ShapeType) => shapeDef(type).kind === kind : undefined;
              })()}
              onPick={(type) => {
                const old = quickAdd.retype ? shapes[quickAdd.retype] : undefined;
                if (old) {
                  // A label still equal to the old type's name follows the new type.
                  const patch: Partial<DiagramShape> = { type, color: undefined };
                  if (!old.label || old.label === typeName(old.type)) patch.label = typeName(type);
                  useMaps.getState().updateShape(mapId, old.id, patch);
                } else addShapeAt(type, quickAdd.world, quickAdd.source);
                setQuickAdd(null);
              }}
            />
          )}

          {menu && !locked && <ContextMenu x={menu.screen.x} y={menu.screen.y} entries={menu.entries} onClose={closeMenu} />}
        </div>

        {presenting ? (
          <div
            className={`absolute bottom-4 right-4 z-10 flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 p-1 shadow-sm backdrop-blur transition-opacity duration-300 ${
              controlsAwake ? "opacity-100" : "pointer-events-none opacity-0"
            }`}
          >
            <button className={btn} title={`${fullscreen ? tEditor("exitFullscreen") : tEditor("fullscreen")} (F)`} onClick={toggleFullscreen}>
              {fullscreen ? tEditor("exitFullscreen") : tEditor("fullscreen")}
            </button>
            <button className={btn} onClick={stopPresenting}>
              {tEditor("exitPresentation")}
            </button>
          </div>
        ) : (
          <>
        {empty && fitted && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="max-w-sm text-center">
              <TechIcon name="workflow" className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
              <p className="mt-3 font-medium text-slate-500 dark:text-slate-400">{t("emptyTitle")}</p>
              <p className="mt-1 text-sm text-slate-400 dark:text-slate-500">{t("emptyText")}</p>
            </div>
          </div>
        )}

        <Controls onFit={() => fitView(300)} labels={{ zoomIn: tEditor("zoomIn"), zoomOut: tEditor("zoomOut"), fit: tEditor("centerTitle") }} />
        {showMiniMap && (
          <MiniMap content={boundsOf(Object.values(boxes))}>{(px) => <BoardScene map={map} layout={layout} boxes={boxes} px={px} />}</MiniMap>
        )}

        <Panel position="top-left">
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 p-1 shadow-sm backdrop-blur">
            <Link href="/" className={btn} title={tEditor("myMaps")} aria-label={tEditor("myMaps")}>
              <ToolIcon>
                <rect x="3" y="3" width="7" height="7" rx="1" />
                <rect x="14" y="3" width="7" height="7" rx="1" />
                <rect x="3" y="14" width="7" height="7" rx="1" />
                <rect x="14" y="14" width="7" height="7" rx="1" />
              </ToolIcon>
              <span className={lbl}>{tEditor("maps")}</span>
            </Link>
            <div className="mx-0.5 h-5 w-px bg-slate-200 dark:bg-slate-700" />
            {renaming ? (
              <input
                autoFocus
                defaultValue={title}
                className="w-40 rounded-md border border-sky-400 xl:w-56 px-2 py-1 text-sm font-semibold outline-none"
                onBlur={(e) => {
                  const v = e.currentTarget.value.trim();
                  if (v && v !== title) useMaps.getState().renameMap(mapId, v);
                  setRenaming(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                  if (e.key === "Escape") setRenaming(false);
                }}
              />
            ) : (
              <button className="max-w-36 truncate rounded-md px-2 py-1 text-sm font-semibold xl:max-w-60 text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800" title={t("renameTitle")} onClick={() => setRenaming(true)}>
                {title}
              </button>
            )}
          </div>
        </Panel>

        {paletteOpen && !previewing && (
          <Panel position="top-left" style={{ top: 68, bottom: 120 }}>
            <Palette onPick={addFromPalette} />
          </Panel>
        )}

        <Panel position="top-center">
          <div className="relative flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 p-1 shadow-sm backdrop-blur">
            <button className={toggle(searchOpen)} title={tSearch("buttonTitle")} aria-label={tSearch("button")} aria-expanded={searchOpen} onClick={() => setSearchOpen((v) => !v)}>
              <ToolIcon>
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </ToolIcon>
            </button>
            {searchOpen && (
              <div className="absolute left-1/2 top-full mt-2 -translate-x-1/2">
                <BoardSearch items={searchItems} onActive={onSearchActive} onPick={onSearchPick} onClose={() => setSearchOpen(false)} />
              </div>
            )}
            <div className="mx-0.5 h-5 w-px bg-slate-200 dark:bg-slate-700" />
            <button className={toggle(paletteOpen)} title={t("componentsTitle")} onClick={() => setPaletteOpen((v) => !v)}>
              {t("components")}
            </button>
            <button className={toggle(snapOn)} title={t("snapTitle")} onClick={() => setSnapOn((v) => !v)}>
              {t("snap")}
            </button>
            <div className="mx-0.5 h-5 w-px bg-slate-200 dark:bg-slate-700" />
            <button className={btn} disabled={!canUndo || previewing} title={tEditor("undoTitle")} aria-label={tEditor("undo")} onClick={() => stepHistory("undo")}>
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M9 14 4 9l5-5" />
                <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
              </svg>
            </button>
            <button className={btn} disabled={!canRedo || previewing} title={tEditor("redoTitle")} aria-label={tEditor("redo")} onClick={() => stepHistory("redo")}>
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="m15 14 5-5-5-5" />
                <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
              </svg>
            </button>
            <div className="mx-0.5 h-5 w-px bg-slate-200 dark:bg-slate-700" />
            <button className={btn} disabled={!anySelected} title={tEditor("deleteTitle")} aria-label={tEditor("delete")} onClick={deleteSelection}>
              <ToolIcon>
                <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />
              </ToolIcon>
              <span className={lbl}>{tEditor("delete")}</span>
            </button>
            <button className={btn} title={tEditor("reorganizeTitle")} aria-label={tEditor("reorganize")} onClick={() => useMaps.getState().resetLayout(mapId)}>
              <ToolIcon>
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <path d="M3 9h18M9 21V9" />
              </ToolIcon>
              <span className={lbl}>{tEditor("reorganize")}</span>
            </button>
            <button className={btn} disabled={previewing || !collapsible.expand} title={tEditor("expandAllTitle")} aria-label={tEditor("expandAll")} onClick={() => collapseAll(false)}>
              <ToolIcon>
                <path d="m7 15 5 5 5-5M7 9l5-5 5 5" />
              </ToolIcon>
            </button>
            <button className={btn} disabled={previewing || !collapsible.collapse} title={tEditor("collapseAllTitle")} aria-label={tEditor("collapseAll")} onClick={() => collapseAll(true)}>
              <ToolIcon>
                <path d="m7 20 5-5 5 5M7 4l5 5 5-5" />
              </ToolIcon>
            </button>
            <button className={btn} title={tEditor("centerTitle")} aria-label={tEditor("center")} onClick={() => fitView(300)}>
              <ToolIcon>
                <path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3" />
                <circle cx="12" cy="12" r="3" />
              </ToolIcon>
              <span className={lbl}>{tEditor("center")}</span>
            </button>
            <button
              className={toggle(showMiniMap)}
              title={t("minimapTitle")}
              aria-label={t("minimap")}
              onClick={() => setShowMiniMap((v) => !v)}
            >
              <ToolIcon>
                <path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z" />
                <path d="M9 4v14M15 6v14" />
              </ToolIcon>
              <span className={lbl}>{t("minimap")}</span>
            </button>
            <div className="mx-0.5 h-5 w-px bg-slate-200 dark:bg-slate-700" />
            <button className={btn} disabled={previewing} title={tEditor("presentTitle")} aria-label={tEditor("present")} onClick={startPresenting}>
              <ToolIcon>
                <rect x="2" y="4" width="20" height="13" rx="2" />
                <path d="m10 8 5 2.5-5 2.5z" />
                <path d="M8 21h8M12 17v4" />
              </ToolIcon>
              <span className={lbl}>{tEditor("present")}</span>
            </button>
            <div className="mx-0.5 h-5 w-px bg-slate-200 dark:bg-slate-700" />
            <button
              data-ai-toggle
              className={`${btn} font-medium text-violet-700 dark:text-violet-300 hover:bg-violet-50 dark:hover:bg-violet-950/40`}
              disabled={previewing}
              title={tAI("buttonTitle")}
              onClick={() => (useAI.getState().open ? useAI.getState().closeBar() : useAI.getState().openBar())}
            >
              ✦ {tAI("button")}
              {pinned.size > 0 && (
                <span title={tAI("contextTitle")} className="rounded-full bg-violet-100 dark:bg-violet-900/60 px-1.5 text-[11px] leading-4 text-violet-700 dark:text-violet-300">
                  {pinned.size}
                </span>
              )}
            </button>
          </div>
        </Panel>

        <Panel position="top-right">
          <div className="relative flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 p-1 shadow-sm backdrop-blur">
            <LocaleSwitcher className="border-0 px-2 py-1.5" />
            <ThemeToggle className={`${btn} h-8 2xl:px-2`} />
            <button className={btn} onClick={() => setShowHelp((v) => !v)} title={tEditor("shortcutsTitle")} aria-label={tEditor("shortcuts")}>
              <ToolIcon>
                <rect x="2" y="6" width="20" height="12" rx="2" />
                <path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" />
              </ToolIcon>
              <span className={lbl}>{tEditor("shortcuts")}</span>
            </button>
            <button className={btn} onClick={doPrint} title={tEditor("print")} aria-label={tEditor("print")}>
              <svg viewBox="0 0 24 24" aria-hidden className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 9V2h12v7" />
                <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                <rect x="6" y="14" width="12" height="8" />
              </svg>
            </button>
            <button
              data-export-toggle
              className={btn}
              onClick={() => {
                setExportOpen((v) => !v);
                setJsonOptions(false);
              }}
            >
              {tEditor("export")}
            </button>
            {exportOpen && (
              <div ref={exportMenuRef} className="absolute right-0 top-full z-20 mt-1 w-56 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg">
                <button className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800" onClick={doExportPng}>
                  {tEditor("exportPng")}
                </button>
                <button
                  className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-expanded={hasHistory ? jsonOptions : undefined}
                  onClick={() => {
                    if (hasHistory) return setJsonOptions((v) => !v);
                    exportJson(map, title);
                    setExportOpen(false);
                  }}
                >
                  {tEditor("exportJson")}
                </button>
                {hasHistory && jsonOptions && (
                  <div className="space-y-2 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 px-3 py-2">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-400" title={tEditor("exportHistoryTitle")}>
                      <input type="checkbox" className="accent-violet-600" checked={exportHistory} onChange={(e) => setExportHistory(e.target.checked)} />
                      {tEditor("exportHistory")}
                    </label>
                    <button
                      className="w-full rounded-md bg-violet-600 px-2 py-1 text-xs font-medium text-white hover:bg-violet-700"
                      onClick={() => {
                        exportJson(map, title, exportHistory ? useHistory.getState().boards[mapId] : undefined);
                        setExportOpen(false);
                      }}
                    >
                      {tEditor("download")}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </Panel>

        {showHelp ? (
          <Panel position="top-right" style={{ top: 68 }}>
            <div className="w-80 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 text-sm shadow-lg">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="font-semibold text-slate-900 dark:text-slate-100">{tShortcuts("heading")}</h2>
                <button className="text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300" aria-label={tShortcuts("close")} onClick={() => setShowHelp(false)}>
                  ✕
                </button>
              </div>
              <ul className="space-y-1.5 text-slate-600 dark:text-slate-400">
                {SHORTCUTS.map((k) => (
                  <li key={k} className="flex justify-between gap-3">
                    <kbd className="shrink-0 rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-xs text-slate-700 dark:text-slate-300">{tShortcuts(`items.${k}.key`)}</kbd>
                    <span className="text-right">{tShortcuts(`items.${k}.action`)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </Panel>
        ) : (
          !previewing && !menu && (selectedEdge || (panelTarget && panelFor === panelTarget)) && (
            <Panel position="top-right" style={{ top: 68 }}>
              {selectedTopic ? (
                <NodeInspector
                  key={selectedTopic.id}
                  node={selectedTopic}
                  color={layout[selectedTopic.id]?.color ?? "#1e293b"}
                  onText={(text) => useMaps.getState().updateText(mapId, selectedTopic.id, text)}
                  onIcon={(icon) => useMaps.getState().setIcon(mapId, selectedTopic.id, icon)}
                  onColor={(color) => useMaps.getState().setColor(mapId, selectedTopic.id, color)}
                  onAddChild={() => {
                    const id = useMaps.getState().addChild(mapId, selectedTopic.id, newTopic);
                    if (id) useEditor.getState().startEdit(id);
                  }}
                  onAddSibling={() => {
                    const id = useMaps.getState().addSibling(mapId, selectedTopic.id, newTopic);
                    if (id) useEditor.getState().startEdit(id);
                  }}
                  onToggleCollapse={() => useMaps.getState().toggleCollapse(mapId, selectedTopic.id)}
                  onDelete={() => deleteTopic(selectedTopic.id, true)}
                />
              ) : selectedShape ? (
                <ShapeInspector
                  key={selectedShape.id}
                  shape={selectedShape}
                  onChange={(patch) => useMaps.getState().updateShape(mapId, selectedShape.id, patch)}
                  onDuplicate={() => duplicate([selectedShape.id])}
                  onDelete={deleteSelection}
                />
              ) : (
                selectedEdge && (
                  <EdgeInspector
                    key={selectedEdge.id}
                    edge={selectedEdge}
                    sourceLabel={labelOf(selectedEdge.source)}
                    targetLabel={labelOf(selectedEdge.target)}
                    onChange={(patch) => changeEdge(selectedEdge.id, patch)}
                    onDelete={deleteSelection}
                  />
                )
              )}
              <QuickActions mapId={mapId} subject={aiSubject} getContext={aiContext} />
            </Panel>
          )
        )}

        <CommandBar mapId={mapId} getContext={aiContext} />
        <ReviewBar />
          </>
        )}
      </div>
    </ViewportContext>
  );
}

/** Toolbar icon: a 16px stroked SVG. */
function ToolIcon({ children }: { children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

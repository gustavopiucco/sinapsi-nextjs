"use client";

import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { create, useStore } from "zustand";
import { collapseTargets, getTitle, useEditor, useMaps } from "@/lib/store";
import { exportJson, exportPng, printDiagram } from "@/lib/export";
import { computeLayout, navigateTree, treeRoots, type LayoutBox } from "@/lib/layout";
import { colorOf, DIAGRAM_COLORS, iconOf, isNodeType, MIN_SIZE, shapeDef, ZONE_SIZE, type NodeType } from "@/lib/diagram/catalog";
import { adaptInk, BRANCH_COLORS } from "@/lib/colors";
import { contains, intersects, type Box, type Pt } from "@/lib/diagram/geometry";
import { attachError, estimateSize, isZone, kindOf, rootPosition, topNodes } from "@/lib/nodes";
import { isTopic, TOPIC, type BoardNode, type DiagramEdge, type MindMap } from "@/lib/types";
import type { NodeInit } from "@/lib/store";
import { Link } from "@/i18n/navigation";
import LocaleSwitcher from "@/components/LocaleSwitcher";
import ThemeToggle from "@/components/ThemeToggle";
import { PanZoomPane, type SelectModifiers, type WorldRect } from "@/components/canvas/PanZoomPane";
import { MiniMap } from "@/components/canvas/MiniMap";
import { BoardScene } from "@/components/BoardPreview";
import { ContextMenu, type MenuEntry } from "@/components/canvas/ContextMenu";
import { Background, Controls, Panel } from "@/components/canvas/widgets";
import { NodeFrame, useMeasuredSizes } from "@/components/canvas/NodeFrame";
import { RESIZE_CURSOR, ResizeHandles, type ResizeDir } from "@/components/canvas/ResizeHandles";
import { boundsOf, createViewport, ViewportContext } from "@/components/canvas/viewport";
import { MindNodeView } from "@/components/editor/MindNodeView";
import { MindEdges } from "@/components/editor/MindEdges";
import { Handles, ShapeView, type ShapeViewProps } from "./ShapeView";
import { DiagramEdges } from "./DiagramEdges";
import { DRAG_MIME, Palette, QuickAdd } from "./Palette";
import { EdgeInspector, NodeInspector, ShapeInspector } from "./Inspector";
import { TechIcon } from "@/components/icons";
import { BoardSearch, type SearchItem } from "./BoardSearch";
import { BoardSwitcher } from "./BoardSwitcher";
import { contextOf, useAI } from "@/lib/ai/client";
import { beginStep, endStep, loadHistory, redo, undo, useCanRedo, useCanUndo, useHistory } from "@/lib/history";
import { CommandBar, QuickActions, ReviewBar, type AIContext, type AISubject } from "@/components/ai/CommandBar";
import { DEFAULT_EDGE_COLOR } from "./DiagramEdges";
import { plainText } from "@/lib/richtext";
import { clipFromEvent, peekClip, readClip, writeClip, type BoardClip } from "@/lib/clipboard";

const FIT = { padding: 0.25, maxZoom: 1 };
const GRID = 12;
const snap = (v: number) => Math.round(v / GRID) * GRID;


const SHORTCUTS = ["search", "undo", "redo", "tab", "enter", "shiftEnter", "f2", "doubleClick", "middleClick", "delete", "space", "arrows", "connect", "select", "shiftClick", "selectAll", "duplicate", "copyPaste", "rightClick", "esc", "drag", "zoom"] as const;

/** Selected connection. Nodes (of every type) use the `useEditor` store, shared with the topic view. */
type Selection = { kind: "edge"; id: string } | null;

/** Ephemeral board UI state (not persisted). */
const useBoardUI = create<{
  selection: Selection;
  editing: Selection;
  /** Several nodes selected together (two or more; one is a regular selection). */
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

// A node, a connection and a multiple selection (`multi`) are never selected at the same time.
const selectNode = (id: string | null) => {
  useBoardUI.setState({ selection: null, editing: null, multi: [] });
  useEditor.getState().select(id);
};
/** Starts editing a node's text in place (`seed`: the first key typed, for topics). */
const editNode = (id: string, seed?: string) => {
  useBoardUI.setState({ selection: null, editing: null, multi: [] });
  useEditor.getState().startEdit(id, seed);
};
const selectEdgeOnly = (id: string) => {
  useEditor.setState({ selectedId: null, editing: null });
  useBoardUI.getState().select({ kind: "edge", id });
};
const editEdgeOnly = (id: string) => {
  useEditor.setState({ selectedId: null, editing: null });
  useBoardUI.getState().edit({ kind: "edge", id });
};
const clearSelection = () => {
  useEditor.setState({ selectedId: null, editing: null });
  useBoardUI.setState({ selection: null, editing: null, multi: [] });
};

/** Selects nodes together; one falls back to the single selection, none clears it. */
const selectMany = (ids: string[]) => {
  if (ids.length <= 1) return ids[0] ? selectNode(ids[0]) : clearSelection();
  useEditor.setState({ selectedId: null, editing: null });
  useBoardUI.setState({ selection: null, editing: null, multi: ids });
};

/** The selected nodes (not connections). */
const selectedIds = (): string[] => {
  const ui = useBoardUI.getState();
  if (ui.multi.length) return ui.multi;
  const id = useEditor.getState().selectedId;
  return id ? [id] : [];
};

const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((id, i) => id === b[i]);

/** Copied or duplicated nodes (see `BoardClip`; copies go on the system clipboard, `lib/clipboard.ts`). */
type Snapshot = BoardClip;

/** Whether a node has no parent on the board (it is placed freely, with its tree around it). */
const isRootIn = (map: MindMap, id: string) => {
  const p = map.nodes[id]?.parentId;
  return !p || !map.nodes[p];
};

/**
 * What the clipboard holds for the context menu: compatible elements, nothing compatible (read and
 * checked), "unknown" (it can't be read without asking: read on click) or "checking" (being read).
 */
type ClipState = BoardClip | null | "unknown" | "checking";

/** What a right click landed on. */
type MenuTarget = { kind: "canvas" } | { kind: "multi" } | { kind: "node" | "edge"; id: string };

/** How a line drawn from a node ends: a connection, or the node hung under the target (`attach`). */
type LinkMode = "connect" | "attach";

/** Quick-create buttons at the top of the canvas menu. */
const QUICK_CREATE: NodeType[] = [TOPIC, "component", "note", "text", "zone", "code"];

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
  const selectedId = useEditor((s) => s.selectedId);
  const editingNode = useEditor((s) => s.editing);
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
  /** The quick board switcher (modal to open another board without going back to the list). */
  const [switcherOpen, setSwitcherOpen] = useState(false);
  /** Search result being looked at (outlined on the canvas). */
  const [searchActive, setSearchActive] = useState<string | null>(null);
  /** Presentation mode: only the board is shown, read-only. */
  const [presenting, setPresenting] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  /** Presentation controls are shown while the mouse moves, then fade out. */
  const [controlsAwake, setControlsAwake] = useState(true);
  const [renaming, setRenaming] = useState(false);
  const [connect, setConnect] = useState<{ source: string; to: Pt; target: string | null; mode: LinkMode } | null>(null);
  /**
   * Element picker at a point: creates an element (connected to `source`, or as a child of `parent`),
   * or turns `retype` into the picked type.
   */
  const [quickAdd, setQuickAdd] = useState<{ screen: Pt; world: Pt; source: string | null; parent?: string; retype?: string } | null>(null);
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
    // Selecting or editing a single node (from anywhere) ends a multiple selection.
    const offMulti = useEditor.subscribe((s) => {
      if (s.selectedId && useBoardUI.getState().multi.length) useBoardUI.setState({ multi: [] });
    });
    return () => {
      offEditor();
      offBoard();
      offMulti();
    };
  }, []);
  /** The menu the clipboard check that is running belongs to. */
  const menuToken = useRef<object | null>(null);
  const closeMenu = useCallback(() => {
    menuToken.current = null;
    setMenu(null);
  }, []);
  /** Last pointer position over the board (client px), where ⌘V pastes. */
  const lastPointer = useRef<Pt | null>(null);
  /** Routing/style of the last edited connection, reused for new ones. */
  const [edgeDefaults, setEdgeDefaults] = useState<Partial<DiagramEdge>>({});
  const t = useTranslations("diagram");
  const tEditor = useTranslations("editor");
  const tShortcuts = useTranslations("shortcuts");
  const tAI = useTranslations("ai");
  const tm = useTranslations("diagram.menu");
  const locale = useLocale();
  const ti = useTranslations("diagram.inspector");
  const tDefaults = useTranslations("defaults");
  const tSearch = useTranslations("search");
  const newTopic = tDefaults("newTopic");

  const nodes = useMemo(() => map?.nodes ?? {}, [map?.nodes]);
  const edges = useMemo(() => Object.values(map?.edges ?? {}), [map?.edges]);
  const typeName = useCallback(
    (type: string) => (type === TOPIC ? tSearch("topic") : isNodeType(type) ? t(`shapes.${type}`) : type),
    [t, tSearch],
  );

  // ---- Geometry: every node's box, from its position (roots) or its tree's layout (children) ----
  const layout = useMemo(() => (map ? computeLayout(map, sizes) : {}), [map, sizes]);
  const boxes = useMemo(() => {
    const out: Record<string, Box> = {};
    for (const [id, b] of Object.entries(layout)) out[id] = { x: b.x, y: b.y, w: b.w, h: b.h };
    return out;
  }, [layout]);
  const boxesRef = useRef(boxes);
  const layoutRef = useRef(layout);
  const sizesRef = useRef(sizes);
  useEffect(() => {
    boxesRef.current = boxes;
    layoutRef.current = layout;
    sizesRef.current = sizes;
  }, [boxes, layout, sizes]);
  /** Whether a shown node has its rendered size (zones have their own size and are never measured). */
  const measured = useCallback((id: string) => !!sizes[id] || isZone(nodes[id]), [sizes, nodes]);

  // Zones behind (largest first), then the other elements, then the topics.
  const ordered = useMemo(() => {
    const list = Object.keys(layout).map((id) => nodes[id]).filter(Boolean);
    const area = (n: BoardNode) => (n.w ?? 0) * (n.h ?? 0);
    return {
      zones: list.filter((n) => isZone(n)).sort((a, b) => area(b) - area(a)),
      others: list.filter((n) => !isZone(n) && !isTopic(n)),
      topics: list.filter((n) => isTopic(n)),
    };
  }, [layout, nodes]);

  // ---- Search ----
  const searchItems = useMemo<SearchItem[]>(
    () =>
      Object.values(nodes).map((n) => {
        if (isTopic(n)) return { id: n.id, title: plainText(n.text), typeName: typeName(TOPIC), icon: n.icon ?? "lightbulb", color: n.color };
        // A description is rich text; a code block's detail is its code.
        const detail = n.detail && (kindOf(n) === "code" ? n.detail : plainText(n.detail));
        return { id: n.id, title: plainText(n.text), detail, typeName: typeName(n.type), icon: iconOf(n), color: colorOf(n) };
      }),
    [nodes, typeName],
  );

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

  /** The topmost collapsed ancestor of a node (what's shown in its place), or null if the node is visible. */
  const hiddenBy = useCallback(
    (id: string) => {
      let shown: string | null = null;
      for (let p = nodes[id]?.parentId; p && nodes[p]; p = nodes[p].parentId) if (nodes[p].collapsed) shown = p;
      return shown;
    },
    [nodes],
  );
  const onSearchActive = useCallback(
    (id: string | null) => {
      // Just looking: show (and outline) the collapsed branch that holds the node, without expanding it.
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
      if (!nodes[id]) return;
      // Open every collapsed branch above the node.
      for (let p = nodes[id].parentId; p && nodes[p]; p = nodes[p].parentId) {
        if (nodes[p].collapsed) useMaps.getState().toggleCollapse(mapId, p, false);
      }
      selectNode(id);
      // A node inside a branch just expanded has no box yet: it's centered once laid out.
      focusOn(id);
    },
    [previewing, mapId, hiddenBy, focusOn],
  );

  useEffect(() => {
    clearSelection();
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
    if (Object.keys(layout).every(measured)) fitView();
  }, [vp, paneWidth, layout, measured, fitView]);

  // ---- AI ----
  const aiContext: AIContext = () => {
    const { width, height } = vp.get();
    const a = vp.screenToWorld({ x: leftInset, y: 0 });
    const b = vp.screenToWorld({ x: width, y: height });
    const multi = useBoardUI.getState().multi;
    const sel = useEditor.getState().selectedId ?? useBoardUI.getState().selection?.id;
    return { boxes: boxesRef.current, selection: multi.length ? multi : sel ? [sel] : [], view: { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y } };
  };
  // A board created with AI (new-board chooser) runs its request once the view is placed, so the
  // AI builds in the visible area. Deferred a tick: a mount undone at once (Strict Mode) keeps it queued.
  useEffect(() => {
    if (!fitted) return;
    const timer = setTimeout(() => {
      const prompt = useAI.getState().takePending(mapId);
      if (prompt) void useAI.getState().run(mapId, { ...aiContext(), prompt, images: [], locale });
    });
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapId, fitted]);

  // ---- Expand / collapse all ----
  /** After expanding/collapsing all, what to fit once the new layout is measured: the board, or a subtree's top. */
  const refit = useRef<{ scope?: string } | null>(null);
  const collapseAll = useCallback(
    (collapsed: boolean, scopeId?: string) => {
      const store = useMaps.getState();
      store.setCollapsedAll(mapId, collapsed, scopeId);
      // A selected node that got hidden hands the selection to the branch now shown in its place.
      const nodes = store.maps[mapId]?.nodes ?? {};
      const sel = useEditor.getState().selectedId;
      if (sel && nodes[sel]) {
        let shown: string | null = null;
        for (let p = nodes[sel].parentId; p && nodes[p]; p = nodes[p].parentId) if (nodes[p].collapsed) shown = p;
        if (shown) selectNode(shown);
      }
      refit.current = { scope: scopeId };
    },
    [mapId],
  );
  useEffect(() => {
    const pending = refit.current;
    if (!pending || !Object.keys(layout).every(measured)) return;
    refit.current = null;
    if (!pending.scope) return fitView(300);
    // A subtree: fit its visible nodes (the layout only holds visible ones).
    const ids: string[] = [];
    for (const stack = [pending.scope]; stack.length; ) {
      const id = stack.pop()!;
      if (!layout[id]) continue;
      ids.push(id);
      stack.push(...(nodes[id]?.children ?? []));
    }
    const b = boundsOf(ids.map((id) => boxes[id]));
    if (b) vp.fitBounds(b, { ...FIT, duration: 300 });
  }, [layout, measured, boxes, nodes, fitView, vp]);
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
  /**
   * Creates a node of `type`: centered on `center`, or as the last child of `parentId`; connected from
   * `connectFrom` when given.
   */
  const addShapeAt = useCallback(
    (type: NodeType, center: Pt, connectFrom?: string | null, parentId?: string) => {
      const store = useMaps.getState();
      let id: string | null;
      if (type === TOPIC) {
        id = parentId ? store.addChild(mapId, parentId, newTopic) : store.addTree(mapId, tDefaults("rootTopic"), { x: snap(center.x), y: snap(center.y) });
      } else {
        const kind = shapeDef(type).kind;
        const base: NodeInit = { type, text: typeName(type) };
        if (kind === "note") base.text = "";
        if (kind === "code") {
          base.text = t("defaults.codeFile");
          base.detail = t("defaults.code");
        }
        if (kind === "zone") Object.assign(base, ZONE_SIZE);
        if (parentId) {
          id = store.addNode(mapId, base, parentId);
        } else {
          const size = estimateSize(base, 0);
          id = store.addNode(mapId, { ...base, x: snap(center.x - size.w / 2), y: snap(center.y - size.h / 2) });
        }
      }
      if (!id) return;
      if (connectFrom) store.addEdge(mapId, connectFrom, id, edgeDefaults);
      const kind = kindOf({ type });
      if (kind === "topic" || kind === "note" || kind === "text") editNode(id);
      else selectNode(id);
    },
    [mapId, t, tDefaults, typeName, newTopic, edgeDefaults],
  );

  /** Nearest point to `c` (spiralling out) where an element of `type` doesn't overlap anything but zones. */
  const freeSpot = (type: NodeType, c: Pt): Pt => {
    if (shapeDef(type).kind === "zone") return c;
    const size = estimateSize({ type, text: typeName(type) }, 0);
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
  const addFromPalette = (type: NodeType) => addShapeAt(type, freeSpot(type, viewCenter()));

  /**
   * Turns a node into another type, keeping its id, text, icon, children and connections. A root keeps its box
   * where it is (topics are placed by their center, other nodes by their corner).
   */
  const convertNode = useCallback(
    (id: string, type: NodeType) => {
      const n = useMaps.getState().maps[mapId]?.nodes[id];
      if (!n || type === n.type) return;
      const kind = kindOf({ type });
      const patch: Partial<BoardNode> = { type, color: undefined };
      // A text still equal to the old type's name (or empty) follows the new type.
      if (!n.text || n.text === typeName(n.type) || (isTopic(n) && n.text === newTopic)) {
        patch.text = kind === "topic" ? newTopic : kind === "note" ? "" : typeName(type);
      }
      // A code block's detail is its code: it doesn't carry over to or from other types.
      if ((kind === "code") !== (kindOf(n) === "code")) patch.detail = undefined;
      // Sizes, backgrounds and a topic's look are the old type's: a zone gets the default size, the others their natural one.
      Object.assign(patch, kind === "zone" ? ZONE_SIZE : { w: undefined, h: undefined }, { bg: undefined, iconBg: undefined, fill: undefined, ink: undefined, border: undefined });
      const box = boxesRef.current[id];
      if (!n.parentId && box) Object.assign(patch, rootPosition(type, box, estimateSize({ ...n, ...patch } as BoardNode, 0)));
      useMaps.getState().updateNode(mapId, id, patch);
    },
    [mapId, typeName, newTopic],
  );

  /** Copies nodes (with their subtrees), plus the connections between them. */
  const snapshot = useCallback(
    (ids: string[]): Snapshot | null => {
      const current = useMaps.getState().maps[mapId];
      if (!current) return null;
      const boxes = boxesRef.current;
      const layout = layoutRef.current;
      const tops = topNodes(current.nodes, ids);
      const nodes: BoardNode[] = [];
      const shown: Box[] = [];
      for (const top of tops) {
        const box = layout[top];
        const side = box?.side;
        for (const stack = [top]; stack.length; ) {
          const id = stack.pop()!;
          const n = current.nodes[id];
          if (!n) continue;
          stack.push(...n.children);
          if (boxes[id]) shown.push(boxes[id]);
          const copy: BoardNode = { ...n, children: [...n.children] };
          if (id === top) {
            // The top becomes a root, placed where its box is.
            copy.parentId = null;
            delete copy.side;
            delete copy.offset;
            Object.assign(copy, box ? rootPosition(n.type, box, box) : { x: n.x ?? 0, y: n.y ?? 0 });
          } else if (n.parentId === top && !isRootIn(current, top) && (side === "left" || side === "right")) {
            // A branch keeps the side it grew on.
            copy.side = side;
          }
          nodes.push(copy);
        }
      }
      const inside = new Set(nodes.map((n) => n.id));
      const edges = Object.values(current.edges ?? {}).filter((e) => inside.has(e.source) && inside.has(e.target)).map((e) => ({ ...e }));
      const bounds = boundsOf(shown);
      if (!bounds || !nodes.length) return null;
      return { nodes, tops, edges, bounds };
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
        ...(tops.has(n.id) ? { x: (n.x ?? 0) + delta.x, y: (n.y ?? 0) + delta.y } : {}),
      }));
      const edges = snap.edges.map((e) => ({ ...e, id: crypto.randomUUID(), source: fresh(e.source), target: fresh(e.target) }));
      useMaps.getState().addElements(mapId, { nodes, edges });
      selectMany(snap.tops.map(fresh));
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
  /** Copies nodes to the system clipboard (from a ⌘C `copy` event, or a menu), to paste in any tab or board. */
  const copyItems = useCallback(
    (ids: string[], event?: ClipboardEvent) => {
      const snap = snapshot(ids);
      if (snap) writeClip(snap, event);
    },
    [snapshot],
  );
  /** Pastes copied items (from any board) centered on `at` (world), or next to where they were copied from. */
  const paste = useCallback(
    (clip: BoardClip, at?: Pt) => {
      const b = clip.bounds;
      const delta = at ? { x: snap(at.x - (b.x + b.w / 2)), y: snap(at.y - (b.y + b.h / 2)) } : { x: 24, y: 24 };
      insertSnapshot(clip, delta);
    },
    [insertSnapshot],
  );

  /** Deletes a node with its subtree (a root with children, after confirmation) and selects a neighbor. */
  const deleteNode = useCallback(
    (id: string, confirmTree: boolean) => {
      const current = useMaps.getState().maps[mapId];
      const node = current?.nodes[id];
      if (!node) return;
      if (isRootIn(current, id) && node.children.length && confirmTree && !window.confirm(t("confirmDeleteTree"))) return;
      const parent = node.parentId ? current.nodes[node.parentId] : undefined;
      const idx = parent ? parent.children.indexOf(id) : -1;
      const next = parent ? (parent.children[idx + 1] ?? parent.children[idx - 1] ?? parent.id) : null;
      useMaps.getState().deleteNode(mapId, id);
      selectNode(next);
    },
    [mapId, t],
  );

  /** Deletes several nodes (with their subtrees) as one undo step. */
  const deleteMany = useCallback(
    (ids: string[]) => {
      const current = useMaps.getState().maps[mapId];
      if (!current) return;
      const tops = topNodes(current.nodes, ids);
      if (tops.some((id) => isRootIn(current, id) && current.nodes[id].children.length) && !window.confirm(t("confirmDeleteTree"))) return;
      useMaps.getState().deleteElements(mapId, tops);
      clearSelection();
    },
    [mapId, t],
  );

  const deleteSelection = useCallback(() => {
    const multi = useBoardUI.getState().multi;
    if (multi.length) return deleteMany(multi);
    const node = useEditor.getState().selectedId;
    if (node) return deleteNode(node, true);
    const sel = useBoardUI.getState().selection;
    if (!sel) return;
    useMaps.getState().deleteElements(mapId, [], [sel.id]);
    clearSelection();
  }, [mapId, deleteNode, deleteMany]);

  // ---- Undo / redo ----
  const canUndo = useCanUndo(mapId);
  const canRedo = useCanRedo(mapId);
  const stepHistory = useCallback(
    (dir: "undo" | "redo") => {
      if (!(dir === "undo" ? undo : redo)(mapId)) return;
      // Drop a selection whose element the step removed.
      const current = useMaps.getState().maps[mapId];
      const node = useEditor.getState().selectedId;
      if (node && !current?.nodes[node]) selectNode(null);
      const sel = useBoardUI.getState().selection;
      if (sel && !current?.edges?.[sel.id]) clearSelection();
      const multi = useBoardUI.getState().multi;
      const kept = multi.filter((id) => current?.nodes[id]);
      if (kept.length !== multi.length) selectMany(kept);
    },
    [mapId],
  );

  // ---- Dragging (a root carries its tree, a zone the roots inside it, a child its subtree; a multiple selection moves together) ----
  /** What a drag moves: roots (by position) and children (by offset), from where they were when it started. */
  const dragGroup = useRef<{ id: string; origin: Pt; positions: Record<string, Pt>; offsets: Record<string, Pt> } | null>(null);
  /** The root positions and child offsets that move with `ids`: a zone carries the roots inside it. */
  const collectGroup = useCallback(
    (ids: string[]) => {
      const current = useMaps.getState().maps[mapId];
      const positions: Record<string, Pt> = {};
      const offsets: Record<string, Pt> = {};
      if (!current) return { positions, offsets };
      const boxes = boxesRef.current;
      const roots = new Set<string>();
      const children: string[] = [];
      for (const id of topNodes(current.nodes, ids)) {
        if (isRootIn(current, id)) roots.add(id);
        else children.push(id);
      }
      for (const id of [...roots]) {
        if (!isZone(current.nodes[id]) || !boxes[id]) continue;
        for (const r of treeRoots(current)) if (r !== id && boxes[r] && contains(boxes[id], boxes[r])) roots.add(r);
      }
      const rootOf = (id: string) => {
        let cur = id;
        while (!isRootIn(current, cur)) cur = current.nodes[cur].parentId!;
        return cur;
      };
      for (const id of roots) positions[id] = { x: current.nodes[id].x ?? 0, y: current.nodes[id].y ?? 0 };
      // A child whose tree already moves (its root is carried by a zone) stays where it is in it.
      for (const id of children) if (!roots.has(rootOf(id))) offsets[id] = current.nodes[id].offset ?? { x: 0, y: 0 };
      return { positions, offsets };
    },
    [mapId],
  );
  const getNodePosition = useCallback((id: string) => layoutRef.current[id], []);
  const onNodeDragStart = useCallback(
    (id: string) => {
      dragGroup.current = null;
      const current = useMaps.getState().maps[mapId];
      if (!current?.nodes[id]) return;
      // The whole drag is one undo step.
      beginStep(mapId);
      const origin = layoutRef.current[id];
      // Dragging one of several selected items moves them all.
      const multi = useBoardUI.getState().multi;
      if (multi.includes(id)) {
        if (origin) dragGroup.current = { id, origin: { x: origin.x, y: origin.y }, ...collectGroup(multi) };
        return;
      }
      selectNode(id);
      // A child is moved by its own offset (see onNodeDrag); a root moves with what it carries.
      if (isRootIn(current, id) && origin) dragGroup.current = { id, origin: { x: origin.x, y: origin.y }, ...collectGroup([id]) };
    },
    [mapId, collectGroup],
  );
  const onNodeDragEnd = useCallback(() => endStep(mapId), [mapId]);
  const onNodeDrag = useCallback(
    (id: string, pos: Pt) => {
      const store = useMaps.getState();
      const g = dragGroup.current;
      if (!g || g.id !== id) {
        // A single child: its offset follows the pointer.
        const box = layoutRef.current[id];
        if (box && store.maps[mapId]?.nodes[id]) store.setOffset(mapId, id, { x: pos.x - box.baseX, y: pos.y - box.baseY });
        return;
      }
      const p = snapOn ? { x: snap(pos.x), y: snap(pos.y) } : pos;
      const dx = p.x - g.origin.x;
      const dy = p.y - g.origin.y;
      const move = (r: Record<string, Pt>) => Object.fromEntries(Object.entries(r).map(([k, o]) => [k, { x: o.x + dx, y: o.y + dy }]));
      store.moveBoard(mapId, move(g.positions), move(g.offsets));
    },
    [mapId, snapOn],
  );

  // ---- Resizing any node by its eight handles: the edges dragged move, the opposite ones stay put ----
  const onResizeStart = useCallback(
    (id: string, dir: ResizeDir, e: React.PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const n = useMaps.getState().maps[mapId]?.nodes[id];
      const b = boxesRef.current[id];
      if (!n || !b) return;
      selectNode(id);
      const start = { x: e.clientX, y: e.clientY };
      const min = MIN_SIZE[kindOf(n)];
      const horiz = dir.includes("e") ? "e" : dir.includes("w") ? "w" : null;
      const vert = dir.includes("s") ? "s" : dir.includes("n") ? "n" : null;
      const cursor = document.body.style.cursor;
      document.body.style.cursor = RESIZE_CURSOR[dir];
      beginStep(mapId);
      const move = (ev: PointerEvent) => {
        const map = useMaps.getState().maps[mapId];
        const node = map?.nodes[id];
        if (!map || !node) return;
        const z = vp.get().zoom;
        const dx = (ev.clientX - start.x) / z;
        const dy = (ev.clientY - start.y) / z;
        const at = (v: number) => (snapOn ? snap(v) : v);
        // The new box: only the dragged edges move (snapped to the grid), down to the type's minimum size.
        let { x, y, w, h } = b;
        if (horiz) {
          w = Math.round(Math.max(min.w, horiz === "e" ? at(b.x + b.w + dx) - b.x : b.x + b.w - at(b.x + dx)));
          if (horiz === "w") x = b.x + b.w - w;
        }
        if (vert) {
          h = Math.round(Math.max(min.h, vert === "s" ? at(b.y + b.h + dy) - b.y : b.y + b.h - at(b.y + dy)));
          if (vert === "n") y = b.y + b.h - h;
        }
        // Only the dimensions dragged become the node's own: a height left alone keeps following the content.
        const patch: Partial<BoardNode> = {};
        if (horiz) patch.w = w;
        if (vert) patch.h = h;
        if (!node.parentId || !map.nodes[node.parentId]) {
          // A root: its position (a topic's center, another node's corner) puts the box where it was dragged.
          Object.assign(patch, rootPosition(node.type, { x, y }, { w, h }));
        } else {
          // A child is placed by its tree, which depends on its size: correct its offset by where the layout puts it.
          const next = computeLayout({ ...map, nodes: { ...map.nodes, [id]: { ...node, ...patch } } }, { ...sizesRef.current, [id]: { w, h } })[id];
          if (next && (Math.abs(next.x - x) > 0.01 || Math.abs(next.y - y) > 0.01)) {
            const off = node.offset ?? { x: 0, y: 0 };
            patch.offset = { x: off.x + x - next.x, y: off.y + y - next.y };
          }
        }
        useMaps.getState().updateNode(mapId, id, patch);
      };
      const up = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", up);
        document.body.style.cursor = cursor;
        endStep(mapId);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", up);
    },
    [mapId, vp, snapOn],
  );

  // ---- Drawing a line from a node: a connection to another node, or (attach) hanging the node under it ----
  const startLink = useCallback(
    (source: string, e: Pick<React.PointerEvent, "clientX" | "clientY" | "preventDefault" | "stopPropagation">, mode: LinkMode) => {
      e.preventDefault();
      e.stopPropagation();
      selectNode(source);
      const targetAt = (ev: PointerEvent) => {
        const id = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null)?.closest<HTMLElement>("[data-node-id]")?.dataset.nodeId;
        if (!id || id === source) return null;
        // Only a node the source can go under is a target for attaching.
        const nodes = useMaps.getState().maps[mapId]?.nodes ?? {};
        return mode === "attach" && attachError(nodes, source, id) ? null : id;
      };
      const start = { x: e.clientX, y: e.clientY };
      setConnect({ source, to: toWorld(e.clientX, e.clientY), target: null, mode });
      const move = (ev: PointerEvent) => setConnect({ source, to: toWorld(ev.clientX, ev.clientY), target: targetAt(ev), mode });
      const up = (ev: PointerEvent) => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", up);
        setConnect(null);
        if (ev.type === "pointercancel") return;
        const target = targetAt(ev);
        if (mode === "attach") {
          if (target && useMaps.getState().setParent(mapId, source, target)) selectNode(source);
          return;
        }
        if (target) {
          const id = useMaps.getState().addEdge(mapId, source, target, edgeDefaults);
          if (id) selectEdgeOnly(id);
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
  const onConnectStart = useCallback(
    (source: string, e: Pick<React.PointerEvent, "clientX" | "clientY" | "preventDefault" | "stopPropagation">) => startLink(source, e, "connect"),
    [startLink],
  );

  /** Makes a child a root again, where its box is now. */
  const detach = useCallback(
    (id: string) => {
      const n = useMaps.getState().maps[mapId]?.nodes[id];
      const box = boxesRef.current[id];
      if (!n || !box) return;
      useMaps.getState().setParent(mapId, id, null, rootPosition(n.type, box, box));
    },
    [mapId],
  );

  // ---- Editing ----
  const onShapeEditDone = useCallback(
    (id: string, patch: Partial<BoardNode> | null) => {
      if (patch) useMaps.getState().updateNode(mapId, id, patch);
      useEditor.getState().stopEdit();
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
  const selectEdge = useCallback((id: string) => selectEdgeOnly(id), []);
  const editEdge = useCallback((id: string) => editEdgeOnly(id), []);
  const onNodeClick = useCallback((id: string, mods: SelectModifiers) => {
    // Shift/⌘ + click adds the item to the selection, or takes it out.
    if (mods.additive) {
      const ids = selectedIds();
      return selectMany(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
    }
    selectNode(id);
  }, []);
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
      const nodes = useMaps.getState().maps[mapId]?.nodes ?? {};
      const hit = new Set(base);
      for (const [id, b] of Object.entries(boxesRef.current)) {
        // A zone only when fully inside, so a rectangle around what it holds leaves it out.
        if (isZone(nodes[id]) ? contains(r, b) : intersects(r, b)) hit.add(id);
      }
      const ids = [...hit];
      if (!sameIds(ids, selectedIds())) selectMany(ids);
    },
    [mapId],
  );
  const onNodeDoubleClick = useCallback((id: string) => editNode(id), []);
  /** Middle click selects the node and opens its panel (selecting first, since a selection change closes it). */
  const onNodeMiddleClick = useCallback((id: string) => {
    selectNode(id);
    setPanelFor(id);
  }, []);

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
      // ⌘C / ⌘V: the `copy` / `paste` events below.
      const chosen = selectedIds();
      if (mod && e.key.toLowerCase() === "d" && chosen.length) {
        e.preventDefault();
        duplicate(chosen);
        return;
      }
      if (mod && e.key.toLowerCase() === "a" && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        selectMany(Object.keys(layoutRef.current));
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
          store.moveBoard(mapId, move(g.positions), move(g.offsets));
        }
        return;
      }

      // A node selected. Tab adds a child topic to any node; topics also take Enter for a sibling and typing to edit.
      const id = ed.selectedId && current.nodes[ed.selectedId] ? ed.selectedId : null;
      if (id) {
        const node = current.nodes[id];
        const topic = isTopic(node);
        if (e.key === "Tab") {
          e.preventDefault();
          const child = store.addChild(mapId, id, newTopic);
          if (child) editNode(child);
        } else if (e.key === "Enter") {
          if (e.isComposing) return;
          e.preventDefault();
          const sibling = topic ? store.addSibling(mapId, id, newTopic) : null;
          editNode(sibling ?? id);
        } else if (e.key === "Delete" || e.key === "Backspace") {
          e.preventDefault();
          deleteNode(id, true);
        } else if (e.key === "F2") {
          e.preventDefault();
          editNode(id);
        } else if (e.key === " ") {
          e.preventDefault();
          store.toggleCollapse(mapId, id);
        } else if (e.key.startsWith("Arrow")) {
          e.preventDefault();
          if (topic || !isRootIn(current, id)) {
            // Along the tree.
            const next = navigateTree(current, layoutRef.current, id, e.key);
            if (next) selectNode(next);
          } else {
            // A free element is nudged.
            const step = e.shiftKey ? GRID * 2 : 1;
            const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
            const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
            store.moveBoard(mapId, { [id]: { x: (node.x ?? 0) + dx, y: (node.y ?? 0) + dy } }, {});
          }
        } else if (topic && e.key.length === 1 && !mod && !e.altKey) {
          e.preventDefault();
          editNode(id, e.key);
        }
        return;
      }

      const sel = ui.selection;
      if (!sel) {
        // Nothing selected: Tab/Enter/arrows start on the primary tree, if there is one.
        if ((e.key === "Tab" || e.key === "Enter" || e.key.startsWith("Arrow")) && current.nodes[current.rootId]) {
          e.preventDefault();
          selectNode(current.rootId);
        }
        return;
      }
      // A connection selected.
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        deleteSelection();
      } else if (e.key === "Enter" || e.key === "F2") {
        e.preventDefault();
        ui.edit(sel);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mapId, newTopic, deleteSelection, deleteNode, duplicate, collectGroup, toWorld, stopPresenting, toggleFullscreen, stepHistory]);

  // ⌘C / ⌘V go through the system clipboard (the browser's own copy/paste events, which need no
  // permission), so elements copied here can be pasted in another tab or board, and back.
  useEffect(() => {
    /** Whether the board, not a text field, a dialog or a mode where it can't change, gets the event. */
    const boardTarget = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return false;
      if (useBoardUI.getState().editing || useEditor.getState().editing || presentingRef.current) return false;
      return useAI.getState().mapId !== mapId;
    };
    const onCopy = (e: ClipboardEvent) => {
      if (!boardTarget(e) || window.getSelection()?.toString()) return;
      const chosen = selectedIds();
      if (chosen.length) copyItems(chosen, e);
    };
    const onPaste = (e: ClipboardEvent) => {
      if (!boardTarget(e)) return;
      const clip = clipFromEvent(e);
      if (!clip) return;
      e.preventDefault();
      const p = lastPointer.current;
      paste(clip, p ? toWorld(p.x, p.y) : undefined);
    };
    window.addEventListener("copy", onCopy);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("copy", onCopy);
      window.removeEventListener("paste", onPaste);
    };
  }, [mapId, copyItems, paste, toWorld]);

  if (!map) return null;
  const title = getTitle(map, tDefaults("untitled"));
  const locked = presenting || previewing;

  const selectedNode = selectedId ? map.nodes[selectedId] : undefined;
  const aiSubject: AISubject = selectedNode ? (isTopic(selectedNode) ? "topic" : "shape") : selection?.kind === "edge" ? "edge" : "board";

  const selectedEdge = selection?.kind === "edge" ? map.edges?.[selection.id] : undefined;
  const selectedTopic = selectedNode && isTopic(selectedNode) ? selectedNode : undefined;
  const selectedShape = selectedNode && !isTopic(selectedNode) ? selectedNode : undefined;
  /** Selected node whose box shows the button opening its panel. */
  const panelTarget = selectedNode?.id ?? null;
  const labelOf = (id: string) => plainText(map.nodes[id]?.text ?? "") || typeName(map.nodes[id]?.type ?? "");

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
    if ((nodeId && !edgeId && multiSet.has(nodeId)) || (!nodeId && !edgeId && multiSet.size)) {
      // On one of several selected items, or on the background around them: a menu for all of them,
      // keeping the selection (to copy it, for example).
      menuTarget = { kind: "multi" };
    } else if (edgeId && map.edges?.[edgeId]) {
      menuTarget = { kind: "edge", id: edgeId };
      selectEdgeOnly(edgeId);
    } else if (nodeId && map.nodes[nodeId]) {
      menuTarget = { kind: "node", id: nodeId };
      selectNode(nodeId);
    } else clearSelection();
    useEditor.getState().stopEdit();
    useBoardUI.getState().edit(null);
    const screen = toLocal(e.clientX, e.clientY);
    const world = toWorld(e.clientX, e.clientY);
    const build = (clip: ClipState) => menuEntries(menuTarget, screen, world, clip);
    setMenu({ screen, entries: build("checking") });
    // "Paste" is enabled once the clipboard is known to hold Sinapsi elements (from any tab or board).
    const token = {};
    menuToken.current = token;
    peekClip().then((clip) => {
      if (menuToken.current === token) setMenu((m) => m && { ...m, entries: build(clip === undefined ? "unknown" : clip) });
    });
  };

  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
  const mod = isMac ? "⌘" : "Ctrl+";
  const pinItem = (id: string): MenuEntry => ({
    type: "item",
    label: pinned.has(id) ? tm("unpinAI") : tm("pinAI"),
    icon: <span className="text-violet-500 dark:text-violet-400">{pinned.has(id) ? "⊖" : "⊕"}</span>,
    onSelect: () => useAI.getState().toggleContext(mapId, id),
  });
  /** Starts drawing a line from `id` (a connection, or attaching it) that follows the mouse until the next click. */
  const linkFrom = (id: string, at: Pt, mode: LinkMode) => {
    const r = surfaceRef.current!.getBoundingClientRect();
    startLink(id, { clientX: at.x + r.left, clientY: at.y + r.top, preventDefault() {}, stopPropagation() {} }, mode);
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

  /** "Paste": copied elements, compatible ones only, at `world` (or a disabled item saying why not). */
  const pasteItem = (clip: ClipState, world: Pt): MenuEntry => {
    if (clip === "unknown")
      return { type: "item", label: tm("paste"), hint: `${mod}V`, onSelect: () => void readClip().then((c) => c && paste(c, world)) };
    if (clip && clip !== "checking") return { type: "item", label: tm("paste"), hint: `${mod}V`, onSelect: () => paste(clip, world) };
    return { type: "item", label: tm("paste"), disabled: true, hint: clip === "checking" ? "…" : tm("pasteIncompatible"), onSelect: () => {} };
  };

  const menuEntries = (target: MenuTarget, screen: Pt, world: Pt, clip: ClipState): MenuEntry[] => {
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
        pasteItem(clip, world),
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
        pasteItem(clip, world),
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
    if (target.kind === "node") {
      const node = map.nodes[target.id];
      if (!node) return [];
      const topic = isTopic(node);
      const root = isRootIn(map, node.id);
      const wholeTree = root && node.children.length > 0;
      const addChild = () => {
        const id = useMaps.getState().addChild(mapId, node.id, newTopic);
        if (id) editNode(id);
      };
      return [
        topic
          ? { type: "header", label: plainText(node.text) || newTopic }
          : { type: "header", label: plainText(node.text) || typeName(node.type), icon: <TechIcon name={iconOf(node)} className="h-3.5 w-3.5" style={{ color: colorOf(node) }} /> },
        topic
          ? colorTiles(BRANCH_COLORS, node.color, (c) => useMaps.getState().setColor(mapId, node.id, c))
          : colorTiles(DIAGRAM_COLORS, node.color, (color) => useMaps.getState().updateNode(mapId, node.id, { color })),
        { type: "item", label: tm("addChild"), icon: "↳", hint: "Tab", onSelect: addChild },
        ...(topic && !root
          ? [
              {
                type: "item" as const,
                label: tm("addSibling"),
                icon: "↓",
                hint: "Enter",
                onSelect: () => {
                  const id = useMaps.getState().addSibling(mapId, node.id, newTopic);
                  if (id) editNode(id);
                },
              },
            ]
          : []),
        { type: "item", label: tm("addChildElement"), icon: "⊞", onSelect: () => setQuickAdd({ screen, world, source: null, parent: node.id }) },
        { type: "item", label: tm("edit"), icon: "✎", hint: topic ? "F2" : "Enter", onSelect: () => editNode(node.id) },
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
        { type: "sep" },
        { type: "item", label: tm("connect"), icon: "→", onSelect: () => linkFrom(node.id, screen, "connect") },
        { type: "item", label: tm("convertTo"), icon: "⇄", onSelect: () => setQuickAdd({ screen, world, source: null, retype: node.id }) },
        ...(isZone(node) ? [] : [{ type: "item" as const, label: tm("attachTo"), icon: "⤷", onSelect: () => linkFrom(node.id, screen, "attach") }]),
        ...(root ? [] : [{ type: "item" as const, label: tm("detach"), icon: "⤴", onSelect: () => detach(node.id) }]),
        { type: "item", label: ti("duplicate"), icon: "⧉", hint: `${mod}D`, onSelect: () => duplicate([node.id]) },
        { type: "item", label: tm("copy"), hint: `${mod}C`, onSelect: () => copyItems([node.id]) },
        pasteItem(clip, world),
        { type: "sep" },
        pinItem(node.id),
        { type: "sep" },
        { type: "item", label: wholeTree ? ti("deleteTree") : tEditor("delete"), danger: true, hint: "Del", onSelect: () => deleteNode(node.id, true) },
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
      { type: "item", label: tm("editLabel"), icon: "✎", hint: "Enter", onSelect: () => editEdgeOnly(edge.id) },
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

  /** Whether a node shows its resize handles: the one selected, while the board can be edited. */
  const resizable = (id: string) => selectedId === id && !multi.length && !locked;

  /** A diagram element (anything but a topic), at its box. */
  const renderShape = (s: BoardNode) => {
    const b = layout[s.id];
    if (!b) return null;
    const zone = isZone(s);
    return (
      <NodeFrame key={s.id} id={s.id} x={b.x} y={b.y} observer={zone ? null : observer} className={`${zone ? "pointer-events-none" : ""} ${ghost(s.id)}`}>
        <div className="group relative">
          <ShapeView
            shape={s}
            selected={selectedId === s.id}
            targeted={connect?.target === s.id}
            editing={editingNode?.id === s.id}
            typeName={typeName(s.type)}
            {...sharedProps}
          />
          {s.children.length > 0 && collapseToggle(s, b)}
          {resizable(s.id) && <ResizeHandles onResizeStart={(dir, e) => onResizeStart(s.id, dir, e)} />}
        </div>
      </NodeFrame>
    );
  };

  /** The button on an element with children that hides or shows them (topics draw their own). */
  const collapseToggle = ({ id, children, collapsed }: BoardNode, { color, side }: LayoutBox) => (
    <button
      type="button"
      title={collapsed ? tEditor("expand") : tEditor("collapse")}
      onClick={(e) => {
        e.stopPropagation();
        useMaps.getState().toggleCollapse(mapId, id);
      }}
      onDoubleClick={(e) => e.stopPropagation()}
      className={`nodrag pointer-events-auto absolute z-10 flex h-5 min-w-5 items-center justify-center rounded-full border-2 bg-white dark:bg-slate-900 px-1 text-[10px] font-bold leading-none transition-opacity ${
        collapsed ? "opacity-100" : "edit-only opacity-0 hover:opacity-100 group-hover:opacity-100"
      } ${side === "left" ? "-left-2.5 top-1/2 -translate-y-1/2" : side === "right" ? "-right-2.5 top-1/2 -translate-y-1/2" : "-bottom-2.5 left-1/2 -translate-x-1/2"}`}
      style={{ borderColor: adaptInk(color), color: adaptInk(color) }}
    >
      {collapsed ? children.length : "−"}
    </button>
  );

  const btn = "inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2 2xl:px-3 py-1.5 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:hover:bg-transparent";
  const lbl = "hidden 2xl:inline";
  const toggle = (on: boolean) => `${btn} ${on ? "bg-slate-100 dark:bg-slate-800 font-medium text-slate-900 dark:text-slate-100" : ""}`;
  const empty = Object.keys(map.nodes).length === 0;
  const anySelected = !!(selection || selectedTopic || multi.length);
  const panelButtonBox = panelTarget && !locked && !previewing && !connect && !editing && !editingNode ? boxes[panelTarget] : undefined;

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
            if (!isNodeType(type)) return;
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
            onNodeMiddleClick={locked ? undefined : onNodeMiddleClick}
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
            {ordered.topics.map((n) => {
              const b = layout[n.id];
              return (
                <NodeFrame key={n.id} id={n.id} x={b.x} y={b.y} observer={observer} className={ghost(n.id)}>
                  <div className={`group relative rounded-2xl ${connect?.target === n.id ? "ring-2 ring-sky-300 ring-offset-4" : ""}`}>
                    <MindNodeView
                      id={n.id}
                      mapId={mapId}
                      text={n.text}
                      icon={n.icon}
                      depth={b.depth}
                      side={b.side}
                      color={b.color}
                      fill={n.fill}
                      bg={n.bg}
                      ink={n.ink}
                      border={n.border}
                      childCount={n.children.length}
                      collapsed={!!n.collapsed}
                      w={n.w}
                      h={n.h}
                    />
                    <Handles id={n.id} visible={selectedId === n.id} onConnectStart={onConnectStart} title={t("connectTitle")} sides={["top", "bottom"]} />
                    {resizable(n.id) && <ResizeHandles onResizeStart={(dir, e) => onResizeStart(n.id, dir, e)} />}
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
                // Diagonally outside the top-right corner, clear of the corner resize handle at any zoom (the gap is in screen px).
                style={{
                  left: `calc(${panelButtonBox.x + panelButtonBox.w}px + 6px / var(--zoom, 1))`,
                  top: `calc(${panelButtonBox.y - 24}px - 6px / var(--zoom, 1))`,
                }}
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
                // A zone is never a child.
                const child = quickAdd.parent ?? (quickAdd.retype && map.nodes[quickAdd.retype]?.parentId);
                return child ? (type: NodeType) => type !== "zone" : undefined;
              })()}
              onPick={(type) => {
                if (quickAdd.retype) convertNode(quickAdd.retype, type);
                else addShapeAt(type, quickAdd.world, quickAdd.source, quickAdd.parent);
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
        {empty && fitted && !previewing && (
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
            <button className={btn} title={tEditor("switchBoardTitle")} aria-label={tEditor("switchBoard")} aria-haspopup="dialog" onClick={() => setSwitcherOpen(true)}>
              <ToolIcon>
                <path d="M7 4 3 8l4 4" />
                <path d="M3 8h13" />
                <path d="m17 12 4 4-4 4" />
                <path d="M21 16H8" />
              </ToolIcon>
            </button>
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

        {switcherOpen && <BoardSwitcher currentId={mapId} onClose={() => setSwitcherOpen(false)} />}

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
                  depth={layout[selectedTopic.id]?.depth ?? 0}
                  onLook={(patch) => useMaps.getState().updateNode(mapId, selectedTopic.id, patch)}
                  onSize={(patch) => useMaps.getState().updateNode(mapId, selectedTopic.id, patch)}
                  onAddChild={() => {
                    const id = useMaps.getState().addChild(mapId, selectedTopic.id, newTopic);
                    if (id) editNode(id);
                  }}
                  onAddSibling={() => {
                    const id = useMaps.getState().addSibling(mapId, selectedTopic.id, newTopic);
                    if (id) editNode(id);
                  }}
                  onToggleCollapse={() => useMaps.getState().toggleCollapse(mapId, selectedTopic.id)}
                  onDelete={() => deleteNode(selectedTopic.id, true)}
                />
              ) : selectedShape ? (
                <ShapeInspector
                  key={selectedShape.id}
                  shape={selectedShape}
                  onChange={(patch) => useMaps.getState().updateNode(mapId, selectedShape.id, patch)}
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

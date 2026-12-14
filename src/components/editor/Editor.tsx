"use client";

import { useTranslations } from "next-intl";
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toPng } from "html-to-image";
import { useStore } from "zustand";
import { getTitle, useEditor, useMaps, useMapsStatus } from "@/lib/store";
import { computeLayout, type LayoutBox, type Size } from "@/lib/layout";
import { BRANCH_COLORS } from "@/lib/colors";
import type { MindMap } from "@/lib/types";
import { Link } from "@/i18n/navigation";
import Loading from "@/components/Loading";
import LocaleSwitcher from "@/components/LocaleSwitcher";
import { PanZoomPane } from "@/components/canvas/PanZoomPane";
import { MiniMap } from "@/components/canvas/MiniMap";
import { Background, Controls, Panel } from "@/components/canvas/widgets";
import { boundsOf, createViewport, ViewportContext, type Point } from "@/components/canvas/viewport";
import { MindNodeView } from "./MindNodeView";
import { MindEdges } from "./MindEdges";

const FIT = { padding: 0.3, maxZoom: 1 };

const SHORTCUTS = ["tab", "enter", "shiftEnter", "f2", "doubleClick", "delete", "space", "arrows", "esc", "drag", "zoom"] as const;

export default function Editor({ mapId }: { mapId: string }) {
  const status = useMapsStatus();
  const exists = useMaps((s) => !!s.maps[mapId]);
  const t = useTranslations("editor");
  const tCommon = useTranslations("common");

  if (status === "idle" || status === "loading") {
    return <Loading />;
  }
  if (status === "error" || !exists) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-4 text-slate-600">
        <p>{status === "error" ? tCommon("loadError") : t("notFound")}</p>
        <Link href="/" className="rounded-lg bg-slate-900 px-4 py-2 text-sm text-white">
          {t("backToMaps")}
        </Link>
      </div>
    );
  }
  return <Canvas key={mapId} mapId={mapId} />;
}

function download(filename: string, href: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  a.click();
}

function slugify(s: string) {
  return (
    s
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "sinapsi"
  );
}

/** Finds the node reached by an arrow key from `id`. */
function navigate(map: MindMap, layout: Record<string, LayoutBox>, id: string, key: string): string | null {
  const node = map.nodes[id];
  const box = layout[id];
  if (!node || !box) return null;
  const visibleKids = (side?: string) =>
    node.collapsed ? [] : node.children.filter((c) => layout[c] && (!side || layout[c].side === side));

  if (key === "ArrowRight" || key === "ArrowLeft") {
    const dir = key === "ArrowRight" ? "right" : "left";
    if (box.side === "center") return visibleKids(dir)[0] ?? null;
    if (box.side === dir) return visibleKids()[0] ?? null;
    return node.parentId;
  }
  if (!node.parentId) return null;
  const parent = map.nodes[node.parentId];
  const siblings = parent.children.filter((c) => layout[c] && layout[c].side === box.side);
  const i = siblings.indexOf(id);
  const next = key === "ArrowUp" ? siblings[i - 1] : siblings[i + 1];
  return next ?? null;
}

/** Positions a node in world space; the observer reports its rendered size. */
const NodeFrame = memo(function NodeFrame({
  id,
  x,
  y,
  observer,
  children,
}: {
  id: string;
  x: number;
  y: number;
  observer: ResizeObserver | null;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !observer) return;
    observer.observe(el);
    return () => observer.unobserve(el);
  }, [observer]);
  return (
    <div ref={ref} data-node-id={id} className="absolute left-0 top-0 w-max cursor-pointer" style={{ transform: `translate(${x}px, ${y}px)` }}>
      {children}
    </div>
  );
});

function Canvas({ mapId }: { mapId: string }) {
  const map = useMaps((s) => s.maps[mapId]);
  const selectedId = useEditor((s) => s.selectedId);
  const [sizes, setSizes] = useState<Record<string, Size>>({});
  const [showHelp, setShowHelp] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [vp] = useState(() => createViewport({ minZoom: 0.1, maxZoom: 2.5 }));
  const viewportRef = useRef<HTMLDivElement>(null);
  const t = useTranslations("editor");
  const tShortcuts = useTranslations("shortcuts");
  const tDefaults = useTranslations("defaults");
  const newTopic = tDefaults("newTopic");

  const layout = useMemo(() => computeLayout(map, sizes), [map, sizes]);
  const layoutRef = useRef(layout);
  useEffect(() => {
    layoutRef.current = layout;
  }, [layout]);

  useEffect(() => {
    useEditor.getState().reset();
  }, [mapId]);

  // One observer for every node; measured sizes feed back into the layout.
  const [observer] = useState(() =>
    typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver((entries) => {
          setSizes((prev) => {
            let next = prev;
            for (const entry of entries) {
              const el = entry.target as HTMLElement;
              const id = el.dataset.nodeId!;
              const w = el.offsetWidth;
              const h = el.offsetHeight;
              const cur = prev[id];
              if (cur && cur.w === w && cur.h === h) continue;
              if (next === prev) next = { ...prev };
              next[id] = { w, h };
            }
            return next;
          });
        }),
  );
  useEffect(() => () => observer?.disconnect(), [observer]);

  const fitView = useCallback(
    (duration?: number) => {
      const b = boundsOf(Object.values(layoutRef.current));
      if (b) vp.fitBounds(b, { ...FIT, duration });
    },
    [vp],
  );

  // First fit once every visible node has been measured and the pane has a size.
  const paneWidth = useStore(vp.store, (s) => s.width);
  const fitted = useStore(vp.store, (s) => s.fitted);
  useEffect(() => {
    if (!vp.get().fitted && paneWidth && Object.keys(layout).every((id) => sizes[id])) fitView();
  }, [vp, paneWidth, layout, sizes, fitView]);

  const getNodePosition = useCallback((id: string): Point | undefined => layoutRef.current[id], []);
  const isNodeDraggable = useCallback((id: string) => id !== map.rootId, [map.rootId]);
  const onNodeDrag = useCallback(
    (id: string, pos: Point) => {
      const box = layoutRef.current[id];
      if (box) useMaps.getState().setOffset(mapId, id, { x: pos.x - box.baseX, y: pos.y - box.baseY });
    },
    [mapId],
  );

  const miniNodes = useMemo(() => Object.entries(layout).map(([id, b]) => ({ id, ...b })), [layout]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      const ed = useEditor.getState();
      if (ed.editing) return;
      const store = useMaps.getState();
      const current = store.maps[mapId];
      if (!current) return;
      const sel = ed.selectedId && current.nodes[ed.selectedId] ? ed.selectedId : null;

      if (e.key === "?") {
        setShowHelp((v) => !v);
        return;
      }
      if (!sel) {
        if (e.key === "Tab" || e.key === "Enter" || e.key.startsWith("Arrow")) {
          e.preventDefault();
          ed.select(current.rootId);
        }
        return;
      }

      if (e.key === "Tab") {
        e.preventDefault();
        const id = store.addChild(mapId, sel, newTopic);
        if (id) ed.startEdit(id);
      } else if (e.key === "Enter") {
        if (e.isComposing) return;
        e.preventDefault();
        const id = store.addSibling(mapId, sel, newTopic);
        if (id) ed.startEdit(id);
      } else if (e.key === "Delete" || e.key === "Backspace") {
        if (sel === current.rootId) return;
        e.preventDefault();
        const node = current.nodes[sel];
        const parent = current.nodes[node.parentId!];
        const idx = parent.children.indexOf(sel);
        const nextSel = parent.children[idx + 1] ?? parent.children[idx - 1] ?? parent.id;
        store.deleteNode(mapId, sel);
        ed.select(nextSel);
      } else if (e.key === "F2") {
        e.preventDefault();
        ed.startEdit(sel);
      } else if (e.key === " ") {
        e.preventDefault();
        store.toggleCollapse(mapId, sel);
      } else if (e.key === "Escape") {
        ed.select(null);
      } else if (e.key.startsWith("Arrow")) {
        e.preventDefault();
        const next = navigate(current, layoutRef.current, sel, e.key);
        if (next) ed.select(next);
      } else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        ed.startEdit(sel, e.key);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mapId, newTopic]);

  const title = getTitle(map, tDefaults("untitled"));
  const selectedNode = selectedId ? map.nodes[selectedId] : undefined;

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(map, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    download(`${slugify(title)}.sinapsi.json`, url);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setExportOpen(false);
  };

  const exportPng = async () => {
    setExportOpen(false);
    const viewport = viewportRef.current;
    const bounds = boundsOf(Object.values(layoutRef.current));
    if (!viewport || !bounds) return;
    // Hide the selection ring from the exported image.
    useEditor.getState().select(null);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const pad = 80;
    const width = Math.ceil(bounds.w + pad * 2);
    const height = Math.ceil(bounds.h + pad * 2);
    const opts = {
      backgroundColor: "#f8fafc",
      width,
      height,
      pixelRatio: 2,
      style: {
        width: `${width}px`,
        height: `${height}px`,
        transform: `translate(${pad - bounds.x}px, ${pad - bounds.y}px) scale(1)`,
      },
    };
    try {
      download(`${slugify(title)}.png`, await toPng(viewport, opts));
    } catch {
      download(`${slugify(title)}.png`, await toPng(viewport, { ...opts, skipFonts: true }));
    }
  };

  const btn =
    "rounded-lg px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:hover:bg-transparent";

  return (
    <ViewportContext value={vp}>
      <div className="relative h-screen w-screen overflow-hidden bg-slate-50">
        <Background gap={24} size={1.2} color="#cbd5e1" />
        <PanZoomPane
          viewportRef={viewportRef}
          hidden={!fitted}
          getNodePosition={getNodePosition}
          isNodeDraggable={isNodeDraggable}
          onNodeClick={selectNode}
          onNodeDragStart={selectNode}
          onNodeDoubleClick={startEdit}
          onNodeDrag={onNodeDrag}
          onPaneClick={clearSelection}
        >
          <MindEdges map={map} layout={layout} />
          {Object.entries(layout).map(([id, b]) => {
            const n = map.nodes[id];
            return (
              <NodeFrame key={id} id={id} x={b.x} y={b.y} observer={observer}>
                <MindNodeView
                  id={id}
                  mapId={mapId}
                  text={n.text}
                  depth={b.depth}
                  side={b.side}
                  color={b.color}
                  childCount={n.children.length}
                  collapsed={!!n.collapsed}
                />
              </NodeFrame>
            );
          })}
        </PanZoomPane>
        <Controls onFit={() => fitView(300)} labels={{ zoomIn: t("zoomIn"), zoomOut: t("zoomOut"), fit: t("centerTitle") }} />
        <MiniMap nodes={miniNodes} />

        <Panel position="top-left">
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white/95 p-1 shadow-sm backdrop-blur">
            <Link href="/" className={btn} title={t("myMaps")}>
              {t("maps")}
            </Link>
            <div className="mx-1 h-5 w-px bg-slate-200" />
            <span className="max-w-60 truncate px-2 text-sm font-semibold text-slate-900" title={title}>
              {title}
            </span>
          </div>
        </Panel>

        <Panel position="top-center">
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white/95 p-1 shadow-sm backdrop-blur">
            <button
              className={btn}
              disabled={!selectedId}
              title={t("addChildTitle")}
              onClick={() => {
                const id = useMaps.getState().addChild(mapId, selectedId!, newTopic);
                if (id) useEditor.getState().startEdit(id);
              }}
            >
              {t("addChild")}
            </button>
            <button
              className={btn}
              disabled={!selectedId || selectedId === map.rootId}
              title={t("addSiblingTitle")}
              onClick={() => {
                const id = useMaps.getState().addSibling(mapId, selectedId!, newTopic);
                if (id) useEditor.getState().startEdit(id);
              }}
            >
              {t("addSibling")}
            </button>
            <button
              className={btn}
              disabled={!selectedId || selectedId === map.rootId}
              title={t("deleteTitle")}
              onClick={() => {
                const parentId = map.nodes[selectedId!].parentId;
                useMaps.getState().deleteNode(mapId, selectedId!);
                useEditor.getState().select(parentId);
              }}
            >
              {t("delete")}
            </button>

            {selectedNode && selectedId !== map.rootId && (
              <>
                <div className="mx-1 h-5 w-px bg-slate-200" />
                <div className="flex items-center gap-1 px-1">
                  {BRANCH_COLORS.map((c) => (
                    <button
                      key={c}
                      title={t("branchColor")}
                      onClick={() => useMaps.getState().setColor(mapId, selectedId!, c)}
                      className={`h-4 w-4 rounded-full ${layout[selectedId!]?.color === c ? "ring-2 ring-slate-400 ring-offset-1" : ""}`}
                      style={{ background: c }}
                    />
                  ))}
                  {selectedNode.color && (
                    <button
                      title={t("autoColorTitle")}
                      onClick={() => useMaps.getState().setColor(mapId, selectedId!, undefined)}
                      className="ml-1 text-xs text-slate-500 hover:text-slate-800"
                    >
                      {t("autoColor")}
                    </button>
                  )}
                </div>
              </>
            )}

            <div className="mx-1 h-5 w-px bg-slate-200" />
            <button className={btn} title={t("reorganizeTitle")} onClick={() => useMaps.getState().resetLayout(mapId)}>
              {t("reorganize")}
            </button>
            <button className={btn} title={t("centerTitle")} onClick={() => fitView(300)}>
              {t("center")}
            </button>
          </div>
        </Panel>

        <Panel position="top-right">
          <div className="relative flex items-center gap-1 rounded-xl border border-slate-200 bg-white/95 p-1 shadow-sm backdrop-blur">
            <LocaleSwitcher className="border-0 py-1.5" />
            <button className={btn} onClick={() => setShowHelp((v) => !v)} title={t("shortcutsTitle")}>
              {t("shortcuts")}
            </button>
            <button className={btn} onClick={() => setExportOpen((v) => !v)}>
              {t("export")}
            </button>
            {exportOpen && (
              <div className="absolute right-0 top-full mt-1 w-40 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
                <button className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-100" onClick={exportPng}>
                  {t("exportPng")}
                </button>
                <button className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-100" onClick={exportJson}>
                  {t("exportJson")}
                </button>
              </div>
            )}
          </div>
        </Panel>

        {showHelp && (
          <Panel position="top-right" style={{ top: 56 }}>
            <div className="w-72 rounded-xl border border-slate-200 bg-white p-4 text-sm shadow-lg">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="font-semibold text-slate-900">{tShortcuts("heading")}</h2>
                <button className="text-slate-400 hover:text-slate-700" aria-label={tShortcuts("close")} onClick={() => setShowHelp(false)}>
                  ✕
                </button>
              </div>
              <ul className="space-y-1.5 text-slate-600">
                {SHORTCUTS.map((k) => (
                  <li key={k} className="flex justify-between gap-3">
                    <kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700">{tShortcuts(`items.${k}.key`)}</kbd>
                    <span className="text-right">{tShortcuts(`items.${k}.action`)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </Panel>
        )}
      </div>
    </ViewportContext>
  );
}

const selectNode = (id: string) => useEditor.getState().select(id);
const startEdit = (id: string) => useEditor.getState().startEdit(id);
const clearSelection = () => useEditor.getState().select(null);

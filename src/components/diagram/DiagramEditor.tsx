"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "zustand";
import { create } from "zustand";
import { getTitle, useMaps } from "@/lib/store";
import { exportJson, exportPng } from "@/lib/export";
import { isShapeType, shapeDef, ZONE_SIZE, type ShapeType } from "@/lib/diagram/catalog";
import { contains, type Box, type Pt } from "@/lib/diagram/geometry";
import type { DiagramEdge, DiagramShape } from "@/lib/types";
import { Link } from "@/i18n/navigation";
import LocaleSwitcher from "@/components/LocaleSwitcher";
import { PanZoomPane } from "@/components/canvas/PanZoomPane";
import { MiniMap } from "@/components/canvas/MiniMap";
import { Background, Controls, Panel } from "@/components/canvas/widgets";
import { NodeFrame, useMeasuredSizes } from "@/components/canvas/NodeFrame";
import { boundsOf, createViewport, ViewportContext } from "@/components/canvas/viewport";
import { ShapeView, type ShapeViewProps } from "./ShapeView";
import { DiagramEdges } from "./DiagramEdges";
import { DRAG_MIME, Palette, QuickAdd } from "./Palette";
import { EdgeInspector, ShapeInspector } from "./Inspector";
import { TechIcon } from "./icons";

const FIT = { padding: 0.25, maxZoom: 1 };
const GRID = 12;
const snap = (v: number) => Math.round(v / GRID) * GRID;

/** Size used before a shape has been measured. */
function estimate(shape: DiagramShape): { w: number; h: number } {
  switch (shapeDef(shape.type).kind) {
    case "zone":
      return { w: shape.w ?? ZONE_SIZE.w, h: shape.h ?? ZONE_SIZE.h };
    case "note":
      return { w: 208, h: 100 };
    case "code":
      return { w: 340, h: 140 };
    case "text":
      return { w: 160, h: 40 };
    default:
      return { w: 128, h: 104 };
  }
}

type Selection = { kind: "shape" | "edge"; id: string } | null;

/** Ephemeral diagram UI state (not persisted). */
const useDiagramUI = create<{
  selection: Selection;
  editing: Selection;
  select: (s: Selection) => void;
  edit: (s: Selection) => void;
}>()((set) => ({
  selection: null,
  editing: null,
  select: (selection) => set({ selection }),
  edit: (editing) => set(editing ? { editing, selection: editing } : { editing: null }),
}));

export default function DiagramEditor({ mapId }: { mapId: string }) {
  const map = useMaps((s) => s.maps[mapId]);
  const selection = useDiagramUI((s) => s.selection);
  const editing = useDiagramUI((s) => s.editing);
  const { sizes, observer } = useMeasuredSizes();
  const [vp] = useState(() => createViewport({ minZoom: 0.1, maxZoom: 2.5 }));
  const viewportRef = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const [paletteOpen, setPaletteOpen] = useState(true);
  const [snapOn, setSnapOn] = useState(true);
  const [exportOpen, setExportOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [connect, setConnect] = useState<{ source: string; to: Pt; target: string | null } | null>(null);
  const [quickAdd, setQuickAdd] = useState<{ screen: Pt; world: Pt; source: string | null } | null>(null);
  /** Routing/style of the last edited connection, reused for new ones. */
  const [edgeDefaults, setEdgeDefaults] = useState<Partial<DiagramEdge>>({});
  const t = useTranslations("diagram");
  const tEditor = useTranslations("editor");
  const tDefaults = useTranslations("defaults");

  const shapes = useMemo(() => map?.shapes ?? {}, [map?.shapes]);
  const edges = useMemo(() => Object.values(map?.edges ?? {}), [map?.edges]);
  const typeName = useCallback((type: string) => (isShapeType(type) ? t(`shapes.${type}`) : type), [t]);

  const boxes = useMemo(() => {
    const out: Record<string, Box> = {};
    for (const s of Object.values(shapes)) {
      const kind = shapeDef(s.type).kind;
      const size = kind === "zone" ? estimate(s) : (sizes[s.id] ?? estimate(s));
      out[s.id] = { x: s.x, y: s.y, w: size.w, h: size.h };
    }
    return out;
  }, [shapes, sizes]);
  const boxesRef = useRef(boxes);
  useEffect(() => {
    boxesRef.current = boxes;
  }, [boxes]);

  // Zones behind (largest first), then everything else.
  const ordered = useMemo(() => {
    const list = Object.values(shapes);
    const area = (s: DiagramShape) => (s.w ?? 0) * (s.h ?? 0);
    const zones = list.filter((s) => shapeDef(s.type).kind === "zone").sort((a, b) => area(b) - area(a));
    return { zones, others: list.filter((s) => shapeDef(s.type).kind !== "zone") };
  }, [shapes]);

  useEffect(() => {
    useDiagramUI.setState({ selection: null, editing: null });
  }, [mapId]);

  // ---- Fitting ----
  /** Screen px on the left covered by the palette, kept clear when fitting. */
  const leftInset = paletteOpen ? 270 : 0;
  const fitView = useCallback(
    (duration?: number) => {
      const b = boundsOf(Object.values(boxesRef.current));
      if (b) {
        // Fit into the area right of the palette: widen the bounds to the left by the inset, in world units.
        const { width, height } = vp.get();
        const avail = Math.max(200, width - leftInset);
        const z = Math.min(FIT.maxZoom, avail / (b.w * (1 + FIT.padding)), height / (b.h * (1 + FIT.padding)));
        const extra = leftInset / Math.max(z, vp.minZoom);
        vp.fitBounds({ ...b, x: b.x - extra, w: b.w + extra }, { ...FIT, duration });
      }
      else {
        const { width, height } = vp.get();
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
    const measured = ordered.others.every((s) => sizes[s.id]);
    if (measured) fitView();
  }, [vp, paneWidth, ordered, sizes, fitView]);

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
      const base: Omit<DiagramShape, "id" | "x" | "y"> = { type, label: typeName(type) };
      if (def.kind === "note") base.label = "";
      if (def.kind === "code") {
        base.label = t("defaults.codeFile");
        base.detail = t("defaults.code");
      }
      if (def.kind === "zone") Object.assign(base, ZONE_SIZE);
      const size = estimate({ ...base, id: "", x: 0, y: 0 });
      const id = store.addShape(mapId, { ...base, x: snap(center.x - size.w / 2), y: snap(center.y - size.h / 2) });
      if (!id) return;
      if (connectFrom) store.addEdge(mapId, connectFrom, id, edgeDefaults);
      if (def.kind === "note" || def.kind === "text") useDiagramUI.getState().edit({ kind: "shape", id });
      else useDiagramUI.getState().select({ kind: "shape", id });
    },
    [mapId, t, typeName, edgeDefaults],
  );

  /** Nearest point to `c` (spiralling out) where a shape of `type` doesn't overlap other non-zone shapes. */
  const freeSpot = (type: ShapeType, c: Pt): Pt => {
    if (shapeDef(type).kind === "zone") return c;
    const size = estimate({ id: "", type, x: 0, y: 0, label: "" });
    const others = Object.values(shapes)
      .filter((s) => shapeDef(s.type).kind !== "zone")
      .map((s) => boxes[s.id]);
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

  const duplicate = useCallback(
    (id: string) => {
      const s = useMaps.getState().maps[mapId]?.shapes?.[id];
      if (!s) return;
      const copy: Partial<DiagramShape> = { ...s, x: s.x + 24, y: s.y + 24 };
      delete copy.id;
      const nid = useMaps.getState().addShape(mapId, copy as Omit<DiagramShape, "id">);
      if (nid) useDiagramUI.getState().select({ kind: "shape", id: nid });
    },
    [mapId],
  );

  const deleteSelection = useCallback(() => {
    const sel = useDiagramUI.getState().selection;
    if (!sel) return;
    if (sel.kind === "shape") useMaps.getState().deleteElements(mapId, [sel.id]);
    else useMaps.getState().deleteElements(mapId, [], [sel.id]);
    useDiagramUI.getState().select(null);
  }, [mapId]);

  // ---- Dragging shapes (zones carry what's inside them) ----
  const dragGroup = useRef<{ id: string; origin: Pt; members: Record<string, Pt> } | null>(null);
  const getNodePosition = useCallback((id: string) => useMaps.getState().maps[mapId]?.shapes?.[id], [mapId]);
  const onNodeDragStart = useCallback(
    (id: string) => {
      useDiagramUI.getState().select({ kind: "shape", id });
      const all = useMaps.getState().maps[mapId]?.shapes ?? {};
      const self = all[id];
      if (!self) return;
      const members: Record<string, Pt> = {};
      if (shapeDef(self.type).kind === "zone") {
        const zb = boxesRef.current[id];
        for (const s of Object.values(all)) {
          if (s.id !== id && boxesRef.current[s.id] && contains(zb, boxesRef.current[s.id])) members[s.id] = { x: s.x, y: s.y };
        }
      }
      dragGroup.current = { id, origin: { x: self.x, y: self.y }, members };
    },
    [mapId],
  );
  const onNodeDrag = useCallback(
    (id: string, pos: Pt) => {
      const g = dragGroup.current;
      const p = snapOn ? { x: snap(pos.x), y: snap(pos.y) } : pos;
      const positions: Record<string, Pt> = { [id]: p };
      if (g && g.id === id) {
        const dx = p.x - g.origin.x;
        const dy = p.y - g.origin.y;
        for (const [mid, o] of Object.entries(g.members)) positions[mid] = { x: o.x + dx, y: o.y + dy };
      }
      useMaps.getState().moveShapes(mapId, positions);
    },
    [mapId, snapOn],
  );

  // ---- Resizing zones ----
  const onResizeStart = useCallback(
    (id: string, e: React.PointerEvent) => {
      e.preventDefault();
      const s = useMaps.getState().maps[mapId]?.shapes?.[id];
      if (!s) return;
      useDiagramUI.getState().select({ kind: "shape", id });
      const start = { x: e.clientX, y: e.clientY };
      const size = { w: s.w ?? ZONE_SIZE.w, h: s.h ?? ZONE_SIZE.h };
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
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", up);
    },
    [mapId, vp, snapOn],
  );

  // ---- Drawing connections ----
  const onConnectStart = useCallback(
    (source: string, e: React.PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      useDiagramUI.getState().select({ kind: "shape", id: source });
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
          if (id) useDiagramUI.getState().select({ kind: "edge", id });
          return;
        }
        // Dropped on empty canvas: pick a component to create there, already connected.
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
      useDiagramUI.getState().edit(null);
    },
    [mapId],
  );
  const onEdgeEditDone = useCallback(
    (id: string, label: string | null) => {
      if (label !== null) useMaps.getState().updateEdge(mapId, id, { label: label.trim() || undefined });
      useDiagramUI.getState().edit(null);
    },
    [mapId],
  );
  const selectEdge = useCallback((id: string) => useDiagramUI.getState().select({ kind: "edge", id }), []);
  const editEdge = useCallback((id: string) => useDiagramUI.getState().edit({ kind: "edge", id }), []);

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
      const ui = useDiagramUI.getState();
      if (ui.editing) return;
      const sel = ui.selection;
      const mod = e.metaKey || e.ctrlKey;
      if (e.key === "Escape") {
        ui.select(null);
        setQuickAdd(null);
        return;
      }
      if (!sel) return;
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        deleteSelection();
      } else if (e.key === "Enter" || e.key === "F2") {
        e.preventDefault();
        ui.edit(sel);
      } else if (mod && e.key.toLowerCase() === "d" && sel.kind === "shape") {
        e.preventDefault();
        duplicate(sel.id);
      } else if (e.key.startsWith("Arrow") && sel.kind === "shape") {
        e.preventDefault();
        const s = useMaps.getState().maps[mapId]?.shapes?.[sel.id];
        if (!s) return;
        const step = e.shiftKey ? GRID * 2 : 1;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        useMaps.getState().moveShapes(mapId, { [sel.id]: { x: s.x + dx, y: s.y + dy } });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mapId, deleteSelection, duplicate]);

  if (!map) return null;
  const title = getTitle(map, tDefaults("untitled"));

  const selectedShape = selection?.kind === "shape" ? shapes[selection.id] : undefined;
  const selectedEdge = selection?.kind === "edge" ? map.edges?.[selection.id] : undefined;

  const miniNodes = Object.values(shapes).map((s) => ({
    id: s.id,
    ...boxes[s.id],
    color: shapeDef(s.type).kind === "zone" ? "rgba(148,163,184,0.25)" : (s.color ?? shapeDef(s.type).color),
  }));

  const doExportPng = async () => {
    setExportOpen(false);
    const bounds = boundsOf(Object.values(boxesRef.current));
    if (!viewportRef.current || !bounds) return;
    useDiagramUI.getState().select(null);
    // Zone headers stick out above their box.
    await exportPng(viewportRef.current, { ...bounds, y: bounds.y - 16, h: bounds.h + 16 }, title);
  };

  const shared = sharedProps;
  const renderShape = (s: DiagramShape) => {
    const zone = shapeDef(s.type).kind === "zone";
    return (
      <NodeFrame key={s.id} id={s.id} x={s.x} y={s.y} observer={zone ? null : observer} className={zone ? "pointer-events-none" : ""}>
        <ShapeView
          shape={s}
          selected={selection?.kind === "shape" && selection.id === s.id}
          targeted={connect?.target === s.id}
          editing={editing?.kind === "shape" && editing.id === s.id}
          typeName={typeName(s.type)}
          onResizeStart={zone ? onResizeStart : undefined}
          {...shared}
        />
      </NodeFrame>
    );
  };

  const btn = "rounded-lg px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:hover:bg-transparent";
  const toggle = (on: boolean) => `${btn} ${on ? "bg-slate-100 font-medium text-slate-900" : ""}`;
  const empty = Object.keys(shapes).length === 0;

  return (
    <ViewportContext value={vp}>
      <div className="relative h-screen w-screen overflow-hidden bg-slate-50">
        <Background gap={24} size={1.2} color="#cbd5e1" />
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
            const type = e.dataTransfer.getData(DRAG_MIME);
            if (!isShapeType(type)) return;
            e.preventDefault();
            addShapeAt(type, toWorld(e.clientX, e.clientY));
          }}
          onDoubleClick={(e) => {
            const target = e.target as Element;
            if (target.closest("[data-node-id], .nodrag")) return;
            setQuickAdd({ screen: toLocal(e.clientX, e.clientY), world: toWorld(e.clientX, e.clientY), source: null });
          }}
        >
          <PanZoomPane
            viewportRef={viewportRef}
            hidden={!fitted}
            getNodePosition={getNodePosition}
            onNodeClick={selectShape}
            onNodeDragStart={onNodeDragStart}
            onNodeDoubleClick={editShape}
            onNodeDrag={onNodeDrag}
            onPaneClick={clearSelection}
          >
            {ordered.zones.map(renderShape)}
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
          </PanZoomPane>

          {quickAdd && (
            <QuickAdd
              x={quickAdd.screen.x}
              y={quickAdd.screen.y}
              onClose={() => setQuickAdd(null)}
              onPick={(type) => {
                addShapeAt(type, quickAdd.world, quickAdd.source);
                setQuickAdd(null);
              }}
            />
          )}
        </div>

        {empty && fitted && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="max-w-sm text-center">
              <TechIcon name="workflow" className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 font-medium text-slate-500">{t("emptyTitle")}</p>
              <p className="mt-1 text-sm text-slate-400">{t("emptyText")}</p>
            </div>
          </div>
        )}

        <Controls onFit={() => fitView(300)} labels={{ zoomIn: tEditor("zoomIn"), zoomOut: tEditor("zoomOut"), fit: tEditor("centerTitle") }} />
        <MiniMap nodes={miniNodes} />

        <Panel position="top-left">
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white/95 p-1 shadow-sm backdrop-blur">
            <Link href="/" className={btn} title={tEditor("myMaps")}>
              {tEditor("maps")}
            </Link>
            <div className="mx-1 h-5 w-px bg-slate-200" />
            {renaming ? (
              <input
                autoFocus
                defaultValue={title}
                className="w-56 rounded-md border border-sky-400 px-2 py-1 text-sm font-semibold outline-none"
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
              <button className="max-w-60 truncate rounded-md px-2 py-1 text-sm font-semibold text-slate-900 hover:bg-slate-100" title={t("renameTitle")} onClick={() => setRenaming(true)}>
                {title}
              </button>
            )}
            <span className="mr-1 rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-semibold text-violet-700">{t("badge")}</span>
          </div>
        </Panel>

        {paletteOpen && (
          <Panel position="top-left" style={{ top: 68, bottom: 120 }}>
            <Palette onPick={addFromPalette} />
          </Panel>
        )}

        <Panel position="top-center">
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white/95 p-1 shadow-sm backdrop-blur">
            <button className={toggle(paletteOpen)} title={t("componentsTitle")} onClick={() => setPaletteOpen((v) => !v)}>
              {t("components")}
            </button>
            <button className={toggle(snapOn)} title={t("snapTitle")} onClick={() => setSnapOn((v) => !v)}>
              {t("snap")}
            </button>
            <div className="mx-1 h-5 w-px bg-slate-200" />
            <button className={btn} disabled={!selection} title={tEditor("deleteTitle")} onClick={deleteSelection}>
              {tEditor("delete")}
            </button>
            <button className={btn} title={tEditor("centerTitle")} onClick={() => fitView(300)}>
              {tEditor("center")}
            </button>
          </div>
        </Panel>

        <Panel position="top-right">
          <div className="relative flex items-center gap-1 rounded-xl border border-slate-200 bg-white/95 p-1 shadow-sm backdrop-blur">
            <LocaleSwitcher className="border-0 py-1.5" />
            <button className={btn} onClick={() => setExportOpen((v) => !v)}>
              {tEditor("export")}
            </button>
            {exportOpen && (
              <div className="absolute right-0 top-full mt-1 w-40 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
                <button className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-100" onClick={doExportPng}>
                  {tEditor("exportPng")}
                </button>
                <button
                  className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-100"
                  onClick={() => {
                    exportJson(map, title);
                    setExportOpen(false);
                  }}
                >
                  {tEditor("exportJson")}
                </button>
              </div>
            )}
          </div>
        </Panel>

        {(selectedShape || selectedEdge) && (
          <Panel position="top-right" style={{ top: 68 }}>
            {selectedShape ? (
              <ShapeInspector
                key={selectedShape.id}
                shape={selectedShape}
                onChange={(patch) => useMaps.getState().updateShape(mapId, selectedShape.id, patch)}
                onDuplicate={() => duplicate(selectedShape.id)}
                onDelete={deleteSelection}
              />
            ) : (
              selectedEdge && (
                <EdgeInspector
                  key={selectedEdge.id}
                  edge={selectedEdge}
                  sourceLabel={shapes[selectedEdge.source]?.label || typeName(shapes[selectedEdge.source]?.type ?? "")}
                  targetLabel={shapes[selectedEdge.target]?.label || typeName(shapes[selectedEdge.target]?.type ?? "")}
                  onChange={(patch) => {
                    useMaps.getState().updateEdge(mapId, selectedEdge.id, patch);
                    const remembered: Partial<DiagramEdge> = {};
                    if (patch.routing) remembered.routing = patch.routing;
                    if (patch.style) remembered.style = patch.style;
                    if (patch.arrow) remembered.arrow = patch.arrow;
                    if ("animated" in patch) remembered.animated = patch.animated || undefined;
                    if (Object.keys(remembered).length) setEdgeDefaults((d) => ({ ...d, ...remembered }));
                  }}
                  onDelete={deleteSelection}
                />
              )
            )}
          </Panel>
        )}

        <div className="pointer-events-none absolute bottom-5 left-1/2 hidden -translate-x-1/2 rounded-full bg-white/90 px-4 py-1.5 text-xs text-slate-500 shadow-sm ring-1 ring-slate-200 lg:block">
          {t("hint")}
        </div>
      </div>
    </ViewportContext>
  );
}

const selectShape = (id: string) => useDiagramUI.getState().select({ kind: "shape", id });
const editShape = (id: string) => useDiagramUI.getState().edit({ kind: "shape", id });
const clearSelection = () => useDiagramUI.getState().select(null);

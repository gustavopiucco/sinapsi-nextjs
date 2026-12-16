"use client";

import { memo, useId } from "react";
import { edgePath, pendingPath, type Box, type Pt } from "@/lib/diagram/geometry";
import type { DiagramEdge } from "@/lib/types";
import { InlineText } from "./ShapeView";
import { RichTextView } from "./RichText";

export const DEFAULT_EDGE_COLOR = "#64748b";

const DASH = { solid: undefined, dashed: "8 6", dotted: "2 5" } as const;

type Routed = { edge: DiagramEdge; d: string; mid: Pt; color: string };

function route(edges: DiagramEdge[], boxes: Record<string, Box>): Routed[] {
  const out: Routed[] = [];
  for (const edge of edges) {
    const a = boxes[edge.source];
    const b = boxes[edge.target];
    if (!a || !b) continue;
    const { d, mid } = edgePath(a, b, edge.routing);
    out.push({ edge, d, mid, color: edge.color ?? DEFAULT_EDGE_COLOR });
  }
  return out;
}

/** Connections (SVG, world space) and their labels (HTML, so they can be edited in place). */
export const DiagramEdges = memo(function DiagramEdges({
  edges,
  boxes,
  selectedId,
  editingId,
  pending,
  onSelect,
  onEdit,
  onEditDone,
}: {
  edges: DiagramEdge[];
  boxes: Record<string, Box>;
  selectedId: string | null;
  editingId: string | null;
  /** Connection being drawn from a shape to the pointer. */
  pending: { from: Box; to: Pt } | null;
  onSelect: (id: string) => void;
  onEdit: (id: string) => void;
  onEditDone: (id: string, label: string | null) => void;
}) {
  const uid = useId().replace(/:/g, "");
  const routed = route(edges, boxes);
  const colors = [...new Set(routed.map((r) => r.color).concat("#0ea5e9"))];
  const marker = (c: string) => `url(#${uid}-a-${c.replace(/[^a-z0-9]/gi, "")})`;

  return (
    <>
      <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width={1} height={1}>
        <defs>
          {colors.map((c) => (
            <marker
              key={c}
              id={`${uid}-a-${c.replace(/[^a-z0-9]/gi, "")}`}
              viewBox="0 0 10 10"
              refX={8.5}
              refY={5}
              markerWidth={7}
              markerHeight={7}
              markerUnits="userSpaceOnUse"
              orient="auto-start-reverse"
            >
              <path d="M0,0 L10,5 L0,10 z" fill={c} />
            </marker>
          ))}
        </defs>
        {routed.map(({ edge, d, color }) => {
          const selected = edge.id === selectedId;
          const arrow = edge.arrow ?? "end";
          const dash = DASH[edge.style ?? "solid"] ?? (edge.animated ? "8 6" : undefined);
          return (
            <g key={edge.id}>
              {selected && <path d={d} fill="none" stroke="#38bdf8" strokeOpacity={0.35} strokeWidth={8} strokeLinecap="round" />}
              <path
                d={d}
                fill="none"
                stroke={color}
                strokeWidth={selected ? 2.5 : 2}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={dash}
                className={edge.animated ? "edge-flow" : undefined}
                markerEnd={arrow !== "none" ? marker(color) : undefined}
                markerStart={arrow === "both" ? marker(color) : undefined}
              />
              {/* Wide invisible stroke: makes the line easy to click. */}
              <path
                d={d}
                fill="none"
                stroke="transparent"
                strokeWidth={14}
                className="nodrag cursor-pointer"
                style={{ pointerEvents: "stroke" }}
                data-edge-id={edge.id}
                onPointerDown={() => onSelect(edge.id)}
                onDoubleClick={() => onEdit(edge.id)}
              />
            </g>
          );
        })}
        {pending && (
          <path d={pendingPath(pending.from, pending.to)} fill="none" stroke="#0ea5e9" strokeWidth={2} strokeDasharray="6 5" markerEnd={marker("#0ea5e9")} />
        )}
      </svg>
      {routed.map(({ edge, mid }) => {
        const editing = edge.id === editingId;
        if (!editing && !edge.label) return null;
        return (
          <div
            key={edge.id}
            className={`nodrag absolute z-[1] -translate-x-1/2 -translate-y-1/2 cursor-pointer whitespace-nowrap rounded-md border bg-white dark:bg-slate-900 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-400 shadow-sm ${
              edge.id === selectedId ? "border-sky-400" : "border-slate-200 dark:border-slate-700"
            }`}
            style={{ left: mid.x, top: mid.y }}
            data-edge-id={edge.id}
            onPointerDown={() => onSelect(edge.id)}
            onDoubleClick={() => onEdit(edge.id)}
          >
            {editing ? (
              <div className="min-w-16">
                <InlineText initial={edge.label ?? ""} className="text-center text-[11px] font-medium" onDone={(t) => onEditDone(edge.id, t)} />
              </div>
            ) : (
              <RichTextView value={edge.label ?? ""} />
            )}
          </div>
        );
      })}
    </>
  );
});

"use client";

import { memo } from "react";
import { adaptInk, isDark, ROOT_COLOR, topicLook } from "@/lib/colors";
import { computeLayout, type LayoutBox } from "@/lib/layout";
import { colorOf, iconOf, shapeDef } from "@/lib/diagram/catalog";
import { branchPath, edgePath, type Box } from "@/lib/diagram/geometry";
import { TechIcon } from "@/components/icons";
import { isTopic, type MindMap } from "@/lib/types";
import { plainText } from "@/lib/richtext";

const PAD = 48;
/** Past this many world units per screen pixel, labels would be unreadable dots: draw placeholders instead. */
const TEXT_MAX_PX = 6;

/** Boxes of every element, sized by estimate (the editor measures them instead). */
function estimateGeometry(map: MindMap) {
  const layout = computeLayout(map, {});
  const boxes: Record<string, Box> = {};
  for (const [id, b] of Object.entries(layout)) boxes[id] = { x: b.x, y: b.y, w: b.w, h: b.h };
  return { layout, boxes };
}

/** Static, non-interactive thumbnail of a board: its trees, diagram elements and connections. */
export default memo(function BoardPreview({ map, emptyLabel }: { map: MindMap; emptyLabel: string }) {
  const { layout, boxes } = estimateGeometry(map);
  const all = Object.values(boxes);
  if (all.length === 0) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-slate-300 dark:text-slate-600">
        <TechIcon name="grid" className="h-8 w-8" />
        <span className="text-xs font-medium">{emptyLabel}</span>
      </div>
    );
  }

  const minX = Math.min(...all.map((b) => b.x)) - PAD;
  const minY = Math.min(...all.map((b) => b.y)) - PAD;
  const maxX = Math.max(...all.map((b) => b.x + b.w)) + PAD;
  const maxY = Math.max(...all.map((b) => b.y + b.h)) + PAD;
  // Keep a minimum extent so a single topic isn't blown up to fill the whole card.
  const w = Math.max(maxX - minX, 640);
  const h = Math.max(maxY - minY, 400);
  const vx = minX - (w - (maxX - minX)) / 2;
  const vy = minY - (h - (maxY - minY)) / 2;

  return (
    <svg viewBox={`${vx} ${vy} ${w} ${h}`} preserveAspectRatio="xMidYMid meet" className="h-full w-full" aria-hidden>
      {/* A card is about 300px wide. */}
      <BoardScene map={map} layout={layout} boxes={boxes} px={w / 300} />
    </svg>
  );
});

/**
 * SVG content (no <svg> wrapper) drawing a whole board in world coordinates: shared by the home list
 * thumbnails and the editor's minimap. `px` is about how many world units one screen pixel spans,
 * so lines stay visible and labels turn into placeholders when they'd be too small to read.
 */
export const BoardScene = memo(function BoardScene({
  map,
  layout,
  boxes,
  px,
}: {
  map: MindMap;
  layout: Record<string, LayoutBox>;
  boxes: Record<string, Box>;
  px: number;
}) {
  const showText = px <= TEXT_MAX_PX;
  /** Line width in world units, never thinner than ~0.8 screen px. */
  const sw = (base: number) => Math.max(base, px * 0.8);
  const visible = Object.values(map.nodes).filter((n) => layout[n.id] && boxes[n.id]);
  const zones = visible.filter((s) => shapeDef(s.type).kind === "zone");
  const others = visible.filter((s) => !isTopic(s) && shapeDef(s.type).kind !== "zone");
  const topics = visible.filter(isTopic);

  /** A label, or a rounded bar standing in for it when the board is too large to read. */
  const label = (text: string, x: number, y: number, maxW: number, size: number, cls: string, anchor: "middle" | "start" = "middle", fill?: string) =>
    showText ? (
      <text x={x} y={y} fontSize={size} textAnchor={anchor} dominantBaseline="central" className={cls} style={{ fontWeight: 600, fill }}>
        {text.length > maxW / (size * 0.55) ? `${text.slice(0, Math.max(1, Math.floor(maxW / (size * 0.55)) - 1))}…` : text}
      </text>
    ) : (
      text && (
        <rect
          x={anchor === "middle" ? x - Math.min(maxW, text.length * size * 0.5) / 2 : x}
          y={y - size * 0.35}
          width={Math.min(maxW, text.length * size * 0.5)}
          height={size * 0.7}
          rx={size * 0.35}
          className={cls}
          style={{ fill }}
          opacity={0.45}
        />
      )
    );

  return (
    <g aria-hidden>
      {zones.map((s) => {
        const b = boxes[s.id];
        const color = colorOf(s);
        return (
          <g key={s.id}>
            <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={18} fill={s.bg ?? color} fillOpacity={s.bg ? 1 : 0.06} stroke={color} strokeOpacity={0.6} strokeWidth={sw(2)} strokeDasharray="10 8" />
            {label(plainText(s.text), b.x + 20, b.y + 4, b.w - 40, 18, "fill-slate-600 dark:fill-slate-300", "start")}
          </g>
        );
      })}

      {visible.map((n) => {
        if (!n.parentId || !layout[n.parentId]) return null;
        const p = layout[n.parentId];
        const c = layout[n.id];
        return <path key={n.id} d={branchPath(p, c)} fill="none" stroke={c.color} strokeWidth={sw(3)} strokeLinecap="round" />;
      })}

      {Object.values(map.edges ?? {}).map((e) => {
        const a = boxes[e.source];
        const b = boxes[e.target];
        if (!a || !b) return null;
        return (
          <path
            key={e.id}
            d={edgePath(a, b, e.routing).d}
            fill="none"
            style={{ stroke: adaptInk(e.color ?? "#94a3b8") }}
            strokeWidth={sw(2.5)}
            strokeDasharray={e.style === "dashed" ? "10 7" : e.style === "dotted" ? "2 6" : undefined}
            strokeLinecap="round"
          />
        );
      })}

      {others.map((s) => {
        const b = boxes[s.id];
        const def = shapeDef(s.type);
        const color = colorOf(s);
        switch (def.kind) {
          case "note":
            return (
              <g key={s.id}>
                <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={6} fill={color} fillOpacity={0.22} />
                <rect x={b.x} y={b.y} width={b.w} height={5} rx={2} fill={color} fillOpacity={0.8} />
                {label(plainText(s.text).split("\n")[0], b.x + 14, b.y + 28, b.w - 28, 15, "fill-slate-700 dark:fill-slate-200", "start")}
              </g>
            );
          case "code":
            return (
              <g key={s.id}>
                <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={12} fill="#0f172a" />
                <rect x={b.x} y={b.y} width={b.w} height={4} rx={2} fill={s.color ?? "#38bdf8"} />
                {[0, 1, 2].map((i) => (
                  <circle key={i} cx={b.x + 16 + i * 14} cy={b.y + 20} r={4.5} fill={["#f87171", "#fbbf24", "#34d399"][i]} fillOpacity={0.8} />
                ))}
                {[0.7, 0.5, 0.82, 0.4].map((f, i) => (
                  <rect key={i} x={b.x + 14} y={b.y + 44 + i * 20} width={(b.w - 28) * f} height={8} rx={4} fill="#94a3b8" fillOpacity={0.35} />
                ))}
              </g>
            );
          case "text":
            return <g key={s.id}>{label(plainText(s.text).split("\n")[0], b.x + 8, b.y + b.h / 2, b.w - 8, 22, "", "start", adaptInk(color))}</g>;
          default:
            return (
              <g key={s.id}>
                <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={16} style={{ fill: s.bg ?? "var(--surface)" }} stroke="#94a3b8" strokeOpacity={0.45} strokeWidth={sw(1.5)} />
                <rect x={b.x + b.w / 2 - 22} y={b.y + 12} width={44} height={44} rx={12} fill={s.iconBg ?? color} fillOpacity={s.iconBg ? 1 : 0.14} />
                <TechIcon name={iconOf(s)} x={b.x + b.w / 2 - 13} y={b.y + 21} width={26} height={26} style={{ color }} />
                {label(plainText(s.text), b.x + b.w / 2, b.y + 78, b.w - 16, 14, s.bg ? "" : "fill-slate-700 dark:fill-slate-200", "middle", s.bg ? (isDark(s.bg) ? "#ffffff" : "#1e293b") : undefined)}
              </g>
            );
        }
      })}

      {topics.map((n) => {
        const b = layout[n.id];
        const root = b.depth === 0;
        const color = b.color;
        const look = topicLook(n, b.depth, color);
        // The default root is near-black: on the dark canvas it turns light, and so its text dark.
        const inkRoot = root && look.filled && !n.bg && color === ROOT_COLOR;
        return (
          <g key={n.id}>
            <rect
              x={b.x}
              y={b.y}
              width={b.w}
              height={b.h}
              rx={root ? 14 : 10}
              style={{ fill: inkRoot ? adaptInk(color) : look.bg, stroke: look.border }}
              strokeWidth={look.border ? sw(2.5) : undefined}
            />
            {label(
              plainText(n.text),
              b.x + b.w / 2,
              b.y + b.h / 2,
              b.w - (root ? 24 : 20),
              root ? 18 : 14,
              inkRoot && !n.ink ? "fill-white dark:fill-slate-900" : "",
              "middle",
              inkRoot && !n.ink ? undefined : look.ink,
            )}
          </g>
        );
      })}
    </g>
  );
});

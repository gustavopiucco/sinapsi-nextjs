"use client";

import { memo } from "react";
import type { LayoutBox } from "@/lib/layout";
import type { MindMap } from "@/lib/types";

/** Horizontal bezier from (sx, sy) to (tx, ty), leaving and entering sideways. */
function bezier(sx: number, sy: number, tx: number, ty: number, dir: 1 | -1) {
  const d = (tx - sx) * dir;
  const offset = d >= 0 ? d / 2 : 6.25 * Math.sqrt(-d);
  return `M${sx},${sy} C${sx + dir * offset},${sy} ${tx - dir * offset},${ty} ${tx},${ty}`;
}

/** Connections from each visible node to its parent, drawn in world space. */
export const MindEdges = memo(function MindEdges({ map, layout }: { map: MindMap; layout: Record<string, LayoutBox> }) {
  return (
    <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width={1} height={1}>
      {Object.entries(layout).map(([id, b]) => {
        const parentId = map.nodes[id]?.parentId;
        const p = parentId ? layout[parentId] : undefined;
        if (!p) return null;
        const right = b.side === "right";
        const d = right
          ? bezier(p.x + p.w, p.y + p.h / 2, b.x, b.y + b.h / 2, 1)
          : bezier(p.x, p.y + p.h / 2, b.x + b.w, b.y + b.h / 2, -1);
        return (
          <path
            key={id}
            d={d}
            fill="none"
            stroke={b.color}
            strokeWidth={b.depth === 1 ? 3 : 2}
            strokeLinecap="round"
          />
        );
      })}
    </svg>
  );
});

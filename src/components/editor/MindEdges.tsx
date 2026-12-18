"use client";

import { memo } from "react";
import { branchPath } from "@/lib/diagram/geometry";
import type { LayoutBox } from "@/lib/layout";
import type { MindMap } from "@/lib/types";

/** Connections from each visible node to its parent (between the sides that face each other), drawn in world space. */
export const MindEdges = memo(function MindEdges({ map, layout }: { map: MindMap; layout: Record<string, LayoutBox> }) {
  return (
    <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width={1} height={1}>
      {Object.entries(layout).map(([id, b]) => {
        const parentId = map.nodes[id]?.parentId;
        const p = parentId ? layout[parentId] : undefined;
        if (!p) return null;
        return (
          <path
            key={id}
            d={branchPath(p, b)}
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

"use client";

import type { CSSProperties } from "react";

/** Which edges a resize handle moves: a side (one dimension) or a corner (both). */
export type ResizeDir = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

export const RESIZE_CURSOR: Record<ResizeDir, string> = {
  n: "ns-resize",
  s: "ns-resize",
  e: "ew-resize",
  w: "ew-resize",
  ne: "nesw-resize",
  sw: "nesw-resize",
  nw: "nwse-resize",
  se: "nwse-resize",
};

const CORNERS = ["nw", "ne", "sw", "se"] as const;
const SIDES = ["n", "s", "e", "w"] as const;

// Sizes are divided by the canvas zoom (`--zoom`, set by PanZoomPane), so the handles keep the same size on screen.
const HS = "calc(10px / var(--zoom, 1))"; // corner square
const ET = "calc(8px / var(--zoom, 1))"; // side strip thickness
const half = (v: string) => `calc(${v} / -2)`;

function cornerStyle(dir: (typeof CORNERS)[number]): CSSProperties {
  return {
    width: HS,
    height: HS,
    [dir.includes("n") ? "top" : "bottom"]: half(HS),
    [dir.includes("w") ? "left" : "right"]: half(HS),
    borderWidth: "calc(1.5px / var(--zoom, 1))",
    cursor: RESIZE_CURSOR[dir],
  };
}

function sideStyle(dir: (typeof SIDES)[number]): CSSProperties {
  const vertical = dir === "e" || dir === "w";
  return vertical
    ? { top: HS, bottom: HS, width: ET, [dir === "w" ? "left" : "right"]: half(ET), cursor: RESIZE_CURSOR[dir] }
    : { left: HS, right: HS, height: ET, [dir === "n" ? "top" : "bottom"]: half(ET), cursor: RESIZE_CURSOR[dir] };
}

/**
 * The eight resize handles around a selected box (inside a `relative` element of the box's size): the corners
 * change width and height, the sides (strips along each edge, lit on hover) only one of them. Connection dots on
 * the middle of the sides stay above the strips.
 */
export function ResizeHandles({ onResizeStart }: { onResizeStart: (dir: ResizeDir, e: React.PointerEvent) => void }) {
  return (
    <span className="edit-only pointer-events-none absolute inset-0">
      {SIDES.map((dir) => (
        <span
          key={dir}
          onPointerDown={(e) => onResizeStart(dir, e)}
          className="nodrag pointer-events-auto absolute z-[9] rounded-full transition-colors hover:bg-sky-500/40"
          style={sideStyle(dir)}
        />
      ))}
      {CORNERS.map((dir) => (
        <span
          key={dir}
          onPointerDown={(e) => onResizeStart(dir, e)}
          className="nodrag pointer-events-auto absolute z-[11] rounded-[2px] border-sky-500 bg-white shadow-sm transition-transform hover:scale-125 dark:bg-slate-900"
          style={cornerStyle(dir)}
        />
      ))}
    </span>
  );
}

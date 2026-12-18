import type { BoardNode } from "./types";

export const BRANCH_COLORS = [
  "#3b82f6",
  "#ef4444",
  "#10b981",
  "#f59e0b",
  "#8b5cf6",
  "#ec4899",
  "#14b8a6",
  "#f97316",
];

export const ROOT_COLOR = "#1e293b";

/** Near-black defaults that would vanish on the dark canvas. */
const DARK_INKS = new Set(["#0f172a", "#1e293b", "#334155"]);

/** Swaps near-black colors for a light slate in dark mode (via `color-scheme`); other colors pass through. */
export const adaptInk = (color: string) => (DARK_INKS.has(color.toLowerCase()) ? `light-dark(${color}, #cbd5e1)` : color);

/** Whether a #rrggbb color is dark enough to need light text on it (`limit`: the luminance below which it is). */
export function isDark(color: string, limit = 0.18): boolean {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color);
  if (!m) return false;
  const [r, g, b] = m.slice(1).map((h) => parseInt(h, 16) / 255);
  // Relative luminance (sRGB, roughly): dark below the point where white text reads better than black.
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b) < limit;
}

/**
 * The look of a topic's box: its own `fill`, `bg`, `ink` and `border` (none of them inherited), each
 * falling back to the default of its depth, drawn with the branch `color`: a root and its direct
 * children are filled with it, deeper topics are outlined with it.
 */
export function topicLook(n: Pick<BoardNode, "fill" | "bg" | "ink" | "border">, depth: number, color: string) {
  const filled = n.fill ? n.fill === "solid" : depth <= 1;
  const bg = n.bg ?? (filled ? color : "var(--surface)");
  // On a background of its own, the text follows its luminance (white on anything but a light color, as on the branch colors).
  const ink = n.ink ?? (n.bg ? (isDark(n.bg, 0.5) ? "#ffffff" : "#1e293b") : filled ? "#ffffff" : "var(--ink)");
  /** The branch color as a line on the canvas (a near-black one turns light in dark mode). */
  const accent = adaptInk(color);
  const border = n.border ?? (filled ? undefined : accent);
  /** The plain outlined look (theme surface and ink): the icon then takes the branch color (`accent`). */
  const plain = !filled && !n.bg && !n.ink;
  return { filled, bg, ink, border, plain, accent };
}

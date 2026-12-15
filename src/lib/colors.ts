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

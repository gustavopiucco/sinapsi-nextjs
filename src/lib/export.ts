"use client";

import { toPng } from "html-to-image";
import type { Rect } from "@/components/canvas/viewport";
import type { MindMap } from "./types";

export function download(filename: string, href: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  a.click();
}

export function slugify(s: string) {
  return (
    s
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "sinapsi"
  );
}

export function exportJson(map: MindMap, title: string) {
  const blob = new Blob([JSON.stringify(map, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  download(`${slugify(title)}.sinapsi.json`, url);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Renders the world-space content of `viewport` inside `bounds` to a PNG and downloads it. */
export async function exportPng(viewport: HTMLElement, bounds: Rect, title: string) {
  // Let the caller's state changes (e.g. clearing the selection) reach the DOM first.
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const pad = 80;
  const width = Math.ceil(bounds.w + pad * 2);
  const height = Math.ceil(bounds.h + pad * 2);
  const opts = {
    // Same backdrop as the canvas in the current theme.
    backgroundColor: getComputedStyle(document.documentElement).getPropertyValue("--background").trim() || "#f8fafc",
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
}

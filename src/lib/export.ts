"use client";

import { toPng } from "html-to-image";
import type { Rect } from "@/components/canvas/viewport";
import type { MapHistory, MindMap } from "./types";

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

/** Downloads the board as JSON; with `history`, its undo/redo steps go along (read back on import). */
export function exportJson(map: MindMap, title: string, history?: MapHistory) {
  const data = history && (history.past.length || history.future.length) ? { ...map, history } : map;
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  download(`${slugify(title)}.sinapsi.json`, url);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Renders the world-space content of `viewport` inside `bounds` to a PNG data URL. */
async function renderPng(viewport: HTMLElement, bounds: Rect) {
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
    return { url: await toPng(viewport, opts), width, height };
  } catch {
    return { url: await toPng(viewport, { ...opts, skipFonts: true }), width, height };
  }
}

/** Renders the world-space content of `viewport` inside `bounds` to a PNG and downloads it. */
export async function exportPng(viewport: HTMLElement, bounds: Rect, title: string) {
  download(`${slugify(title)}.png`, (await renderPng(viewport, bounds)).url);
}

/**
 * Renders the content in the light theme (ink-friendly), fits it on one page and opens the
 * browser's print dialog for it.
 */
export async function printDiagram(viewport: HTMLElement, bounds: Rect, title: string) {
  const root = document.documentElement;
  const theme = root.getAttribute("data-theme");
  root.setAttribute("data-theme", "light");
  let image: Awaited<ReturnType<typeof renderPng>>;
  try {
    image = await renderPng(viewport, bounds);
  } finally {
    if (theme) root.setAttribute("data-theme", theme);
    else root.removeAttribute("data-theme");
  }

  const iframe = document.createElement("iframe");
  iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument;
  const win = iframe.contentWindow;
  if (!doc || !win) return iframe.remove();
  const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  const orientation = image.width > image.height ? "landscape" : "portrait";
  doc.open();
  doc.write(`<!DOCTYPE html><html><head><title>${escape(title)}</title><style>
@page { size: ${orientation}; margin: 10mm; }
html, body { margin: 0; height: 100%; background: #fff; }
body { display: flex; align-items: center; justify-content: center; }
img { max-width: 100%; max-height: 100%; object-fit: contain; }
</style></head><body><img alt="" src="${image.url}"></body></html>`);
  doc.close();
  const img = doc.querySelector("img")!;
  const cleanup = () => setTimeout(() => iframe.remove(), 0);
  const print = () => {
    win.addEventListener("afterprint", cleanup, { once: true });
    win.focus();
    win.print();
    // Fallback for browsers that don't fire afterprint (print() blocks until the dialog closes).
    setTimeout(cleanup, 60_000);
  };
  if (img.complete) print();
  else img.onload = print;
}

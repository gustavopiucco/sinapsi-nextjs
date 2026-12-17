import type { Box } from "./diagram/geometry";
import { migrateNode } from "./migrate";
import type { BoardNode, DiagramEdge } from "./types";
import { isNode, isRecord } from "./validate";

/**
 * Copied board elements: nodes (each copied node with its subtree), the connections between them and
 * the area they took on the board. Each node in `tops` becomes a root when pasted, placed where its box was.
 */
export type BoardClip = { nodes: BoardNode[]; tops: string[]; edges: DiagramEdge[]; bounds: Box };

/** Marks the text written to the system clipboard as Sinapsi elements. */
const CLIP_TYPE = "sinapsi/clipboard";
const CLIP_VERSION = 1;

/** The last copy of this tab, used when the system clipboard can't be read or written. */
let memory: { clip: BoardClip; text: string } | null = null;

export function encodeClip(clip: BoardClip): string {
  return JSON.stringify({ type: CLIP_TYPE, version: CLIP_VERSION, ...clip });
}

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Elements copied by any Sinapsi (another tab or board), from the clipboard's text; null if the text isn't that. */
export function parseClip(text: string | null | undefined): BoardClip | null {
  if (!text || !text.trimStart().startsWith("{")) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(raw) || raw.type !== CLIP_TYPE || !isNum(raw.version) || raw.version > CLIP_VERSION) return null;
  const { nodes: rawNodes, tops: rawTops, edges: rawEdges, bounds: b } = raw;
  if (!Array.isArray(rawNodes) || !Array.isArray(rawTops) || !isRecord(b) || !isNum(b.x) || !isNum(b.y) || !isNum(b.w) || !isNum(b.h)) return null;
  const nodes = rawNodes.filter(isRecord).map(migrateNode).filter(isNode);
  const ids = new Set(nodes.map((n) => n.id));
  // Keep the trees closed: links to nodes that didn't come along are dropped, and an orphan becomes a top.
  const tops = new Set(rawTops.filter((id): id is string => typeof id === "string" && ids.has(id)));
  for (const n of nodes) {
    n.children = n.children.filter((c) => ids.has(c));
    if (!n.parentId || !ids.has(n.parentId)) {
      n.parentId = null;
      tops.add(n.id);
    }
    if (tops.has(n.id) && (!isNum(n.x) || !isNum(n.y))) Object.assign(n, { x: b.x, y: b.y });
  }
  const edges = (Array.isArray(rawEdges) ? rawEdges : []).filter(
    (e): e is DiagramEdge => isRecord(e) && typeof e.id === "string" && typeof e.source === "string" && typeof e.target === "string" && ids.has(e.source) && ids.has(e.target),
  );
  if (!tops.size) return null;
  return { nodes, tops: [...tops], edges, bounds: { x: b.x, y: b.y, w: b.w, h: b.h } };
}

/**
 * Puts elements on the system clipboard, so they can be pasted in another tab or board. With a `copy`
 * event (⌘C) its data is set directly; otherwise (a menu) the async Clipboard API is used, or, where it
 * isn't available (pages not served over https or localhost), a `copy` command.
 */
export function writeClip(clip: BoardClip, event?: ClipboardEvent) {
  const text = encodeClip(clip);
  memory = { clip, text };
  if (event?.clipboardData) {
    event.clipboardData.setData("text/plain", text);
    event.preventDefault();
    return;
  }
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).catch(() => copyCommand(text));
    return;
  }
  copyCommand(text);
}

function copyCommand(text: string) {
  const onCopy = (e: ClipboardEvent) => {
    e.clipboardData?.setData("text/plain", text);
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  window.addEventListener("copy", onCopy, { capture: true, once: true });
  try {
    document.execCommand("copy");
  } finally {
    window.removeEventListener("copy", onCopy, { capture: true });
  }
}

/** The elements in a `paste` event (⌘V), or null when what's on the clipboard isn't compatible. */
export function clipFromEvent(event: ClipboardEvent): BoardClip | null {
  const text = event.clipboardData?.getData("text/plain") ?? "";
  // Nothing readable on the clipboard (the copy couldn't reach it): this tab's own copy.
  if (!text && !event.clipboardData?.types.length) return memory?.clip ?? null;
  return parseClip(text);
}

/**
 * What the clipboard holds, checked without a paste event or a prompt (a menu that is opening):
 * compatible elements, null when it was read and holds nothing compatible, or undefined when it can't
 * be read now (no permission granted yet, or a browser that confirms every read, as Firefox and Safari).
 */
export async function peekClip(): Promise<BoardClip | null | undefined> {
  if (!(await readGranted())) return undefined;
  try {
    return parseClip(await navigator.clipboard.readText());
  } catch {
    return undefined;
  }
}

/** Reads the clipboard on a click (it may ask for permission); falls back to this tab's own copy. */
export async function readClip(): Promise<BoardClip | null> {
  try {
    return parseClip(await navigator.clipboard.readText());
  } catch {
    return memory?.clip ?? null;
  }
}

async function readGranted(): Promise<boolean> {
  if (!navigator.clipboard?.readText || !navigator.permissions?.query) return false;
  try {
    const status = await navigator.permissions.query({ name: "clipboard-read" as PermissionName });
    return status.state === "granted";
  } catch {
    // Firefox and Safari don't know this permission.
    return false;
  }
}

import type { MindMap } from "../types";
import type { AIOp } from "./ops";

export type Box = { x: number; y: number; w: number; h: number };

export interface AIImage {
  mediaType: "image/png" | "image/jpeg" | "image/gif" | "image/webp";
  /** Base64, without the data: prefix. */
  data: string;
}

/** POST /api/ai */
export interface AIRequest {
  map: MindMap;
  /** Rendered box of every element (shapes and topics), in world coordinates. */
  boxes: Record<string, Box>;
  /** Ids of the selected elements. */
  selection: string[];
  /**
   * Topics and shapes the person pinned as the AI context. When not empty, only they (with a topic's
   * subtree and a zone's contents), the selection and what connects to them are described to the
   * AI; the rest of the board is given only as occupied areas.
   */
  context: string[];
  /** World area currently visible on screen. */
  view: Box;
  prompt: string;
  images: AIImage[];
  locale: string;
}

/** Response: one JSON event per line. */
export type AIEvent =
  | { type: "op"; op: AIOp }
  | { type: "message"; text: string }
  | { type: "error"; message: string }
  | { type: "done" };

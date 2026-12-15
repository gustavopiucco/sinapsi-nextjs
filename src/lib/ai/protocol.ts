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

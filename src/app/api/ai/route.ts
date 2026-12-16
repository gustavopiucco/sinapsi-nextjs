import Anthropic from "@anthropic-ai/sdk";
import type { NextRequest } from "next/server";
import { runBoardAgent } from "@/lib/ai/agent";
import type { AIEvent, AIRequest } from "@/lib/ai/protocol";
import { isMindMap } from "@/lib/validate";

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];
const MAX_IMAGES = 4;

function isRequest(v: unknown): v is AIRequest {
  if (!v || typeof v !== "object") return false;
  const r = v as Partial<AIRequest>;
  return (
    isMindMap(r.map) &&
    typeof r.prompt === "string" &&
    r.prompt.trim().length > 0 &&
    r.prompt.length < 200_000 &&
    !!r.boxes &&
    typeof r.boxes === "object" &&
    Array.isArray(r.selection) &&
    Array.isArray(r.context) &&
    r.context.length <= 500 &&
    r.context.every((id) => typeof id === "string") &&
    !!r.view &&
    typeof r.locale === "string" &&
    Array.isArray(r.images) &&
    r.images.length <= MAX_IMAGES &&
    r.images.every((i) => i && IMAGE_TYPES.includes(i.mediaType) && typeof i.data === "string")
  );
}

/** Streams the AI's board changes as newline-delimited JSON events (see lib/ai/protocol). */
export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  if (!isRequest(body)) return Response.json({ error: "invalid request" }, { status: 400 });

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (e: AIEvent) => controller.enqueue(encoder.encode(`${JSON.stringify(e)}\n`));
      try {
        await runBoardAgent(body, emit, request.signal);
      } catch (err) {
        if (!request.signal.aborted) {
          console.error(err);
          let message = "unexpected";
          if (err instanceof Anthropic.AuthenticationError) message = "auth";
          else if (err instanceof Anthropic.RateLimitError) message = "rate_limit";
          else if (err instanceof Anthropic.APIError) message = err.status === 529 ? "overloaded" : "api";
          else if (err instanceof Anthropic.AnthropicError && /api ?key|credentials/i.test(err.message)) message = "auth";
          emit({ type: "error", message });
        }
      } finally {
        try {
          controller.close();
        } catch {}
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}

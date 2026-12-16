import { connection, type NextRequest } from "next/server";
import { loadHistory, saveHistory } from "@/lib/db";
import { parseHistory } from "@/lib/validate";

export async function GET(_request: NextRequest, ctx: RouteContext<"/api/maps/[id]/history">) {
  // Always read the file at request time (never prerender the database contents).
  await connection();
  const { id } = await ctx.params;
  return Response.json(await loadHistory(id));
}

export async function PUT(request: NextRequest, ctx: RouteContext<"/api/maps/[id]/history">) {
  const { id } = await ctx.params;
  const history = parseHistory(await request.json());
  if (!history) {
    return Response.json({ error: "invalid history" }, { status: 400 });
  }
  await saveHistory(id, history);
  return new Response(null, { status: 204 });
}

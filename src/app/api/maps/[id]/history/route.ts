import { connection, type NextRequest } from "next/server";
import { loadHistory, saveHistory } from "@/lib/db";
import { isMapHistory } from "@/lib/validate";

export async function GET(_request: NextRequest, ctx: RouteContext<"/api/maps/[id]/history">) {
  // Always read the file at request time (never prerender the database contents).
  await connection();
  const { id } = await ctx.params;
  return Response.json(await loadHistory(id));
}

export async function PUT(request: NextRequest, ctx: RouteContext<"/api/maps/[id]/history">) {
  const { id } = await ctx.params;
  const body: unknown = await request.json();
  if (!isMapHistory(body)) {
    return Response.json({ error: "invalid history" }, { status: 400 });
  }
  await saveHistory(id, body);
  return new Response(null, { status: 204 });
}

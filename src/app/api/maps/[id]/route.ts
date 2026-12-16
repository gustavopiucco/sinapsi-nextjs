import type { NextRequest } from "next/server";
import { deleteMap, saveMap } from "@/lib/db";
import { parseBoard } from "@/lib/validate";

export async function PUT(request: NextRequest, ctx: RouteContext<"/api/maps/[id]">) {
  const { id } = await ctx.params;
  // A board in an older format (e.g. from a tab still running an old version) is converted, not refused.
  const map = parseBoard(await request.json());
  if (!map || map.id !== id) {
    return Response.json({ error: "invalid map" }, { status: 400 });
  }
  await saveMap(map);
  return new Response(null, { status: 204 });
}

export async function DELETE(_request: NextRequest, ctx: RouteContext<"/api/maps/[id]">) {
  const { id } = await ctx.params;
  await deleteMap(id);
  return new Response(null, { status: 204 });
}

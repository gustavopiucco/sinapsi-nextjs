import type { NextRequest } from "next/server";
import { deleteMap, saveMap } from "@/lib/db";
import { isMindMap } from "@/lib/validate";

export async function PUT(request: NextRequest, ctx: RouteContext<"/api/maps/[id]">) {
  const { id } = await ctx.params;
  const body: unknown = await request.json();
  if (!isMindMap(body) || body.id !== id) {
    return Response.json({ error: "invalid map" }, { status: 400 });
  }
  await saveMap(body);
  return new Response(null, { status: 204 });
}

export async function DELETE(_request: NextRequest, ctx: RouteContext<"/api/maps/[id]">) {
  const { id } = await ctx.params;
  await deleteMap(id);
  return new Response(null, { status: 204 });
}

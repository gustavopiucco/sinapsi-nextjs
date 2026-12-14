import { connection } from "next/server";
import { listMaps } from "@/lib/db";

export async function GET() {
  // Always read the file at request time (never prerender the database contents).
  await connection();
  return Response.json(await listMaps());
}

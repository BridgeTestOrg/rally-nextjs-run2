import { connection } from "next/server";
import { now } from "@/lib/clock";
import { courtsApi } from "@/lib/courts";
import { parseFilters } from "@/lib/filters";

/** `GET /api/courts?state=&day=&time=&lights=1&parking=1` — one entry per matching court. */
export async function GET(request: Request): Promise<Response> {
  // Request-time route: never prerendered at build time.
  await connection();
  const instant = now();
  const filters = parseFilters(new URL(request.url).searchParams);
  return Response.json(courtsApi(filters, instant), {
    headers: { "Cache-Control": "no-store" },
  });
}

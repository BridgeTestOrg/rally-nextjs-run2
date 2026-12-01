import { connection } from "next/server";
import { now } from "@/lib/clock";
import { getConditions } from "@/lib/conditions";

/** `GET /api/conditions` — one entry per city, CO, CA, NJ, in the documented shape. */
export async function GET(): Promise<Response> {
  // Request-time route: never prerendered, so `next build` never calls the weather service.
  await connection();
  const instant = now();
  const entries = await getConditions(instant);
  const body = entries.map((entry) => ({
    city: entry.city,
    state: entry.state,
    available: entry.available,
    nextOpen: entry.nextOpen
      ? { courtId: entry.nextOpen.courtId, time: entry.nextOpen.time }
      : null,
    tempF: entry.tempF,
    windMph: entry.windMph,
    rainPct: entry.rainPct,
    verdict: entry.verdict,
    updatedAt: entry.updatedAt,
  }));
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}

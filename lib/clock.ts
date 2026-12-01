const ISO_WITH_OFFSET =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(Z|[+-](\d{2}):(\d{2}))$/;

function invalid(): Error {
  return new Error(
    "RALLY_NOW must be an ISO 8601 date-time with an explicit offset, " +
      "for example 2026-11-17T17:40:00-07:00 or 2026-11-18T00:40:00Z.",
  );
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * The application clock: the only place in Rally that reads the current time.
 *
 * Ownership: RNL-2 (Foundation) owns this module and `now()`. RNL-3 through
 * RNL-6 call it read-only and must not add a second clock.
 *
 * - When `process.env.RALLY_NOW` is absent, returns the real time.
 * - Otherwise it must be a complete ISO 8601 date-time with an explicit `Z` or
 *   `±HH:MM` offset and a real calendar date. Anything else (including an empty
 *   value) throws an `Error` naming `RALLY_NOW`, so a misconfigured fixed clock
 *   fails loudly instead of falling back to real time.
 * - The variable is read on every call, not at module load, so tests can change it.
 *
 * Server-side only: no `'use client'` module may import this, and the setting is
 * never exposed as `NEXT_PUBLIC_`. Because `next.config.ts` enables
 * `cacheComponents`, a Server Component may call `now()` only after
 * `await connection()` (from `next/server`) inside a Suspense subtree; see
 * `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/connection.md`
 * and `io.md`. No Foundation component calls it.
 */
export function now(): Date {
  const raw = process.env.RALLY_NOW;
  if (raw === undefined) return new Date();

  const m = ISO_WITH_OFFSET.exec(raw);
  if (!m) throw invalid();

  const [year, month, day, hours, minutes, seconds] = [
    m[1], m[2], m[3], m[4], m[5], m[6] ?? "0",
  ].map(Number);
  if (
    month < 1 || month > 12 ||
    day < 1 || day > daysInMonth(year, month) ||
    hours > 23 || minutes > 59 || seconds > 59
  ) {
    throw invalid();
  }
  if (m[7] !== "Z" && (Number(m[8]) > 23 || Number(m[9]) > 59)) {
    throw invalid();
  }

  const instant = new Date(raw);
  if (!Number.isFinite(instant.getTime())) throw invalid();
  return instant;
}

/**
 * Pure wording helpers for the Live conditions section: the next-open line and
 * the freshness stamp. Both take the request instant explicitly and never read
 * the clock, so `RALLY_NOW` drives them through `LiveCards`.
 */
import type { ConditionsEntry } from "@/lib/conditions";
import { content, fill } from "@/lib/content";
import { time, weekday } from "@/lib/format";

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

/**
 * The local calendar date of `instant` in `timeZone`, as a whole-day ordinal
 * (days since 1970-01-01). Comparing ordinals compares calendar dates, so the
 * result is correct across DST changes and month or year ends, and never
 * depends on the process time zone.
 */
function localDay(instant: Date, timeZone: string): number {
  const parts: Partial<Record<Intl.DateTimeFormatPartTypes, string>> = {};
  for (const part of new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant)) {
    parts[part.type] = part.value;
  }
  return (
    Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)) / DAY_MS
  );
}

/**
 * "Next open: Northridge Park, 6:00 pm" (today), "…, tomorrow 7:30 am",
 * "…, Saturday 9:00 am" (any later day) or the no-slot wording, judged by the
 * slot's local calendar date against `instant`'s, both in `timeZone`.
 */
export function nextOpenText(
  nextOpen: ConditionsEntry["nextOpen"],
  timeZone: string,
  instant: Date,
): string {
  const { live } = content;
  if (nextOpen === null) return live.noOpenSlot;

  const slot = new Date(nextOpen.time);
  const values = { court: nextOpen.courtName, time: time(slot, timeZone) };
  const days = localDay(slot, timeZone) - localDay(instant, timeZone);
  if (days <= 0) return fill(live.nextOpen, values);
  if (days === 1) return fill(live.nextOpenTomorrow, values);
  return fill(live.nextOpenLater, { ...values, weekday: weekday(slot, timeZone) });
}

/** Whole minutes from `timestamp` to `instant`, floored and never negative. */
function ageMinutes(timestamp: number, instant: Date): number {
  return Math.max(0, Math.floor((instant.getTime() - timestamp) / MINUTE_MS));
}

/**
 * The freshness stamp under the cards.
 *
 * - Some city available: the age of the oldest `updatedAt` among the
 *   available entries ("updated just now" at 0, else "updated N min ago").
 * - None available: the age of the newest `checkedAt` ("last checked N min
 *   ago", including 0). An empty list (a rejected fetch) counts as checked at
 *   `instant`.
 */
export function stampText(entries: readonly ConditionsEntry[], instant: Date): string {
  const { live } = content;
  const updated = entries
    .filter((entry) => entry.available && entry.updatedAt !== null)
    .map((entry) => Date.parse(entry.updatedAt as string));

  if (updated.length > 0) {
    const age = ageMinutes(Math.min(...updated), instant);
    return age === 0 ? live.stampJustNow : fill(live.stamp, { minutes: age });
  }

  const checked = entries.map((entry) => Date.parse(entry.checkedAt));
  const newest = checked.length > 0 ? Math.max(...checked) : instant.getTime();
  return fill(live.stampDown, { minutes: ageMinutes(newest, instant) });
}

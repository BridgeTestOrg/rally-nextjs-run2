/**
 * Court-local schedule logic: opening hours, closures, target dates, slots,
 * open-now, status copy and the next open slot for a city.
 *
 * Pure and client-safe (no `server-only`, no clock): every function takes the
 * instant explicitly and works in the court's own `timezone`.
 */
import { content, fill } from "@/lib/content";
import { hour, weekday } from "@/lib/format";
import {
  addLocalDays,
  isoWithOffset,
  localParts,
  weekdayOf,
  zonedInstant,
  type Weekday,
} from "@/lib/zoned";

export type { Weekday };
export type Day = "today" | "tomorrow" | "sat";
export type StateCode = "CO" | "CA" | "NJ";

export type Closure = { date: string; reason: string };

/** One court record, exactly as in `data/courts.json`. */
export type Court = {
  id: string;
  name: string;
  city: string;
  state: StateCode;
  /** IANA time zone (lower-case key, as in the data file). */
  timezone: string;
  lat: number;
  lon: number;
  courts: number;
  lights: boolean;
  parking: boolean;
  slots: Record<Weekday, string[]>;
  closures: Closure[];
};

export type Hours = { open: string; close: string };

/** Fixed opening hours in each court's local time, by lights. */
export const OPENING_HOURS = {
  withLights: { open: "07:00", close: "22:00" },
  withoutLights: { open: "07:00", close: "19:00" },
} as const satisfies Record<"withLights" | "withoutLights", Hours>;

export type Slot = { hhmm: string; at: string };

export type Status = {
  closed: boolean;
  statusText: string;
  closedReason: string | null;
};

export type NextOpen = { courtId: string; courtName: string; time: string };

function toMinutes(hhmm: string): number {
  return Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
}

/** The court's opening window `[open, close)`, local `HH:MM`. */
export function hours(court: Court): Hours {
  return court.lights ? OPENING_HOURS.withLights : OPENING_HOURS.withoutLights;
}

/** The closure on a local date, or `undefined`. */
export function closureOn(court: Court, localDate: string): Closure | undefined {
  return court.closures.find((closure) => closure.date === localDate);
}

/**
 * The court-local date a day filter refers to: `today` is the local date,
 * `tomorrow` the next calendar day, `sat` the coming Saturday (today when it
 * is already Saturday locally).
 */
export function targetDate(day: Day, court: Court, instant: Date): string {
  const today = localParts(instant, court.timezone);
  if (day === "today") return today.date;
  if (day === "tomorrow") return addLocalDays(today.date, 1);
  const order: Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
  return addLocalDays(today.date, 6 - order.indexOf(today.weekday));
}

/**
 * Slots for a day, in data-file order, each with its offset ISO start. Empty
 * on a closure date. When the target is the court's local today, only starts
 * strictly after `instant` are kept.
 */
export function slotsFor(court: Court, day: Day, instant: Date): Slot[] {
  const target = targetDate(day, court, instant);
  if (closureOn(court, target)) return [];
  const isToday = target === localParts(instant, court.timezone).date;
  const out: Slot[] = [];
  for (const hhmm of court.slots[weekdayOf(target)]) {
    const at = zonedInstant(target, hhmm, court.timezone);
    if (isToday && at.getTime() <= instant.getTime()) continue;
    out.push({ hhmm, at: isoWithOffset(at, court.timezone) });
  }
  return out;
}

/** Open right now: local time in `[open, close)` and no closure today. */
export function openNow(court: Court, instant: Date): boolean {
  const local = localParts(instant, court.timezone);
  if (closureOn(court, local.date)) return false;
  const { open, close } = hours(court);
  return local.minutes >= toMinutes(open) && local.minutes < toMinutes(close);
}

/** Status line for a court on a day, from `content.finder` copy. */
export function status(court: Court, day: Day, instant: Date): Status {
  const copy = content.finder;
  const tz = court.timezone;
  const target = targetDate(day, court, instant);

  const closure = closureOn(court, target);
  if (closure) {
    // Midday on the target date names its weekday in the court's zone.
    const dayName = weekday(zonedInstant(target, "12:00", tz), tz);
    return {
      closed: true,
      statusText: fill(copy.statusClosure, { dayName, reason: closure.reason }),
      closedReason: closure.reason,
    };
  }

  const local = localParts(instant, tz);
  if (target === local.date) {
    const { open, close } = hours(court);
    if (local.minutes >= toMinutes(close)) {
      return { closed: true, statusText: copy.statusClosedNow, closedReason: null };
    }
    if (local.minutes >= toMinutes(open)) {
      const closeAt = zonedInstant(target, close, tz);
      return {
        closed: false,
        statusText: fill(copy.statusOpenUntil, { time: hour(closeAt, tz) }),
        closedReason: null,
      };
    }
    return { closed: false, statusText: copy.statusClosedNow, closedReason: null };
  }

  return {
    closed: false,
    statusText: court.lights
      ? copy.statusHoursWithLights
      : copy.statusHoursWithoutLights,
    closedReason: null,
  };
}

/**
 * The earliest slot across a city's courts that starts strictly after
 * `instant`, scanning local days 0–7 inclusive and skipping closure dates.
 * Ties keep the earlier court in file order. `null` when there is none.
 */
export function nextOpenForCity(
  courts: readonly Court[],
  instant: Date,
): NextOpen | null {
  let best: { court: Court; at: Date } | null = null;
  for (const court of courts) {
    const today = localParts(instant, court.timezone).date;
    for (let d = 0; d <= 7; d += 1) {
      const date = addLocalDays(today, d);
      if (closureOn(court, date)) continue;
      for (const hhmm of court.slots[weekdayOf(date)]) {
        const at = zonedInstant(date, hhmm, court.timezone);
        if (at.getTime() <= instant.getTime()) continue;
        if (best === null || at.getTime() < best.at.getTime()) {
          best = { court, at };
        }
      }
    }
  }
  if (best === null) return null;
  return {
    courtId: best.court.id,
    courtName: best.court.name,
    time: isoWithOffset(best.at, best.court.timezone),
  };
}

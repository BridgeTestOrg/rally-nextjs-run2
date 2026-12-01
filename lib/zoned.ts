/**
 * Zoned time adapter: converts between instants and wall-clock values in an
 * explicit IANA time zone, using only `Intl`. It never reads the process or
 * browser zone and never reads the clock, so every caller passes the instant.
 *
 * Client-safe: no `server-only` import, no clock import.
 */

export type Weekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export type LocalParts = {
  /** Local calendar date, `YYYY-MM-DD`. */
  date: string;
  weekday: Weekday;
  /** Minutes since local midnight, 0–1439. */
  minutes: number;
  /** Seconds within the local minute, 0–59. */
  seconds: number;
};

const WEEKDAYS: Record<string, Weekday> = {
  Mon: "mon",
  Tue: "tue",
  Wed: "wed",
  Thu: "thu",
  Fri: "fri",
  Sat: "sat",
  Sun: "sun",
};

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatters.set(timeZone, f);
  }
  return f;
}

type Fields = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: Weekday;
};

function fields(instant: Date, timeZone: string): Fields {
  const out: Partial<Record<Intl.DateTimeFormatPartTypes, string>> = {};
  for (const part of formatter(timeZone).formatToParts(instant)) {
    out[part.type] = part.value;
  }
  const weekday = WEEKDAYS[out.weekday ?? ""];
  if (!weekday) throw new Error(`Unexpected weekday for ${timeZone}`);
  return {
    year: Number(out.year),
    month: Number(out.month),
    day: Number(out.day),
    // Some ICU builds still print "24" for midnight even with h23.
    hour: Number(out.hour) % 24,
    minute: Number(out.minute),
    second: Number(out.second),
    weekday,
  };
}

function pad(n: number, width = 2): string {
  return String(n).padStart(width, "0");
}

/** The local wall-clock time of `instant` in `timeZone`, as if it were UTC (ms). */
function wallMs(instant: Date, timeZone: string): number {
  const f = fields(instant, timeZone);
  return Date.UTC(f.year, f.month - 1, f.day, f.hour, f.minute, f.second);
}

/** UTC offset of `timeZone` at `instant`, in ms (local minus UTC), whole seconds. */
function offsetMs(instant: Date, timeZone: string): number {
  const seconds = Math.floor(instant.getTime() / 1000) * 1000;
  return wallMs(new Date(seconds), timeZone) - seconds;
}

function parseDate(localDate: string): [number, number, number] {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(localDate);
  if (!m) throw new Error(`Invalid local date: ${localDate}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function parseHhmm(hhmm: string): [number, number] {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) {
    throw new Error(`Invalid local time: ${hhmm}`);
  }
  return [Number(m[1]), Number(m[2])];
}

/** Local date, weekday, minutes since midnight and seconds of `instant` in `timeZone`. */
export function localParts(instant: Date, timeZone: string): LocalParts {
  const f = fields(instant, timeZone);
  return {
    date: `${pad(f.year, 4)}-${pad(f.month)}-${pad(f.day)}`,
    weekday: f.weekday,
    minutes: f.hour * 60 + f.minute,
    seconds: f.second,
  };
}

/**
 * The instant at which the wall clock in `timeZone` reads `localDate hhmm`.
 *
 * The wall time is first treated as a provisional UTC value; the offset guess
 * is then refined twice (once from the offset in effect just before, once
 * just after), so a DST boundary gets the right offset. Every candidate is
 * round-tripped through the zone:
 * - a repeated (fall-back) wall time resolves to the earlier occurrence;
 * - a skipped (spring-forward) wall time resolves to the transition instant,
 *   the first valid local time after the gap.
 */
export function zonedInstant(
  localDate: string,
  hhmm: string,
  timeZone: string,
): Date {
  const [year, month, day] = parseDate(localDate);
  const [hour, minute] = parseHhmm(hhmm);
  const wall = Date.UTC(year, month - 1, day, hour, minute);

  // DST transitions are never closer than a day apart, so the offsets twelve
  // hours either side bracket every offset the wall time can have.
  const before = offsetMs(new Date(wall - 12 * HOUR), timeZone);
  const after = offsetMs(new Date(wall + 12 * HOUR), timeZone);

  const matches = [wall - before, wall - after].filter(
    (candidate) => wallMs(new Date(candidate), timeZone) === wall,
  );
  if (matches.length > 0) return new Date(Math.min(...matches));

  // Spring-forward gap: find the transition, the first instant whose offset
  // is the later one. It lies between the two candidates.
  let lo = Math.min(wall - before, wall - after);
  let hi = Math.max(wall - before, wall - after);
  while (hi - lo > 1000) {
    const mid = Math.floor((lo + hi) / 2000) * 1000;
    if (offsetMs(new Date(mid), timeZone) === after) hi = mid;
    else lo = mid;
  }
  return new Date(hi);
}

/** `2026-11-17T18:00:00-07:00`: local date-time with seconds and a signed offset (never `Z`). */
export function isoWithOffset(instant: Date, timeZone: string): string {
  const f = fields(instant, timeZone);
  const offsetMinutes = Math.round(offsetMs(instant, timeZone) / MINUTE);
  const sign = offsetMinutes < 0 ? "-" : "+";
  const abs = Math.abs(offsetMinutes);
  return (
    `${pad(f.year, 4)}-${pad(f.month)}-${pad(f.day)}` +
    `T${pad(f.hour)}:${pad(f.minute)}:${pad(f.second)}` +
    `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
  );
}

/** Calendar arithmetic on a `YYYY-MM-DD` string; never adds multiples of 24 h to an instant. */
export function addLocalDays(localDate: string, n: number): string {
  const [year, month, day] = parseDate(localDate);
  const d = new Date(Date.UTC(year, month - 1, day + n));
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

const INDEXED: Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/** The weekday of a `YYYY-MM-DD` calendar date. */
export function weekdayOf(localDate: string): Weekday {
  const [year, month, day] = parseDate(localDate);
  return INDEXED[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
}

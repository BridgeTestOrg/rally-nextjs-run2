import "server-only";

/**
 * Rally's court data source. The only module that imports
 * `data/courts.json`; a static module import is a predictable read under
 * Cache Components, so no `connection()` is needed. The file is shape-checked
 * once at module load and a malformed file throws.
 *
 * Client components may use `import type` from here, never a value import.
 */
import raw from "@/data/courts.json";
import { inTimeBucket, type Filters } from "@/lib/filters";
import {
  OPENING_HOURS,
  openNow,
  slotsFor,
  status,
  type Court,
  type Day,
  type Hours,
  type Slot,
  type StateCode,
} from "@/lib/schedule";
import type { Weekday } from "@/lib/zoned";

export type CourtRow = {
  id: string;
  name: string;
  city: string;
  state: StateCode;
  timeZone: string;
  courts: number;
  lights: boolean;
  parking: boolean;
  closed: boolean;
  statusText: string;
  /** Closure reason for the row's target date, or `null`. */
  closedReason: string | null;
  slots: Slot[];
};

/** One entry of `GET /api/courts`, exactly the documented shape. */
export type CourtsApiEntry = {
  id: string;
  name: string;
  city: string;
  state: StateCode;
  timezone: string;
  courts: number;
  lights: boolean;
  parking: boolean;
  openNow: boolean;
  status: string;
  /** Today's closure reason, or `null`. */
  closedReason: string | null;
  slots: Record<Day, string[]>;
};

export type OpeningHours = { withLights: Hours; withoutLights: Hours };

// ---------------------------------------------------------------------------
// One-time shape check
// ---------------------------------------------------------------------------

const WEEKDAYS: readonly Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const STATES: readonly StateCode[] = ["CO", "CA", "NJ"];
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function fail(where: string, problem: string): never {
  throw new Error(`data/courts.json: ${where} ${problem}`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonEmptyString(value: unknown, where: string, field: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    fail(where, `has an invalid "${field}" (expected a non-empty string)`);
  }
  return value;
}

function bool(value: unknown, where: string, field: string): boolean {
  if (typeof value !== "boolean") fail(where, `has an invalid "${field}" (expected a boolean)`);
  return value;
}

function isRealDate(value: string): boolean {
  const m = DATE.exec(value);
  if (!m) return false;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day
  );
}

function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

function checkHours(value: unknown, where: string, expected: Hours): Hours {
  if (!isRecord(value)) fail(where, "is missing");
  if (value.open !== expected.open || value.close !== expected.close) {
    fail(
      where,
      `must be ${expected.open}–${expected.close} (lib/schedule.ts OPENING_HOURS), got ${String(value.open)}–${String(value.close)}`,
    );
  }
  return { open: expected.open, close: expected.close };
}

function checkCourt(value: unknown, index: number): Court {
  const at = `courts[${index}]`;
  if (!isRecord(value)) fail(at, "is not an object");
  const id = nonEmptyString(value.id, at, "id");
  const where = `court "${id}"`;
  const name = nonEmptyString(value.name, where, "name");
  const city = nonEmptyString(value.city, where, "city");
  const state = value.state;
  if (typeof state !== "string" || !(STATES as readonly string[]).includes(state)) {
    fail(where, `has an invalid "state" (expected CO, CA or NJ)`);
  }
  const timezone = nonEmptyString(value.timezone, where, "timezone");
  if (!isTimeZone(timezone)) fail(where, `has an unknown "timezone" ${timezone}`);
  const { lat, lon } = value;
  if (typeof lat !== "number" || !Number.isFinite(lat) || lat < -90 || lat > 90) {
    fail(where, `has an invalid "lat"`);
  }
  if (typeof lon !== "number" || !Number.isFinite(lon) || lon < -180 || lon > 180) {
    fail(where, `has an invalid "lon"`);
  }
  const courts = value.courts;
  if (typeof courts !== "number" || !Number.isInteger(courts) || courts < 1) {
    fail(where, `has an invalid "courts" (expected a positive integer)`);
  }
  const lights = bool(value.lights, where, "lights");
  const parking = bool(value.parking, where, "parking");

  if (!isRecord(value.slots)) fail(where, `has no "slots" object`);
  const window = lights ? OPENING_HOURS.withLights : OPENING_HOURS.withoutLights;
  const slots = {} as Record<Weekday, string[]>;
  for (const day of WEEKDAYS) {
    const list = value.slots[day];
    if (!Array.isArray(list)) fail(where, `has no "slots.${day}" array`);
    for (const start of list) {
      if (typeof start !== "string" || !HHMM.test(start)) {
        fail(where, `has an invalid "slots.${day}" start ${JSON.stringify(start)}`);
      }
      if (start < window.open || start >= window.close) {
        fail(
          where,
          `has "slots.${day}" start ${start} outside its opening hours [${window.open}, ${window.close})`,
        );
      }
    }
    slots[day] = [...(list as string[])];
  }

  if (!Array.isArray(value.closures)) fail(where, `has no "closures" array`);
  const closures = value.closures.map((closure, i) => {
    const cat = `${where} closures[${i}]`;
    if (!isRecord(closure)) fail(cat, "is not an object");
    const date = nonEmptyString(closure.date, cat, "date");
    if (!isRealDate(date)) fail(cat, `has an invalid "date" ${date}`);
    const reason = nonEmptyString(closure.reason, cat, "reason");
    return { date, reason };
  });

  return {
    id,
    name,
    city,
    state: state as StateCode,
    timezone,
    lat,
    lon,
    courts,
    lights,
    parking,
    slots,
    closures,
  };
}

/** Validates the parsed courts file. Exported for tests; throws on any malformed field. */
export function validateCourtsData(data: unknown): {
  courts: Court[];
  openingHours: OpeningHours;
} {
  if (!isRecord(data)) fail("root", "is not an object");
  if (!isRecord(data.openingHours)) fail("openingHours", "is missing");
  const openingHours = {
    withLights: checkHours(data.openingHours.withLights, "openingHours.withLights", OPENING_HOURS.withLights),
    withoutLights: checkHours(
      data.openingHours.withoutLights,
      "openingHours.withoutLights",
      OPENING_HOURS.withoutLights,
    ),
  };

  if (!Array.isArray(data.courts)) fail("courts", "is not an array");
  if (data.courts.length !== 6) fail("courts", `must list six courts, found ${data.courts.length}`);
  const courts = data.courts.map(checkCourt);

  const ids = new Set<string>();
  for (const court of courts) {
    if (ids.has(court.id)) fail(`court "${court.id}"`, "has a duplicate id");
    ids.add(court.id);
  }
  for (const state of STATES) {
    const group = courts.filter((court) => court.state === state);
    if (group.length === 0) fail("courts", `has no court in ${state}`);
    for (const court of group) {
      if (court.city !== group[0].city) {
        fail(`court "${court.id}"`, `has city ${court.city}, expected ${group[0].city} for ${state}`);
      }
      if (court.timezone !== group[0].timezone) {
        fail(`court "${court.id}"`, `has timezone ${court.timezone}, expected ${group[0].timezone} for ${state}`);
      }
    }
  }
  return { courts, openingHours };
}

const DATA = validateCourtsData(raw as unknown);

/** The light-dependent opening hours from the data file (checked against `OPENING_HOURS`). */
export const openingHours: OpeningHours = DATA.openingHours;

/** All six courts, in data-file order. */
export function getCourts(): Court[] {
  return [...DATA.courts];
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

/** State, lights and parking predicates, shared by the finder and the API. */
function matches(filters: Filters, court: Court): boolean {
  if (filters.state !== "all" && court.state !== filters.state) return false;
  if (filters.lights && !court.lights) return false;
  if (filters.parking && !court.parking) return false;
  return true;
}

/**
 * Finder rows: filter by state, lights and parking; keep a closed row with no
 * slots; otherwise narrow slots by time bucket and drop the court when none
 * remain. File order. `count` is the number of rows with `closed: false`.
 */
export function queryCourts(
  filters: Filters,
  instant: Date,
): { rows: CourtRow[]; count: number } {
  const rows: CourtRow[] = [];
  for (const court of DATA.courts) {
    if (!matches(filters, court)) continue;
    const st = status(court, filters.day, instant);
    const slots = st.closed
      ? []
      : slotsFor(court, filters.day, instant).filter((slot) =>
          inTimeBucket(slot.hhmm, filters.time),
        );
    if (!st.closed && slots.length === 0) continue;
    rows.push({
      id: court.id,
      name: court.name,
      city: court.city,
      state: court.state,
      timeZone: court.timezone,
      courts: court.courts,
      lights: court.lights,
      parking: court.parking,
      closed: st.closed,
      statusText: st.statusText,
      closedReason: st.closedReason,
      slots,
    });
  }
  return { rows, count: rows.filter((row) => !row.closed).length };
}

const API_DAYS: readonly Day[] = ["today", "tomorrow", "sat"];

/**
 * `GET /api/courts`: one entry per court matching state, lights and parking,
 * in file order; never drops a court for having no slots. `day` does not
 * filter. Each slots key is evaluated against its own target date: a closure
 * empties only that date's key, and after-hours "closed now" empties only the
 * keys whose target is the court's local today.
 */
export function courtsApi(filters: Filters, instant: Date): CourtsApiEntry[] {
  return DATA.courts
    .filter((court) => matches(filters, court))
    .map((court) => {
      const today = status(court, "today", instant);
      const slots = {} as Record<Day, string[]>;
      for (const day of API_DAYS) {
        slots[day] = status(court, day, instant).closed
          ? []
          : slotsFor(court, day, instant)
              .map((slot) => slot.hhmm)
              .filter((hhmm) => inTimeBucket(hhmm, filters.time));
      }
      return {
        id: court.id,
        name: court.name,
        city: court.city,
        state: court.state,
        timezone: court.timezone,
        courts: court.courts,
        lights: court.lights,
        parking: court.parking,
        openNow: openNow(court, instant),
        status: today.statusText,
        closedReason: today.closedReason,
        slots,
      };
    });
}


/**
 * Court finder filters, shared by `GET /api/courts` and the Finder's
 * server-rendered GET form. Pure and client-safe.
 */

export type StateFilter = "all" | "CO" | "CA" | "NJ";
export type DayFilter = "today" | "tomorrow" | "sat";
export type TimeFilter = "any" | "am" | "pm" | "eve";

export type Filters = {
  state: StateFilter;
  day: DayFilter;
  time: TimeFilter;
  lights: boolean;
  parking: boolean;
};

export type FilterParams =
  | URLSearchParams
  | Record<string, string | string[] | undefined>;

const STATES: readonly StateFilter[] = ["all", "CO", "CA", "NJ"];
const DAYS: readonly DayFilter[] = ["today", "tomorrow", "sat"];
const TIMES: readonly TimeFilter[] = ["any", "am", "pm", "eve"];

function first(params: FilterParams, name: string): string | undefined {
  if (params instanceof URLSearchParams) return params.get(name) ?? undefined;
  if (!Object.prototype.hasOwnProperty.call(params, name)) return undefined;
  const value = params[name];
  return Array.isArray(value) ? value[0] : value;
}

function oneOf<T extends string>(
  value: string | undefined,
  allowed: readonly T[],
  fallback: T,
): T {
  return (allowed as readonly string[]).includes(value ?? "")
    ? (value as T)
    : fallback;
}

/**
 * Parse finder filters from a query string or an awaited `searchParams`
 * record. The first occurrence of each name wins; each field falls back to
 * its default (`all`, `today`, `any`, `false`, `false`) on its own when
 * missing or invalid. `lights` and `parking` are true only for exactly `1`.
 */
export function parseFilters(params: FilterParams): Filters {
  return {
    state: oneOf(first(params, "state"), STATES, "all"),
    day: oneOf(first(params, "day"), DAYS, "today"),
    time: oneOf(first(params, "time"), TIMES, "any"),
    lights: first(params, "lights") === "1",
    parking: first(params, "parking") === "1",
  };
}

/**
 * Whether a local `HH:MM` start falls in a time bucket: `am` before 12:00,
 * `pm` 12:00–16:59, `eve` 17:00 or later, `any` everything.
 */
export function inTimeBucket(hhmm: string, time: TimeFilter): boolean {
  switch (time) {
    case "am":
      return hhmm < "12:00";
    case "pm":
      return hhmm >= "12:00" && hhmm < "17:00";
    case "eve":
      return hhmm >= "17:00";
    default:
      return true;
  }
}

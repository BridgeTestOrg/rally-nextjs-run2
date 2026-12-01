import "server-only";

/**
 * National Weather Service client: `/points` then `forecastHourly`, under one
 * 3 s budget per city, with success-only reuse for up to 10 minutes.
 *
 * - `fetchForecast` is the uncached transport. Both requests opt out of the
 *   framework fetch cache (`cache: 'no-store'`) and refuse redirects.
 * - `getForecast` is the cached entry point used by `lib/conditions.ts`
 *   (Approach B: a process-local success map, see below). Concurrent callers
 *   for the same forecast identity share one in-flight load; only successes
 *   are stored; a failure is never stored, so the next request tries that
 *   city again.
 *
 * `WEATHER_URL` and the clock key are read by the caller, outside any cached
 * scope, and passed in.
 */
import { now } from "@/lib/clock";

export const USER_AGENT = "Rally test app (hello@example.com)";
/** One deadline per city, covering both requests and both body reads. */
export const WEATHER_TIMEOUT_MS = 3_000;
/** A stored forecast may be reused while it is at most this old. */
export const MAX_AGE_MS = 10 * 60_000;

export type ForecastPeriod = {
  /** Period start, ISO 8601 with offset, as sent by the service. */
  start: string;
  /** Period end (exclusive), ISO 8601 with offset. */
  end: string;
  tempF: number;
  windMph: number;
  rainPct: number;
};

export type Forecast = {
  periods: ForecastPeriod[];
  /** When the successful fetch completed (`now().toISOString()`). */
  fetchedAt: string;
};

export type WeatherStage = "points" | "hourly" | "parse" | "timeout";

/** A per-city operational failure. The message never contains a URL or payload. */
export class WeatherError extends Error {
  readonly stage: WeatherStage;

  constructor(stage: WeatherStage, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "WeatherError";
    this.stage = stage;
  }
}

// ---------------------------------------------------------------------------
// Transport
// ---------------------------------------------------------------------------

/** Validates the configured base URL: http(s) and no embedded credentials. */
export function weatherBase(weatherUrl: string): URL {
  let base: URL;
  try {
    base = new URL(weatherUrl);
  } catch (cause) {
    throw new WeatherError("points", "WEATHER_URL is not a valid URL", { cause });
  }
  if (base.protocol !== "http:" && base.protocol !== "https:") {
    throw new WeatherError("points", "WEATHER_URL must use http or https");
  }
  if (base.username !== "" || base.password !== "") {
    throw new WeatherError("points", "WEATHER_URL must not contain credentials");
  }
  base.search = "";
  base.hash = "";
  return base;
}

function pointsUrl(base: URL, lat: number, lon: number): string {
  const path = base.pathname.replace(/\/+$/, "");
  return `${base.origin}${path}/points/${lat.toFixed(4)},${lon.toFixed(4)}`;
}

async function getJson(
  url: string,
  stage: "points" | "hourly",
  signal: AbortSignal,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/geo+json" },
      redirect: "error",
      cache: "no-store",
      signal,
    });
  } catch (cause) {
    if (signal.aborted) {
      throw new WeatherError("timeout", `${stage} request timed out`, { cause });
    }
    throw new WeatherError(stage, `${stage} request failed`, { cause });
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    throw new WeatherError(stage, `${stage} request returned HTTP ${response.status}`);
  }
  try {
    return await response.json();
  } catch (cause) {
    if (signal.aborted) {
      throw new WeatherError("timeout", `${stage} body timed out`, { cause });
    }
    throw new WeatherError("parse", `${stage} body is not valid JSON`, { cause });
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const ISO_OFFSET =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})$/;

function timestamp(value: unknown): number | null {
  if (typeof value !== "string" || !ISO_OFFSET.test(value)) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function bad(index: number, problem: string): WeatherError {
  return new WeatherError("parse", `forecast period ${index} ${problem}`);
}

function normalizePeriod(value: unknown, index: number): ForecastPeriod {
  if (!isRecord(value)) throw bad(index, "is not an object");
  const start = timestamp(value.startTime);
  const end = timestamp(value.endTime);
  if (start === null || end === null) throw bad(index, "has an invalid start or end time");
  if (start >= end) throw bad(index, "ends before it starts");

  const tempF = value.temperature;
  if (typeof tempF !== "number" || !Number.isFinite(tempF)) {
    throw bad(index, "has no numeric temperature");
  }
  if (value.temperatureUnit !== "F") throw bad(index, "is not in °F");

  const wind = typeof value.windSpeed === "string" ? value.windSpeed : "";
  const numbers = (wind.match(/\d+/g) ?? []).map(Number);
  if (numbers.length === 0 || !/mph/i.test(wind)) {
    throw bad(index, "has no wind speed in mph");
  }
  const windMph = Math.max(...numbers);

  const pop = value.probabilityOfPrecipitation;
  if (!isRecord(pop) || !("value" in pop)) {
    throw bad(index, "has no probabilityOfPrecipitation.value");
  }
  let rainPct: number;
  if (pop.value === null) {
    rainPct = 0;
  } else if (
    typeof pop.value === "number" &&
    Number.isFinite(pop.value) &&
    pop.value >= 0 &&
    pop.value <= 100
  ) {
    rainPct = pop.value;
  } else {
    throw bad(index, "has an invalid probabilityOfPrecipitation.value");
  }

  return {
    start: value.startTime as string,
    end: value.endTime as string,
    tempF,
    windMph,
    rainPct,
  };
}

/**
 * Fetch and normalize one hourly forecast. Throws a `WeatherError` on any
 * failure: a bad base URL, a network error, a non-2xx status, a redirect, a
 * cross-origin or credential-bearing `forecastHourly`, a malformed or empty
 * body, a non-°F temperature, or an abort of `signal` (stage `timeout`).
 */
export async function fetchForecast(
  lat: number,
  lon: number,
  weatherUrl: string,
  signal: AbortSignal,
): Promise<ForecastPeriod[]> {
  const base = weatherBase(weatherUrl);

  const points = await getJson(pointsUrl(base, lat, lon), "points", signal);
  const hourlyRaw =
    isRecord(points) && isRecord(points.properties)
      ? points.properties.forecastHourly
      : undefined;
  if (typeof hourlyRaw !== "string") {
    throw new WeatherError("parse", "points body has no properties.forecastHourly");
  }
  let hourly: URL;
  try {
    hourly = new URL(hourlyRaw);
  } catch (cause) {
    throw new WeatherError("parse", "forecastHourly is not a valid URL", { cause });
  }
  if (hourly.username !== "" || hourly.password !== "") {
    throw new WeatherError("parse", "forecastHourly must not contain credentials");
  }
  if (hourly.origin !== base.origin) {
    throw new WeatherError("parse", "forecastHourly is not on the WEATHER_URL origin");
  }

  const body = await getJson(hourly.href, "hourly", signal);
  const periods =
    isRecord(body) && isRecord(body.properties) ? body.properties.periods : undefined;
  if (!Array.isArray(periods) || periods.length === 0) {
    throw new WeatherError("parse", "hourly body has no properties.periods");
  }
  return periods.map(normalizePeriod);
}

// ---------------------------------------------------------------------------
// Freshness
// ---------------------------------------------------------------------------

/**
 * Whether a stored forecast may be reused at `instant`: its `fetchedAt` is a
 * valid timestamp no later than `instant` and at most 10 minutes before it.
 */
export function isFresh(fetchedAt: string, instant: Date): boolean {
  const fetched = Date.parse(fetchedAt);
  if (!Number.isFinite(fetched)) return false;
  const age = instant.getTime() - fetched;
  return age >= 0 && age <= MAX_AGE_MS;
}

// ---------------------------------------------------------------------------
// Shared loads and success-only reuse (Approach B)
//
// The production probe (see docs/RNL-3-courts-and-weather.md) showed that a
// failure thrown inside `'use cache'` is not stored, but it reaches the caller
// as an untyped digest error and Next logs it itself, so the one sanitized
// per-city log could not hold. Successes are therefore kept in this
// process-local map instead, never in a framework data cache.
// ---------------------------------------------------------------------------

export type ForecastRequest = {
  /** City key, e.g. the state code. */
  cityKey: string;
  lat: number;
  lon: number;
  /** The configured `WEATHER_URL`. */
  weatherUrl: string;
  /** The raw `RALLY_NOW` value, or `'live'` when unset. */
  clockKey: string;
};

const inFlight = new Map<string, Promise<Forecast>>();
/** Successful forecasts only, by forecast identity. */
const successes = new Map<string, Forecast>();

function identity(req: ForecastRequest): string {
  let endpoint: string;
  try {
    endpoint = weatherBase(req.weatherUrl).href;
  } catch {
    endpoint = req.weatherUrl;
  }
  return JSON.stringify([
    req.cityKey,
    req.lat.toFixed(4),
    req.lon.toFixed(4),
    endpoint,
    req.clockKey,
  ]);
}

/**
 * Start a load for an identity, or join the one already in flight. The entry
 * is registered before any asynchronous work can yield and removed (only if
 * it is still this entry) when the load settles either way. A success replaces
 * the stored value; a failure stores nothing. One 3 s deadline per load,
 * covering both requests and body reads; no retries.
 */
function loadShared(key: string, req: ForecastRequest): Promise<Forecast> {
  const existing = inFlight.get(key);
  if (existing) return existing;

  const promise = Promise.resolve().then(async () => {
    const signal = AbortSignal.timeout(WEATHER_TIMEOUT_MS);
    const periods = await fetchForecast(req.lat, req.lon, req.weatherUrl, signal);
    const forecast: Forecast = { periods, fetchedAt: now().toISOString() };
    successes.set(key, forecast);
    return forecast;
  });
  inFlight.set(key, promise);
  const clear = () => {
    if (inFlight.get(key) === promise) inFlight.delete(key);
  };
  promise.then(clear, clear);
  return promise;
}

/**
 * The forecast for one city at `instant`. A stored success is reused only
 * while `isFresh(fetchedAt, instant)`; otherwise the call starts a load or
 * joins the one in flight, and that result is used as is. Throws the load's
 * `WeatherError` on failure.
 */
export async function getForecast(req: ForecastRequest, instant: Date): Promise<Forecast> {
  const key = identity(req);
  const stored = successes.get(key);
  if (stored && isFresh(stored.fetchedAt, instant)) return stored;
  if (stored) successes.delete(key);
  return loadShared(key, req);
}

/** Test hook: forget every stored and in-flight forecast. */
export function resetForecastCache(): void {
  inFlight.clear();
  successes.clear();
}

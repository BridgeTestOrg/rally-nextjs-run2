import "server-only";

/**
 * Live conditions for the three launch cities: the next open slot and the
 * forecast for that slot's hour. Each city runs independently under its own
 * 3 s budget; one city's operational failure never affects the others.
 */
import { getCourts } from "@/lib/courts";
import { nextOpenForCity, type Court, type StateCode } from "@/lib/schedule";
import { verdict, type Verdict } from "@/lib/verdict";
import { WeatherError, getForecast } from "@/lib/weather";
import { isoWithOffset } from "@/lib/zoned";

export type { Verdict };

export type ConditionsEntry = {
  city: string;
  state: StateCode;
  available: boolean;
  nextOpen: {
    courtId: string;
    courtName: string;
    /** ISO 8601 with offset. */
    time: string;
  } | null;
  tempF: number | null;
  windMph: number | null;
  rainPct: number | null;
  verdict: Verdict | null;
  /** When the forecast was fetched, ISO 8601 with the city's offset. */
  updatedAt: string | null;
  /** IANA time zone of the city. */
  timeZone: string;
  /** This attempt's instant, ISO 8601 with the city's offset. */
  checkedAt: string;
};

const CITY_ORDER: readonly StateCode[] = ["CO", "CA", "NJ"];
export const DEFAULT_WEATHER_URL = "https://api.weather.gov";

type City = { state: StateCode; city: string; timeZone: string; courts: Court[] };

function cities(): City[] {
  const courts = getCourts();
  return CITY_ORDER.map((state) => {
    const group = courts.filter((court) => court.state === state);
    return {
      state,
      city: group[0].city,
      timeZone: group[0].timezone,
      courts: group,
    };
  });
}

/** Server-side settings, read at request time outside any cached scope. */
function settings(): { weatherUrl: string; clockKey: string } {
  const weatherUrl = process.env.WEATHER_URL;
  return {
    weatherUrl: weatherUrl && weatherUrl.trim() !== "" ? weatherUrl : DEFAULT_WEATHER_URL,
    clockKey: process.env.RALLY_NOW ?? "live",
  };
}

async function forCity(
  city: City,
  instant: Date,
  config: { weatherUrl: string; clockKey: string },
): Promise<ConditionsEntry> {
  const next = nextOpenForCity(city.courts, instant);
  const unavailable: ConditionsEntry = {
    city: city.city,
    state: city.state,
    available: false,
    nextOpen: next,
    tempF: null,
    windMph: null,
    rainPct: null,
    verdict: null,
    updatedAt: null,
    timeZone: city.timeZone,
    checkedAt: isoWithOffset(instant, city.timeZone),
  };
  if (next === null) return unavailable;

  const court = city.courts.find((c) => c.id === next.courtId) as Court;
  let forecast;
  try {
    forecast = await getForecast(
      { cityKey: city.state, lat: court.lat, lon: court.lon, ...config },
      instant,
    );
  } catch (error) {
    if (!(error instanceof WeatherError)) throw error;
    console.error(
      `[conditions] weather unavailable for ${city.city} (${city.state}) at stage ${error.stage}`,
      { cause: error },
    );
    return unavailable;
  }

  const slot = Date.parse(next.time);
  const period = forecast.periods.find(
    (p) => Date.parse(p.start) <= slot && slot < Date.parse(p.end),
  );
  // A valid forecast that does not cover the slot is an ordinary miss.
  if (!period) return unavailable;

  return {
    ...unavailable,
    available: true,
    tempF: period.tempF,
    windMph: period.windMph,
    rainPct: period.rainPct,
    verdict: verdict(period),
    updatedAt: isoWithOffset(new Date(forecast.fetchedAt), city.timeZone),
  };
}

/**
 * Conditions for CO, CA and NJ, in that order. The three cities are fetched
 * at once. Per-city operational failures (network, timeout, non-2xx,
 * malformed upstream) become `available: false` entries, so this promise does
 * not reject for them; malformed bundled data and programming errors still do.
 */
export async function getConditions(instant: Date): Promise<ConditionsEntry[]> {
  const config = settings();
  return Promise.all(cities().map((city) => forCity(city, instant, config)));
}

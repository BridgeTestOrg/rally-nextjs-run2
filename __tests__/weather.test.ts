// @vitest-environment node
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { Court } from '../lib/schedule'

// Lets a test replace the court list getConditions sees (e.g. a city with no slots).
const courtsOverride = vi.hoisted(() => ({ value: null as Court[] | null }))
vi.mock('@/lib/courts', async (importActual) => {
  const actual = await importActual<typeof import('../lib/courts')>()
  return {
    ...actual,
    getCourts: () => courtsOverride.value ?? actual.getCourts(),
  }
})

import { getConditions } from '../lib/conditions'
import { getCourts } from '../lib/courts'
import {
  USER_AGENT,
  WeatherError,
  fetchForecast,
  getForecast,
  isFresh,
  resetForecastCache,
} from '../lib/weather'

const BASE = 'http://127.0.0.1:4999'
const RALLY_NOW_RAW = '2026-11-17T17:40:00-07:00'
const RALLY_NOW = new Date(RALLY_NOW_RAW)

type City = 'CO' | 'CA' | 'NJ'
type Period = Record<string, unknown>
type Behaviour = {
  points?: (city: City) => Response | 'hang'
  hourly?: (city: City) => Response | 'hang'
}

const VALUES: Record<City, { temperature: number; windSpeed: string; rain: number | null }> = {
  CO: { temperature: 41, windSpeed: '14 mph', rain: 10 },
  CA: { temperature: 66, windSpeed: '8 mph', rain: 0 },
  NJ: { temperature: 47, windSpeed: '9 mph', rain: 70 },
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/geo+json' },
  })
}

/** Hourly periods (UTC offsets) covering 2026-11-16 to 2026-11-25. */
function periods(city: City, overrides: Partial<Period> = {}): Period[] {
  const first = Date.parse('2026-11-16T00:00:00Z')
  const v = VALUES[city]
  return Array.from({ length: 9 * 24 }, (_, i) => ({
    startTime: new Date(first + i * 3_600_000).toISOString().replace('.000Z', '+00:00'),
    endTime: new Date(first + (i + 1) * 3_600_000).toISOString().replace('.000Z', '+00:00'),
    temperature: v.temperature,
    temperatureUnit: 'F',
    windSpeed: v.windSpeed,
    probabilityOfPrecipitation: { unitCode: 'wmoUnit:percent', value: v.rain },
    ...overrides,
  }))
}

function cityOf(url: string): City {
  if (url.includes('/points/39.')) return 'CO'
  if (url.includes('/points/34.')) return 'CA'
  if (url.includes('/points/40.')) return 'NJ'
  const m = /\/gridpoints\/(CO|CA|NJ)\/hourly$/.exec(url)
  if (m) return m[1] as City
  throw new Error(`unexpected URL ${url}`)
}

type Call = { url: string; init: RequestInit }

function installFetch(behaviour: Behaviour = {}) {
  const calls: Call[] = []
  const fake = vi.fn(async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input)
    calls.push({ url, init })
    const city = cityOf(url)
    const isPoints = url.includes('/points/')
    const answer = isPoints
      ? (behaviour.points?.(city) ??
        json({ properties: { forecastHourly: `${BASE}/gridpoints/${city}/hourly` } }))
      : (behaviour.hourly?.(city) ?? json({ properties: { periods: periods(city) } }))
    if (answer !== 'hang') return answer
    return new Promise<Response>((_, reject) => {
      const signal = init.signal
      signal?.addEventListener('abort', () => reject(signal.reason), { once: true })
    })
  })
  vi.stubGlobal('fetch', fake)
  return calls
}

const signal = () => new AbortController().signal

beforeEach(() => {
  resetForecastCache()
  courtsOverride.value = null
  vi.stubEnv('WEATHER_URL', BASE)
  vi.stubEnv('RALLY_NOW', RALLY_NOW_RAW)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('fetchForecast', () => {
  test('calls /points then forecastHourly with the User-Agent and no framework cache', async () => {
    const calls = installFetch()
    const result = await fetchForecast(39.548, -104.969, BASE, signal())
    expect(calls.map((c) => c.url)).toEqual([
      `${BASE}/points/39.5480,-104.9690`,
      `${BASE}/gridpoints/CO/hourly`,
    ])
    for (const { init } of calls) {
      expect(init.headers).toMatchObject({ 'User-Agent': USER_AGENT, Accept: 'application/geo+json' })
      expect(init).toMatchObject({ redirect: 'error', cache: 'no-store' })
      expect(init.signal).toBeInstanceOf(AbortSignal)
    }
    expect(USER_AGENT).toBe('Rally test app (hello@example.com)')
    expect(result[0]).toEqual({
      start: '2026-11-16T00:00:00+00:00',
      end: '2026-11-16T01:00:00+00:00',
      tempF: 41,
      windMph: 14,
      rainPct: 10,
    })
  })

  test('"10 to 15 mph" gives 15', async () => {
    installFetch({ hourly: (c) => json({ properties: { periods: periods(c, { windSpeed: '10 to 15 mph' }) } }) })
    const [first] = await fetchForecast(39.548, -104.969, BASE, signal())
    expect(first.windMph).toBe(15)
  })

  test('null rain gives 0', async () => {
    installFetch({
      hourly: (c) =>
        json({ properties: { periods: periods(c, { probabilityOfPrecipitation: { value: null } }) } }),
    })
    const [first] = await fetchForecast(39.548, -104.969, BASE, signal())
    expect(first.rainPct).toBe(0)
  })

  test.each([
    ['not JSON', () => new Response('<html>', { status: 200 })],
    ['no periods', () => json({ properties: {} })],
    ['empty periods', () => json({ properties: { periods: [] } })],
    ['°C temperature', (c: City) => json({ properties: { periods: periods(c, { temperatureUnit: 'C' }) } })],
    ['missing temperature', (c: City) => json({ properties: { periods: periods(c, { temperature: undefined }) } })],
    ['no wind number', (c: City) => json({ properties: { periods: periods(c, { windSpeed: 'calm' }) } })],
    ['missing rain', (c: City) => json({ properties: { periods: periods(c, { probabilityOfPrecipitation: undefined }) } })],
    ['start without offset', (c: City) => json({ properties: { periods: periods(c, { startTime: '2026-11-16T00:00:00' }) } })],
  ])('a malformed hourly body (%s) throws a parse failure', async (_name, hourly) => {
    installFetch({ hourly })
    await expect(fetchForecast(39.548, -104.969, BASE, signal())).rejects.toMatchObject({
      name: 'WeatherError',
      stage: 'parse',
    })
  })

  test('a non-2xx status fails at its stage', async () => {
    installFetch({ points: () => json({ detail: 'boom' }, 500) })
    await expect(fetchForecast(39.548, -104.969, BASE, signal())).rejects.toMatchObject({ stage: 'points' })
    installFetch({ hourly: () => json({ detail: 'boom' }, 503) })
    await expect(fetchForecast(39.548, -104.969, BASE, signal())).rejects.toMatchObject({ stage: 'hourly' })
  })

  test('a forecastHourly on another origin is rejected before the second request', async () => {
    const calls = installFetch({
      points: () => json({ properties: { forecastHourly: 'http://localhost:4999/gridpoints/CO/hourly' } }),
    })
    await expect(fetchForecast(39.548, -104.969, BASE, signal())).rejects.toBeInstanceOf(WeatherError)
    expect(calls).toHaveLength(1)
  })

  test('credentials in WEATHER_URL or forecastHourly are rejected', async () => {
    const calls = installFetch({
      points: () => json({ properties: { forecastHourly: 'http://u:p@127.0.0.1:4999/gridpoints/CO/hourly' } }),
    })
    await expect(fetchForecast(39.548, -104.969, 'http://u:p@127.0.0.1:4999', signal())).rejects.toBeInstanceOf(
      WeatherError,
    )
    expect(calls).toHaveLength(0)
    await expect(fetchForecast(39.548, -104.969, BASE, signal())).rejects.toBeInstanceOf(WeatherError)
    expect(calls).toHaveLength(1)
  })

  test('aborts after 3 s with a never-resolving fetch (stage timeout)', async () => {
    installFetch({ hourly: () => 'hang' })
    const started = performance.now()
    await expect(
      getForecast({ cityKey: 'CO', lat: 39.548, lon: -104.969, weatherUrl: BASE, clockKey: 'k' }, RALLY_NOW),
    ).rejects.toMatchObject({ name: 'WeatherError', stage: 'timeout' })
    const elapsed = performance.now() - started
    expect(elapsed).toBeGreaterThanOrEqual(2_900)
    expect(elapsed).toBeLessThan(3_900)
  }, 10_000)
})

describe('isFresh', () => {
  const instant = new Date('2026-11-17T17:40:00-07:00')
  const minus = (ms: number) => new Date(instant.getTime() - ms).toISOString()

  test.each([
    ['same instant', minus(0), true],
    ['exactly 10 minutes old', minus(600_000), true],
    ['10 minutes and 1 ms old', minus(600_001), false],
    ['1 ms in the future', minus(-1), false],
    ['invalid', 'not a date', false],
  ])('%s', (_name, fetchedAt, expected) => {
    expect(isFresh(fetchedAt, instant)).toBe(expected)
  })
})

describe('getForecast reuse', () => {
  const req = { cityKey: 'CO', lat: 39.548, lon: -104.969, weatherUrl: BASE, clockKey: 'k' }

  test('concurrent callers share one load; a success is reused while fresh', async () => {
    const calls = installFetch()
    const [a, b] = await Promise.all([getForecast(req, RALLY_NOW), getForecast(req, RALLY_NOW)])
    expect(a).toBe(b)
    expect(calls).toHaveLength(2)
    expect(a.fetchedAt).toBe(RALLY_NOW.toISOString())
    await getForecast(req, new Date(RALLY_NOW.getTime() + 600_000))
    expect(calls).toHaveLength(2)
    await getForecast(req, new Date(RALLY_NOW.getTime() + 600_001))
    expect(calls).toHaveLength(4)
  })

  test('a failure is not stored: the next call fetches again', async () => {
    let fail = true
    const calls = installFetch({ points: () => (fail ? json({}, 500) : undefined) as Response })
    await expect(getForecast(req, RALLY_NOW)).rejects.toMatchObject({ stage: 'points' })
    expect(calls).toHaveLength(1)
    fail = false
    await expect(getForecast(req, RALLY_NOW)).resolves.toMatchObject({ fetchedAt: RALLY_NOW.toISOString() })
    expect(calls).toHaveLength(3)
  })

  test('a load started for this call is used as is, even when stamped after the instant', async () => {
    installFetch()
    vi.stubEnv('RALLY_NOW', '2026-11-17T17:45:00-07:00')
    const result = await getForecast(req, RALLY_NOW)
    expect(result.fetchedAt).toBe(new Date('2026-11-17T17:45:00-07:00').toISOString())
  })
})

describe('getConditions', () => {
  test('the comp 04 values at RALLY_NOW, in CO, CA, NJ order', async () => {
    installFetch()
    const entries = await getConditions(RALLY_NOW)
    expect(entries).toEqual([
      {
        city: 'Highlands Ranch', state: 'CO', available: true,
        nextOpen: { courtId: 'northridge-park', courtName: 'Northridge Park', time: '2026-11-17T18:00:00-07:00' },
        tempF: 41, windMph: 14, rainPct: 10, verdict: 'breezy',
        updatedAt: '2026-11-17T17:40:00-07:00', timeZone: 'America/Denver', checkedAt: '2026-11-17T17:40:00-07:00',
      },
      {
        city: 'Santa Monica', state: 'CA', available: true,
        nextOpen: { courtId: 'ocean-park', courtName: 'Ocean Park', time: '2026-11-17T17:00:00-08:00' },
        tempF: 66, windMph: 8, rainPct: 0, verdict: 'playable',
        updatedAt: '2026-11-17T16:40:00-08:00', timeZone: 'America/Los_Angeles', checkedAt: '2026-11-17T16:40:00-08:00',
      },
      {
        city: 'Hoboken', state: 'NJ', available: true,
        nextOpen: { courtId: 'pier-a-park', courtName: 'Pier A Park', time: '2026-11-17T20:30:00-05:00' },
        tempF: 47, windMph: 9, rainPct: 70, verdict: 'not_today',
        updatedAt: '2026-11-17T19:40:00-05:00', timeZone: 'America/New_York', checkedAt: '2026-11-17T19:40:00-05:00',
      },
    ])
  })

  test('a failure in one city keeps the other cities and logs once with the stage', async () => {
    installFetch({ points: (c) => (c === 'NJ' ? json({}, 500) : (undefined as unknown as Response)) })
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const entries = await getConditions(RALLY_NOW)
    expect(entries.map((e) => [e.state, e.available])).toEqual([
      ['CO', true],
      ['CA', true],
      ['NJ', false],
    ])
    expect(entries[2]).toMatchObject({
      nextOpen: { courtId: 'pier-a-park' },
      tempF: null, windMph: null, rainPct: null, verdict: null, updatedAt: null,
    })
    expect(log).toHaveBeenCalledTimes(1)
    expect(String(log.mock.calls[0][0])).toMatch(/Hoboken.*points/)
  })

  test('the three cities are fetched at once', async () => {
    const calls = installFetch({ hourly: () => 'hang' })
    const pending = getConditions(RALLY_NOW)
    await vi.waitFor(() => expect(calls.filter((c) => c.url.includes('/gridpoints/'))).toHaveLength(3))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const entries = await pending
    expect(entries.every((e) => !e.available)).toBe(true)
  }, 10_000)

  test('a slot outside the forecast periods gives available: false without logging', async () => {
    installFetch({
      hourly: (c) => json({ properties: { periods: periods(c).slice(0, 24) } }),
    })
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const entries = await getConditions(RALLY_NOW)
    expect(entries.every((e) => e.available === false && e.nextOpen !== null && e.updatedAt === null)).toBe(true)
    expect(log).not.toHaveBeenCalled()
  })

  test('nextOpen: null makes no fetch', async () => {
    const calls = installFetch()
    const empty = { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] }
    courtsOverride.value = getCourts().map((c) => (c.state === 'NJ' ? { ...c, slots: empty } : c))
    const entries = await getConditions(RALLY_NOW)
    expect(entries[2]).toMatchObject({ state: 'NJ', available: false, nextOpen: null, tempF: null })
    expect(calls.some((c) => c.url.includes('/points/40.'))).toBe(false)
    expect(calls).toHaveLength(4)
  })

  test('an unexpected programming error is not turned into an unavailable city', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new WeatherError('points', 'x') }))
    courtsOverride.value = getCourts().map((c) => (c.state === 'CO' ? { ...c, slots: null as never } : c))
    await expect(getConditions(RALLY_NOW)).rejects.toBeInstanceOf(TypeError)
  })
})

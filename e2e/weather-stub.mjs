// A dependency-free stand-in for the National Weather Service API, for e2e runs.
// One process serves one scenario; there is no control endpoint and no reset.
//
//   STUB_PORT      port to listen on (or --port N; default 4010)
//   STUB_SCENARIO  ok | weather-slow | weather-timeout | weather-fail-one | weather-fail-all
//                  (or --scenario NAME; default ok)
//
//   GET /healthz                    -> 200, never delayed (readiness only)
//   GET /points/{lat},{lon}         -> { properties: { forecastHourly } } for the nearest city
//   GET /gridpoints/{CITY}/hourly   -> { properties: { periods: [...] } } (192 one-hour periods)
//   GET /__hits                     -> { points: {CO,CA,NJ}, hourly: {CO,CA,NJ}, userAgent: {CO,CA,NJ} }
//   anything else                   -> JSON 404
//
// Scenario values (comp clock RALLY_NOW=2026-11-17T17:40:00-07:00):
//   ok                CO 41°F "14 mph" 10% (breezy), CA 66°F "8 mph" 0% (playable),
//                     NJ 47°F "9 mph" 70% (not_today)                     — comp 04
//   weather-fail-one  NJ /points answers HTTP 500; CO and CA as ok        — comp 06
//   weather-fail-all  every /points answers HTTP 500                      — comp 07
//   weather-slow      /points answers at once; each forecastHourly answer is
//                     delayed 2 s, with the ok values (inside the 3 s budget)
//   weather-timeout   every /points and forecastHourly request waits 4 s
import { createServer } from 'node:http'

const SCENARIOS = ['ok', 'weather-slow', 'weather-timeout', 'weather-fail-one', 'weather-fail-all']

function arg(name) {
  const flag = process.argv.indexOf(`--${name}`)
  return flag !== -1 ? process.argv[flag + 1] : undefined
}

function readPort() {
  const port = Number(arg('port') ?? process.env.STUB_PORT ?? 4010)
  return Number.isInteger(port) && port > 0 ? port : 4010
}

const port = readPort()
const scenario = arg('scenario') ?? process.env.STUB_SCENARIO ?? 'ok'
if (!SCENARIOS.includes(scenario)) {
  console.error(`weather-stub: unknown scenario ${JSON.stringify(scenario)}; expected one of ${SCENARIOS.join(', ')}`)
  process.exit(1)
}
const origin = `http://127.0.0.1:${port}`

// Known court coordinates by city (from data/courts.json) and each city's
// standard offset in November 2026 (DST ended on 1 Nov 2026).
const CITIES = {
  CO: {
    offset: '-07:00',
    coords: [[39.548, -104.969], [39.5297, -104.9386]],
    values: { temperature: 41, windSpeed: '14 mph', rain: 10 },
  },
  CA: {
    offset: '-08:00',
    coords: [[34.0063, -118.4823], [34.0223, -118.4711]],
    values: { temperature: 66, windSpeed: '8 mph', rain: 0 },
  },
  NJ: {
    offset: '-05:00',
    coords: [[40.737, -74.0283], [40.7425, -74.0306]],
    values: { temperature: 47, windSpeed: '9 mph', rain: 70 },
  },
}

const hits = {
  points: { CO: 0, CA: 0, NJ: 0 },
  hourly: { CO: 0, CA: 0, NJ: 0 },
  userAgent: { CO: null, CA: null, NJ: null },
}

function nearestCity(lat, lon) {
  let best = null
  let bestDistance = Infinity
  for (const [city, { coords }] of Object.entries(CITIES)) {
    for (const [clat, clon] of coords) {
      const distance = (clat - lat) ** 2 + (clon - lon) ** 2
      if (distance < bestDistance) {
        best = city
        bestDistance = distance
      }
    }
  }
  return best
}

function pad(n) {
  return String(n).padStart(2, '0')
}

// 192 one-hour periods from 2026-11-16T00:00 local to 2026-11-24T00:00 local.
function periods(city) {
  const { offset, values } = CITIES[city]
  const first = Date.parse(`2026-11-16T00:00:00${offset}`)
  const sign = offset.startsWith('-') ? -1 : 1
  const offsetMs = sign * (Number(offset.slice(1, 3)) * 60 + Number(offset.slice(4, 6))) * 60_000
  const local = (ms) => {
    const d = new Date(ms + offsetMs)
    return (
      `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}` +
      `T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:00${offset}`
    )
  }
  return Array.from({ length: 192 }, (_, i) => {
    const start = first + i * 3_600_000
    return {
      number: i + 1,
      startTime: local(start),
      endTime: local(start + 3_600_000),
      isDaytime: true,
      temperature: values.temperature,
      temperatureUnit: 'F',
      windSpeed: values.windSpeed,
      windDirection: 'N',
      probabilityOfPrecipitation: { unitCode: 'wmoUnit:percent', value: values.rain },
      shortForecast: 'Stub forecast',
    }
  })
}

function send(res, status, body) {
  if (res.writableEnded || res.destroyed) return
  res.writeHead(status, { 'content-type': 'application/geo+json' })
  res.end(JSON.stringify(body))
}

function later(ms, fn) {
  setTimeout(fn, ms)
}

const COORD = '(-?\\d+(?:\\.\\d+)?),(-?\\d+(?:\\.\\d+)?)'
const POINTS = new RegExp(`^/points/${COORD}$`)
const HOURLY = /^\/gridpoints\/(CO|CA|NJ)\/hourly$/

const server = createServer((req, res) => {
  const { pathname } = new URL(req.url ?? '/', origin)
  if (req.method !== 'GET') return send(res, 404, { status: 404, detail: 'Not found' })
  if (pathname === '/healthz') return send(res, 200, { ok: true, scenario })
  if (pathname === '/__hits') return send(res, 200, hits)

  const points = POINTS.exec(pathname)
  if (points) {
    const city = nearestCity(Number(points[1]), Number(points[2]))
    hits.points[city] += 1
    hits.userAgent[city] = req.headers['user-agent'] ?? null
    const fail =
      scenario === 'weather-fail-all' || (scenario === 'weather-fail-one' && city === 'NJ')
    const answer = () =>
      fail
        ? send(res, 500, { status: 500, detail: 'Stub failure' })
        : send(res, 200, {
            properties: { forecastHourly: `${origin}/gridpoints/${city}/hourly` },
          })
    return scenario === 'weather-timeout' ? later(4_000, answer) : answer()
  }

  const hourly = HOURLY.exec(pathname)
  if (hourly) {
    const city = hourly[1]
    hits.hourly[city] += 1
    hits.userAgent[city] = req.headers['user-agent'] ?? null
    const answer = () => send(res, 200, { properties: { periods: periods(city) } })
    if (scenario === 'weather-timeout') return later(4_000, answer)
    if (scenario === 'weather-slow') return later(2_000, answer)
    return answer()
  }

  return send(res, 404, { status: 404, detail: 'Not found' })
})

server.listen(port, '127.0.0.1', () => {
  console.log(`weather-stub (${scenario}) listening on ${origin}`)
})

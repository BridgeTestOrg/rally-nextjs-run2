// A dependency-free stand-in for the National Weather Service API, for e2e runs.
//
//   GET /healthz                         -> 200
//   GET /points/{lat},{lon}              -> { properties: { forecastHourly } }
//   GET /forecast/{lat},{lon}/hourly     -> { properties: { periods: [...] } }
//   anything else                        -> JSON 404
//
// Hourly periods cover 2026-11-17 through 2026-11-25 in every launch city's
// zone, with fixed placeholder values. The Courts & weather ticket owns the
// comp values and scenarios and extends this file.
import { createServer } from 'node:http'

function readPort() {
  const flag = process.argv.indexOf('--port')
  const value = flag !== -1 ? process.argv[flag + 1] : process.env.PORT
  const port = Number(value ?? 4010)
  return Number.isInteger(port) && port > 0 ? port : 4010
}

const port = readPort()
const origin = `http://127.0.0.1:${port}`
const COORD = '(-?\\d+(?:\\.\\d+)?),(-?\\d+(?:\\.\\d+)?)'
const POINTS = new RegExp(`^/points/${COORD}$`)
const HOURLY = new RegExp(`^/forecast/${COORD}/hourly$`)

// From 2026-11-16 12:00Z to 2026-11-26 12:00Z: covers the 17th to the 25th locally
// in Denver, Los Angeles and New York.
const FIRST_HOUR = Date.parse('2026-11-16T12:00:00Z')
const HOURS = 10 * 24

function iso(ms) {
  return new Date(ms).toISOString().replace('.000Z', '+00:00')
}

function periods() {
  return Array.from({ length: HOURS }, (_, i) => {
    const start = FIRST_HOUR + i * 3_600_000
    return {
      number: i + 1,
      startTime: iso(start),
      endTime: iso(start + 3_600_000),
      isDaytime: true,
      temperature: 60,
      temperatureUnit: 'F',
      windSpeed: '5 mph',
      windDirection: 'N',
      probabilityOfPrecipitation: { unitCode: 'wmoUnit:percent', value: 0 },
      shortForecast: 'Sunny',
    }
  })
}

function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/geo+json' })
  res.end(JSON.stringify(body))
}

const server = createServer((req, res) => {
  const { pathname } = new URL(req.url ?? '/', origin)
  if (req.method !== 'GET') return send(res, 404, { status: 404, detail: 'Not found' })
  if (pathname === '/healthz') return send(res, 200, { ok: true })

  const points = POINTS.exec(pathname)
  if (points) {
    const [, lat, lon] = points
    return send(res, 200, {
      properties: { forecastHourly: `${origin}/forecast/${lat},${lon}/hourly` },
    })
  }

  if (HOURLY.test(pathname)) {
    return send(res, 200, { properties: { periods: periods() } })
  }

  return send(res, 404, { status: 404, detail: 'Not found' })
})

server.listen(port, '127.0.0.1', () => {
  console.log(`weather-stub listening on ${origin}`)
})

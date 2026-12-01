import { expect, test } from './fixtures'
import { hits, unavailable } from './api-helpers'

// weather-timeout: every stub request waits 4 s, past the 3 s per-city budget.

test('each city is cut off at 3 s, in parallel, and timeouts are not cached', async ({ request }, testInfo) => {
  test.setTimeout(60_000)
  // Warm-up: the app server and route code are loaded before timing.
  expect((await request.get('/api/courts')).status()).toBe(200)

  const before = await hits(request, testInfo)
  const started = Date.now()
  const response = await request.get('/api/conditions', { timeout: 20_000 })
  const elapsed = Date.now() - started
  expect(response.status()).toBe(200)
  // Sequential fetching would take at least 9 s.
  expect(elapsed).toBeLessThan(4_000)
  expect(await response.json()).toEqual([
    { city: 'Highlands Ranch', state: 'CO', ...unavailable(0) },
    { city: 'Santa Monica', state: 'CA', ...unavailable(1) },
    { city: 'Hoboken', state: 'NJ', ...unavailable(2) },
  ])
  const afterFirst = await hits(request, testInfo)

  expect((await request.get('/api/conditions', { timeout: 20_000 })).status()).toBe(200)
  const afterSecond = await hits(request, testInfo)
  for (const city of ['CO', 'CA', 'NJ'] as const) {
    expect(afterFirst.points[city], city).toBe(before.points[city] + 1)
    expect(afterSecond.points[city], city).toBe(afterFirst.points[city] + 1)
  }
})

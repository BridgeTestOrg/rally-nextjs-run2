import { expect, test } from './fixtures'
import { hits, unavailable } from './api-helpers'

// weather-fail-one (comp 06): Hoboken's /points answers HTTP 500; CO and CA are ok.

test('Hoboken fails on every request and is retried; CO and CA are reused', async ({ request }, testInfo) => {
  const before = await hits(request, testInfo)

  const first = await request.get('/api/conditions')
  expect(first.status()).toBe(200)
  const firstBody = await first.json()
  const afterFirst = await hits(request, testInfo)

  const second = await request.get('/api/conditions')
  expect(second.status()).toBe(200)
  const secondBody = await second.json()
  const afterSecond = await hits(request, testInfo)

  for (const body of [firstBody, secondBody]) {
    expect(body.map((e: { state: string }) => e.state)).toEqual(['CO', 'CA', 'NJ'])
    expect(body[0]).toMatchObject({ available: true, verdict: 'breezy' })
    expect(body[1]).toMatchObject({ available: true, verdict: 'playable' })
    expect(body[2]).toMatchObject({ city: 'Hoboken', ...unavailable(2) })
  }

  // The failure is not cached: Hoboken /points grows by one per request.
  expect(afterFirst.points.NJ).toBe(before.points.NJ + 1)
  expect(afterSecond.points.NJ).toBe(afterFirst.points.NJ + 1)
  // Successes are reused: CO and CA do not grow on the second request.
  expect(afterSecond.points.CO).toBe(afterFirst.points.CO)
  expect(afterSecond.points.CA).toBe(afterFirst.points.CA)
  expect(afterSecond.hourly.CO).toBe(afterFirst.hourly.CO)
  expect(afterSecond.hourly.CA).toBe(afterFirst.hourly.CA)
})

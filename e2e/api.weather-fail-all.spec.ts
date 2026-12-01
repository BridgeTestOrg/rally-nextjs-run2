import { expect, test } from './fixtures'
import { unavailable } from './api-helpers'

// weather-fail-all (comp 07): every /points answers HTTP 500.

test('every city is unavailable with nextOpen kept, and the response is 200', async ({ request }) => {
  const response = await request.get('/api/conditions')
  expect(response.status()).toBe(200)
  const body = await response.json()
  expect(body).toEqual([
    { city: 'Highlands Ranch', state: 'CO', ...unavailable(0) },
    { city: 'Santa Monica', state: 'CA', ...unavailable(1) },
    { city: 'Hoboken', state: 'NJ', ...unavailable(2) },
  ])
})

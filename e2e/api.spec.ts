import { expect, test } from './fixtures'
import { CONDITIONS_KEYS, hits } from './api-helpers'

// Default project: RALLY_NOW=2026-11-17T17:40:00-07:00 and the `ok` weather stub.

const COURT_KEYS = [
  'id', 'name', 'city', 'state', 'timezone', 'courts', 'lights', 'parking',
  'openNow', 'status', 'closedReason', 'slots',
]

test.describe('GET /api/courts', () => {
  test('six entries in file order with the documented shape', async ({ request }) => {
    const response = await request.get('/api/courts')
    expect(response.status()).toBe(200)
    expect(response.headers()['cache-control']).toBe('no-store')
    const body = await response.json()
    expect(body.map((e: { id: string }) => e.id)).toEqual([
      'northridge-park', 'redstone-park', 'ocean-park', 'memorial-park', 'pier-a-park', 'church-square-park',
    ])
    for (const entry of body) {
      expect(Object.keys(entry)).toEqual(COURT_KEYS)
      expect(Object.keys(entry.slots)).toEqual(['today', 'tomorrow', 'sat'])
    }
    const byId = Object.fromEntries(body.map((e: { id: string }) => [e.id, e]))
    expect(byId['church-square-park']).toMatchObject({
      openNow: false,
      status: 'Closed now · opens 7 am',
      slots: { today: [] },
    })
    for (const id of ['northridge-park', 'redstone-park', 'ocean-park', 'memorial-park', 'pier-a-park']) {
      expect(byId[id].openNow, id).toBe(true)
    }
    expect(byId['northridge-park']).toMatchObject({
      status: 'Open until 10 pm',
      slots: { today: ['18:00', '20:30'] },
    })
    expect(byId['redstone-park']).toMatchObject({ openNow: true, slots: { today: [] } })
  })

  test('state=CA lists Ocean Park and Memorial Park; Memorial is closed on Saturday', async ({ request }) => {
    const body = await (await request.get('/api/courts?state=CA')).json()
    expect(body.map((e: { id: string }) => e.id)).toEqual(['ocean-park', 'memorial-park'])
    expect(body[1].slots.sat).toEqual([])
  })

  test('day does not filter; time=eve keeps every court and narrows slots', async ({ request }) => {
    const all = await (await request.get('/api/courts')).json()
    const sat = await (await request.get('/api/courts?day=sat')).json()
    expect(sat).toEqual(all)
    const eve = await (await request.get('/api/courts?time=eve')).json()
    expect(eve).toHaveLength(6)
    for (const entry of eve) {
      for (const list of Object.values(entry.slots) as string[][]) {
        for (const hhmm of list) expect(hhmm >= '17:00', `${entry.id} ${hhmm}`).toBe(true)
      }
    }
  })
})

test.describe('GET /api/conditions (ok stub, comp 04)', () => {
  test('three cities in CO, CA, NJ order with the documented keys and values', async ({ request }) => {
    const response = await request.get('/api/conditions')
    expect(response.status()).toBe(200)
    expect(response.headers()['cache-control']).toBe('no-store')
    const body = await response.json()
    for (const entry of body) expect(Object.keys(entry)).toEqual(CONDITIONS_KEYS)
    expect(body).toEqual([
      {
        city: 'Highlands Ranch', state: 'CO', available: true,
        nextOpen: { courtId: 'northridge-park', time: '2026-11-17T18:00:00-07:00' },
        tempF: 41, windMph: 14, rainPct: 10, verdict: 'breezy', updatedAt: '2026-11-17T17:40:00-07:00',
      },
      {
        city: 'Santa Monica', state: 'CA', available: true,
        nextOpen: { courtId: 'ocean-park', time: '2026-11-17T17:00:00-08:00' },
        tempF: 66, windMph: 8, rainPct: 0, verdict: 'playable', updatedAt: '2026-11-17T16:40:00-08:00',
      },
      {
        city: 'Hoboken', state: 'NJ', available: true,
        nextOpen: { courtId: 'pier-a-park', time: '2026-11-17T20:30:00-05:00' },
        tempF: 47, windMph: 9, rainPct: 70, verdict: 'not_today', updatedAt: '2026-11-17T19:40:00-05:00',
      },
    ])
  })

  test('the stub saw the Rally User-Agent for each city', async ({ request }, testInfo) => {
    await request.get('/api/conditions')
    const counts = await hits(request, testInfo)
    expect(counts.userAgent).toEqual({
      CO: 'Rally test app (hello@example.com)',
      CA: 'Rally test app (hello@example.com)',
      NJ: 'Rally test app (hello@example.com)',
    })
  })
})

// @vitest-environment node
import { describe, expect, test } from 'vitest'
import { courtsApi, getCourts, openingHours, queryCourts, validateCourtsData } from '../lib/courts'
import { inTimeBucket, parseFilters } from '../lib/filters'

const RALLY_NOW = new Date('2026-11-17T17:40:00-07:00')
const DEFAULTS = { state: 'all', day: 'today', time: 'any', lights: false, parking: false }

function query(search: string) {
  return queryCourts(parseFilters(new URLSearchParams(search)), RALLY_NOW)
}

describe('parseFilters', () => {
  test('defaults', () => {
    expect(parseFilters(new URLSearchParams(''))).toEqual(DEFAULTS)
    expect(parseFilters({})).toEqual(DEFAULTS)
  })

  test('valid values', () => {
    expect(parseFilters(new URLSearchParams('state=NJ&day=sat&time=eve&lights=1&parking=1'))).toEqual({
      state: 'NJ',
      day: 'sat',
      time: 'eve',
      lights: true,
      parking: true,
    })
  })

  test('invalid values fall back field by field', () => {
    expect(parseFilters(new URLSearchParams('state=TX&day=sun&time=night&lights=yes&parking=true'))).toEqual(
      DEFAULTS,
    )
    expect(parseFilters({ state: 'co', day: 'tomorrow' })).toEqual({ ...DEFAULTS, day: 'tomorrow' })
  })

  test('lights and parking are true only for exactly "1"', () => {
    for (const value of ['0', 'true', 'on', '', ' 1', '01']) {
      expect(parseFilters({ lights: value, parking: value })).toMatchObject({ lights: false, parking: false })
    }
    expect(parseFilters({ lights: '1' })).toMatchObject({ lights: true, parking: false })
  })

  test('array values use the first element', () => {
    expect(parseFilters({ state: ['CA', 'NJ'], time: ['am', 'pm'], lights: ['1', '0'] })).toMatchObject({
      state: 'CA',
      time: 'am',
      lights: true,
    })
    expect(parseFilters(new URLSearchParams('state=CA&state=NJ'))).toMatchObject({ state: 'CA' })
    expect(parseFilters({ state: [] })).toMatchObject({ state: 'all' })
  })
})

describe('inTimeBucket', () => {
  test.each([
    ['11:59', 'am', true],
    ['12:00', 'am', false],
    ['12:00', 'pm', true],
    ['16:59', 'pm', true],
    ['17:00', 'pm', false],
    ['16:59', 'eve', false],
    ['17:00', 'eve', true],
    ['07:00', 'any', true],
    ['21:30', 'any', true],
  ] as const)('%s in %s is %s', (hhmm, time, expected) => {
    expect(inTimeBucket(hhmm, time)).toBe(expected)
  })
})

describe('queryCourts', () => {
  test('today keeps the closed-now row, drops the zero-slot court and counts open rows', () => {
    const { rows, count } = query('')
    expect(rows.map((r) => [r.id, r.closed, r.slots.map((s) => s.hhmm)])).toEqual([
      ['northridge-park', false, ['18:00', '20:30']],
      ['ocean-park', false, ['17:00', '19:30']],
      ['memorial-park', false, ['18:00']],
      ['pier-a-park', false, ['20:30']],
      ['church-square-park', true, []],
    ])
    expect(count).toBe(4)
    const church = rows.find((r) => r.id === 'church-square-park')
    expect(church).toMatchObject({ statusText: 'Closed now · opens 7 am', closedReason: null })
  })

  test('/?state=CO&day=tomorrow', () => {
    const { rows, count } = query('state=CO&day=tomorrow')
    expect(rows.map((r) => [r.id, r.statusText, r.slots.map((s) => s.hhmm)])).toEqual([
      ['northridge-park', 'Open 7 am to 10 pm', ['07:30', '17:00']],
      ['redstone-park', 'Open 7 am to 7 pm', ['08:00', '10:30', '15:00']],
    ])
    expect(count).toBe(2)
  })

  test('/?day=sat keeps the closure row and preserves file order', () => {
    const { rows, count } = query('day=sat')
    expect(rows.map((r) => [r.id, r.closed])).toEqual([
      ['northridge-park', false],
      ['redstone-park', false],
      ['ocean-park', false],
      ['memorial-park', true],
      ['pier-a-park', false],
      ['church-square-park', false],
    ])
    expect(rows[3]).toMatchObject({
      statusText: 'Closed Saturday for resurfacing',
      closedReason: 'resurfacing',
      slots: [],
    })
    expect(count).toBe(5)
  })

  test('time, lights and parking filters', () => {
    expect(query('time=am').rows.map((r) => r.id)).toEqual(['church-square-park'])
    expect(query('time=am').count).toBe(0)
    expect(query('lights=1&parking=1').rows.map((r) => r.id)).toEqual(['northridge-park', 'memorial-park'])
  })

  test('rows carry the documented fields', () => {
    expect(Object.keys(query('').rows[0])).toEqual([
      'id', 'name', 'city', 'state', 'timeZone', 'courts', 'lights', 'parking',
      'closed', 'statusText', 'closedReason', 'slots',
    ])
    expect(query('').rows[0].slots[0]).toEqual({ hhmm: '18:00', at: '2026-11-17T18:00:00-07:00' })
  })
})

describe('courtsApi', () => {
  const api = (search: string) => courtsApi(parseFilters(new URLSearchParams(search)), RALLY_NOW)

  test('lists every matching court, including Redstone with no slot left today', () => {
    const entries = api('')
    expect(entries.map((e) => e.id)).toEqual(getCourts().map((c) => c.id))
    const redstone = entries.find((e) => e.id === 'redstone-park')
    expect(redstone).toMatchObject({ openNow: true, status: 'Open until 7 pm', slots: { today: [] } })
  })

  test('the documented shape at RALLY_NOW', () => {
    const [northridge] = api('')
    expect(northridge).toEqual({
      id: 'northridge-park',
      name: 'Northridge Park',
      city: 'Highlands Ranch',
      state: 'CO',
      timezone: 'America/Denver',
      courts: 4,
      lights: true,
      parking: true,
      openNow: true,
      status: 'Open until 10 pm',
      closedReason: null,
      slots: { today: ['18:00', '20:30'], tomorrow: ['07:30', '17:00'], sat: ['09:00', '14:00'] },
    })
  })

  test('Church Square: closed now empties only today; future keys keep their slots', () => {
    const church = api('').find((e) => e.id === 'church-square-park')
    expect(church).toMatchObject({
      openNow: false,
      status: 'Closed now · opens 7 am',
      closedReason: null,
      slots: { today: [], tomorrow: ['08:00', '11:30'], sat: ['10:00'] },
    })
  })

  test('state=CA lists Ocean Park and Memorial Park; Memorial Saturday is empty', () => {
    const entries = api('state=CA')
    expect(entries.map((e) => e.id)).toEqual(['ocean-park', 'memorial-park'])
    expect(entries[1].slots.sat).toEqual([])
    expect(entries[1].closedReason).toBeNull()
  })

  test('day does not filter; time narrows each list', () => {
    expect(api('day=sat')).toEqual(api(''))
    const eve = api('time=eve')
    expect(eve).toHaveLength(6)
    for (const entry of eve) {
      for (const list of Object.values(entry.slots)) {
        for (const hhmm of list) expect(hhmm >= '17:00').toBe(true)
      }
    }
  })

  test('a closure today sets closedReason and openNow false', () => {
    const saturday = new Date('2026-11-21T10:00:00-08:00')
    const memorial = courtsApi(parseFilters({ state: 'CA' }), saturday)[1]
    expect(memorial).toMatchObject({
      openNow: false,
      status: 'Closed Saturday for resurfacing',
      closedReason: 'resurfacing',
      slots: { today: [], sat: [] },
    })
    expect(memorial.slots.tomorrow).toEqual(['11:00', '16:30'])
  })

  test('after hours on a Saturday empties today and sat', () => {
    const lateSaturday = new Date('2026-11-21T20:00:00-07:00')
    const redstone = courtsApi(parseFilters({ state: 'CO' }), lateSaturday)[1]
    expect(redstone.slots).toEqual({ today: [], tomorrow: ['09:30', '14:00'], sat: [] })
  })
})

describe('courts data load check', () => {
  // Rebuilt from the validated exports; only lib/courts.ts imports the data file.
  const clone = () => JSON.parse(JSON.stringify({ openingHours, courts: getCourts() }))

  test('the bundled file passes', () => {
    expect(() => validateCourtsData(clone())).not.toThrow()
    expect(getCourts()).toHaveLength(6)
  })

  test('rejects a slot outside the opening window', () => {
    const data = clone()
    data.courts[1].slots.mon.push('19:00')
    expect(() => validateCourtsData(data)).toThrow(/redstone-park.*19:00.*outside/)
  })

  test('rejects opening hours that disagree with the schedule constant', () => {
    const data = clone()
    data.openingHours.withLights.close = '23:00'
    expect(() => validateCourtsData(data)).toThrow(/openingHours\.withLights/)
  })

  test('rejects malformed fields with the court and field named', () => {
    const data = clone()
    data.courts[0].lights = 'yes'
    expect(() => validateCourtsData(data)).toThrow(/northridge-park.*lights/)
    const dates = clone()
    dates.courts[3].closures[0].date = '2026-02-30'
    expect(() => validateCourtsData(dates)).toThrow(/memorial-park.*date/)
    const dupes = clone()
    dupes.courts[1].id = 'northridge-park'
    expect(() => validateCourtsData(dupes)).toThrow(/duplicate/)
  })
})

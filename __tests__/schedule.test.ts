// @vitest-environment node
import { describe, expect, test } from 'vitest'
import { getCourts } from '../lib/courts'
import {
  OPENING_HOURS,
  closureOn,
  hours,
  nextOpenForCity,
  openNow,
  slotsFor,
  status,
  targetDate,
  type Court,
} from '../lib/schedule'
import { localParts } from '../lib/zoned'

/** The fixed comp clock, RALLY_NOW=2026-11-17T17:40:00-07:00 (a Tuesday). */
const RALLY_NOW = new Date('2026-11-17T17:40:00-07:00')

const courts = getCourts()
function court(id: string): Court {
  const found = courts.find((c) => c.id === id)
  if (!found) throw new Error(`no court ${id}`)
  return found
}
const northridge = court('northridge-park')
const redstone = court('redstone-park')
const ocean = court('ocean-park')
const memorial = court('memorial-park')
const pierA = court('pier-a-park')
const churchSquare = court('church-square-park')

describe('hours', () => {
  test('with lights: 07:00–22:00', () => {
    expect(hours(northridge)).toEqual({ open: '07:00', close: '22:00' })
    expect(hours(northridge)).toEqual(OPENING_HOURS.withLights)
  })
  test('without lights: 07:00–19:00', () => {
    expect(hours(redstone)).toEqual({ open: '07:00', close: '19:00' })
  })
})

describe('closures by local date', () => {
  test('Memorial Park is closed on 2026-11-21 for resurfacing', () => {
    expect(closureOn(memorial, '2026-11-21')).toEqual({ date: '2026-11-21', reason: 'resurfacing' })
    expect(closureOn(memorial, '2026-11-20')).toBeUndefined()
    expect(closureOn(ocean, '2026-11-21')).toBeUndefined()
  })

  test('the closure follows the court-local date, not the UTC date', () => {
    // 2026-11-21 23:30 in Los Angeles is already 2026-11-22 in UTC.
    const lateSaturday = new Date('2026-11-21T23:30:00-08:00')
    expect(openNow(memorial, lateSaturday)).toBe(false)
    expect(status(memorial, 'today', lateSaturday)).toEqual({
      closed: true,
      statusText: 'Closed Saturday for resurfacing',
      closedReason: 'resurfacing',
    })
    // 2026-11-20 at 16:30 local is 2026-11-21 in UTC, but Friday locally: open.
    expect(openNow(memorial, new Date('2026-11-20T16:30:00-08:00'))).toBe(true)
  })

  test('a closure date has no slots and is skipped by openNow', () => {
    const saturdayMorning = new Date('2026-11-21T08:00:00-08:00')
    expect(slotsFor(memorial, 'today', saturdayMorning)).toEqual([])
    expect(openNow(memorial, saturdayMorning)).toBe(false)
  })
})

describe('local time while the process runs in UTC', () => {
  test('each court reads its own zone', () => {
    expect(localParts(RALLY_NOW, northridge.timezone)).toMatchObject({ date: '2026-11-17', minutes: 17 * 60 + 40 })
    expect(localParts(RALLY_NOW, ocean.timezone)).toMatchObject({ date: '2026-11-17', minutes: 16 * 60 + 40 })
    expect(localParts(RALLY_NOW, pierA.timezone)).toMatchObject({ date: '2026-11-17', minutes: 19 * 60 + 40 })
    // UTC is already Wednesday.
    expect(localParts(RALLY_NOW, 'UTC').date).toBe('2026-11-18')
  })

  test('slots carry the court-local offset', () => {
    expect(slotsFor(northridge, 'today', RALLY_NOW)).toEqual([
      { hhmm: '18:00', at: '2026-11-17T18:00:00-07:00' },
      { hhmm: '20:30', at: '2026-11-17T20:30:00-07:00' },
    ])
    expect(slotsFor(ocean, 'today', RALLY_NOW)).toEqual([
      { hhmm: '17:00', at: '2026-11-17T17:00:00-08:00' },
      { hhmm: '19:30', at: '2026-11-17T19:30:00-08:00' },
    ])
    expect(slotsFor(pierA, 'today', RALLY_NOW)).toEqual([
      { hhmm: '20:30', at: '2026-11-17T20:30:00-05:00' },
    ])
  })
})

describe('targetDate', () => {
  test('today, tomorrow and the coming Saturday', () => {
    expect(targetDate('today', northridge, RALLY_NOW)).toBe('2026-11-17')
    expect(targetDate('tomorrow', northridge, RALLY_NOW)).toBe('2026-11-18')
    expect(targetDate('sat', northridge, RALLY_NOW)).toBe('2026-11-21')
  })

  test('Saturday is today when it is already Saturday locally', () => {
    const saturday = new Date('2026-11-21T10:00:00-07:00')
    expect(targetDate('sat', northridge, saturday)).toBe('2026-11-21')
    // 09:00 has passed, 14:00 has not.
    expect(slotsFor(northridge, 'sat', saturday).map((s) => s.hhmm)).toEqual(['14:00'])
  })

  test('Sunday looks six days ahead', () => {
    expect(targetDate('sat', northridge, new Date('2026-11-22T10:00:00-07:00'))).toBe('2026-11-28')
  })
})

describe('slotsFor strict-after', () => {
  test('compares to the second', () => {
    expect(slotsFor(northridge, 'today', new Date('2026-11-17T17:59:30-07:00')).map((s) => s.hhmm)).toEqual([
      '18:00',
      '20:30',
    ])
    expect(slotsFor(northridge, 'today', new Date('2026-11-17T18:00:00-07:00')).map((s) => s.hhmm)).toEqual([
      '20:30',
    ])
  })

  test('other days keep every slot', () => {
    expect(slotsFor(northridge, 'tomorrow', RALLY_NOW).map((s) => s.hhmm)).toEqual(['07:30', '17:00'])
  })
})

describe('frozen RALLY_NOW state', () => {
  test('Church Square Park is closed; all others are open', () => {
    expect(courts.map((c) => [c.id, openNow(c, RALLY_NOW)])).toEqual([
      ['northridge-park', true],
      ['redstone-park', true],
      ['ocean-park', true],
      ['memorial-park', true],
      ['pier-a-park', true],
      ['church-square-park', false],
    ])
  })

  test('Church Square Park: closed now', () => {
    expect(status(churchSquare, 'today', RALLY_NOW)).toEqual({
      closed: true,
      statusText: 'Closed now · opens 7 am',
      closedReason: null,
    })
  })

  test('Redstone Park is open until 7 pm with no Tuesday slot left', () => {
    expect(status(redstone, 'today', RALLY_NOW)).toEqual({
      closed: false,
      statusText: 'Open until 7 pm',
      closedReason: null,
    })
    expect(slotsFor(redstone, 'today', RALLY_NOW)).toEqual([])
  })
})

describe('status branches', () => {
  test('open until close', () => {
    expect(status(northridge, 'today', RALLY_NOW).statusText).toBe('Open until 10 pm')
  })

  test('before opening is "closed now" but not closed', () => {
    expect(status(northridge, 'today', new Date('2026-11-17T06:30:00-07:00'))).toEqual({
      closed: false,
      statusText: 'Closed now · opens 7 am',
      closedReason: null,
    })
    expect(slotsFor(northridge, 'today', new Date('2026-11-17T06:30:00-07:00')).length).toBe(3)
  })

  test('at close time it is closed now', () => {
    expect(status(redstone, 'today', new Date('2026-11-17T19:00:00-07:00')).closed).toBe(true)
    expect(openNow(redstone, new Date('2026-11-17T19:00:00-07:00'))).toBe(false)
    expect(openNow(redstone, new Date('2026-11-17T07:00:00-07:00'))).toBe(true)
  })

  test('another day shows its hours', () => {
    expect(status(northridge, 'tomorrow', RALLY_NOW)).toEqual({
      closed: false,
      statusText: 'Open 7 am to 10 pm',
      closedReason: null,
    })
    expect(status(redstone, 'tomorrow', RALLY_NOW).statusText).toBe('Open 7 am to 7 pm')
  })

  test('a closure on the target date names its weekday and reason', () => {
    expect(status(memorial, 'sat', RALLY_NOW)).toEqual({
      closed: true,
      statusText: 'Closed Saturday for resurfacing',
      closedReason: 'resurfacing',
    })
  })
})

describe('nextOpenForCity', () => {
  const city = (state: string) => courts.filter((c) => c.state === state)

  test('the three comp values at RALLY_NOW', () => {
    expect(nextOpenForCity(city('CO'), RALLY_NOW)).toEqual({
      courtId: 'northridge-park',
      courtName: 'Northridge Park',
      time: '2026-11-17T18:00:00-07:00',
    })
    expect(nextOpenForCity(city('CA'), RALLY_NOW)).toEqual({
      courtId: 'ocean-park',
      courtName: 'Ocean Park',
      time: '2026-11-17T17:00:00-08:00',
    })
    expect(nextOpenForCity(city('NJ'), RALLY_NOW)).toEqual({
      courtId: 'pier-a-park',
      courtName: 'Pier A Park',
      time: '2026-11-17T20:30:00-05:00',
    })
  })

  test('skips a closure day', () => {
    // Friday 22:00 in Santa Monica; Memorial's Saturday is closed, so Sunday 11:00.
    expect(nextOpenForCity([memorial], new Date('2026-11-20T22:00:00-08:00'))).toEqual({
      courtId: 'memorial-park',
      courtName: 'Memorial Park',
      time: '2026-11-22T11:00:00-08:00',
    })
  })

  test('ties go to file order', () => {
    const twin: Court = { ...northridge, id: 'twin', name: 'Twin' }
    expect(nextOpenForCity([northridge, twin], RALLY_NOW)?.courtId).toBe('northridge-park')
    expect(nextOpenForCity([twin, northridge], RALLY_NOW)?.courtId).toBe('twin')
  })

  test('day 7 is included and anything beyond is null', () => {
    const empty = { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] }
    const weekly: Court = { ...northridge, id: 'weekly', slots: { ...empty, tue: ['17:00'] }, closures: [] }
    // Tuesday 17:40: today's 17:00 has passed; next Tuesday is day 7.
    expect(nextOpenForCity([weekly], RALLY_NOW)?.time).toBe('2026-11-24T17:00:00-07:00')
    const closed: Court = { ...weekly, closures: [{ date: '2026-11-24', reason: 'repairs' }] }
    expect(nextOpenForCity([closed], RALLY_NOW)).toBeNull()
    expect(nextOpenForCity([{ ...weekly, slots: empty }], RALLY_NOW)).toBeNull()
  })
})

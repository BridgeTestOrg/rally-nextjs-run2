// @vitest-environment node
import { describe, expect, test } from 'vitest'
import {
  addLocalDays,
  isoWithOffset,
  localParts,
  weekdayOf,
  zonedInstant,
} from '../lib/zoned'

const DENVER = 'America/Denver'

describe('test environment', () => {
  test('the process time zone is UTC', () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe('UTC')
  })
})

describe('localParts', () => {
  const instant = new Date('2026-11-17T17:40:05-07:00')

  test.each([
    [DENVER, '2026-11-17', 'tue', 17 * 60 + 40],
    ['America/Los_Angeles', '2026-11-17', 'tue', 16 * 60 + 40],
    ['America/New_York', '2026-11-17', 'tue', 19 * 60 + 40],
    ['UTC', '2026-11-18', 'wed', 40],
  ])('%s', (zone, date, weekday, minutes) => {
    expect(localParts(instant, zone)).toEqual({ date, weekday, minutes, seconds: 5 })
  })

  test('midnight is minute 0', () => {
    expect(localParts(new Date('2026-11-17T00:00:00-07:00'), DENVER).minutes).toBe(0)
  })
})

describe('zonedInstant', () => {
  test('Denver is −06:00 on 2026-10-31 and −07:00 on 2026-11-01', () => {
    expect(isoWithOffset(zonedInstant('2026-10-31', '12:00', DENVER), DENVER)).toBe(
      '2026-10-31T12:00:00-06:00',
    )
    expect(isoWithOffset(zonedInstant('2026-11-01', '12:00', DENVER), DENVER)).toBe(
      '2026-11-01T12:00:00-07:00',
    )
  })

  test('a repeated fall-back time (2026-11-01 01:30 Denver) resolves to the earlier occurrence', () => {
    const at = zonedInstant('2026-11-01', '01:30', DENVER)
    expect(at.toISOString()).toBe('2026-11-01T07:30:00.000Z')
    expect(isoWithOffset(at, DENVER)).toBe('2026-11-01T01:30:00-06:00')
  })

  test('a spring-forward gap (2026-03-08 02:30 Denver) moves to the first valid instant', () => {
    const at = zonedInstant('2026-03-08', '02:30', DENVER)
    expect(at.toISOString()).toBe('2026-03-08T09:00:00.000Z')
    expect(isoWithOffset(at, DENVER)).toBe('2026-03-08T03:00:00-06:00')
  })

  test('times either side of the gap keep their own offset', () => {
    expect(isoWithOffset(zonedInstant('2026-03-08', '01:59', DENVER), DENVER)).toBe(
      '2026-03-08T01:59:00-07:00',
    )
    expect(isoWithOffset(zonedInstant('2026-03-08', '03:00', DENVER), DENVER)).toBe(
      '2026-03-08T03:00:00-06:00',
    )
  })

  test('works in other zones regardless of the process zone', () => {
    expect(zonedInstant('2026-11-17', '20:30', 'America/New_York').toISOString()).toBe(
      '2026-11-18T01:30:00.000Z',
    )
    expect(zonedInstant('2026-11-17', '17:00', 'America/Los_Angeles').toISOString()).toBe(
      '2026-11-18T01:00:00.000Z',
    )
  })

  test('rejects malformed input', () => {
    expect(() => zonedInstant('2026-11-1', '10:00', DENVER)).toThrow()
    expect(() => zonedInstant('2026-11-17', '24:00', DENVER)).toThrow()
  })
})

describe('isoWithOffset', () => {
  test('always has seconds and a signed offset', () => {
    expect(isoWithOffset(new Date('2026-11-18T01:00:00Z'), DENVER)).toBe(
      '2026-11-17T18:00:00-07:00',
    )
    expect(isoWithOffset(new Date('2026-11-18T01:00:07.900Z'), DENVER)).toBe(
      '2026-11-17T18:00:07-07:00',
    )
  })

  test('uses +00:00, never Z', () => {
    expect(isoWithOffset(new Date('2026-11-18T01:00:00Z'), 'UTC')).toBe(
      '2026-11-18T01:00:00+00:00',
    )
  })

  test('formats positive offsets', () => {
    expect(isoWithOffset(new Date('2026-11-18T01:00:00Z'), 'Asia/Kolkata')).toBe(
      '2026-11-18T06:30:00+05:30',
    )
  })
})

describe('addLocalDays and weekdayOf', () => {
  test.each([
    ['2026-11-17', 1, '2026-11-18'],
    ['2026-11-30', 1, '2026-12-01'],
    ['2026-12-31', 1, '2027-01-01'],
    ['2026-03-07', 1, '2026-03-08'],
    ['2026-10-31', 1, '2026-11-01'],
    ['2026-11-17', 7, '2026-11-24'],
    ['2026-03-01', -1, '2026-02-28'],
  ])('%s + %i = %s', (date, n, expected) => {
    expect(addLocalDays(date, n)).toBe(expected)
  })

  test('weekdayOf', () => {
    expect(weekdayOf('2026-11-17')).toBe('tue')
    expect(weekdayOf('2026-11-21')).toBe('sat')
    expect(weekdayOf('2026-11-22')).toBe('sun')
  })
})

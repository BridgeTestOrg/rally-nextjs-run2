import { afterEach, describe, expect, test } from 'vitest'
import { date, hour, time, weekday } from '../lib/format'
import { fill } from '../lib/content'

const DENVER = 'America/Denver'
const originalTZ = process.env.TZ

afterEach(() => {
  process.env.TZ = originalTZ
})

describe('time', () => {
  test('formats 6:00 pm in the court zone', () => {
    expect(time(new Date('2026-11-18T01:00:00Z'), DENVER)).toBe('6:00 pm')
  })

  test('midnight and noon', () => {
    expect(time(new Date('2026-11-17T07:00:00Z'), DENVER)).toBe('12:00 am')
    expect(time(new Date('2026-11-17T19:00:00Z'), DENVER)).toBe('12:00 pm')
  })

  test('keeps two-digit minutes', () => {
    expect(time(new Date('2026-11-17T15:05:00Z'), DENVER)).toBe('8:05 am')
  })

  test('joins with a plain ASCII space, never U+202F', () => {
    const out = time(new Date('2026-11-18T01:00:00Z'), DENVER)
    expect(out).not.toMatch(/ /)
    expect(out.split(' ')).toEqual(['6:00', 'pm'])
  })
})

describe('hour', () => {
  test('formats 10 pm', () => {
    expect(hour(new Date('2026-11-18T05:00:00Z'), DENVER)).toBe('10 pm')
    expect(hour(new Date('2026-11-18T05:00:00Z'), DENVER)).not.toMatch(/ /)
  })
})

describe('date', () => {
  test('puts the day before the short month', () => {
    expect(date(new Date('2026-11-02T18:00:00Z'), DENVER)).toBe('2 Nov')
  })

  test('uses the local date when the UTC date differs', () => {
    // 2026-11-03T03:00Z is still the evening of 2 Nov in Denver.
    expect(date(new Date('2026-11-03T03:00:00Z'), DENVER)).toBe('2 Nov')
    expect(date(new Date('2026-11-03T03:00:00Z'), 'UTC')).toBe('3 Nov')
  })
})

describe('weekday', () => {
  test('returns the full weekday name', () => {
    expect(weekday(new Date('2026-11-21T18:00:00Z'), DENVER)).toBe('Saturday')
  })

  test('uses the local day across the UTC boundary', () => {
    expect(weekday(new Date('2026-11-22T03:00:00Z'), DENVER)).toBe('Saturday')
  })
})

describe('process time zone independence', () => {
  test.each(['UTC', 'America/New_York', 'Asia/Tokyo'])('TZ=%s', (tz) => {
    process.env.TZ = tz
    const instant = new Date('2026-11-18T01:00:00Z')
    expect(time(instant, DENVER)).toBe('6:00 pm')
    expect(hour(instant, DENVER)).toBe('6 pm')
    expect(date(instant, DENVER)).toBe('17 Nov')
    expect(weekday(instant, DENVER)).toBe('Tuesday')
  })
})

describe('fill', () => {
  test('replaces named placeholders', () => {
    expect(fill('Next open: {court}, {time}', { court: 'Ocean Park', time: '5:00 pm' })).toBe(
      'Next open: Ocean Park, 5:00 pm',
    )
  })

  test('accepts numbers, including 0, and empty strings', () => {
    expect(fill('{count} open', { count: 0 })).toBe('0 open')
    expect(fill('[{value}]', { value: '' })).toBe('[]')
  })

  test('leaves unknown placeholders untouched', () => {
    expect(fill('{minutes} min ago {unknown}', { minutes: 5 })).toBe('5 min ago {unknown}')
  })

  test('ignores inherited keys', () => {
    expect(fill('{toString}', {})).toBe('{toString}')
  })

  test('inserts replacement text literally', () => {
    expect(fill('{email}', { email: 'a$&b$1@example.com' })).toBe('a$&b$1@example.com')
  })
})

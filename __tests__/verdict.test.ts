import { describe, expect, test } from 'vitest'
import { verdict } from '../lib/verdict'

const calm = { tempF: 60, windMph: 5, rainPct: 0 }

describe('verdict', () => {
  test.each([
    [39, 'not_today'],
    [40, 'playable'],
  ])('temperature %i°F gives %s', (tempF, expected) => {
    expect(verdict({ ...calm, tempF })).toBe(expected)
  })

  test.each([
    [11, 'playable'],
    [12, 'breezy'],
    [17, 'breezy'],
    [18, 'not_today'],
  ])('wind %i mph gives %s', (windMph, expected) => {
    expect(verdict({ ...calm, windMph })).toBe(expected)
  })

  test.each([
    [29, 'playable'],
    [30, 'breezy'],
    [59, 'breezy'],
    [60, 'not_today'],
  ])('rain %i%% gives %s', (rainPct, expected) => {
    expect(verdict({ ...calm, rainPct })).toBe(expected)
  })

  test('comp 04 values', () => {
    expect(verdict({ tempF: 41, windMph: 14, rainPct: 10 })).toBe('breezy')
    expect(verdict({ tempF: 66, windMph: 8, rainPct: 0 })).toBe('playable')
    expect(verdict({ tempF: 47, windMph: 9, rainPct: 70 })).toBe('not_today')
  })
})

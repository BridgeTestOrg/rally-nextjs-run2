import type { APIRequestContext, TestInfo } from '@playwright/test'

export type City = 'CO' | 'CA' | 'NJ'
export type Hits = {
  points: Record<City, number>
  hourly: Record<City, number>
  userAgent: Record<City, string | null>
}

/** The documented `/api/conditions` keys, in order. */
export const CONDITIONS_KEYS = [
  'city', 'state', 'available', 'nextOpen', 'tempF', 'windMph', 'rainPct', 'verdict', 'updatedAt',
]

/** The next open slot per city at RALLY_NOW (comp-checked). */
export const NEXT_OPEN = [
  { courtId: 'northridge-park', time: '2026-11-17T18:00:00-07:00' },
  { courtId: 'ocean-park', time: '2026-11-17T17:00:00-08:00' },
  { courtId: 'pier-a-park', time: '2026-11-17T20:30:00-05:00' },
]

/** Reads this project's stub counters through `metadata.stubURL`. */
export async function hits(request: APIRequestContext, testInfo: TestInfo): Promise<Hits> {
  const stubURL = testInfo.project.metadata.stubURL as string
  const response = await request.get(`${stubURL}/__hits`)
  return (await response.json()) as Hits
}

/** The unavailable shape: null stats, nextOpen still set. */
export function unavailable(index: number) {
  return {
    available: false,
    nextOpen: NEXT_OPEN[index],
    tempF: null,
    windMph: null,
    rainPct: null,
    verdict: null,
    updatedAt: null,
  }
}

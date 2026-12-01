# RNL-3 — Courts and weather

## What changed

Rally now has its server-side data layer and two JSON routes, with no UI
change:

- the six-court data source (`data/courts.json`, a byte-for-byte copy of the
  brief's file) and its one-time shape check;
- all court-local schedule logic: hours, closures, today/tomorrow/Saturday,
  slots, open now, status copy and the next open slot per city;
- the finder filter parser and court query used by the Finder (RNL-5) and
  `GET /api/courts`;
- the verdict rules, the National Weather Service (NWS) client with a 3 s
  budget per city and success-only reuse for up to 10 minutes, and the
  conditions service used by Live (RNL-4) and `GET /api/conditions`;
- the weather stub scenarios and one Playwright project per scenario, each with
  its own app server and stub.

## Why

Live conditions and the Court finder render on top of these contracts, and the
external test suite depends on the documented JSON shapes, the stub-driven
failure behaviour and the fixed `RALLY_NOW` clock.

## How it works

- **Time** — `lib/zoned.ts` converts between instants and court-local wall
  time with `Intl` only (`localParts`, `zonedInstant`, `isoWithOffset`,
  `addLocalDays`). A repeated fall-back time resolves to the earlier
  occurrence; a skipped spring-forward time resolves to the transition instant.
  Every function takes the instant explicitly. Only the two route handlers and
  the forecast `fetchedAt` stamp call `now()` from `lib/clock.ts`.
- **Schedule** — `lib/schedule.ts` (client-safe) exports the `Court` type,
  `OPENING_HOURS` (07:00–22:00 with lights, 07:00–19:00 without) and `hours`,
  `closureOn`, `targetDate`, `slotsFor`, `openNow`, `status` and
  `nextOpenForCity`. Today's slots keep only starts strictly after the instant.
  Before 07:00 the status is "Closed now · opens 7 am" with `closed: false`.
- **Data** — `lib/courts.ts` (`server-only`) is the only importer of the data
  file. At module load it checks every field, that `openingHours` matches
  `OPENING_HOURS`, and that every slot starts inside `[open, close)`; anything
  else throws naming the court and field.
- **Queries** — `queryCourts` (Finder) keeps closed rows with no slots, drops
  courts with no matching slot and counts open rows. `courtsApi` (API) lists
  every court matching state/lights/parking; each `slots` key is evaluated for
  its own date (a closure empties only that date; "closed now" empties only
  keys that target local today). `day` never filters the API list.
- **Weather** — `lib/weather.ts` (`server-only`) calls
  `{WEATHER_URL}/points/{lat},{lon}` then the returned `forecastHourly`, which
  must be on the same origin as `WEATHER_URL`; URLs with credentials are
  refused. Both calls send `User-Agent: Rally test app (hello@example.com)` and
  `Accept: application/geo+json`, use `redirect: 'error'` and
  `cache: 'no-store'`, and share one `AbortSignal.timeout(3000)` covering both
  body reads. Any non-2xx, malformed or empty body, non-°F period or abort
  throws a `WeatherError` with its stage (`points`, `hourly`, `parse`,
  `timeout`).
- **Reuse (Approach B)** — one in-flight load per forecast identity (city,
  coordinates, weather endpoint, `RALLY_NOW` key) is shared by concurrent
  callers. Only successes are stored, in a process-local map inside
  `lib/weather.ts`; a stored value is reused only while
  `isFresh(fetchedAt, instant)` (0–10 minutes old). A failure stores nothing,
  so the next request retries that city. A load started or joined by the
  current call is used as is.
- **Conditions** — `getConditions(instant)` runs CO, CA and NJ with
  `Promise.all`. Each city finds its next open slot, fetches the forecast for
  that court and picks the period with `start <= slot < end`. A failed city
  logs one `console.error` naming the city and stage and returns
  `available: false` with `nextOpen` kept. A forecast that does not cover the
  slot is an ordinary miss (no log). Malformed bundled data or an invalid
  `RALLY_NOW` stay visible errors.
- **Routes** — `app/api/courts/route.ts` and `app/api/conditions/route.ts`
  each `await connection()` before `now()`, so neither is prerendered, and
  return `Response.json(body, { headers: { 'Cache-Control': 'no-store' } })`.
  `/api/conditions` strips `courtName`, `timeZone` and `checkedAt`.

## Production probe and cache decision

Run on the installed Next.js 16.4.6 with `RALLY_NOW=2026-11-17T17:40:00-07:00`
against `STUB_PORT=4910 STUB_SCENARIO=weather-fail-one node e2e/weather-stub.mjs`,
first with an Approach A build (`getCachedForecast` with `'use cache'` and
`cacheLife({ stale: 60, revalidate: 300, expire: 600 })`):

```sh
WEATHER_URL=http://127.0.0.1:4910 RALLY_NOW=2026-11-17T17:40:00-07:00 npm run build
WEATHER_URL=http://127.0.0.1:4910 RALLY_NOW=2026-11-17T17:40:00-07:00 npx next start -p 3910
WEATHER_URL=http://127.0.0.1:4910 RALLY_NOW=2026-11-17T17:40:00-07:00 npx next start -p 3911
curl http://127.0.0.1:3910/api/conditions   # twice
curl http://127.0.0.1:3911/api/conditions
curl http://127.0.0.1:4910/__hits
```

| Point | Observation (Approach A build) |
|---|---|
| (c) build | `/__hits` all zero after `next build`; route list shows `ƒ /api/conditions` and `ƒ /api/courts`; only `/` and `/_not-found` are static (no weather output). |
| (a) failure not cached | Hoboken `/points` 1 → 2 across two requests (and 3 → 4 → 5 on a later build). |
| (b) success reused | CO and CA `points`/`hourly` stayed at 1 on the second request. |
| (d) separate processes | A request to the second process raised CO and CA `points` 1 → 2. |

The cache semantics passed, but a failure thrown inside `'use cache'` reached
the caller as an untyped digest error (HTTP 500 for the whole route), and Next
logged it itself (`⨯ Error [WeatherError] … digest`) on every failed attempt.
Keeping the typed per-city failure needed a side channel, and the extra
framework log broke the rule of one sanitized `console.error` per failed city.
**Approach B was selected.** Re-running the same probe on the Approach B build:

| Step | `/__hits` points (CO, CA, NJ) | hourly (CO, CA, NJ) |
|---|---|---|
| after `next build` and both servers ready | 0, 0, 0 | 0, 0, 0 |
| process 1, request 1 (HTTP 200) | 1, 1, 1 | 1, 1, 0 |
| process 1, request 2 (HTTP 200) | 1, 1, 2 | 1, 1, 0 |
| process 2, request 1 (HTTP 200) | 2, 2, 3 | 2, 2, 0 |

Each failed Hoboken attempt logged exactly one
`[conditions] weather unavailable for Hoboken (NJ) at stage points` line.

## Key files

| Area | Files |
|---|---|
| Data | `data/courts.json`, `lib/courts.ts` |
| Pure logic | `lib/zoned.ts`, `lib/schedule.ts`, `lib/filters.ts`, `lib/verdict.ts` |
| Weather | `lib/weather.ts`, `lib/conditions.ts` |
| Routes | `app/api/courts/route.ts`, `app/api/conditions/route.ts` |
| Unit tests | `__tests__/{zoned,schedule,filters,verdict,weather}.test.ts` |
| Harness | `e2e/weather-stub.mjs`, `playwright.config.ts`, `e2e/api-helpers.ts`, `e2e/api*.spec.ts`, `e2e/README.md`, `vitest.config.mts` |

## Configuration and dependency impact

- `WEATHER_URL` (default `https://api.weather.gov`) and `RALLY_NOW` are read on
  the server at request time. Local runs against the stub must use
  `http://127.0.0.1:<port>`, matching the stub's `forecastHourly` origin.
- New runtime dependency `server-only` (0.0.1, exact). Vitest aliases it to the
  package's `empty.js` and runs every unit with `TZ=UTC`.
- No database, migration or page change.

## Usage and validation

```sh
npm run lint && npm test && npm run build
npx playwright install chromium && npm run e2e
curl 'http://127.0.0.1:3100/api/courts?state=CA'
curl http://127.0.0.1:3100/api/conditions
```

# Browser tests (Playwright)

The browser tests run against the **production build**, never `next dev`.

## Run them locally

```sh
npx playwright install chromium   # once
npm run test:e2e                  # npm run build, then playwright test
```

After a build you can rerun only the tests with `npm run e2e` (`playwright test`).
In CI the build step runs first and the job then runs `npx playwright test`.

## Servers

`playwright.config.ts` starts eleven servers: an `ok` weather stub plus the
default and waitlist app servers, and one stub plus one app server for each
weather scenario. No webServer builds; every app server is
`node e2e/reset-db.mjs && npx next start -p {port}`, ready on `/favicon.ico` (a
static file, so readiness never touches weather and every scenario server
starts with a cold cache).

| Project            | App port | Stub port | Stub scenario      | `DATABASE_PATH`                               |
|--------------------|----------|-----------|--------------------|-----------------------------------------------|
| `default`          | 3100     | 4010      | `ok`               | `test-results/e2e/default/rally.db`           |
| `waitlist`         | 3101     | 4010      | `ok`               | `test-results/e2e/waitlist/rally.db`          |
| `weather-slow`     | 3102     | 4011      | `weather-slow`     | `test-results/e2e/weather-slow/rally.db`      |
| `weather-timeout`  | 3103     | 4012      | `weather-timeout`  | `test-results/e2e/weather-timeout/rally.db`   |
| `weather-fail-one` | 3104     | 4013      | `weather-fail-one` | `test-results/e2e/weather-fail-one/rally.db`  |
| `weather-fail-all` | 3105     | 4014      | `weather-fail-all` | `test-results/e2e/weather-fail-all/rally.db`  |

Each app server gets `RALLY_NOW=2026-11-17T17:40:00-07:00`, `WEATHER_URL`
pointing at its own stub (`http://127.0.0.1:{stub port}`; the literal
`127.0.0.1` matches the stub's `forecastHourly` origin) and its own
`DATABASE_PATH`. Each project's `use.baseURL` is its app server and
`metadata.stubURL` is its stub. Locally, running servers are reused
(`reuseExistingServer: !process.env.CI`). If another checkout already uses
these ports, set `E2E_STUB_PORT`, `E2E_PORT`, `E2E_WAITLIST_PORT`,
`E2E_SCENARIO_PORT` (first scenario app port) and `E2E_SCENARIO_STUB_PORT`
(first scenario stub port).

- `e2e/reset-db.mjs` empties the server's database (the file and its `-wal`
  and `-shm` siblings) before it starts. It refuses, without deleting anything,
  when `DATABASE_PATH` is unset or resolves outside `test-results/e2e/`
  (including through a symlinked folder), so it can never touch `data/rally.db`.
- `e2e/weather-stub.mjs` is a dependency-free stand-in for the National Weather
  Service. `STUB_PORT` and `STUB_SCENARIO` pick the port and scenario (one
  process per scenario; no control endpoint, no reset):
  - `/healthz` (never delayed), `/points/{lat},{lon}` (nearest launch city),
    the returned `/gridpoints/{CITY}/hourly` (192 one-hour periods from
    16 Nov 00:00 to 24 Nov 00:00 local, at each city's standard offset), and a
    read-only `/__hits` with per-city `points` and `hourly` counts and the last
    `userAgent` seen.
  - `ok` (comp 04): CO 41°F, "14 mph", 10%; CA 66°F, "8 mph", 0%; NJ 47°F,
    "9 mph", 70%.
  - `weather-fail-one` (comp 06): Hoboken `/points` answers HTTP 500.
  - `weather-fail-all` (comp 07): every `/points` answers HTTP 500.
  - `weather-slow`: `/points` answers at once; each `forecastHourly` answer is
    delayed 2 s (inside the single 3 s budget), with the `ok` values.
  - `weather-timeout`: every `/points` and `forecastHourly` request waits 4 s.

Playwright's own output goes to `test-results/artifacts/`, so its cleanup never
touches `test-results/e2e/`. The HTML report goes to `playwright-report/`.

## Path constants

`playwright.config.ts` exports `DEFAULT_E2E_DB_PATH` and `WAITLIST_E2E_DB_PATH`
(repo-root relative) so specs can open exactly the database their server uses:

```ts
import { WAITLIST_E2E_DB_PATH } from '../playwright.config'
```

## Projects and file names

Add specs by file name; the config does not need to change.

| File name               | Project    | Server                                    |
|-------------------------|------------|-------------------------------------------|
| `*.spec.ts`             | `default`  | port 3100                                 |
| `*.waitlist.spec.ts`    | `waitlist` | port 3101, one worker, no retries         |
| `*.weather-slow.spec.ts`, `*.weather-timeout.spec.ts`, `*.weather-fail-one.spec.ts`, `*.weather-fail-all.spec.ts` | the matching scenario project (only its own suffix); `weather-slow` is one worker, no retries |

The `/api/conditions` checks are a spec family, one file per stub scenario:
`api.spec.ts` (default, `ok`), `api.weather-fail-one.spec.ts`,
`api.weather-fail-all.spec.ts` and `api.weather-timeout.spec.ts`. They read the
stub counters with `hits(request, testInfo)` from `./api-helpers`.

Every spec imports `test` and `expect` from `./fixtures`, not from
`@playwright/test`. The fixture fails a test if the browser logs any console
error or uncaught page error.

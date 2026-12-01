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

`playwright.config.ts` starts three servers. No webServer builds; every app
server is `node e2e/reset-db.mjs && npx next start -p {port}`.

| Server  | Port | Ready on                                 | `DATABASE_PATH`                        |
|---------|------|------------------------------------------|----------------------------------------|
| stub    | 4010 | `http://127.0.0.1:4010/healthz`          | —                                      |
| default | 3100 | `http://127.0.0.1:3100/favicon.ico`      | `test-results/e2e/default/rally.db`    |
| waitlist| 3101 | `http://127.0.0.1:3101/favicon.ico`      | `test-results/e2e/waitlist/rally.db`   |

Each app server gets `RALLY_NOW=2026-11-17T17:40:00-07:00`,
`WEATHER_URL=http://127.0.0.1:4010` and its own `DATABASE_PATH`. Locally,
running servers are reused (`reuseExistingServer: !process.env.CI`). If another
checkout already uses these ports, set `E2E_STUB_PORT`, `E2E_PORT` and
`E2E_WAITLIST_PORT`.

- `e2e/reset-db.mjs` empties the server's database (the file and its `-wal`
  and `-shm` siblings) before it starts. It refuses, without deleting anything,
  when `DATABASE_PATH` is unset or resolves outside `test-results/e2e/`
  (including through a symlinked folder), so it can never touch `data/rally.db`.
- `e2e/weather-stub.mjs` is a dependency-free stand-in for the National Weather
  Service: `/healthz`, `/points/{lat},{lon}` and the `forecastHourly` URL it
  returns, with hourly periods for 17–25 Nov 2026. Anything else is a JSON 404.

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
| `*.weather-*.spec.ts`   | scenario projects added by the Courts & weather ticket |

Every spec imports `test` and `expect` from `./fixtures`, not from
`@playwright/test`. The fixture fails a test if the browser logs any console
error or uncaught page error.

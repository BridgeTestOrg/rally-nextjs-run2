import { defineConfig, devices, type PlaywrightTestConfig } from '@playwright/test'

/**
 * Browser tests run against the production build (`npm run build` once, then
 * `next start` per app server), as the Next.js Playwright guide recommends.
 * No web server runs its own `next build`. See e2e/README.md.
 */

/** SQLite file used by the default app server (repo-root relative). */
export const DEFAULT_E2E_DB_PATH = 'test-results/e2e/default/rally.db'
/** SQLite file used by the waitlist app server (repo-root relative). */
export const WAITLIST_E2E_DB_PATH = 'test-results/e2e/waitlist/rally.db'

export const RALLY_NOW = '2026-11-17T17:40:00-07:00'

/** Weather scenarios that get their own project, app server and stub. */
export const WEATHER_SCENARIOS = [
  'weather-slow',
  'weather-timeout',
  'weather-fail-one',
  'weather-fail-all',
] as const
export type WeatherScenario = (typeof WEATHER_SCENARIOS)[number]

function port(name: string, fallback: number): number {
  return Number(process.env[name]) || fallback
}

// Fixed ports; each can be overridden when another checkout already uses them.
const STUB_PORT = port('E2E_STUB_PORT', 4010)
const DEFAULT_PORT = port('E2E_PORT', 3100)
const WAITLIST_PORT = port('E2E_WAITLIST_PORT', 3101)
// Scenario n (0-based, in WEATHER_SCENARIOS order) uses app port base+n and stub port base+n.
const SCENARIO_APP_PORT = port('E2E_SCENARIO_PORT', 3102)
const SCENARIO_STUB_PORT = port('E2E_SCENARIO_STUB_PORT', 4011)

const reuseExistingServer = !process.env.CI

/** Loopback stub origin; the literal 127.0.0.1 matches the stub's forecastHourly origin. */
const stubUrl = (p: number) => `http://127.0.0.1:${p}`

type WebServer = Extract<NonNullable<PlaywrightTestConfig['webServer']>, unknown[]>[number]

function stubServer(p: number, scenario: string): WebServer {
  return {
    command: `node e2e/weather-stub.mjs`,
    url: `${stubUrl(p)}/healthz`,
    reuseExistingServer,
    timeout: 30_000,
    env: { STUB_PORT: String(p), STUB_SCENARIO: scenario },
  }
}

function appServer(p: number, databasePath: string, weatherUrl: string): WebServer {
  return {
    command: `node e2e/reset-db.mjs && npx next start -p ${p}`,
    // A static file, never a page or API route, so readiness touches no weather.
    url: `http://127.0.0.1:${p}/favicon.ico`,
    reuseExistingServer,
    timeout: 120_000,
    env: {
      RALLY_NOW,
      WEATHER_URL: weatherUrl,
      DATABASE_PATH: databasePath,
    },
  }
}

const scenarios = WEATHER_SCENARIOS.map((name, i) => ({
  name,
  appPort: SCENARIO_APP_PORT + i,
  stubPort: SCENARIO_STUB_PORT + i,
}))

export default defineConfig({
  testDir: './e2e',
  // Keep Playwright's own output cleanup away from test-results/e2e/.
  outputDir: 'test-results/artifacts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'default',
      testIgnore: ['**/*.weather-*.spec.ts', '**/*.waitlist.spec.ts'],
      metadata: { stubURL: stubUrl(STUB_PORT) },
      use: { ...devices['Desktop Chrome'], baseURL: `http://127.0.0.1:${DEFAULT_PORT}` },
    },
    {
      name: 'waitlist',
      testMatch: '**/*.waitlist.spec.ts',
      workers: 1,
      retries: 0,
      metadata: { stubURL: stubUrl(STUB_PORT) },
      use: { ...devices['Desktop Chrome'], baseURL: `http://127.0.0.1:${WAITLIST_PORT}` },
    },
    ...scenarios.map(({ name, appPort, stubPort }) => ({
      name,
      testMatch: `**/*.${name}.spec.ts`,
      // weather-slow: one browser project, one worker, no retries, so its
      // cold-cache server is only ever seen cold by the first attempt.
      ...(name === 'weather-slow' ? { workers: 1, retries: 0, fullyParallel: false } : {}),
      metadata: { stubURL: stubUrl(stubPort) },
      use: { ...devices['Desktop Chrome'], baseURL: `http://127.0.0.1:${appPort}` },
    })),
  ],
  webServer: [
    stubServer(STUB_PORT, 'ok'),
    appServer(DEFAULT_PORT, DEFAULT_E2E_DB_PATH, stubUrl(STUB_PORT)),
    appServer(WAITLIST_PORT, WAITLIST_E2E_DB_PATH, stubUrl(STUB_PORT)),
    ...scenarios.flatMap(({ name, appPort, stubPort }) => [
      stubServer(stubPort, name),
      appServer(appPort, `test-results/e2e/${name}/rally.db`, stubUrl(stubPort)),
    ]),
  ],
})

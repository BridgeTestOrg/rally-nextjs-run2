import { defineConfig, devices } from '@playwright/test'

/**
 * Browser tests run against the production build (`npm run build` once, then
 * `next start` per app server), as the Next.js Playwright guide recommends.
 * See e2e/README.md.
 */

/** SQLite file used by the default app server (repo-root relative). */
export const DEFAULT_E2E_DB_PATH = 'test-results/e2e/default/rally.db'
/** SQLite file used by the waitlist app server (repo-root relative). */
export const WAITLIST_E2E_DB_PATH = 'test-results/e2e/waitlist/rally.db'

export const RALLY_NOW = '2026-11-17T17:40:00-07:00'

// Fixed ports; each can be overridden when another checkout already uses them.
const STUB_PORT = Number(process.env.E2E_STUB_PORT) || 4010
const DEFAULT_PORT = Number(process.env.E2E_PORT) || 3100
const WAITLIST_PORT = Number(process.env.E2E_WAITLIST_PORT) || 3101

const WEATHER_URL = `http://127.0.0.1:${STUB_PORT}`

function appServer(port: number, databasePath: string) {
  return {
    command: `node e2e/reset-db.mjs && npx next start -p ${port}`,
    // A static file, never a page, so readiness does not render the route.
    url: `http://127.0.0.1:${port}/favicon.ico`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      RALLY_NOW,
      WEATHER_URL,
      DATABASE_PATH: databasePath,
    },
  }
}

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
      use: { ...devices['Desktop Chrome'], baseURL: `http://127.0.0.1:${DEFAULT_PORT}` },
    },
    {
      name: 'waitlist',
      testMatch: '**/*.waitlist.spec.ts',
      workers: 1,
      retries: 0,
      use: { ...devices['Desktop Chrome'], baseURL: `http://127.0.0.1:${WAITLIST_PORT}` },
    },
  ],
  webServer: [
    {
      command: `node e2e/weather-stub.mjs --port ${STUB_PORT}`,
      url: `${WEATHER_URL}/healthz`,
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    appServer(DEFAULT_PORT, DEFAULT_E2E_DB_PATH),
    appServer(WAITLIST_PORT, WAITLIST_E2E_DB_PATH),
  ],
})

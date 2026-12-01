import path from 'node:path'
import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tsconfigPaths from 'vite-tsconfig-paths'

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  resolve: {
    alias: {
      // Server modules start with `import 'server-only'`, which throws outside
      // a React Server environment. Point it at the package's no-op file by
      // absolute path (bypassing its `exports` map) so units can import them.
      'server-only': path.resolve('node_modules/server-only/empty.js'),
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    // Every unit runs in UTC, so zone-dependent code is proven independent of
    // the process zone (courts live in Denver, Los Angeles and New York).
    env: { TZ: 'UTC' },
    // Playwright specs live in e2e/ and run via `npm run test:e2e`, not Vitest.
    exclude: [...configDefaults.exclude, 'e2e/**'],
  },
})

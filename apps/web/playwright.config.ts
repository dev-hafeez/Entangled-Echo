import { defineConfig, devices } from '@playwright/test';

/**
 * Browser tests against a running app (start it first with `./run.sh` from the repo root).
 *   pnpm --filter web test:e2e
 * Signed-in page tests also need a Clerk *development* test user in apps/web/.env.local:
 *   E2E_CLERK_USER_EMAIL=...   E2E_CLERK_USER_PASSWORD=...
 * Without them those tests are skipped; the public-page tests still run.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: 0,
  reporter: [['list']],
  globalSetup: './e2e/global.setup.ts',
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});

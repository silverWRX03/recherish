import { defineConfig } from '@playwright/test';

const CI = Boolean(process.env.CI);

/**
 * Browser tests for the Family Table. They run headless in the Edge that comes with Windows, here
 * and in CI, so nothing extra is downloaded and the tests see what families will see.
 */
export default defineConfig({
  testDir: 'apps/desktop/e2e',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: CI ? 1 : 0,
  reporter: CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: 'http://localhost:5173',
    headless: true,
    viewport: { width: 1440, height: 900 },
    channel: 'msedge',
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: !CI,
    timeout: 60_000,
  },
});

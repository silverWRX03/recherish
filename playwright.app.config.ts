import { defineConfig } from '@playwright/test';

/**
 * Tests of the app itself, as it is built (docs/phases/phase-2.md, "The desktop app"). They start
 * recherish.exe beyond the edge of the screen and drive the page inside it. Build it first:
 * `npm run build:app`. Everything the browser can show is tested there (playwright.config.ts).
 */
export default defineConfig({
  testDir: 'apps/desktop/e2e-app',
  globalSetup: './scripts/explorer-has-room.ts',
  // Every run empties its folder first, and one of the browser tests may be going on beside this one.
  outputDir: 'test-results-app',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  workers: 1,
  retries: 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
});

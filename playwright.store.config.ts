import { defineConfig } from '@playwright/test';

/** The Store's package, installed and taken off again (apps/desktop/store/trial.spec.ts). Only on GitHub's machine. */
export default defineConfig({
  testDir: 'apps/desktop/store',
  outputDir: 'test-results-store',
  timeout: 600_000,
  expect: { timeout: 30_000 },
  workers: 1,
  retries: 0,
  reporter: 'list',
});

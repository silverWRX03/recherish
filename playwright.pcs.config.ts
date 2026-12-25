import { defineConfig } from '@playwright/test';

/** Recherish on strange PCs (apps/desktop/pcs), before a release. Only on GitHub's machine: .github/workflows/pcs.yml. */
export default defineConfig({
  testDir: 'apps/desktop/pcs',
  outputDir: 'test-results-pcs',
  timeout: 55 * 60_000,
  expect: { timeout: 30_000 },
  workers: 1,
  retries: 0,
  reporter: 'list',
});

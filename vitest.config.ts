import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'packages/*/test/**/*.test.{ts,tsx}',
      'apps/*/src/**/*.test.ts',
      'scripts/**/*.test.ts',
    ],
    environment: 'node',
    // Some go through whole stories, picture by picture. On a full PC the usual five seconds are over before that.
    testTimeout: 30_000,
  },
});

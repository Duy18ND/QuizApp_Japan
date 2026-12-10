import { defineConfig } from 'vitest/config';

export default defineConfig({
  // read .env files from a folder that has none, so no test can reach a real database
  envDir: 'tests',
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    testTimeout: 30_000,
  },
});

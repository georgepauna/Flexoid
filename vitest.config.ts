import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: '.',
  test: { include: ['tests/**/*.test.ts'], environment: 'node', testTimeout: 60000, globalSetup: ['tests/fullspeed.ts'] },
});

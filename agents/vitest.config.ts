import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@frogtype': fileURLToPath(new URL('../src', import.meta.url)),
      '@': fileURLToPath(new URL('.', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // starts `next start` on the production build for tests/http.test.ts
    globalSetup: ['tests/server.ts'],
    testTimeout: 20_000,
  },
});

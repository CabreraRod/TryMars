import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 20_000, // full-match simulations take seconds, more on a busy machine
    exclude: ['node_modules/**', '.claude/**', 'dist/**'],
  },
});

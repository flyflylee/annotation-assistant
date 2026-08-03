import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./test/helpers/setup.ts'],
    include: ['test/unit/**/*.test.{ts,tsx}'],
  },
  resolve: {
    alias: {
      'preact/test-utils': 'preact/test-utils',
    },
  },
});

import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    coverage: {
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/**/*.d.ts'],
      thresholds: { lines: 90, statements: 90, branches: 90, functions: 90 },
      reporter: ['text', 'lcov'],
    },
  },
});

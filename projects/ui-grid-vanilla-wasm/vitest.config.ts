import { defineConfig } from 'vitest/config';
export default defineConfig({
  define: { __GRID_CSS__: JSON.stringify('.body-cell { display: grid }') },
  test: {
    coverage: {
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/**/*.d.ts'],
      thresholds: { lines: 90, statements: 90, branches: 90, functions: 90 },
      reporter: ['text', 'lcov'],
    },
  },
});

import { defineConfig } from 'vitest/config';
import solid from '@solidjs/vite-plugin';
import { fileURLToPath } from 'node:url';
import { scssInlinePlugin } from '../ui-grid-vanilla/scss-plugin';

export const config = defineConfig({
  plugins: [solid(), scssInlinePlugin()],
  server: { fs: { allow: [fileURLToPath(new URL('../../', import.meta.url))] } },
  resolve: {
    conditions: ['browser'],
    alias: {
      '@ornery/ui-grid-core/typescript': fileURLToPath(new URL('../ui-grid-core/src/typescript.ts', import.meta.url)),
      '@ornery/ui-grid-core': fileURLToPath(new URL('../ui-grid-core/src/index.ts', import.meta.url)),
      '@ornery/ui-grid-vanilla': fileURLToPath(new URL('../ui-grid-vanilla/src/index.ts', import.meta.url)),
    },
  },
  test: {
    environment: 'happy-dom',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts', 'src/**/*.tsx'],
      exclude: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'src/**/*.spec.ts', 'src/**/*.d.ts'],
      reporter: ['text', 'lcov', 'html'],
      reportsDirectory: './coverage',
    },
  },
});
export { config as default };

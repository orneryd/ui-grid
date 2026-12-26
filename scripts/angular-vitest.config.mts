import { defineConfig } from 'vitest/config';

// Custom element classes must not leak across the DOM environments of test files.
export default defineConfig({ test: { isolate: true, maxWorkers: 1 } });

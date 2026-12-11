import base from '../projects/ui-grid-solid/vitest.config';

export default {
  ...base,
  test: {
    ...base.test,
    include: ['projects/ui-grid-solid/src/**/*.test.ts', 'projects/ui-grid-solid/src/**/*.test.tsx'],
    coverage: {
      provider: 'v8',
      include: ['projects/ui-grid-core/src/**/*.ts', 'projects/ui-grid-vanilla/src/**/*.ts'],
      exclude: ['**/*.test.ts', '**/*.test.tsx', '**/*.spec.ts', '**/*.d.ts', '**/test-setup.ts', '**/grid-core-styles.ts'],
      reporter: ['json'],
      reportsDirectory: 'coverage/solid-cross',
    },
  },
};

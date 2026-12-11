import path from 'node:path';
import base from '../projects/ui-grid-react/vitest.config';

export default {
  ...base,
  test: {
    ...base.test,
    dir: path.resolve('projects/ui-grid-react/src'),
    setupFiles: [path.resolve('projects/ui-grid-react/src/test-setup.ts')],
    coverage: {
      provider: 'v8',
      include: ['projects/ui-grid-core/src/**/*.ts', 'projects/ui-grid-vanilla/src/**/*.ts'],
      exclude: ['**/*.test.ts', '**/*.test.tsx', '**/*.spec.ts', '**/*.d.ts', '**/test-setup.ts', '**/grid-core-styles.ts'],
      reporter: ['json'],
      reportsDirectory: 'coverage/react-cross',
    },
  },
};

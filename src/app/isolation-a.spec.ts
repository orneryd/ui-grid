import { expect, it } from 'vitest';

it('starts its test file with an isolated global environment', () => {
  const scope = globalThis as typeof globalThis & { __uiGridIsolationProbe?: boolean };
  expect(scope.__uiGridIsolationProbe).toBeUndefined();
  scope.__uiGridIsolationProbe = true;
});

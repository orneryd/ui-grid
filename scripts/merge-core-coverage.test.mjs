import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { mergeCoreCoverage } from './merge-core-coverage.mjs';

const path = resolve('projects/ui-grid-core/src/example.ts');
const input = count => ({ [path]: { path, statementMap: { 0: { start: { line: 1, column: 0 }, end: { line: 1, column: 4 } } }, s: { 0: count }, fnMap: {}, f: {}, branchMap: {}, b: {} } });
test('unions hits on the same source without duplicating its denominator', () => {
  const map = mergeCoreCoverage([input(0), input(1)], 'projects/ui-grid-core/src');
  assert.equal(map.files().length, 1);
  assert.deepEqual(map.getCoverageSummary().lines, { total: 1, covered: 1, skipped: 0, pct: 100 });
});
test('rejects empty and out-of-scope source maps', () => {
  assert.throws(() => mergeCoreCoverage([{}], 'projects/ui-grid-core/src'), /Empty/);
  assert.throws(() => mergeCoreCoverage([input(1)], 'projects/ui-grid-react/src'), /Out-of-scope/);
});

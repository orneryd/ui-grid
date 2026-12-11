import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeCoverage } from './merge-product-coverage.mjs';

const text = 'TN:\nSF:src/a.ts\nLF:2\nLH:1\nFNF:1\nFNH:1\nBRF:2\nBRH:1\nend_of_record\n';
test('normalizes separate package sources and totals coverage once', () => {
  const result = mergeCoverage([{ text, sourceRoot: 'projects/a/src', reportRoot: 'projects/a' }, { text, sourceRoot: 'projects/b/src', reportRoot: 'projects/b' }]);
  assert.equal(result.files, 2);
  assert.equal(result.totals.LF, 4);
  assert.equal(result.totals.LH, 2);
  assert.match(result.lcov, /SF:projects\/a\/src\/a\.ts/);
});
test('rejects duplicate and out-of-scope sources', () => {
  const report = { text, sourceRoot: 'projects/a/src', reportRoot: 'projects/a' };
  assert.throws(() => mergeCoverage([report, report]), /Duplicate/);
  assert.throws(() => mergeCoverage([{ ...report, text: text.replace('src/a.ts', '../other.ts') }]), /Out-of-scope/);
});

test('rejects an empty package report', () => {
  assert.throws(() => mergeCoverage([{ text: '', sourceRoot: 'projects/a/src', reportRoot: 'projects/a' }]), /No coverage records/);
});

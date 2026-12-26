import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkCombinedCoverage, combinedCoverage, mergeCoverage } from './merge-product-coverage.mjs';

const text = 'TN:\nSF:src/a.ts\nDA:1,1\nDA:2,0\nLF:2\nLH:1\nFNF:1\nFNH:1\nBRDA:1,0,0,1\nBRDA:1,0,1,-\nBRF:2\nBRH:1\nend_of_record\n';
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

test('rejects missing, malformed, or inaccurate line and branch summaries', () => {
  const report = { text, sourceRoot: 'projects/a/src', reportRoot: 'projects/a' };
  assert.throws(() => mergeCoverage([{ ...report, text: text.replace('BRH:1\n', '') }]), /Incorrect BRH/);
  assert.throws(() => mergeCoverage([{ ...report, text: text.replace('LH:1', 'LH:2') }]), /Incorrect LH/);
  assert.throws(() => mergeCoverage([{ ...report, text: text.replace('BRDA:1,0,1,-', 'BRDA:invalid') }]), /Malformed/);
});

test('uses the Coveralls combined line and branch denominator for the release gate', () => {
  const totals = { LF: 7640, LH: 6885, BRF: 5128, BRH: 4032 };
  assert.equal(combinedCoverage(totals).toFixed(3), '85.503');
  assert.throws(() => checkCombinedCoverage(totals, '90'), /below 90%/);
  assert.equal(checkCombinedCoverage({ LF: 10, LH: 9, BRF: 10, BRH: 9 }, '90'), 90);
  assert.throws(() => checkCombinedCoverage(totals, 'NaN'), /Invalid/);
  assert.throws(() => combinedCoverage({ LF: 0, LH: 0, BRF: 0, BRH: 0 }), /No line or branch/);
  assert.throws(() => combinedCoverage({ LF: 1, LH: 2, BRF: 0, BRH: 0 }), /exceeds/);
  assert.throws(() => combinedCoverage({ LF: 1, LH: NaN, BRF: 0, BRH: 0 }), /Invalid/);
});

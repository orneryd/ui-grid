import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function mergeCoverage(reports) {
  const seen = new Set();
  const records = [];
  const totals = { LF: 0, LH: 0, FNF: 0, FNH: 0, BRF: 0, BRH: 0 };
  for (const { text, sourceRoot, reportRoot } of reports) {
    const root = resolve(sourceRoot);
    const countBefore = records.length;
    for (const raw of text.split('end_of_record')) {
      if (!raw.trim()) continue;
      const lines = raw.trim().split(/\r?\n/);
      const sources = lines.filter(line => line.startsWith('SF:'));
      if (sources.length !== 1) throw new Error('Coverage record must contain exactly one source');
      const source = sources[0].slice(3);
      const absolute = resolve(reportRoot, source);
      const within = relative(root, absolute);
      if (!within || within.startsWith('..') || isAbsolute(within)) throw new Error(`Out-of-scope source: ${source}`);
      const canonical = relative(process.cwd(), absolute).replaceAll('\\', '/');
      if (seen.has(canonical)) throw new Error(`Duplicate coverage source: ${canonical}`);
      seen.add(canonical);
      lines[lines.indexOf(sources[0])] = `SF:${canonical}`;
      const lineHits = lines.filter(line => line.startsWith('DA:')).map(line => /^DA:(\d+),(\d+)(?:,.*)?$/.exec(line));
      const branchHits = lines.filter(line => line.startsWith('BRDA:')).map(line => /^BRDA:(\d+),(\d+),(\d+),(\d+|-)$/.exec(line));
      if (lineHits.some(hit => !hit) || branchHits.some(hit => !hit)) throw new Error(`Malformed coverage data: ${canonical}`);
      const expected = {
        LF: lineHits.length,
        LH: lineHits.filter(hit => Number(hit[2]) > 0).length,
        BRF: branchHits.length,
        BRH: branchHits.filter(hit => hit[4] !== '-' && Number(hit[4]) > 0).length,
      };
      for (const [key, value] of Object.entries(expected)) {
        const matches = lines.filter(line => line.startsWith(`${key}:`));
        if (matches.length !== 1 || matches[0] !== `${key}:${value}`) {
          throw new Error(`Incorrect ${key} coverage summary: ${canonical}`);
        }
      }
      for (const line of lines) {
        const match = /^(LF|LH|FNF|FNH|BRF|BRH):(\d+)$/.exec(line);
        if (match) totals[match[1]] += Number(match[2]);
      }
      records.push(`${lines.join('\n')}\nend_of_record\n`);
    }
    if (records.length === countBefore) throw new Error(`No coverage records for ${sourceRoot}`);
  }
  if (!records.length) throw new Error('No product coverage records');
  return { lcov: records.join(''), totals, files: seen.size };
}

// Coveralls includes covered branches and lines in its headline percentage.
export function combinedCoverage(totals) {
  for (const key of ['LF', 'LH', 'BRF', 'BRH']) {
    if (!Number.isSafeInteger(totals[key]) || totals[key] < 0) throw new Error(`Invalid ${key} coverage total`);
  }
  if (totals.LH > totals.LF || totals.BRH > totals.BRF) throw new Error('Covered total exceeds coverage denominator');
  const total = totals.LF + totals.BRF;
  if (!Number.isFinite(total) || total <= 0) throw new Error('No line or branch coverage');
  return 100 * (totals.LH + totals.BRH) / total;
}

export function checkCombinedCoverage(totals, threshold) {
  const minimum = Number(threshold);
  if (!Number.isFinite(minimum) || minimum < 0 || minimum > 100) {
    throw new Error(`Invalid combined coverage threshold: ${threshold}`);
  }
  const actual = combinedCoverage(totals);
  if (actual < minimum) throw new Error(`Combined coverage ${actual.toFixed(3)}% is below ${minimum}%`);
  return actual;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const packages = ['ui-grid-react', 'ui-grid-solid', 'ui-grid-vanilla-wasm'];
  const reports = [
    { text: readFileSync('coverage/uiGrid/lcov.info', 'utf8'), sourceRoot: 'projects/ui-grid/src', reportRoot: '.' },
    { text: readFileSync('coverage/core-union/lcov.info', 'utf8'), sourceRoot: 'projects/ui-grid-core/src', reportRoot: '.' },
    { text: readFileSync('coverage/vanilla-union/lcov.info', 'utf8'), sourceRoot: 'projects/ui-grid-vanilla/src', reportRoot: '.' },
  ];
  for (const name of packages) {
    const dir = `projects/${name}`;
    reports.push({ text: readFileSync(`${dir}/coverage/lcov.info`, 'utf8'), sourceRoot: `${dir}/src`, reportRoot: dir });
  }
  const result = mergeCoverage(reports);
  mkdirSync('coverage/product', { recursive: true });
  writeFileSync('coverage/product/lcov.info', result.lcov);
  writeFileSync('coverage/product/summary.json', `${JSON.stringify(result, (key, value) => key === 'lcov' ? undefined : value, 2)}\n`);
  console.log(`Product coverage: ${result.totals.LH}/${result.totals.LF} lines (${(100 * result.totals.LH / result.totals.LF).toFixed(2)}%), ${result.files} files`);
  console.log(`Coveralls combined coverage: ${combinedCoverage(result.totals).toFixed(3)}% (lines and branches)`);
  if (process.env.PRODUCT_COVERAGE_MIN !== undefined) {
    checkCombinedCoverage(result.totals, process.env.PRODUCT_COVERAGE_MIN);
  }
}

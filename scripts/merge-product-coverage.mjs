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

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const packages = ['ui-grid-react', 'ui-grid-solid'];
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
}

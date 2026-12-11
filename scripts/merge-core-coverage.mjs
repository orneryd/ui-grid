import { readFileSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import coverage from 'istanbul-lib-coverage';
import report from 'istanbul-lib-report';
import reports from 'istanbul-reports';

export function mergeCoreCoverage(inputs, sourceRoot) {
  const root = resolve(sourceRoot);
  const result = coverage.createCoverageMap({});
  for (const input of inputs) {
    const map = coverage.createCoverageMap(input);
    if (!map.files().length) throw new Error('Empty Core coverage report');
    for (const file of map.files()) {
      const within = relative(root, resolve(file));
      if (!within || within.startsWith('..') || isAbsolute(within)) throw new Error(`Out-of-scope source: ${file}`);
    }
    result.merge(map);
  }
  return result;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const read = path => JSON.parse(readFileSync(path, 'utf8'));
  const roots = ['projects/ui-grid-core/src', 'projects/ui-grid-vanilla/src'];
  const cross = ['coverage/react-cross/coverage-final.json', 'coverage/solid-cross/coverage-final.json'].map(read);
  for (const input of cross) {
    const files = Object.keys(input);
    if (!files.length) throw new Error('Empty cross-package coverage report');
    for (const file of files) {
      if (!roots.some(root => { const within = relative(resolve(root), resolve(file)); return within && !within.startsWith('..') && !isAbsolute(within); })) {
        throw new Error(`Out-of-scope source: ${file}`);
      }
    }
  }
  const select = (input, root) => Object.fromEntries(Object.entries(input).filter(([file]) => {
    const within = relative(resolve(root), resolve(file));
    return within && !within.startsWith('..') && !isAbsolute(within);
  }));
  for (const [name, root, own, extra] of [
    ['core', roots[0], 'projects/ui-grid-core/coverage/coverage-final.json', ['coverage/vanilla-core/coverage-final.json']],
    ['vanilla', roots[1], 'projects/ui-grid-vanilla/coverage/coverage-final.json', []],
  ]) {
    const inputs = [read(own), ...extra.map(read), ...cross.map(input => select(input, root)).filter(input => Object.keys(input).length)];
    const map = mergeCoreCoverage(inputs, root);
    const context = report.createContext({ dir: `coverage/${name}-union`, coverageMap: map });
    reports.create('lcovonly').execute(context);
    reports.create('text-summary').execute(context);
  }
}

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
const license = readFileSync('LICENSE.md', 'utf8');
const packages = [
  ['@ornery/ui-grid-core', 'projects/ui-grid-core', 'projects/ui-grid-core'],
  ['@ornery/ui-grid-vanilla', 'projects/ui-grid-vanilla', 'projects/ui-grid-vanilla'],
  ['@ornery/ui-grid-vanilla-wasm', 'projects/ui-grid-vanilla-wasm', 'projects/ui-grid-vanilla-wasm'],
  ['@ornery/ui-grid-react', 'projects/ui-grid-react', 'projects/ui-grid-react'],
  ['@ornery/ui-grid-solid', 'projects/ui-grid-solid', 'projects/ui-grid-solid'],
  ['@ornery/ui-grid', 'dist/ui-grid', 'projects/ui-grid'],
];
for (const [name, directory, repositoryDirectory] of packages) {
  const manifest = JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8'));
  if (manifest.name !== name || manifest.version !== version) {
    throw new Error(`Unexpected name or version in ${directory}`);
  }
  if (manifest.license !== 'MIT' || manifest.repository?.type !== 'git' ||
      manifest.repository?.url !== 'git+https://github.com/orneryd/ui-grid.git' ||
      manifest.repository?.directory !== repositoryDirectory) {
    throw new Error(`Missing license or repository metadata in ${directory}`);
  }
  if (readFileSync(join(directory, 'LICENSE.md'), 'utf8') !== license) {
    throw new Error(`License differs from the repository license in ${directory}`);
  }
  const [packed] = JSON.parse(execFileSync('npm', ['pack', `./${directory}`, '--dry-run', '--json', '--ignore-scripts'], { encoding: 'utf8' }));
  if (packed.name !== name || packed.version !== version) throw new Error(`Incorrect packed name or version: ${name}`);
  if (!packed.files.some(file => file.path === 'LICENSE.md')) {
    throw new Error(`License missing from ${name} package`);
  }
  console.log(`${name}@${version}: MIT license and repository metadata verified`);
}

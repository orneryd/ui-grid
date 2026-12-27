import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';

const dir = 'projects/ui-grid-vanilla';
const manifest = JSON.parse(await readFile(dir + '/package.json', 'utf8'));
const standalone = /@ornery\/ui-grid-vanilla-wasm|projects\/ui-grid-vanilla-wasm|renderer\.wasm/i;
for (const key of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
  assert.doesNotMatch(JSON.stringify(manifest[key] ?? {}), /@ornery\/ui-grid-(?:vanilla-)?wasm/i);
}
const declarations = await readFile(dir + '/' + manifest.types, 'utf8');
assert.match(declarations, /registerVanillaUiGridRustModule/);
for (const path of [manifest.main, manifest.module, manifest.exports['./browser'].import]) {
  const file = dir + '/' + path;
  const contents = await readFile(file, 'utf8');
  assert.doesNotMatch(contents, standalone, file + ' references the standalone renderer');
  const { metafile } = await build({
    entryPoints: [file],
    bundle: true,
    platform: 'browser',
    write: false,
    metafile: true,
  });
  for (const input of Object.keys(metafile.inputs)) {
    assert.doesNotMatch(input, standalone, input + ' belongs to the standalone renderer');
    assert(!input.endsWith('.wasm'), input + ' embeds a WASM binary');
  }
}
console.log('Vanilla bundles contain no WASM binary or standalone renderer; legacy registration remains available.');

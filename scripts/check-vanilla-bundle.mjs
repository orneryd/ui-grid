import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';

const dir = 'projects/ui-grid-vanilla';
const manifest = JSON.parse(await readFile(dir + '/package.json', 'utf8'));
const forbidden = /WebAssembly|RustWasm|WasmCore|UiGridRust|ui-grid-wasm|ui_grid_wasm|\.wasm\b/i;
for (const key of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
  assert.doesNotMatch(JSON.stringify(manifest[key] ?? {}), forbidden);
}
for (const path of [
  manifest.main,
  manifest.module,
  manifest.types,
  manifest.exports['./browser'].import,
]) {
  const file = dir + '/' + path;
  const contents = await readFile(file, 'utf8');
  assert(!forbidden.test(contents), file + ' references the optional engine');
  if (path === manifest.types) continue;
  // Follow subpath imports and shared chunks, including the CommonJS dependency tree.
  const { metafile } = await build({
    entryPoints: [file],
    bundle: true,
    platform: 'browser',
    write: false,
    metafile: true,
  });
  for (const input of Object.keys(metafile.inputs)) {
    assert(!forbidden.test(input), input);
    assert(!forbidden.test(await readFile(input, 'utf8')), input + ' includes the optional engine');
  }
}
console.log('Vanilla declarations, browser, ESM and CommonJS entries are independent of WASM.');

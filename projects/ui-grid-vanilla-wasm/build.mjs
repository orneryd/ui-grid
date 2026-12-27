import { compile } from 'sass';
import { build } from 'esbuild';
import { copyFile, mkdir, readFile, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';

const lock = JSON.parse(await readFile('vendor/manifest.json', 'utf8'));
for (const [file, hash] of Object.entries(lock.sha256)) {
  const bytes = await readFile('vendor/' + file);
  if (createHash('sha256').update(bytes).digest('hex') !== hash) {
    throw Error('Renderer checksum mismatch for ' + file);
  }
}
await rm('dist', { recursive: true, force: true });
await mkdir('dist');
await copyFile('vendor/renderer.wasm', 'dist/renderer.wasm');
const options = {
  bundle: true,
  define: { __GRID_CSS__: JSON.stringify(compile('src/grid.scss', { style: 'compressed' }).css) },
  platform: 'browser',
  target: 'es2022',
  format: 'esm',
  minify: true,
};
await build({
  ...options,
  entryPoints: ['src/index.ts'],
  outfile: 'dist/index.js',
  // wasm-bindgen also has an internal default URL. Point both paths at the
  // same asset, so URL-aware bundlers never try to resolve a second binary.
  plugins: [
    {
      name: 'renderer-url',
      setup(builder) {
        builder.onLoad({ filter: /ui_grid_dom\.js$/ }, async ({ path }) => ({
          contents: (await readFile(path, 'utf8')).replace(
            "'ui_grid_dom_bg.wasm'",
            "'./renderer.wasm'",
          ),
          loader: 'js',
        }));
      },
    },
  ],
});
await build({
  ...options,
  entryPoints: ['src/browser.ts'],
  external: ['./index.js'],
  outfile: 'dist/browser.js',
});
const bytes = await readFile('dist/renderer.wasm');
if (!WebAssembly.validate(bytes)) throw Error('Invalid WASM module');
const host = await readFile('dist/index.js');
console.log('Gzip bytes', { host: gzipSync(host).length, renderer: gzipSync(bytes).length });

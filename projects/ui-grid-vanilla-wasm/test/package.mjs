import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { build, createServer, preview } from 'vite';

const pkg = JSON.parse(await readFile('package.json', 'utf8'));
const name = '@ornery/ui-grid-vanilla-wasm';
const cwd = await mkdtemp(join(tmpdir(), 'grid-consumer-'));
const run = (cmd, args, dir = cwd) =>
  execFileSync(cmd, args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
let browser;
try {
  const [tar] = JSON.parse(
    run('npm', ['pack', '--ignore-scripts', '--json', '--pack-destination', cwd], process.cwd()),
  );
  assert.equal(tar.name, name);
  assert.equal(tar.version, JSON.parse(await readFile('../../package.json', 'utf8')).version);
  assert.equal(pkg.repository.directory, 'projects/ui-grid-vanilla-wasm');
  assert.equal(pkg.license, 'MIT');
  assert.equal(await readFile('LICENSE.md', 'utf8'), await readFile('../../LICENSE.md', 'utf8'));
  for (const field of ['dependencies', 'peerDependencies', 'optionalDependencies'])
    assert.deepEqual(Object.keys(pkg[field] ?? {}), []);
  const files = tar.files.map((f) => f.path);
  for (const f of [
    'dist/index.js',
    'dist/index.d.ts',
    'dist/browser.js',
    'dist/browser.d.ts',
    'dist/renderer.wasm',
    'LICENSE.md',
    'NOTICE.md',
    'README.md',
  ])
    assert(files.includes(f), f);
  assert.equal(files.filter((f) => f.endsWith('.wasm')).length, 1);
  assert(
    files.every(
      (f) =>
        /^dist\/[^/]+\.(js|wasm|d\.ts)$/.test(f) ||
        ['package.json', 'README.md', 'NOTICE.md', 'LICENSE.md'].includes(f),
    ),
  );
  assert(tar.size < 520000, 'compressed package exceeds 520 kB');
  console.log(tar.id, tar.size, 'packed bytes', tar.unpackedSize, 'unpacked bytes');
  await writeFile(join(cwd, 'package.json'), '{"private":true,"type":"module"}');
  run('npm', [
    'install',
    '--offline',
    '--ignore-scripts',
    '--no-audit',
    '--no-fund',
    join(cwd, tar.filename),
  ]);
  run('node', [
    '--input-type=module',
    '-e',
    `import { registerWasmGrid } from '${name}'; if(typeof registerWasmGrid!=='function')process.exit(1)`,
  ]);
  const app = `import {registerWasmGrid} from '${name}';
 await Promise.all([registerWasmGrid(), registerWasmGrid()]);
 const grid=document.querySelector('ui-grid-wasm');
 grid.header('column','','name','Name');
 grid.cell('cell','r1','name','Ada');
 grid.flush();`;
  await writeFile(
    join(cwd, 'consumer.mts'),
    app.replace("querySelector('ui-grid-wasm')", "querySelector('ui-grid-wasm')!") +
      `
 // @ts-expect-error the boundary rejects object values
 grid.cell('cell','r1','name',{value:'bad'});`,
  );
  run(resolve('node_modules/.bin/tsc'), [
    '--ignoreConfig',
    '--noEmit',
    '--strict',
    '--module',
    'NodeNext',
    '--target',
    'ES2022',
    'consumer.mts',
  ]);
  await writeFile(
    join(cwd, 'index.html'),
    '<ui-grid-wasm></ui-grid-wasm><script type="module" src="./main.js"></script>',
  );
  await writeFile(join(cwd, 'main.js'), app);
  browser = await chromium.launch({ channel: 'chrome' });
  const config = {
    root: cwd,
    base: '/nested/',
    logLevel: 'error',
    configFile: false,
    server: { host: '127.0.0.1', port: 0 },
    preview: { host: '127.0.0.1', port: 0 },
  };
  for (const mode of ['dev', 'production']) {
    if (mode === 'production') await build(config);
    const server = mode === 'dev' ? await createServer(config) : await preview(config);
    try {
      if (mode === 'dev') await server.listen();
      const page = await browser.newPage();
      const errors = [],
        requests = [];
      page.on('pageerror', (e) => errors.push(e));
      page.on('response', (r) => {
        if (r.url().includes('.wasm')) requests.push([r.url(), r.status()]);
      });
      await page.goto(server.resolvedUrls.local[0]);
      await page
        .locator('ui-grid-wasm-cell')
        .waitFor({ timeout: 7000 })
        .catch((e) => {
          throw Error(JSON.stringify(requests) + ' ' + (errors[0] ?? e));
        });
      assert.equal(await page.locator('ui-grid-wasm-cell').textContent(), 'Ada');
      assert.deepEqual(
        requests.map((r) => r[1]),
        [200],
      );
      assert.deepEqual(errors, []);
      await page.close();
      console.log('Vite', mode, 'loaded one WASM asset under /nested/');
    } finally {
      await server.close();
    }
  }
} finally {
  await browser?.close();
  await rm(cwd, { recursive: true, force: true });
}

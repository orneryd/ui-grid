// Run after building all six packages. Exercise installed artifacts, including
// their public exports and lazy imports, outside the repository's path aliases.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';

const { chromium } = createRequire(resolve('projects/ui-grid-vanilla-wasm/package.json'))(
  'playwright-core',
);
const { version } = JSON.parse(await readFile('package.json', 'utf8'));
const consumer = await mkdtemp(join(tmpdir(), 'grid-release-'));
const npm = (args, cwd) => execFileSync('npm', args, { cwd, encoding: 'utf8' });

const mounts = {
  vanilla: `import { mountVanillaUiGrid } from '@ornery/ui-grid-vanilla';
    await mountVanillaUiGrid(host, options);`,
  browser: `import '@ornery/ui-grid-vanilla/browser';
    const grid = document.createElement('ui-grid-element');
    grid.options = options;
    host.append(grid);`,
  react: `import { createElement } from 'react';
    import { createRoot } from 'react-dom/client';
    import { UiGrid } from '@ornery/ui-grid-react';
    createRoot(host).render(createElement(UiGrid, { options }));`,
  solid: `import { createComponent } from 'solid-js';
    import { render } from '@solidjs/web';
    import { UiGrid } from '@ornery/ui-grid-solid';
    render(() => createComponent(UiGrid, { options }), host);`,
  angular: `import '@angular/compiler';
    import { createComponent } from '@angular/core';
    import { createApplication } from '@angular/platform-browser';
    import { UiGridComponent } from '@ornery/ui-grid';
    const app = await createApplication();
    const component = createComponent(UiGridComponent, { environmentInjector: app.injector, hostElement: host });
    component.setInput('options', options);
    app.attachView(component.hostView);
    app.tick();`,
  wasm: `import { registerWasmGrid } from '@ornery/ui-grid-vanilla-wasm';
    await registerWasmGrid();
    const grid = document.createElement('ui-grid-wasm');
    host.append(grid);
    for (const {name} of options.columnDefs) grid.header('column', '', name, name);
    grid.header('type', '', 'score', 'number');
    grid.set('filtering', '', '', true);
    for (const row of options.data) {
      grid.push(row.id);
      grid.push(row.name);
      grid.push(row.score);
    }
    grid.flush();`,
};

async function exercise(browser, variant, source, binary, legacyBinary) {
  const result = await build({
    stdin: {
      contents: `
      const host = document.getElementById('app');
      const options = {
        id: 'release', rowIdentity: row => row.id, enableFiltering: true, enableSorting: true,
        columnDefs: [{ name: 'name' }, { name: 'score', type: 'number' }],
        data: [{id:'a',name:'Alpha',score:12}, {id:'b',name:'Beta',score:2}]
      };
      ${source}`,
      resolveDir: consumer,
    },
    format: 'esm',
    platform: 'browser',
    bundle: true,
    write: false,
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  const page = await browser.newPage();
  const errors = [];
  let requests = 0;
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.endsWith('.wasm') || /ui_grid_wasm(?:_bg)?\.js$/.test(path)) requests++;
  });
  page.setDefaultTimeout(15000);
  try {
    await page.route('**/*', (route) => {
      switch (new URL(route.request().url()).pathname) {
        case '/':
          return route.fulfill({
            contentType: 'text/html',
            body: '<!doctype html><div id="app" style="width:680px;height:400px"></div><script type="module" src="/app.js"></script>',
          });
        case '/app.js':
          return route.fulfill({
            contentType: 'text/javascript',
            body: result.outputFiles[0].text,
          });
        case '/renderer.wasm':
          return route.fulfill({ contentType: 'application/wasm', body: binary });
        case '/ui_grid_wasm_bg.wasm':
          return route.fulfill({ contentType: 'application/wasm', body: legacyBinary });
        default:
          return route.abort();
      }
    });
    await page.goto('https://release.test/');
    const grid = page.locator(variant === 'wasm' ? 'ui-grid-wasm' : variant === 'legacy' || variant === 'legacy-browser' ? 'legacy-release-grid' : 'ui-grid-element');
    const rows = grid.locator('.ui-grid-data-row');
    const expectRows = async (names) => {
      await page.waitForFunction((names) => {
        const host = document.querySelector('ui-grid-element,ui-grid-wasm,legacy-release-grid');
        const rows = Array.from(host?.shadowRoot?.querySelectorAll('.ui-grid-data-row') ?? []);
        return (
          rows.length === names.length && rows.every((row, i) => row.innerText.includes(names[i]))
        );
      }, names);
      assert.equal(await rows.count(), names.length);
    };
    await expectRows(['Alpha', 'Beta']);
    await grid.locator('.header-cell').nth(1).locator('[data-action=sort]').click();
    await expectRows(['Beta', 'Alpha']);
    const filter = grid.locator('.filter-cell input').first();
    await filter.fill('Alpha');
    await expectRows(['Alpha']);
    await filter.clear();
    await expectRows(['Beta', 'Alpha']);
    assert.equal(requests, variant === 'wasm' || variant.startsWith('legacy') ? 1 : 0);
    if (variant.startsWith('legacy')) assert.ok(await page.evaluate(() => window.__legacyBridgeCalls > 0));
    assert.deepEqual(errors, []);
    console.log(variant, 'mounted, sorted, filtered and cleared successfully');
  } catch (error) {
    throw new Error(variant + ' ' + errors.join('\n'), { cause: error });
  } finally {
    await page.close();
  }
}

let browser;
try {
  const archives = [];
  for (const dir of [
    'projects/ui-grid-core',
    'projects/ui-grid-vanilla',
    'projects/ui-grid-react',
    'projects/ui-grid-solid',
    'projects/ui-grid-vanilla-wasm',
    'dist/ui-grid',
  ]) {
    const [tar] = JSON.parse(
      npm(['pack', '--ignore-scripts', '--json', '--pack-destination', consumer], resolve(dir)),
    );
    assert.equal(tar.version, version);
    archives.push('./' + tar.filename);
  }
  await writeFile(join(consumer, 'package.json'), '{"private":true,"type":"module"}');
  npm(
    [
      'install',
      '--offline',
      '--ignore-scripts',
      '--legacy-peer-deps',
      '--no-audit',
      '--no-fund',
      // Use the locked Angular runtime dependency even with an empty npm cache.
      resolve('node_modules/tslib'),
      ...archives,
    ],
    consumer,
  );
  // Supply only framework peers from the locked development installations.
  for (const peer of ['react', 'react-dom', '@angular', 'rxjs', 'solid-js', '@solidjs']) {
    const root = peer.includes('solid') ? 'projects/ui-grid-solid' : '.';
    await symlink(resolve(root, 'node_modules', peer), join(consumer, 'node_modules', peer), 'dir');
  }
  await writeFile(
    join(consumer, 'core.mjs'),
    `
    import assert from 'node:assert/strict';
    import {createRequire} from 'node:module';
    import * as core from '@ornery/ui-grid-core';
    import * as typescript from '@ornery/ui-grid-core/typescript';
    const require=createRequire(import.meta.url);
    for (const [a,b] of [[core,typescript],[require('@ornery/ui-grid-core'),require('@ornery/ui-grid-core/typescript')]]) {
      assert.equal(a.gridI18n,b.gridI18n);
      a.gridI18n.setCurrentLang('fr');
      assert.equal(b.gridI18n.getCurrentLang(),'fr');
      const rows=[12,2].map(score=>({entity:{score}}));
      const sorted=b.sortGridRows(rows,[{name:'score',type:'number'}],{},{columnName:'score',direction:'asc'});
      assert.deepEqual(sorted.map(row=>row.entity.score),[2,12]);
    }`,
  );
  execFileSync(process.execPath, ['core.mjs'], { cwd: consumer, stdio: 'inherit' });
  console.log('Core CommonJS and ESM share locale state within each format and sort numerically');
  await writeFile(join(consumer, 'legacy-cjs.cjs'), `
    const assert = require('node:assert/strict');
    global.HTMLElement = class {};
    global.HTMLTemplateElement = class extends HTMLElement {};
    const core = require('@ornery/ui-grid-core');
    const { registerVanillaUiGridRustModule } = require('@ornery/ui-grid-vanilla');
    let calls = 0;
    const legacyModule = { default: async () => {}, grid_column_width_js: () => { calls++; return '177px'; } };
    (async () => {
      await registerVanillaUiGridRustModule(legacyModule);
      assert.equal(core.isWasmReady(), true);
      assert.equal(core.gridColumnWidth({ name: 'name' }), '177px');
      assert.equal(calls, 1);
      core.clearWasmCoreModule();
    })().catch(error => { console.error(error); process.exitCode = 1; });
  `);
  execFileSync(process.execPath, ['legacy-cjs.cjs'], { cwd: consumer, stdio: 'inherit' });
  console.log('Legacy CommonJS registration shares the core bridge');
  const binary = await readFile(
    createRequire(join(consumer, 'package.json')).resolve(
      '@ornery/ui-grid-vanilla-wasm/renderer.wasm',
    ),
  );
  browser = await chromium.launch({ channel: 'chrome' });
  for (const [variant, source] of Object.entries(mounts))
    await exercise(browser, variant, source, binary);
  // Only the compatibility scenario receives the separately installed legacy runtime.
  await symlink(resolve('node_modules/@ornery/ui-grid-wasm'), join(consumer, 'node_modules/@ornery/ui-grid-wasm'), 'dir');
  await writeFile(join(consumer, 'legacy.mts'), `
    import { mountVanillaUiGrid, registerVanillaUiGridRustModule, type UiGridRustWebModule } from '@ornery/ui-grid-vanilla';
    const legacy: UiGridRustWebModule = { default: async () => undefined };
    const options = { id: 'compatibility', data: [], columnDefs: [] };
    void registerVanillaUiGridRustModule(legacy);
    void mountVanillaUiGrid(document.body, options, legacy, 'legacy-release-grid');
    void mountVanillaUiGrid(document.body, options, 'new-release-grid');
    void mountVanillaUiGrid(document.body, options, undefined, 'older-release-grid');
  `);
  execFileSync(resolve('node_modules/.bin/tsc'), [
    '--ignoreConfig', '--noEmit', '--strict', '--skipLibCheck', '--target', 'ES2022',
    '--module', 'NodeNext', 'legacy.mts',
  ], { cwd: consumer, stdio: 'inherit' });
  const legacyBinary = await readFile(resolve('node_modules/@ornery/ui-grid-wasm/web/ui_grid_wasm_bg.wasm'));
  for (const entry of ['@ornery/ui-grid-vanilla', '@ornery/ui-grid-vanilla/browser']) {
    await exercise(browser, entry.endsWith('/browser') ? 'legacy-browser' : 'legacy', `
      import * as wasm from '@ornery/ui-grid-wasm/web';
      import { mountVanillaUiGrid } from '${entry}';
      window.__legacyBridgeCalls = 0;
      const module = { ...wasm, grid_column_width_js(...args) {
        window.__legacyBridgeCalls++;
        return wasm.grid_column_width_js(...args);
      } };
      await mountVanillaUiGrid(host, options, module, 'legacy-release-grid');
    `, binary, legacyBinary);
  }
  await exercise(browser, 'legacy-cross-entry', `
    import '@ornery/ui-grid-vanilla/browser';
    import * as wasm from '@ornery/ui-grid-wasm/web';
    import { mountVanillaUiGrid } from '@ornery/ui-grid-vanilla';
    window.__legacyBridgeCalls = 0;
    const module = { ...wasm, grid_column_width_js(...args) {
      window.__legacyBridgeCalls++;
      return wasm.grid_column_width_js(...args);
    } };
    await mountVanillaUiGrid(host, options, module);
  `, binary, legacyBinary);
  await exercise(browser, 'legacy-cross-browser', `
    import { defineStandaloneUiGridElement } from '@ornery/ui-grid-vanilla';
    import * as wasm from '@ornery/ui-grid-wasm/web';
    await defineStandaloneUiGridElement();
    const { mountVanillaUiGrid } = await import('@ornery/ui-grid-vanilla/browser');
    window.__legacyBridgeCalls = 0;
    const module = { ...wasm, grid_column_width_js(...args) {
      window.__legacyBridgeCalls++;
      return wasm.grid_column_width_js(...args);
    } };
    await mountVanillaUiGrid(host, options, module);
  `, binary, legacyBinary);
} finally {
  await browser?.close();
  await rm(consumer, { recursive: true, force: true });
}

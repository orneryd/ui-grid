import { readFile, writeFile } from 'node:fs/promises';
import { chromium, firefox, webkit } from 'playwright-core';
import { cases, settle } from './fixture.mjs';
const parity = process.argv.includes('--parity');
if (parity) {
  await import('./vanilla.mjs');
  await import('./parity.mjs');
} else await import('./wasm.mjs');
const scenarios = cases;
const parts = parity
  ? []
  : Object.getOwnPropertyNames((await import('../vendor/ui_grid_dom.js')).DomGrid.prototype).filter(
      (name) =>
        !name.startsWith('_') &&
        !['constructor', 'free', 'render', 'exportCsv', 'push', 'set'].includes(name),
    );
const assets = new Map();
for (const file of ['index.js', 'browser.js', 'renderer.wasm']) {
  assets.set('/dist/' + file, await readFile('dist/' + file));
}
if (parity)
  assets.set('/vanilla.js', await readFile('../ui-grid-vanilla/dist/browser/ui-grid-element.js'));
const engines = { Chrome: chromium, Firefox: firefox, WebKit: webkit };
const versions = [];
const methodCases = new Map();
let failures = 0;
for (const [name, engine] of Object.entries(engines)) {
  const browser = await engine.launch(name === 'Chrome' ? { channel: 'chrome' } : {});
  try {
    versions.push(name + ' ' + browser.version());
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', (err) => errors.push(err));
    await page.route('**/*', (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/')
        return route.fulfill({
          contentType: 'text/html',
          body: '<!doctype html><style>ui-grid-wasm,ui-grid-element{display:block;width:640px;height:320px;--ui-grid-viewport-height:160px}body{margin:20px}</style><body></body>',
        });
      if (!assets.has(path)) return route.abort();
      return route.fulfill({
        body: assets.get(path),
        contentType: path.endsWith('.wasm') ? 'application/wasm' : 'text/javascript',
      });
    });
    let passed = 0;
    const used = new Set();
    const available = new Set(parts);

    for (const item of scenarios) {
      try {
        await page.goto('https://grid.test/');
        errors.length = 0;
        if (!item.fresh)
          await page.evaluate(
            async ({ count, parts, options, renderer }) => {
              const vanilla = renderer === 'Vanilla';
              if (vanilla) await import('/vanilla.js');
              else {
                const { registerWasmGrid } = await import('/dist/index.js');
                await registerWasmGrid();
              }
              const grid = document.createElement(vanilla ? 'ui-grid-element' : 'ui-grid-wasm');
              window.touched = new Set();
              for (const method of parts) {
                const invoke = grid[method];
                grid[method] = (...args) => {
                  const result = invoke(...args);
                  touched.add(method);
                  return result;
                };
              }
              const data = Array.from({ length: count }, (_, i) => ({
                id: 'r' + (i + 1),
                name: ['Alpha', 'Beta', 'Gamma'][i] ?? 'Row ' + (i + 1),
                score: [12, 2, 30][i] ?? i + 30,
                team: i % 2 ? 'West' : 'East',
              }));
              const columnDefs = ['name', 'score', 'team'].map((name) => ({
                name,
                displayName: name.toUpperCase(),
                width: '176px',
              }));
              window.grid = grid;
              window.events = [];
              document.body.append(grid);

              if (vanilla) {
                window.data = data;
                window.mount = (extra = {}) => {
                  grid.options = {
                    id: 'browser',
                    data,
                    columnDefs,
                    rowIdentity: (r) => r.id,
                    enableRowSelection: false,
                    enableFiltering: false,
                    enableColumnResizing: true,
                    ...options,
                    ...extra,
                    onRegisterApi: (api) => {
                      window.surface = [];
                      window.api = {};
                      // Track calls through the public API separately from
                      // subscriptions and the controller's own event emitters.
                      for (const [name, group] of Object.entries(api)) {
                        const tracked = (window.api[name] = { ...group });
                        for (const [key, method] of Object.entries(group)) {
                          if (typeof method !== 'function') continue;
                          const id = name + '.' + key;
                          surface.push(id);
                          tracked[key] = (...args) => {
                            touched.add(id);
                            return method.apply(group, args);
                          };
                        }
                      }
                    },
                  };
                };
                window.mount();
              } else {
                grid.addEventListener('grid-action', (e) => events.push(e.detail));
                for (const { name, displayName } of columnDefs)
                  grid.header('column', '', name, displayName);
                grid.header('type', '', 'score', 'number');
                grid.set('reserve', '', '', count);
                for (const { id, name, score, team } of data)
                  for (const value of [id, name, score, team]) grid.push(value);
                grid.flush();
              }
              window.root = grid.shadowRoot;
              window.q = (s) => root.querySelector(s);
              window.all = (s) => Array.from(root.querySelectorAll(s));
              window.check = (condition, message) => {
                if (!condition) throw Error(message);
              };
            },
            { count: item.count, parts, renderer: item.renderer, options: item.options },
          );
        await settle(page);
        if (!item.fresh) await page.evaluate(() => touched.clear());
        await item.run(page);
        await settle(page);
        if (errors.length) throw errors[0];
        if (item.renderer === 'Vanilla') {
          for (const key of await page.evaluate(() => surface)) available.add(key);
        }
        if (!item.fresh) {
          for (const key of await page.evaluate(() => [...touched])) {
            used.add(key);
            if (item.renderer === 'Vanilla') {
              if (!methodCases.has(key)) methodCases.set(key, new Set());
              methodCases.get(key).add(item.test);
            }
          }
        }
        item.results.push('Pass');
        passed++;
      } catch (error) {
        item.results.push('Fail');
        failures++;
        console.error(
          name,
          item.renderer,
          item.test,
          String(error).slice(0, 1150),
          errors[0]?.message ?? '',
        );
        await page.mouse.up();
      }
    }
    const missing = [...available].filter((key) => !used.has(key));
    if (missing.length) {
      console.error(name, 'API calls missing browser exercise', missing);
      failures++;
    }
    if (parity) console.log(name, used.size + '/' + available.size, 'vanilla methods called');
    console.log(name, passed + '/' + scenarios.length);
  } finally {
    await browser.close();
  }
}
if (!failures && process.argv.includes('--write')) {
  const doc = [
    parity ? '# Vanilla and paired browser matrix' : '# Standalone WASM browser matrix',
    '',
    parity
      ? 'Build both browser packages and run `npm run test:parity -- --write` from the repository root.'
      : 'Run `npm run build && node test/grid-browser-matrix.mjs --write` inside `projects/ui-grid-vanilla-wasm` to regenerate these results.',
    '',
    versions.join(', ') +
      '. Each case mounts a fresh grid using the public package entry. An assertion failure or uncaught page error fails the run.',
    '',
    'The separate Chrome integration run tests the progressive million-order demo, direct scalar calls, custom cell identity and eviction. The packed consumer suite tests package discovery, loading paths and bundling.',
    '',
    '| Renderer | Browser scenario | Chrome | Firefox | WebKit |',
    '|---|---|---|---|---|',
    ...cases.map(
      ({ renderer, test, results }) => '| ' + [renderer, test, ...results].join(' | ') + ' |',
    ),
    '',
  ];
  if (parity) {
    doc.push(
      '## Direct vanilla method calls',
      '',
      'Each engine must call every registered method. The index lists scenarios that made each call across the run. Event subscriptions and emitters have separate tests. Paired comparisons appear above.',
      '',
      '| Public method | Reference scenarios |',
      '|---|---|',
      ...[...methodCases.keys()]
        .sort()
        .map((key) => '| `' + key + '` | ' + [...methodCases.get(key)].join(' · ') + ' |'),
      '',
    );
  }
  await writeFile(
    '../../openspec/changes/wasm-dom/' + (parity ? 'parity' : 'browser') + '-matrix.md',
    doc.join('\n'),
  );
}
if (failures) process.exitCode = 1;

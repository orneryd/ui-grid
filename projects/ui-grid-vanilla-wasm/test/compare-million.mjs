// Opt-in local profiling. Run from this package after building both browser bundles.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';

const assets = new Map();
for (const [path, file] of [
  ['/vanilla.js', '../ui-grid-vanilla/dist/browser/ui-grid-element.js'],
  ['/index.js', 'dist/index.js'],
  ['/renderer.wasm', 'dist/renderer.wasm'],
]) {
  const bytes = await readFile(file);
  assets.set(path, bytes);
  console.log(JSON.stringify({ path, bytes: bytes.length, gzip: gzipSync(bytes).length }));
}
const size = 1_000_000;
for (const wasm of process.env.WASM_FIRST ? [true, false] : [false, true]) {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const main = await browser.newBrowserCDPSession();
    const cdp = await page.context().newCDPSession(page);
    await page.route('**/*', (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/')
        return route.fulfill({
          contentType: 'text/html',
          body: '<!doctype html><style>body{margin:0}body>*{display:block;width:640px;height:480px;font:16px Arial;--ui-grid-viewport-height:initial}</style><body></body>',
        });
      return assets.has(path)
        ? route.fulfill({
            contentType: path.endsWith('.wasm') ? 'application/wasm' : 'text/javascript',
            body: assets.get(path),
          })
        : route.abort();
    });
    await page.goto('https://grid.test/');
    const snapshot = async () => {
      const { processInfo } = await main.send('SystemInfo.getProcessInfo');
      const renderers = processInfo.filter((p) => p.type === 'renderer');
      const memory = await cdp.send('Runtime.getHeapUsage');
      const totals = { renderers: renderers.length, jsMiB: memory.usedSize / 2 ** 20, cpu: 0 };
      for (const { id, cpuTime } of renderers) {
        totals.cpu += cpuTime;
        if (process.platform === 'darwin') {
          totals.rssMiB =
            (totals.rssMiB ?? 0) +
            Number(
              execFileSync('/bin/ps', ['-p', String(id), '-o', 'rss='], { encoding: 'utf8' }),
            ) /
              1024;
          totals.threads =
            (totals.threads ?? 0) +
            execFileSync('/bin/ps', ['-M', '-p', String(id)], { encoding: 'utf8' })
              .trim()
              .split('\n').length -
            1;
        }
      }
      return totals;
    };
    await page.evaluate((n) => {
      window.records = Array.from({ length: n }, (_, i) => ({
        id: 'r' + (i + 1),
        name: 'Row ' + (i + 1),
        score: i + 1,
        team: i % 2 ? 'West' : 'East',
      }));
      window.frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    }, size);
    await cdp.send('HeapProfiler.collectGarbage');
    const base = await snapshot();
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.start');
    const load = await page.evaluate(async (wasm) => {
      const t = performance.now();
      if (wasm) await (await import('/index.js')).registerWasmGrid();
      else await import('/vanilla.js');
      const ready = performance.now();
      const g = (window.grid = document.createElement(wasm ? 'ui-grid-wasm' : 'ui-grid-element'));
      document.body.append(g);
      const names = ['name', 'score', 'team'];
      if (wasm) {
        for (const name of names) {
          g.header('column', '', name, name);
          g.header('width', '', name, 176);
        }
        g.header('type', '', 'score', 'number');
        g.set('rowHeight', '', '', 30);
        g.set('filtering', '', '', false);
        g.set('grouping', '', '', false);
        g.set('reserve', '', '', records.length);
        for (const r of records) {
          g.push(r.id);
          g.push(r.name);
          g.push(r.score);
          g.push(r.team);
        }
        g.flush();
      } else
        g.options = {
          id: 'million',
          data: records,
          rowIdentity: (r) => r.id,
          columnDefs: names.map((name) => ({
            name,
            displayName: name,
            width: '176px',
            type: name === 'score' ? 'number' : 'string',
          })),
          enableFiltering: false,
          enableGrouping: false,
          enableMinHeightCheck: false,
          rowHeight: 30,
          enableVirtualization: true,
          virtualizationThreshold: 1,
        };
      await frame();
      await frame();
      window.view = g.shadowRoot.querySelector('.grid-body-viewport');
      window.rows = () =>
        Array.from(g.shadowRoot.querySelectorAll('.ui-grid-data-row'), (el) => el.dataset.row);
      return {
        moduleMs: ready - t,
        bindAndFrameMs: performance.now() - ready,
        first: rows()[0],
        mounted: rows().length,
        height: view.clientHeight,
        extent: view.scrollHeight,
      };
    }, wasm);
    const { profile } = await cdp.send('Profiler.stop');
    const kind = wasm ? 'wasm' : 'vanilla';
    if (process.env.GRID_PROFILE)
      await writeFile(
        process.env.GRID_PROFILE + '-' + kind + '-load.cpuprofile',
        JSON.stringify(profile),
      );
    assert.equal(load.first, 'r1');
    const loaded = await snapshot();
    await cdp.send('HeapProfiler.collectGarbage');
    const retained = await snapshot();
    await cdp.send('Profiler.start');
    const scroll = await page.evaluate(async () => {
      const intervals = [];
      await frame();
      let t = performance.now();
      // Advance one logical record per frame on both physical scroll ranges.
      const step =
        (view.scrollHeight - view.clientHeight) / (records.length - view.clientHeight / 30);
      for (let i = 1; i <= 90; i++) {
        view.scrollTop = Math.round(i * step);
        await frame();
        const now = performance.now();
        intervals.push(now - t);
        t = now;
      }
      await frame();
      await frame();
      intervals.sort((a, b) => a - b);
      return {
        median: intervals[45],
        p95: intervals[85],
        over25: intervals.filter((x) => x > 25).length,
        firstAfter: rows()[0],
        mountedTarget: rows().includes('r91'),
      };
    });
    const { profile: scrollProfile } = await cdp.send('Profiler.stop');
    if (process.env.GRID_PROFILE)
      await writeFile(
        process.env.GRID_PROFILE + '-' + kind + '-scroll.cpuprofile',
        JSON.stringify(scrollProfile),
      );
    const scrolled = await snapshot();
    const last = await page.evaluate(async () => {
      view.scrollTop = view.scrollHeight;
      await frame();
      await frame();
      await frame();
      return rows().at(-1);
    });
    console.log(
      JSON.stringify({
        kind,
        version: browser.version(),
        size,
        base,
        load,
        loaded,
        retained,
        scroll,
        scrolled,
        last,
        errors,
      }),
    );
    assert.deepEqual(errors, []);
    assert.notEqual(scroll.firstAfter, 'r1');
    assert.ok(scroll.mountedTarget);
    assert.equal(last, 'r' + size);
  } finally {
    await browser.close();
  }
}

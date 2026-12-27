import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';

// Only the instrumentation test injects a renderer. Consumers use dist/index.js.
const probe = await build({
  entryPoints: ['src/wasm-dom.ts'],
  bundle: true,
  format: 'esm',
  write: false,
});
const assets = new Map([
  ['/demo.html', 'demo/index.html'],
  ['/dist/index.js', 'dist/index.js'],
  ['/dist/renderer.wasm', 'dist/renderer.wasm'],
  ['/custom.mjs', 'test/custom.mjs'],
  ['/ui_grid_dom.js', 'vendor/ui_grid_dom.js'],
  ['/ui_grid_dom_bg.wasm', 'dist/renderer.wasm'],
]);
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(String(err)));
  await page.route('**/*', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/')
      return route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' });
    if (path === '/host.mjs')
      return route.fulfill({ body: probe.outputFiles[0].text, contentType: 'text/javascript' });
    const file = assets.get(path);
    if (!file) return route.abort();
    return route.fulfill({
      body: await readFile(file),
      contentType: path.endsWith('.wasm')
        ? 'application/wasm'
        : path.endsWith('.html')
          ? 'text/html'
          : 'text/javascript',
    });
  });
  await page.goto('https://grid.test/');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.start');
  const report = await page.evaluate(async () => {
    const check = (ok, message) => {
      if (!ok) throw new Error(message);
    };
    const { defineWasmGrid } = await import('/host.mjs');
    const wasm = await import('/ui_grid_dom.js');
    await wasm.default();
    defineWasmGrid(wasm);
    const { customCells } = await import('/custom.mjs');
    const checkedCalls = await customCells();
    const grid = document.createElement('ui-grid-wasm');
    grid.setAttribute('data-title', '"Demo"');
    grid.setAttribute('data-editable', 'false');
    grid.set('column', '', 'name', 'Name');
    grid.set('column', '', 'price', 'Price');
    grid.set('type', '', 'price', 'number');
    const unsafe = '<img src=x onerror="alert(1)"> & ${this.x}';
    grid.set('cell', 'a', 'name', unsafe);
    grid.set('cell', 'a', 'price', 13);
    grid.set('cell', 'b', 'name', 'Bee');
    grid.set('cell', 'b', 'price', 2);
    document.body.append(grid);
    grid.flush();
    const root = grid.shadowRoot;
    const get = (s) => root.querySelector(s);
    const first = () => get('[data-row]')?.dataset.row;
    check(
      !get('img,[style],[onerror]') && get('ui-grid-wasm-cell').textContent === unsafe,
      'escaped HTML',
    );
    check(get('[role=grid]').ariaLabel === 'Demo' && !get('[data-action=edit]'), 'attributes');
    check(get('[data-action=group] svg path').getAttribute('d').length > 0, 'group glyph');
    const multilingual = 'Mañana · 東京 · مرحبا · 🌲 & <label>';
    grid.cell('cell', 'b', 'name', multilingual);
    grid.flush();
    check(get('[data-row=b] [data-col=name]').textContent === multilingual, 'Unicode cell value');
    grid.cell('cell', 'b', 'name', 'Bee');
    grid.flush();
    const raw = new wasm.DomGrid();
    raw.set('column', '', 'name', 'Name');
    for (const [part, action] of Object.entries({
      header: 'sort',
      cell: 'cell',
      template: 'slot',
      row: 'select',
      filter: 'filter',
      pager: 'page',
      editor: 'required',
      group: 'collapse',
    })) {
      for (const instance of [grid, raw]) {
        for (const [op, value] of [
          [action, document.body],
          [action, { nested: 1 }],
          ['clear', null],
        ]) {
          let threw = false;
          try {
            instance[part](op, 'a', 'name', value);
          } catch {
            threw = true;
          }
          check(threw, 'invalid component action or value: ' + part);
        }
      }
    }
    for (const invalid of [[], {}, () => 0, Symbol(), undefined, NaN, Infinity, -Infinity, 1n]) {
      for (const instance of [grid, raw]) {
        let threw = false;
        try {
          instance.set('cell', 'bad', 'name', invalid);
        } catch {
          threw = true;
        }
        check(threw, 'rejected complex or nonfinite value');
      }
    }
    raw.set('cell', 'a', 'name', false);
    raw.set('cell', 'b', 'name', null);
    check(raw.exportCsv() === 'Name\nfalse\n', 'independent grid primitives');
    for (const invalid of [undefined, [], document.body, Number.NaN]) {
      raw.push('partial');
      let rejected = false;
      try {
        raw.push(invalid);
      } catch {
        rejected = true;
      }
      check(rejected, 'stream must reject invalid values and abandon partial record');
    }
    raw.push('c');
    check(!raw.render(0, 400).includes('data-row="c"'), 'partial row hidden');
    raw.push('C');
    check(raw.render(0, 400).includes('data-row="c"'), 'completed row visible');
    raw.free();
    const stableCell = get('ui-grid-wasm-cell');
    check(typeof stableCell.set === 'function', 'cell API registered');
    stableCell.set('select', true);
    grid.flush();
    check(
      stableCell.isConnected && get('[data-row=a]').ariaSelected === 'true',
      'component controls shared state',
    );
    stableCell.set('select', false);
    grid.set('editable', '', '', true);
    grid.flush();
    grid.editor('beginEdit', 'a', 'name', null);
    grid.flush();
    const editor = get('ui-grid-wasm-editor input');
    editor.value = 'Revised';
    editor.dispatchEvent(new Event('change', { bubbles: true }));
    grid.flush();
    check(grid.exportCsv().includes('Revised'), 'editor component routes edit');
    grid.set('editable', '', '', false);
    grid.flush();
    get('[data-col=price] button').click();
    grid.flush();
    check(first() === 'b', 'numeric sort');
    check(
      get('[data-col=price][aria-sort=ascending] .header-action path')?.getAttribute('d') === 'M12 5l-6 6h4v8h4v-8h4z',
      'ascending glyph',
    );
    grid.set('cell', 'a', 'price', 1);
    grid.flush();
    check(first() === 'a', 'same size edit sorted');
    const input = get('[data-action=filter]');
    input.focus();
    input.value = 'Bee';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    grid.flush();
    check(first() === 'b' && root.activeElement === input, 'focus and filter');
    grid.set('filter', '', 'name', '');
    grid.set('parent', 'b', '', 'a');
    grid.flush();
    check(!get('[data-row=b]'), 'tree collapsed');
    grid.set('filter', '', 'name', 'Bee');
    grid.flush();
    check(
      get('[data-row=b]') && get('[data-action=tree]').ariaExpanded === 'true',
      'filtered descendant',
    );
    check(get('[data-action=tree] path').getAttribute('d') === 'M7 10l5 5 5-5z', 'expanded tree glyph');
    get('[data-action=tree]').click();
    grid.flush();
    check(!get('[data-row=b]'), 'explicit collapse');
    grid.set('filter', '', 'name', '');
    grid.flush();
    check(!get('[data-row=b]'), 'persistent collapse');
    grid.set('parent', 'b', '', null);
    grid.set('sort', '', 'price', 'none');
    grid.set('pageSize', '', '', 1);
    grid.flush();
    get('[data-action=next]').click();
    grid.flush();
    check(first() === 'b', 'page');
    grid.set('pageSize', '', '', 0);
    grid.set('group', '', 'name', null);
    grid.flush();
    get('[data-action=collapse]').click();
    grid.flush();
    check(root.querySelectorAll('[aria-selected]').length === 1, 'collapse group');
    grid.set('group', '', 'name', null);
    grid.set('details', '', '', true);
    grid.flush();
    check(get('[data-action=detail] path').getAttribute('d') === 'M10 7l5 5-5 5z', 'detail glyph');
    get('[data-action=detail]').click();
    grid.flush();
    check(get('slot[name=expandable-row-a]'), 'detail slot');
    const detail = document.createElement('div');
    detail.slot = 'expandable-row-a';
    detail.innerHTML = '<div class="tall"></div><style>.tall{height:230px}</style>';
    grid.append(detail);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    check(get('.detail').offsetHeight >= 230, 'measured detail grows');
    get('ui-grid-wasm-cell').click();
    grid.flush();
    check(get('[data-row=a]').ariaSelected === 'true', 'selection');
    grid.remove();
    document.body.append(grid);
    grid.flush();
    check(get('[data-row=a]').ariaSelected === 'true', 'reconnect state');
    grid.set('clear', '', '', null);
    grid.set('details', '', '', false);
    const data = Array.from({ length: 10000 }, (_, i) => ({
      id: 'r' + i,
      name: 'Item ' + i,
      price: i,
    }));
    const start = performance.now();
    for (const row of data) {
      grid.set('cell', row.id, 'name', row.name);
      grid.set('cell', row.id, 'price', row.price);
    }
    const bound = performance.now();
    grid.flush();
    const view = get('.viewport');
    check(
      view.scrollHeight === 400000 && root.querySelectorAll('[data-row]').length < 30,
      'bounded virtual DOM',
    );
    const mount = performance.now();
    let paints = 0;
    grid.addEventListener('grid-render', () => paints++);
    grid.flush();
    check(!paints, 'unchanged render');
    view.scrollTop = 8000;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    check(
      get('[data-row=r200]') && view === get('.viewport') && view.scrollTop === 8000,
      'scroll anchor',
    );
    const measure = (fn, count = 100) => {
      const samples = [];
      for (let i = 0; i < count + 10; i++) {
        const t = performance.now();
        fn(i);
        if (i >= 10) samples.push(performance.now() - t);
      }
      samples.sort((a, b) => a - b);
      return { median: samples[count / 2 - 1], p95: samples[Math.ceil(count * 0.95) - 1] };
    };
    const changed = measure((i) => {
      grid.set('cell', 'r200', 'name', 'Revision ' + i);
      grid.flush();
      void view.scrollHeight;
    });
    check(get('[data-row=r200]').textContent.includes('Revision 109'), 'retain updated row');
    const scroll = measure((i) => {
      view.scrollTop = 8000 + i * 40;
      grid.flush();
      void view.scrollHeight;
    });
    const result = {
      checkedCalls,
      bindMs: bound - start,
      firstFlushMs: mount - bound,
      changed,
      scroll,
    };
    result.height = view.clientHeight;
    result.rows = root.querySelectorAll('[aria-selected]').length;
    view.scrollTop = 0;
    result.sort = measure((i) => {
      grid.set('sort', '', 'price', i % 2 ? 'desc' : 'asc');
      grid.flush();
      void view.scrollHeight;
    }, 20);
    check(first() === 'r9999', 'descending 10k');
    grid.set('sort', '', 'price', 'none');
    result.filter = measure((i) => {
      grid.set('filter', '', 'name', i % 2 ? 'Item 9' : 'Item 5');
      grid.flush();
      void view.scrollHeight;
    }, 20);
    check(first() === 'r9', 'filter 10k');
    grid.dispose();
    grid.remove();
    return result;
  });
  const { profile } = await cdp.send('Profiler.stop');
  await page.goto('https://grid.test/demo.html');
  await page.waitForFunction(
    () => document.querySelector('#progress').textContent === '1,000,000 orders loaded',
  );
  await page.evaluate(async () => {
    const grid = document.querySelector('ui-grid-wasm');
    const view = grid.shadowRoot.querySelector('.viewport');
    const button = grid.querySelector('order-status[data-key="order-1"] button');
    if (button?.textContent !== 'Open') throw Error('Missing status button');
    button.click();
    grid.flush();
    if (button.textContent !== 'Closed') throw Error('Status binding');
    view.scrollTop = view.scrollHeight;
    grid.flush();
    if (!view.querySelector('[data-row="order-1000000"]')) throw Error('Last order unreachable');
    view.scrollTop = 0;
    grid.flush();
    if (
      grid.querySelector('order-status[data-key="order-1"] button') !== button ||
      button.textContent !== 'Closed'
    )
      throw Error('Lost custom cell');
    grid.dispose();
  });
  if (process.env.GRID_PROFILE) {
    const { writeFile } = await import('node:fs/promises');
    await writeFile(process.env.GRID_PROFILE, JSON.stringify(profile));
  }
  assert.deepEqual(errors, []);
  console.log(report);
} finally {
  await browser.close();
}

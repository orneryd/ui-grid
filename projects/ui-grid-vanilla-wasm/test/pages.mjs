import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, relative, sep } from 'node:path';
import { chromium, firefox, webkit } from 'playwright-core';

// Serve the actual Angular production output at the same subpath as GitHub Pages.
const folder = 'dist/uiGrid/browser';
const files = new Set(
  (await readdir(folder, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) => relative(folder, join(entry.parentPath, entry.name)).split(sep).join('/')),
);
const guide = await readFile('docs/wasm.md', 'utf8');
const [snippet, selection, records] = Array.from(
  guide.matchAll(/^```js\r?\n([\s\S]*?)\r?\n```/gm),
  (match) => match[1],
);
assert.ok(snippet && selection && records, 'Missing example in docs/wasm.md');
const mime = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.wasm': 'application/wasm',
};
const server = createServer(async (request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname;
  const name = path.slice('/ui-grid/'.length) || 'index.html';
  if (!path.startsWith('/ui-grid/') || !files.has(name)) return response.writeHead(404).end();
  response.writeHead(200, { 'content-type': mime[extname(name)] ?? 'application/octet-stream' });
  response.end(await readFile(join(folder, name)));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + server.address().port + '/ui-grid/';
try {
  for (const [engine, driver] of Object.entries({ chromium, firefox, webkit })) {
    const browser = await driver.launch(engine === 'chromium' ? { channel: 'chrome' } : {});
    try {
      const page = await browser.newPage({ viewport: { width: 1366, height: 960 } });
      page.setDefaultTimeout(10000);
      const errors = [];
      const downloads = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('response', (r) => {
        if (r.url().endsWith('renderer.wasm')) downloads.push([r.url(), r.status()]);
      });
      if (!process.env.PAGES_SHOTS) await page.route('https://**/*', (route) => route.abort());
      await page.goto(base + '#/docs/web-component');
      await page.locator('app-docs-web-component').waitFor();
      assert.deepEqual(downloads, []);
      await page.locator('.nav-link', { hasText: 'WASM' }).click();
      const grid = page.locator('ui-grid-wasm');
      const cell = grid.locator('[data-row="order-1"] [data-col="order"]');
      await cell.waitFor();
      await page.locator('.count', { hasText: '100 rows loaded' }).waitFor();
      assert.deepEqual(downloads, [[base + 'wasm/renderer.wasm', 200]]);
      await page.evaluate(() => document.fonts.ready);
      const labels = grid.locator('.header-label');
      assert.equal(await labels.count(), 5);
      assert.deepEqual(
        await labels.evaluateAll((nodes) =>
          nodes.filter((n) => n.scrollWidth > n.clientWidth).map((n) => n.textContent),
        ),
        [],
        'Clipped headings',
      );
      assert.equal(await page.locator('figure').count(), 2);
      assert.equal(await page.locator('.docs-table tbody tr').count(), 9);
      if (process.env.PAGES_SHOTS && engine === 'chromium') {
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: process.env.PAGES_SHOTS + '/desktop.png' });
        await page.locator('figure').first().scrollIntoViewIfNeeded();
        await page
          .locator('figure')
          .first()
          .screenshot({ path: process.env.PAGES_SHOTS + '/architecture.png' });
      }
      const badge = grid.locator('button[data-key="order-1"]');
      await badge.click();
      await grid.locator('button[data-key="order-1"][data-status="Closed"]').waitFor();
      assert.match(await page.locator('.event output').innerText(), /order-1.*Closed/);
      const units = grid.locator('[data-col=units] [data-action=sort]');
      await units.click();
      await grid.locator('[data-col=units][aria-sort=ascending]').waitFor();
      const filter = grid.locator('[data-col=city] input');
      await filter.fill('Phoenix');
      await page.waitForFunction(() => {
        const cells = document
          .querySelector('ui-grid-wasm')
          .shadowRoot.querySelectorAll('ui-grid-wasm-cell[data-col=city]');
        return cells.length > 0 && [...cells].every((c) => c.textContent === 'Phoenix');
      });
      await grid.locator('ui-grid-wasm-cell[data-col=city]').first().waitFor();
      const handle = grid.locator('[data-col=order] [role=separator]');
      const width = Number(await handle.getAttribute('aria-valuenow'));
      await handle.press('ArrowRight');
      await grid.locator('[data-col=order] [aria-valuenow="' + (width + 8) + '"]').waitFor();
      await page.getByRole('button', { name: '10,000', exact: true }).click();
      await page.locator('.count', { hasText: '10,000 rows loaded' }).waitFor();
      await cell.press('Control+End');
      await grid.locator('[data-row="order-10000"] .cell-focused').waitFor();
      const old = await grid.elementHandle();
      await page.getByRole('button', { name: '1,000,000', exact: true }).click();
      assert.equal(await old.evaluate((el) => el.shadowRoot.childElementCount), 0);
      await page.waitForFunction(() =>
        document.querySelector('ui-grid-wasm')?.shadowRoot?.querySelector('ui-grid-wasm-cell'),
      );
      if (engine === 'chromium') {
        await page
          .locator('.count', { hasText: '1,000,000 rows loaded' })
          .waitFor({ timeout: 60000 });
        await cell.press('Control+End');
        await grid.locator('[data-row="order-1000000"] .cell-focused').waitFor();
        assert.ok((await grid.locator('ui-grid-wasm-row').count()) < 40);
      }
      const active = await grid.elementHandle();
      await page.getByRole('link', { name: 'Web Component', exact: true }).click();
      await page.locator('app-docs-web-component').waitFor();
      assert.equal(await active.evaluate((el) => el.shadowRoot.childElementCount), 0);
      await page.setViewportSize({ width: 390, height: 840 });
      await page.getByRole('link', { name: 'Standalone WASM', exact: true }).click();
      await cell.waitFor();
      assert.equal(downloads.length, 1);
      await page.locator('summary').click();
      assert.equal(
        await page.locator('details code').textContent(),
        await readFile('projects/ui-grid-vanilla-wasm/demo/orders.html', 'utf8'),
      );
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (process.env.PAGES_SHOTS && engine === 'chromium') {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: process.env.PAGES_SHOTS + '/mobile.png' });
      }
      const example = await page
        .getByRole('link', { name: /Open the standalone example/ })
        .getAttribute('href');
      await page.goto(new URL(example, base).href);
      await page.locator('body > output', { hasText: 'Ready' }).waitFor();
      await page.locator('order-status[data-id=b] button').click();
      await page.locator('order-status[data-id=b][status=Open]').waitFor();
      await page.locator('#save').click();
      await page.locator('[data-action=next]').click();
      await grid.locator('[data-row="c"]').waitFor();
      await page.locator('#restore').click();
      await grid.locator('[data-row="b"]').waitFor();
      await page.locator('#csv').click();
      assert.match(await page.locator('pre').textContent(), /B-102.*24.*Open/);
      const [file] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('#download').click(),
      ]);
      assert.equal(file.suggestedFilename(), 'orders.csv');
      assert.equal(
        await readFile(await file.path(), 'utf8'),
        await page.locator('pre').textContent(),
      );
      await file.delete();
      for (const [units, outcome] of [
        ['invalid', 'Import failed'],
        ['60', 'Imported new.csv'],
      ]) {
        const [picker] = await Promise.all([
          page.waitForEvent('filechooser'),
          page.locator('#import').click(),
        ]);
        await picker.setFiles({
          name: 'new.csv',
          mimeType: 'text/csv',
          buffer: Buffer.from('id,order,units,status\nd,D-104,' + units + ',Open'),
        });
        await page.locator('body > output', { hasText: outcome }).waitFor();
        assert.equal(await page.locator('#import').inputValue(), '');
      }
      await grid.locator('[data-row=d] [data-col=order]', { hasText: 'D-104' }).waitFor();
      assert.equal(await grid.locator('ui-grid-wasm-row').first().getAttribute('data-row'), 'd');
      await page.locator('order-status[data-id=d] button').click();
      await page.locator('order-status[data-id=d][status=Closed]').waitFor();
      await page.route('**/renderer.wasm', (route) => route.abort(), { times: 1 });
      await page.goto(base + '#/docs/wasm');
      await page.getByRole('button', { name: 'retry' }).evaluate((button) => {
        button.click();
        button.click();
      });
      await cell.waitFor();
      await page.locator('.count', { hasText: '100 rows loaded' }).waitFor();
      assert.equal(await grid.count(), 1, 'repeated retry creates exactly one grid');
      // Run the documented npm import unchanged against the built package.
      const guideUrl = base + 'guide-example.html';
      await page.route(guideUrl, (route) =>
        route.fulfill({
          contentType: 'text/html',
          body: `<!doctype html><script type="importmap">{"imports":{"@ornery/ui-grid-vanilla-wasm":"./wasm/index.js"}}</script><body><script type="module">${snippet}</script>`,
        }),
      );
      const csv = page.waitForEvent('console', (msg) => msg.text().includes('A-101'));
      await page.goto(guideUrl);
      const filtered = (await csv).text();
      assert.match(filtered, /A-101[\s\S]*C-103/);
      assert.doesNotMatch(filtered, /B-102/);
      const restored = await grid.evaluate((el) => el.exportCsv());
      assert.match(restored, /B-102[\s\S]*A-101/);
      assert.doesNotMatch(restored, /C-103/);
      await grid.locator('button[data-id=b]').click();
      await grid.locator('button[data-id=b]', { hasText: 'Open' }).waitFor();
      // Exercise both follow-up snippets on the same live orders grid.
      await page.addScriptTag({
        type: 'module',
        content: `const grid = document.querySelector('ui-grid-wasm');\n${selection}`,
      });
      await grid.locator('.ui-grid-selection-select-all[aria-checked=true]').waitFor();
      assert.equal(await grid.locator('[role=checkbox][aria-checked=true]').count(), 2);
      await page.addScriptTag({
        type: 'module',
        content: `const grid = document.querySelector('ui-grid-wasm');\n${records}`,
      });
      await grid.locator('button[data-id=d]', { hasText: 'Open' }).waitFor();
      assert.match(await grid.evaluate((el) => el.exportCsv()), /D-104.*60.*Open/);
      assert.deepEqual(errors, []);
      if (engine === 'chromium') {
        const mobile = await browser.newContext({
          viewport: { width: 390, height: 844 },
          deviceScaleFactor: 3,
          isMobile: true,
          hasTouch: true,
          userAgent:
            'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
        });
        try {
          const phone = await mobile.newPage();
          await phone.goto(base + '#/docs/wasm');
          await phone.locator('.count', { hasText: '100 rows loaded' }).waitFor();
          const mobileGrid = phone.locator('ui-grid-wasm');
          const viewport = mobileGrid.locator('.viewport');
          await viewport.scrollIntoViewIfNeeded();
          assert.equal(
            await viewport.evaluate((el) => getComputedStyle(el).touchAction),
            'pinch-zoom',
          );
          const mobileBadge = mobileGrid.locator('button[data-key="order-1"]');
          await mobileBadge.tap();
          await mobileGrid.locator('button[data-key="order-1"][data-status="Closed"]').waitFor();
          await mobileGrid.evaluate((el) => {
            const root = el.shadowRoot;
            window.touchResult = { moves: 0, endedConnected: false };
            let target;
            root.addEventListener(
              'touchstart',
              (event) => {
                target = event.target;
              },
              true,
            );
            root.addEventListener(
              'touchmove',
              () => {
                window.touchResult.moves++;
              },
              true,
            );
            root.addEventListener(
              'touchend',
              () => {
                window.touchResult.endedConnected = !!target?.isConnected;
              },
              true,
            );
          });
          const bounds = await viewport.boundingBox();
          const x = bounds.x + bounds.width * 0.12;
          const y = bounds.y + bounds.height * 0.35;
          const session = await mobile.newCDPSession(phone);
          await session.send('Input.dispatchTouchEvent', {
            type: 'touchStart',
            touchPoints: [{ x, y }],
          });
          for (let i = 1; i <= 50; i++) {
            await session.send('Input.dispatchTouchEvent', {
              type: 'touchMove',
              touchPoints: [{ x, y: y - i * 8 }],
            });
            await new Promise((resolve) => setTimeout(resolve, 20));
          }
          await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          const result = await phone.evaluate(() => window.touchResult);
          assert.ok(result.moves >= 45, 'the touch continues across virtual row updates');
          assert.equal(
            result.endedConnected,
            true,
            'touchend reaches the connected initial target',
          );
          assert.ok(
            await viewport.evaluate((el) => el.scrollTop > 250),
            'the grid scrolls during the gesture',
          );
          const scale = await phone.evaluate(() => visualViewport.scale);
          const middleX = bounds.x + bounds.width / 2;
          const middleY = bounds.y + bounds.height / 2;
          await session.send('Input.dispatchTouchEvent', {
            type: 'touchStart',
            touchPoints: [
              { id: 1, x: middleX - 20, y: middleY },
              { id: 2, x: middleX + 20, y: middleY },
            ],
          });
          for (let i = 1; i <= 8; i++) {
            await session.send('Input.dispatchTouchEvent', {
              type: 'touchMove',
              touchPoints: [
                { id: 1, x: middleX - 20 - i * 8, y: middleY },
                { id: 2, x: middleX + 20 + i * 8, y: middleY },
              ],
            });
            await new Promise((resolve) => setTimeout(resolve, 30));
          }
          await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          await phone.waitForFunction((before) => visualViewport.scale > before, scale);
        } finally {
          await mobile.close();
        }
      }
      console.log(engine, 'Pages demo, navigation, example and retry passed');
    } finally {
      await browser.close();
    }
  }
} finally {
  server.close();
}

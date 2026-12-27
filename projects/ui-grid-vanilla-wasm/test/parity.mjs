import assert from 'node:assert/strict';
import { suite, settle, drag } from './fixture.mjs';

const paired = suite('Paired');
const test = (name, run, options = {}) =>
  paired(
    name,
    async (page) => {
      await page.evaluate(async (options) => {
        await import('/vanilla.js');
        await (await import('/dist/index.js')).registerWasmGrid();
        document.body.innerHTML =
          '<ui-grid-element></ui-grid-element><ui-grid-wasm></ui-grid-wasm>';
        const [v, w] = document.body.children;
        // Freeze the pin transition before the gesture. Chromium can keep a
        // partially composited control after finish() on headless Linux.
        const style = document.createElement('style');
        style.textContent =
          'body.reverse ui-grid-wasm{order:-1}body{margin:0;display:grid;grid-template-columns:640px 640px}ui-grid-wasm,ui-grid-element{height:480px;font:16px Arial;--ui-grid-pin-control-transition-duration:0s;--ui-grid-viewport-height:initial}';
        document.head.append(style);
        Object.assign(window, { v, w });
        const data = Array.from({ length: options.count ?? 6 }, (_, i) => ({
          id: 'r' + (i + 1),
          name: ['Alpha', 'Beta', 'Gamma', 'Delta', 'Echo', 'Foxtrot'][i] ?? 'Row ' + (i + 1),
          score: [12, 2, 30, 16, 5, 38][i] ?? i + 40,
          team: i % 2 ? 'West' : 'East',
        }));
        window.data = data;
        const columnDefs = ['name', 'score', 'team'].map((name) => ({
          name,
          displayName: name.toUpperCase(),
          width: '176px',
          type: name === 'score' ? 'number' : 'string',
        }));
        if (options.validate)
          columnDefs[0].validators = { required: true, minLength: 2, maxLength: 8 };
        if (options.template) {
          customElements.define('record-label', class extends HTMLElement {});
          for (const grid of [v, w])
            grid.innerHTML =
              '<template slot="cell-name"><record-label>{{value}}</record-label></template>';
        }
        v.options = {
          id: 'reference',
          data,
          columnDefs,
          rowIdentity: (r) => r.id,
          enableMinHeightCheck: false,
          enableVirtualization: true,
          virtualizationThreshold: 1,
          rowHeight: 48,
          enableSorting: true,
          enableFiltering: !!options.filter,
          enableGrouping: !!options.group,
          enableColumnResizing: true,
          enableImporter: !!options.importer,
          importerDataAddCallback: (rows) =>
            v.setData([
              ...data,
              ...rows.map((row, i) => ({ ...row, id: 'r' + (data.length + i + 1) })),
            ]),
          infiniteScrollUp: !!options.infinite,
          infiniteScrollDown: !!options.infinite,
          enablePinning: !!options.pin,
          enableColumnMoving: !!options.move,
          rowEditWaitInterval: -1,
          enableRowHeaderSelection: !!options.boxes,
          selectionRowHeaderWidth: options.boxes,
          enableRowSelection: !!options.selection,
          enableFullRowSelection: !!options.selection && !options.boxes,
          enableSelectRowOnFocus: !!options.selection,
          multiSelect: true,
          enablePagination: !!options.page,
          paginationPageSize: options.page,
          useExternalPagination: !!options.external,
          totalItems: options.external,
          enableCellEdit: !!options.edit,
          enableTreeView: !!options.tree,
          showTreeExpandNoChildren: false,
          enableExpandable: !!options.detail,
          expandableRowHeight: 100,
          onRegisterApi: (api) => (window.api = api),
        };
        for (const col of columnDefs) w.header('column', '', col.name, col.displayName);
        w.header('type', '', 'score', 'number');
        w.set('rowHeight', '', '', 48);
        w.set('filtering', '', '', !!options.filter);
        w.set('grouping', '', '', !!options.group);
        if (options.validate)
          for (const [rule, arg] of Object.entries(columnDefs[0].validators))
            w.editor(rule, '', 'name', arg);
        if (options.boxes) w.header('checkboxWidth', '', '', options.boxes);
        if (options.pin) w.header('pinning', '', '', true);
        if (options.move) w.header('moving', '', '', true);
        if (options.external) w.pager('externalTotal', '', '', options.external);
        if (options.page) w.pager('pageSize', '', '', options.page);
        if (options.detail) {
          w.set('details', '', '', true);
          w.set('detailHeight', '', '', 100);
        }
        if (options.edit) w.set('editable', '', '', true);
        for (const row of data) for (const value of Object.values(row)) w.push(value);
        if (options.tree) {
          v.setData([{ ...data[0], children: [data[1]] }, ...data.slice(2)]);
          w.row('parent', 'r2', '', 'r1');
        }
        w.flush();
        window.rows = (grid) => Array.from(grid.shadowRoot.querySelectorAll('.ui-grid-data-row'));
        window.snapshot = (grid) =>
          rows(grid).map((row) =>
            Array.from(row.querySelectorAll('.body-cell'), (cell) => {
              const slot = cell.querySelector('slot');
              const text =
                slot?.assignedElements()[0]?.innerText ??
                cell.querySelector('input')?.value ??
                cell.querySelector('.cell-content')?.innerText ??
                cell.innerText;
              return [
                cell.dataset.row ?? row.dataset.row,
                cell.dataset.column ?? cell.dataset.col,
                text,
                cell.classList.contains('ui-grid-row-selected'),
              ];
            }),
          );
      }, options);
      await settle(page);
      await run(page);
    },
    null,
  );

async function compare(page, expected) {
  await settle(page);
  const [a, b] = await page.evaluate(() => [snapshot(v), snapshot(w)]);
  assert.deepEqual(
    a.map((row) => row[0][0]),
    expected,
    'vanilla row keys',
  );
  assert.deepEqual(b, a, 'row keys, ordered values and selection');
}
const all = ['r1', 'r2', 'r3', 'r4', 'r5', 'r6'];

async function visual(page, label, hoverHeader = false) {
  await page.mouse.move(0, 540);
  await page.evaluate(async () => {
    for (const g of [v, w]) g.shadowRoot.activeElement?.blur();
    await document.fonts.ready;
    for (const g of [v, w]) {
      for (const el of g.shadowRoot.querySelectorAll('*')) {
        for (const animation of el.getAnimations()) animation.finish();
      }
    }
  });
  await settle(page);
  const [a, b] = await page.evaluate(() =>
    [v, w].map((grid) => {
      const origin = grid.getBoundingClientRect();
      return [
        ...grid.shadowRoot.querySelectorAll(
          '.header-cell,.header-label,.header-action,.pin-trigger,.filter-cell,.body-cell',
        ),
      ].map((cell) => {
        const r = cell.getBoundingClientRect(),
          s = getComputedStyle(cell);
        return [
          ...[r.x - origin.x, r.y - origin.y, r.width, r.height].map(
            (n) => Math.round(n * 1000) / 1000,
          ),
          s.padding,
          s.backgroundColor,
          s.color,
          s.font,
          s.borderBottom,
          s.boxShadow,
        ];
      });
    }),
  );
  assert.ok(a.length);
  assert.deepEqual(b, a, label + ' layout and theme');
  const images = [];
  for (const tag of ['ui-grid-element', 'ui-grid-wasm']) {
    // Rasterize both at the same viewport origin. Native controls can
    // otherwise round a color channel differently at different x coordinates.
    // Repaint both grids after positioning. With software rasterization
    // Chromium can otherwise reuse a tile from before the column drag.
    await page.evaluate((tag) => {
      document.body.style.visibility = 'hidden';
      document.body.classList.toggle('reverse', tag === 'ui-grid-wasm');
    }, tag);
    await settle(page);
    await page.evaluate(() => document.body.style.removeProperty('visibility'));
    await settle(page);
    const box = await page.locator(tag).boundingBox();
    assert.equal(box.x, 0);
    assert.ok(
      await page
        .locator(tag + ' .header-cell')
        .first()
        .isVisible(),
    );
    if (hoverHeader) {
      await page
        .locator(tag + ' .header-cell')
        .first()
        .hover({ position: { x: 24, y: 20 } });
      await settle(page);
      await page.waitForFunction(
        (tag) =>
          getComputedStyle(
            document.querySelector(tag).shadowRoot.querySelector('.column-resizer'),
            '::after',
          ).opacity === '1',
        tag,
      );
    }
    images.push(
      await page.screenshot({
        clip: { x: box.x, y: box.y, width: box.width, height: box.height },
        animations: 'disabled',
      }),
    );
  }
  await page.evaluate(() => document.body.classList.remove('reverse'));
  if (!images[0].equals(images[1])) {
    const differences = await page.evaluate(
      async (encoded) => {
        const canvases = await Promise.all(
          encoded.map(async (bytes) => {
            const img = new Image();
            img.src = 'data:image/png;base64,' + bytes;
            await img.decode();
            const c = document.createElement('canvas');
            c.width = img.width;
            c.height = img.height;
            const ctx = c.getContext('2d');
            ctx.drawImage(img, 0, 0);
            return ctx.getImageData(0, 0, c.width, c.height);
          }),
        );
        const [a, b] = canvases;
        let n = 0;
        let first;
        let max = 0;
        for (let i = 0; i < a.data.length; i += 4)
          if (a.data.slice(i, i + 4).some((x, j) => x !== b.data[i + j])) {
            n++;
            max = Math.max(
              max,
              ...Array.from(a.data.slice(i, i + 4), (x, j) => Math.abs(x - b.data[i + j])),
            );
            first ??= [(i / 4) % a.width, Math.floor(i / 4 / a.width)];
          }
        return { n, first, max };
      },
      images.map((x) => x.toString('base64')),
    );
    assert.equal(differences.n, 0, label + ' first pixel ' + JSON.stringify(differences));
  }
}
for (const filter of [false, true])
  for (const group of [false, true]) {
    test(
      'Theme and pixels with filtering ' + filter + ' and grouping ' + group,
      async (p) => {
        await compare(p, all);
        await visual(p, 'initial');
        await p.addStyleTag({
          content:
            'body { --ui-grid-row-even:#d2ebff; --ui-grid-header-background:#f5debc; --ui-grid-cell-color:#102030 }',
        });
        await visual(p, 'themed');
      },
      { filter, group },
    );
  }

test(
  'Numeric sort, filter input, clear, descending and reset',
  async (p) => {
    for (const host of ['ui-grid-element', 'ui-grid-wasm'])
      await p
        .locator(host + ' .header-cell')
        .nth(1)
        .locator('[data-action=sort]')
        .click();
    await compare(p, ['r2', 'r5', 'r1', 'r4', 'r3', 'r6']);
    await visual(p, 'sort');
    for (const host of ['ui-grid-element', 'ui-grid-wasm'])
      await p
        .locator(host + ' .filter-cell input')
        .nth(2)
        .fill('East');
    await compare(p, ['r5', 'r1', 'r3']);
    for (const host of ['ui-grid-element', 'ui-grid-wasm']) {
      await p
        .locator(host + ' .filter-cell input')
        .nth(2)
        .fill('');
      await p
        .locator(host + ' .header-cell')
        .nth(1)
        .locator('[data-action=sort]')
        .click();
    }
    await compare(p, ['r6', 'r3', 'r4', 'r1', 'r5', 'r2']);
    for (const host of ['ui-grid-element', 'ui-grid-wasm'])
      await p
        .locator(host + ' .header-cell')
        .nth(1)
        .locator('[data-action=sort]')
        .click();
    await compare(p, all);
  },
  { filter: true },
);

test(
  'Sort, selection, paging, filter reset and restore',
  async (p) => {
    await p.evaluate(() => {
      api.core.sortColumn('score', 'asc');
      w.header('sort', '', 'score', 'asc');
      api.selection.selectRow(data[4]);
      w.row('select', 'r5', '', true);
      window.saved = api.saveState.save();
      w.set('save', '', '', null);
    });
    await compare(p, ['r2', 'r5', 'r1']);
    await visual(p, 'paged selection');
    await p.evaluate(() => {
      api.pagination.nextPage();
      w.pager('next', '', '', null);
    });
    await compare(p, ['r4', 'r3', 'r6']);
    await p.evaluate(() => {
      api.core.setFilter('team', 'East');
      w.filter('filter', '', 'team', 'East');
    });
    await compare(p, ['r5', 'r1', 'r3']);
    await p.evaluate(() => {
      api.saveState.restore(saved);
      w.set('restore', '', '', null);
    });
    await compare(p, ['r2', 'r5', 'r1']);
  },
  { filter: true, selection: true, page: 3 },
);

test(
  'Grouped rows, sort, filtering and ungroup',
  async (p) => {
    await p.evaluate(() => {
      api.core.groupByColumn('team');
      w.header('group', '', 'team', null);
    });
    await compare(p, ['r1', 'r3', 'r5', 'r2', 'r4', 'r6']);
    await visual(p, 'grouped');
    await p.evaluate(() => {
      api.core.setFilter('team', 'East');
      w.filter('filter', '', 'team', 'East');
      api.core.sortColumn('score', 'asc');
      w.header('sort', '', 'score', 'asc');
    });
    await compare(p, ['r5', 'r1', 'r3']);
    await p.evaluate(() => {
      api.core.groupByColumn('team');
      w.header('group', '', 'team', null);
    });
    await compare(p, ['r5', 'r1', 'r3']);
  },
  { group: true, filter: true },
);

test('Resize, keyboard focus, Tab and row wrapping', async (p) => {
  await drag(p, 'ui-grid-element .header-cell[data-column=name] .column-resizer', 32);
  await drag(p, 'ui-grid-wasm .header-cell[data-col=name] .column-resizer', 32);
  for (const host of ['ui-grid-element', 'ui-grid-wasm']) {
    const cell = p.locator(host + ' .body-cell').first();
    assert.equal((await cell.boundingBox()).width, 208);
    await cell.focus();
    for (const [key, row, col] of [
      ['ArrowDown', 'r2', 'name'],
      ['Tab', 'r2', 'score'],
      ['End', 'r2', 'team'],
      ['ArrowRight', 'r3', 'name'],
    ]) {
      await p.keyboard.press(key);
      await settle(p);
      assert.deepEqual(
        await p.locator(host).evaluate((el) => {
          const a = el.shadowRoot.activeElement;
          return [a.closest('[data-row]').dataset.row, a.dataset.col ?? a.dataset.column];
        }),
        [row, col],
      );
    }
  }
  await compare(p, all);
});

test(
  'Custom element projection, data refresh and sorted values',
  async (p) => {
    await p.evaluate(() => {
      const next = data.map((row) => ({ ...row, name: row.name + '!' }));
      v.setData(next);
      for (const row of next) w.cell('cell', row.id, 'name', row.name);
      api.core.sortColumn('name', 'desc');
      w.header('sort', '', 'name', 'desc');
    });
    await compare(p, ['r3', 'r6', 'r5', 'r4', 'r2', 'r1']);
    await visual(p, 'custom');
    for (const host of ['ui-grid-element', 'ui-grid-wasm'])
      assert.equal(await p.locator(host + ' record-label').count(), 6);
  },
  { template: true },
);

test(
  'Edit commit, numeric ordering and CSV content',
  async (p) => {
    for (const host of ['ui-grid-element', 'ui-grid-wasm']) {
      const cell = p.locator(host + ' .body-cell').first();
      await cell.press('Enter');
      assert.equal(await p.locator(host + ' .body-cell input').count(), 1);
      const editor = cell.locator('input');
      await editor.fill('Zeta');
      await editor.press('Enter');
      await settle(p);
      await p
        .locator(host + ' .ui-grid-data-row')
        .nth(1)
        .locator('input')
        .press('Escape');
    }
    await settle(p);
    await p.evaluate(() => {
      api.core.sortColumn('score', 'desc');
      w.header('sort', '', 'score', 'desc');
    });
    await compare(p, ['r6', 'r3', 'r4', 'r1', 'r5', 'r2']);
    await visual(p, 'committed');
    const csv = await p.evaluate(() => [api.exporter.buildCsv('visible'), w.exportCsv()]);
    for (const text of csv) {
      assert.match(text, /Zeta/);
      assert.doesNotMatch(text, /Alpha/);
    }
  },
  { edit: true },
);

test(
  'Tree filtering, transient expansion, clearing and disclosure',
  async (p) => {
    await compare(p, ['r1', 'r3', 'r4', 'r5', 'r6']);
    await visual(p, 'tree');
    await p.evaluate(() => {
      api.core.setFilter('name', 'Beta');
      w.filter('filter', '', 'name', 'Beta');
    });
    await compare(p, ['r1', 'r2']);
    for (const selector of [
      'ui-grid-element [data-action=toggle-tree]',
      'ui-grid-wasm [data-action=tree]',
    ])
      assert.equal(await p.locator(selector).getAttribute('aria-expanded'), 'true');
    await p.evaluate(() => {
      api.core.clearAllFilters();
      w.filter('filter', '', 'name', '');
    });
    await compare(p, ['r1', 'r3', 'r4', 'r5', 'r6']);
    for (const selector of [
      'ui-grid-element [data-action=toggle-tree]',
      'ui-grid-wasm [data-action=tree]',
    ])
      await p.locator(selector).click();
    await compare(p, all);
  },
  { tree: true, filter: true },
);

test(
  'Detail expansion, row geometry, collapse and navigation',
  async (p) => {
    await visual(p, 'detail');
    const actions = [
      'ui-grid-element [data-action=toggle-expand]',
      'ui-grid-wasm [data-action=detail]',
    ];
    for (const selector of actions) await p.locator(selector).first().click();
    await settle(p);
    await visual(p, 'expanded detail');
    for (const host of ['ui-grid-element', 'ui-grid-wasm']) {
      const rows = p.locator(host + ' .ui-grid-data-row');
      assert.equal(
        Math.round(
          ((await rows.nth(1).boundingBox()).y - (await rows.first().boundingBox()).y) * 1000,
        ) / 1000,
        148,
      );
      await rows.first().locator('.body-cell').first().press('ArrowDown');
      await settle(p);
      assert.equal(
        await p
          .locator(host)
          .evaluate((grid) => grid.shadowRoot.activeElement.closest('[data-row]').dataset.row),
        'r2',
      );
    }
    for (const selector of actions) await p.locator(selector).first().click();
    await compare(p, all);
  },
  { detail: true },
);

test(
  'Pager controls, page sizes, sorted page and range text',
  async (p) => {
    await visual(p, 'pager');
    const prev = p.locator('ui-grid-element .pagination-button').first();
    const other = p.locator('ui-grid-wasm .pagination-button').first();
    assert.ok((await prev.isDisabled()) && (await other.isDisabled()));
    for (const host of ['ui-grid-element', 'ui-grid-wasm'])
      await p
        .locator(host + ' .pagination-button')
        .last()
        .click();
    await settle(p);
    const ranges = await Promise.all(
      ['ui-grid-element', 'ui-grid-wasm'].map((host) =>
        p.locator(host + ' .pagination-bar p').innerText(),
      ),
    );
    assert.deepEqual(ranges, ['11-20 of 27', '11-20 of 27']);
    for (const host of ['ui-grid-element', 'ui-grid-wasm'])
      await p.locator(host + ' select.page-size').selectOption('25');
    await p.evaluate(() => {
      api.core.sortColumn('score', 'desc');
      w.header('sort', '', 'score', 'desc');
    });
    await settle(p);
    const first = await p.evaluate(() => [snapshot(v)[0], snapshot(w)[0]]);
    assert.equal(first[0][0][0], 'r27');
    assert.deepEqual(first[0], first[1]);
  },
  { page: 10, count: 27 },
);

test(
  'Virtual scrolling, horizontal pinning and position across a data refresh',
  async (p) => {
    await p.evaluate(() => {
      v.options = {
        ...v.options,
        enablePinning: true,
        columnDefs: v.options.columnDefs.map((c) => ({
          ...c,
          width: c.name === 'score' ? '600px' : '176px',
        })),
      };
      api.pinning.pinColumn('name', 'left');
      w.header('width', '', 'score', 600);
      w.header('pin', '', 'name', 'left');
    });
    await settle(p);
    await p.evaluate(() => {
      for (const g of [v, w]) {
        const view = g.shadowRoot.querySelector('.grid-body-viewport');
        view.scrollTop = 48 * 100;
        view.scrollLeft = 150;
      }
    });
    await settle(p);
    await settle(p);
    const result = await p.evaluate(() =>
      [v, w].map((g) => {
        const view = g.shadowRoot.querySelector('.grid-body-viewport');
        const cell = g.shadowRoot.querySelector('[data-row=r101] .body-cell');
        const header = g.shadowRoot.querySelector('.header-cell');
        const box = view.getBoundingClientRect();
        return [
          cell.innerText,
          cell.getBoundingClientRect().x - box.x,
          header.getBoundingClientRect().x - box.x,
          cell.getBoundingClientRect().y - box.y,
          view.scrollHeight,
        ];
      }),
    );
    assert.deepEqual(result[0], ['Row 101', 0, 0, 0, 9600], 'vanilla pinned');
    assert.deepEqual(result[1], result[0], 'wasm pinned');
    await p.evaluate(() => {
      v.setData(data.map((r) => (r.id === 'r101' ? { ...r, name: 'Changed' } : r)));
      w.cell('cell', 'r101', 'name', 'Changed');
    });
    for (const host of ['ui-grid-element', 'ui-grid-wasm'])
      await p
        .locator(host + ' [data-row=r101] .body-cell')
        .first()
        .filter({ hasText: 'Changed' })
        .waitFor();
  },
  { count: 200 },
);

test(
  'Empty results, clearing filters and escaped text',
  async (p) => {
    await p.evaluate(() => {
      api.core.setFilter('name', 'absent');
      w.filter('filter', '', 'name', 'absent');
    });
    await compare(p, []);
    await visual(p, 'empty');
    const empty = await Promise.all(
      ['ui-grid-element', 'ui-grid-wasm'].map((host) =>
        p.locator(host + ' .empty-state').innerText(),
      ),
    );
    assert.equal(empty[1], empty[0]);
    await p.evaluate(() => {
      const value = '<b>R&D</b>';
      api.core.clearAllFilters();
      w.filter('filter', '', 'name', '');
      v.setData(data.map((r) => (r.id === 'r2' ? { ...r, name: value } : r)));
      w.cell('cell', 'r2', 'name', value);
    });
    await compare(p, all);
    assert.equal(await p.locator('.body-cell b').count(), 0);
  },
  { filter: true },
);

test(
  'Shift range, modifier toggle and select all after sorting',
  async (p) => {
    await p.evaluate(() => {
      api.core.sortColumn('score', 'asc');
      w.header('sort', '', 'score', 'asc');
    });
    const order = ['r2', 'r5', 'r1', 'r4', 'r3', 'r6'];
    const check = async (expected) => {
      await compare(p, order);
      assert.deepEqual(
        await p.evaluate(() =>
          snapshot(v)
            .filter((row) => row[0][3])
            .map((row) => row[0][0]),
        ),
        expected,
      );
    };
    for (const [index, modifiers, selected] of [
      [0, [], ['r2']],
      [2, ['Shift'], order.slice(0, 3)],
      [1, ['ControlOrMeta'], ['r2', 'r1']],
    ]) {
      for (const host of ['ui-grid-element', 'ui-grid-wasm'])
        await p
          .locator(host + ' .ui-grid-data-row')
          .nth(index)
          .locator('.body-cell')
          .first()
          .click({ modifiers });
      await check(selected);
    }
    for (const host of ['ui-grid-element', 'ui-grid-wasm'])
      await p
        .locator(host + ' .body-cell')
        .first()
        .press('ControlOrMeta+a');
    await check(order);
  },
  { selection: true },
);

test(
  'Column drag, pin menu, keyboard action and unpin',
  async (p) => {
    await visual(p, 'pin controls');
    for (const host of ['ui-grid-element', 'ui-grid-wasm']) {
      const headers = p.locator(host + ' .header-cell');
      await headers.nth(1).dragTo(headers.first());
      await settle(p);
      assert.equal(await headers.first().locator('.header-label').innerText(), 'SCORE');
      await headers.nth(1).locator('.pin-trigger').click();
      await p.keyboard.press('ArrowDown');
      assert.equal(
        await p.locator(host).evaluate((el) => el.shadowRoot.activeElement.dataset.action),
        'pin-right',
      );
      await p.keyboard.press('Enter');
      await settle(p);
      assert.equal(await headers.last().locator('.header-label').innerText(), 'NAME');
    }
    await compare(p, all);
    // Match the same active resize handle in both grids after a native drag.
    await visual(p, 'right pinned after drag', true);
    for (const host of ['ui-grid-element', 'ui-grid-wasm'])
      await p
        .locator(host + ' .header-cell')
        .last()
        .locator('.pin-trigger')
        .click();
    await compare(p, all);
  },
  { pin: true, move: true, filter: true },
);

test(
  'Supplied external records, page changes and range',
  async (p) => {
    await p.evaluate(() => {
      api.pagination.seek(7);
      w.pager('page', '', '', 7);
    });
    await compare(p, all);
    for (const host of ['ui-grid-element', 'ui-grid-wasm'])
      assert.equal(await p.locator(host + ' .pagination-bar p').innerText(), '61-70 of 90');
    await visual(p, 'external page');
  },
  { page: 10, external: 90 },
);

test(
  'Printable key, cancel, Tab across cells and Escape',
  async (p) => {
    for (const host of ['ui-grid-element', 'ui-grid-wasm']) {
      const row = p.locator(host + ' .ui-grid-data-row').first();
      const cell = row.locator('.body-cell').first();
      await cell.press('x');
      const input = row.locator('input');
      assert.equal(await input.inputValue(), 'x');
      await input.press('Escape');
      await settle(p);
      assert.equal(await cell.innerText(), 'Alpha');
      await cell.press('Enter');
      await input.fill('Change');
      await input.press('Tab');
      await settle(p);
      const second = row.locator('.body-cell').nth(1).locator('input');
      assert.equal(await second.inputValue(), '12');
      await second.press('Escape');
    }
    await compare(p, all);
    assert.equal(await p.evaluate(() => snapshot(w)[0][0][2]), 'Change');
  },
  { edit: true },
);

// Each bit switches one feature independently. Assert an expected order
// independently of either implementation, including with projected cells.
for (let i = 0; i < 128; i++) {
  const options = {
    template: !!(i & 1),
    detail: !!(i & 2),
    selection: !!(i & 4),
    filter: !!(i & 8),
    page: i & 16 ? 3 : 0,
    group: !!(i & 32),
    edit: !!(i & 64),
  };
  test(
    'Sorted combination ' +
      i +
      ' ' +
      Object.keys(options)
        .filter((k) => options[k])
        .join(' '),
    async (p) => {
      await p.evaluate((o) => {
        api.core.sortColumn('score', 'asc');
        w.header('sort', '', 'score', 'asc');
        if (o.filter) {
          api.core.setFilter('team', 'East');
          w.filter('filter', '', 'team', 'East');
        }
        if (o.selection) {
          api.selection.selectRow(data[4]);
          w.row('select', 'r5', '', true);
        }
      }, options);
      const order = options.filter ? ['r5', 'r1', 'r3'] : ['r2', 'r5', 'r1', 'r4', 'r3', 'r6'];
      await compare(p, order.slice(0, options.page || order.length));
      await visual(p, 'sorted combination ' + i);
    },
    options,
  );
}

test(
  'CSV import with quoted values, sort and selected export with a custom separator',
  async (p) => {
    await p.evaluate(() => {
      const csv = 'id,NAME,SCORE,TEAM\r\nr7,"Smith, Ann",46,West';
      api.importer.importText(csv, 'csv');
      w.set('importCsv', '', 'id', csv);
    });
    await compare(p, [...all, 'r7']);
    await p.evaluate(() => {
      api.core.sortColumn('score', 'desc');
      w.header('sort', '', 'score', 'desc');
    });
    await compare(p, ['r7', 'r6', 'r3', 'r4', 'r1', 'r5', 'r2']);
    const output = await p.evaluate(() => {
      api.selection.selectRow(data[1]);
      w.row('select', 'r2', '', true);
      api.exporter.setOptions({ csvColumnSeparator: ';', suppressColumns: ['team'] });
      w.set('csvSelected', '', '', true);
      w.set('csvSeparator', '', '', ';');
      w.set('csvSuppress', '', 'team', true);
      return [api.exporter.buildCsv('selected'), w.exportCsv()];
    });
    assert.equal(output[0], 'NAME;SCORE\nBeta;2');
    assert.equal(output[1], output[0]);
    await visual(p, 'CSV import and selected export');
  },
  { selection: true, importer: true },
);

test(
  'Infinite scroll down, completion, upward request and retained rows',
  async (p) => {
    await p.evaluate(() => {
      window.requests = [[], []];
      api.infiniteScroll.on.needLoadMoreData(() => requests[0].push('down'));
      api.infiniteScroll.on.needLoadMoreDataTop(() => requests[0].push('up'));
      w.addEventListener('grid-action', (e) => {
        if (e.detail.action === 'loadMore') requests[1].push(e.detail.value);
      });
      w.pager('infiniteUp', '', '', true);
      w.pager('infiniteDown', '', '', true);
      window.scrollBoth = (y) => {
        for (const grid of [v, w])
          grid.shadowRoot.querySelector('.grid-body-viewport').scrollTop = y;
      };
      scrollBoth(9600);
    });
    await p.waitForFunction(() => requests.every((r) => r.length));
    await p.evaluate(() => scrollBoth(9000));
    await settle(p);
    assert.deepEqual(await p.evaluate(() => requests), [['down'], ['down']]);
    await p.evaluate(async () => {
      await api.infiniteScroll.dataLoaded(true, true);
      w.pager('dataLoaded', '', '', null);
      scrollBoth(2000);
    });
    await settle(p);
    await p.evaluate(() => scrollBoth(0));
    await p.waitForFunction(() => requests.every((r) => r.length === 2));
    assert.deepEqual(await p.evaluate(() => requests), [
      ['down', 'up'],
      ['down', 'up'],
    ]);
    const [a, b] = await p.evaluate(() => [snapshot(v)[0], snapshot(w)[0]]);
    assert.equal(a[0][0], 'r1');
    assert.deepEqual(b, a);
  },
  { count: 200, infinite: true },
);

test(
  'Async row save feedback, failure and retry',
  async (p) => {
    await p.evaluate(() => {
      window.retry = false;
      api.rowEdit.on.saveRow((row) =>
        api.rowEdit.setSavePromise(
          row,
          retry ? Promise.resolve() : Promise.reject(Error('expected error')),
        ),
      );
      api.rowEdit.setRowsDirty([data[1]]);
      w.row('rowState', 'r2', '', 'dirty');
    });
    await compare(p, all);
    await visual(p, 'dirty row');
    await p.evaluate(async () => {
      await api.rowEdit.flushDirtyRows();
      w.row('rowState', 'r2', '', 'error');
    });
    await settle(p);
    for (const host of ['ui-grid-element', 'ui-grid-wasm'])
      assert.equal(await p.locator(host + ' .ui-grid-row-error').count(), 3);
    await visual(p, 'failed row');
    await p.evaluate(async () => {
      window.retry = true;
      await api.rowEdit.retryErroredRows();
      w.row('rowState', 'r2', '', 'clean');
    });
    await compare(p, all);
    for (const host of ['ui-grid-element', 'ui-grid-wasm'])
      assert.equal(
        await p.locator(host + ' .ui-grid-row-error, ' + host + ' .ui-grid-row-dirty').count(),
        0,
      );
    await visual(p, 'retry');
  },
  { edit: true },
);

test(
  'French locale with filtering, pagination and sorting',
  async (p) => {
    await p.evaluate(() => {
      api.i18n.setCurrentLang('fr');
      w.set('locale', '', '', 'fr');
      api.core.sortColumn('score', 'asc');
      w.header('sort', '', 'score', 'asc');
    });
    await compare(p, ['r2', 'r5', 'r1']);
    const labels = await Promise.all(
      ['ui-grid-element', 'ui-grid-wasm'].map((host) =>
        p
          .locator(host + ' .pagination-button')
          .first()
          .getAttribute('aria-label'),
      ),
    );
    assert.equal(labels[1], labels[0]);
    await visual(p, 'French controls');
  },
  { page: 3, filter: true },
);

test(
  'Drag selection and reversal on sorted and filtered rows',
  async (p) => {
    await p.evaluate(() => {
      api.core.setFilter('team', 'East');
      w.filter('filter', '', 'team', 'East');
      api.core.sortColumn('score', 'asc');
      w.header('sort', '', 'score', 'asc');
    });
    const order = ['r5', 'r1', 'r3'];
    await compare(p, order);
    for (const path of [
      [0, 1, 2, 1],
      [2, 1, 0],
    ]) {
      for (const host of ['ui-grid-element', 'ui-grid-wasm']) {
        const rows = p.locator(host + ' .ui-grid-data-row');
        const move = async (n) => {
          const box = await rows.nth(n).locator('.body-cell').first().boundingBox();
          await p.mouse.move(box.x + 95, box.y + box.height / 2);
        };
        await move(path[0]);
        await p.mouse.down();
        try {
          for (const index of path.slice(1)) {
            await move(index);
            await settle(p);
          }
        } finally {
          await p.mouse.up();
        }
      }
      await compare(p, order);
      assert.deepEqual(
        await p.evaluate(() =>
          snapshot(v)
            .filter((r) => r[0][3])
            .map((r) => r[0][0]),
        ),
        path[0] ? [] : order,
      );
      assert.equal(await p.evaluate(() => getSelection().toString()), '');
      await visual(p, path[0] ? 'drag deselect' : 'drag select');
    }
  },
  { selection: true, filter: true },
);

test(
  'Checkbox column, focus, Shift range, Space and header toggles',
  async (p) => {
    const hosts = ['ui-grid-element', 'ui-grid-wasm'];
    const box = (host, n) =>
      p.locator(host + ' .body-cell[data-column=selectionRowHeaderCol]').nth(n);
    const check = async (ids, label) => {
      await compare(p, all);
      for (const host of hosts) {
        assert.deepEqual(
          await p
            .locator(host + ' [role=checkbox][aria-checked=true]')
            .evaluateAll((nodes) => nodes.map((n) => n.closest('[data-row]').dataset.row)),
          ids,
          label,
        );
        assert.equal(
          await p.locator(host + ' .ui-grid-selection-select-all').getAttribute('aria-checked'),
          String(ids.length === 6),
        );
      }
      await visual(p, label);
    };
    await check([], 'checkbox initial');
    for (const host of hosts) await box(host, 0).click();
    await check(['r1'], 'checkbox first');
    for (const host of hosts) await box(host, 2).click({ modifiers: ['Shift'] });
    await check(['r1', 'r2', 'r3'], 'checkbox shift');
    for (const host of hosts) await box(host, 1).press('Space');
    await check(['r1', 'r3'], 'checkbox space');
    for (const host of hosts) await p.locator(host + ' .ui-grid-selection-select-all').click();
    await check(all, 'checkbox all');
    for (const host of hosts) await p.locator(host + ' .ui-grid-selection-select-all').click();
    await check([], 'checkbox clear');
  },
  { selection: true, boxes: 30, filter: true },
);
test(
  'Checkbox width with pagination, sort, filter and custom cells',
  async (p) => {
    await p.evaluate(() => {
      api.core.sortColumn('score', 'asc');
      w.header('sort', '', 'score', 'asc');
      api.core.setFilter('team', 'East');
      w.filter('filter', '', 'team', 'East');
    });
    await compare(p, ['r5', 'r1']);
    await visual(p, 'checkbox custom');
    for (const host of ['ui-grid-element', 'ui-grid-wasm'])
      await p.locator(host + ' .ui-grid-selection-select-all').click();
    await compare(p, ['r5', 'r1']);
    await visual(p, 'checkbox page selected');
    await p.evaluate(() => {
      api.pagination.nextPage();
      w.pager('next', '', '', null);
    });
    await compare(p, ['r3']);
    await visual(p, 'checkbox next page');
  },
  { selection: true, boxes: 46, template: true, page: 2, filter: true },
);
test(
  'Checkbox navigation and left pin',
  async (p) => {
    await p.evaluate(() => {
      api.pinning.pinColumn('name', 'left');
      w.header('pin', '', 'name', 'left');
    });
    await compare(p, all);
    await visual(p, 'checkbox pinned');
    for (const host of ['ui-grid-element', 'ui-grid-wasm']) {
      await p
        .locator(host + ' .body-cell')
        .first()
        .press('ArrowRight');
      await settle(p);
      assert.equal(
        await p
          .locator(host)
          .evaluate(
            (g) =>
              g.shadowRoot.activeElement?.dataset.column ?? g.shadowRoot.activeElement?.dataset.col,
          ),
        'name',
      );
    }
    await visual(p, 'checkbox navigate');
  },
  { selection: true, boxes: 30, pin: true, filter: true },
);

test(
  'Validation feedback on empty, accented, astral and corrected values',
  async (p) => {
    for (const [value, invalid] of [
      ['', true],
      ['é', true],
      ['😀', false],
      ['123456789', true],
      ['Valid', false],
    ]) {
      await p.evaluate(async (value) => {
        const row = data[0],
          col = v.options.columnDefs[0];
        const before = row.name;
        row.name = value;
        await api.validate.runValidators(row, col, value, before);
        api.core.refresh();
        w.cell('cell', 'r1', 'name', value);
      }, value);
      await settle(p);
      const labels = await p.evaluate(() =>
        [v, w].map((g) => {
          const c = g.shadowRoot.querySelector('.body-cell');
          return [c.title, c.classList.contains('ui-grid-cell-invalid')];
        }),
      );
      assert.equal(labels[0][1], invalid, value);
      assert.equal(!!labels[0][0], invalid, JSON.stringify(labels));
      assert.deepEqual(labels[1], labels[0]);
      await visual(p, 'validation ' + value);
    }
  },
  { validate: true, edit: true },
);

test(
  'Unicode case folding, wildcard and literal filter reset',
  async (p) => {
    await p.evaluate(() => {
      const names = ['Éclair', 'école', 'Équipe', '東京', '東北', 'A[b]'];
      v.setData(data.map((r, i) => ({ ...r, name: names[i] })));
      names.forEach((name, i) => w.cell('cell', data[i].id, 'name', name));
    });
    for (const [text, ids] of [
      ['é', ['r1', 'r2', 'r3']],
      ['東*', ['r4', 'r5']],
      ['[b]', ['r6']],
      ['', all],
    ]) {
      await p.evaluate((text) => {
        api.core.setFilter('name', text);
        w.filter('filter', '', 'name', text);
      }, text);
      await compare(p, ids);
      await visual(p, 'Unicode ' + text);
    }
  },
  { filter: true },
);

test(
  'Checkbox-only gestures keep data clicks out of selection and preserve CSV',
  async (p) => {
    for (const host of ['ui-grid-element', 'ui-grid-wasm'])
      await p
        .locator(host + ' .body-cell')
        .nth(1)
        .click();
    await compare(p, all);
    assert.equal(await p.locator('[role=checkbox][aria-checked=true]').count(), 0);
    await visual(p, 'checkbox data focus');
    const [v, w] = await p.evaluate(() => [
      window.api.exporter.buildCsv('visible'),
      window.w.exportCsv(),
    ]);
    assert.equal(w, v);
  },
  { selection: true, boxes: 30 },
);

test(
  'JSON records bound to custom cells, sorted and exported',
  async (p) => {
    await p.evaluate(() => {
      const source =
        '[{"name":"García","score":80,"team":"North"},{"name":"<H>","score":41,"team":"West"}]';
      api.importer.importText(source, 'json');
      // The application owns JSON decoding. Only the row key and scalar fields cross WASM.
      JSON.parse(source).forEach(({ name, score, team }, i) => {
        w.push('r' + (data.length + i + 1));
        w.push(name);
        w.push(score);
        w.push(team);
      });
      api.core.sortColumn('score', 'desc');
      w.header('sort', '', 'score', 'desc');
    });
    await compare(p, ['r7', 'r8', 'r6', 'r3', 'r4', 'r1', 'r5', 'r2']);
    await visual(p, 'JSON bound records');
    const csv = await p.evaluate(() => [api.exporter.buildCsv('visible'), w.exportCsv()]);
    assert.match(csv[0], /García,80,North/);
    assert.equal(csv[0], csv[1]);
  },
  { importer: true, template: true },
);

test(
  'Nested groups with filtered records and disclosure',
  async (p) => {
    await p.evaluate(() => {
      api.core.setFilter('team', 'East');
      w.filter('filter', '', 'team', 'East');
      for (const col of ['team', 'name']) {
        api.core.groupByColumn(col);
        w.header('group', '', col, null);
      }
    });
    await compare(p, ['r1', 'r3', 'r5']);
    for (const host of ['ui-grid-element', 'ui-grid-wasm'])
      assert.equal(await p.locator(host + ' .group-row').count(), 4);
    await visual(p, 'nested groups');
    for (const host of ['ui-grid-element', 'ui-grid-wasm'])
      await p
        .locator(host + ' .group-row')
        .nth(1)
        .click();
    await compare(p, ['r3', 'r5']);
    await visual(p, 'nested collapsed');
  },
  { group: true, filter: true },
);

test(
  'Deep tree with a matching grandchild, clear and manual expansion',
  async (p) => {
    await p.evaluate(() => {
      v.setData([
        { ...data[0], children: [{ ...data[1], children: [data[2]] }] },
        ...data.slice(3),
      ]);
      w.row('parent', 'r3', '', 'r2');
      api.core.setFilter('name', 'Gamma');
      w.filter('filter', '', 'name', 'Gamma');
    });
    await compare(p, ['r1', 'r2', 'r3']);
    await visual(p, 'filtered grandchild');
    await p.evaluate(() => {
      api.core.clearAllFilters();
      w.filter('filter', '', 'name', '');
    });
    await compare(p, ['r1', 'r4', 'r5', 'r6']);
    for (let i = 0; i < 2; i++) {
      for (const selector of [
        'ui-grid-element [data-action=toggle-tree]',
        'ui-grid-wasm [data-action=tree]',
      ])
        await p.locator(selector).nth(i).click();
      await settle(p);
    }
    await compare(p, all);
    await visual(p, 'expanded three levels');
  },
  { tree: true, filter: true },
);

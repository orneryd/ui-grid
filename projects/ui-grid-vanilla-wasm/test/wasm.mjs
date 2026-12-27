import assert from 'node:assert/strict';
import { suite, drag, keys, settle } from './fixture.mjs';
const test = suite('WASM');
const cell = '[data-row=r1] ui-grid-wasm-cell[data-col=name]';
const resize = '[data-col=name] .resizer';
const width = (page) => page.locator(cell).evaluate((el) => el.getBoundingClientRect().width);
test('Arrows, row wrapping, Tab and Shift+Tab', (p) =>
  keys(p, cell, [
    ['ArrowRight', 'r1/score'],
    ['ArrowDown', 'r2/score'],
    ['ArrowUp', 'r1/score'],
    ['ArrowLeft', 'r1/name'],
    ['End', 'r1/team'],
    ['Tab', 'r2/name'],
    ['Shift+Tab', 'r1/team'],
    ['ArrowRight', 'r2/name'],
    ['ArrowLeft', 'r1/team'],
    ['Home', 'r1/name'],
  ]));
test('Page keys and Ctrl+End/Home across virtual windows', async (p) => {
  await keys(p, cell, [
    ['PageDown', 'r5/name'],
    ['PageUp', 'r1/name'],
    ['Control+End', 'r500/name'],
    ['ArrowUp', 'r499/name'],
    ['Control+Home', 'r1/name'],
  ]);
  assert.equal(await p.locator('.viewport').evaluate((el) => el.scrollTop), 0);
}, 500);
test('Pointer drag changes header and cell width with one commit', async (p) => {
  await drag(p, resize, 48);
  assert.equal(await width(p), 224);
  assert.equal(
    await p.locator('[role=columnheader][data-col=name]').evaluate((el) => el.offsetWidth),
    224,
  );
  assert.deepEqual(await p.evaluate(() => events), [
    { action: 'width', column: 'name', row: '', value: 224 },
  ]);
});
test('Escape rolls back a live drag and minimum width is enforced', async (p) => {
  await drag(p, resize, 55, true);
  assert.equal(await width(p), 176);
  assert.equal(await p.evaluate(() => events.length), 0);
  await drag(p, resize, -108);
  assert.equal(await width(p), 88);
});
test('Keyboard resize, separator values and per-column/global opt-out', async (p) => {
  const h = p.locator(resize);
  await h.press('ArrowRight');
  assert.equal(await width(p), 184);
  await h.press('ArrowLeft');
  assert.equal(await width(p), 176);
  await h.press('Home');
  assert.equal(await h.getAttribute('aria-valuenow'), '88');
  await p.evaluate(() => {
    grid.header('resizable', '', 'name', false);
    grid.flush();
  });
  assert.equal(await p.locator('.resizer').count(), 2);
  await p.evaluate(() => {
    grid.header('resizing', '', '', false);
    grid.flush();
  });
  assert.equal(await p.locator('.resizer').count(), 0);
});
test('Double-click fits rendered content', async (p) => {
  await p.evaluate(() => {
    grid.cell('cell', 'r2', 'name', 'Long content '.repeat(5));
    grid.flush();
  });
  await p.locator(resize).dblclick();
  assert.ok((await width(p)) > 300);
  assert.equal(await p.evaluate(() => events.filter((e) => e.action === 'width').length), 1);
});
const rows = (p) =>
  p.locator('ui-grid-wasm-row').evaluateAll((nodes) => nodes.map((n) => n.dataset.row));
const action = (name, col = '') =>
  (col ? '[data-col=' + col + '] ' : '') + '[data-action=' + name + ']';
const click = async (p, selector) => {
  await p.locator(selector).first().click();
  await settle(p);
};
test('ARIA counts, roving tab stop, Space selection and click events', async (p) => {
  await p.locator(cell).press('Space');
  await settle(p);
  await p.evaluate(() => {
    check(
      q('[role=grid]').ariaColCount === '3' ||
        q('[role=grid]').getAttribute('aria-colcount') === '3',
      'columns',
    );
    check(q('[role=grid]').getAttribute('aria-rowcount') === '5', 'count');
    check(all('ui-grid-wasm-cell[tabindex="0"]').length === 1, 'tab stops');
    check(q('[data-row=r1]').getAttribute('aria-selected') === 'true', 'selection');
    check(events[0].action === 'select' && events[0].row === 'r1', 'event');
  });
  await click(p, cell);
  assert.equal(await p.locator('[data-row=r1]').getAttribute('aria-selected'), 'false');
});
test('F2 editing, Escape discard and Enter commit', async (p) => {
  const input = p.locator(cell + ' input');
  await p.evaluate(() => {
    grid.setAttribute('data-editable', 'true');
    grid.flush();
  });
  assert.equal(await p.locator('ui-grid-wasm-editor').count(), 0);
  await p.locator(cell).press('F2');
  assert.equal(await p.locator('ui-grid-wasm-editor').count(), 1);
  assert.ok(await input.evaluate((el) => el === root.activeElement));
  await input.fill('discard');
  await input.press('Escape');
  await settle(p);
  assert.equal(await input.count(), 0);
  assert.equal(await p.locator(cell).innerText(), 'Alpha');
  await p.locator(cell).press('Enter');
  await input.fill('updated');
  await input.press('Enter');
  await settle(p);
  assert.deepEqual(
    await p.evaluate(() => events.filter((e) => e.action === 'edit').map((e) => e.value)),
    ['updated'],
  );
  assert.match(await p.evaluate(() => grid.exportCsv()), /updated/);
});
test('Required, minimum and maximum length alerts clear on correction', (p) =>
  p.evaluate(() => {
    grid.set('editable', '', '', true);
    for (const [op, arg] of [
      ['required', true],
      ['minLength', 2],
      ['maxLength', 5],
    ])
      grid.editor(op, '', 'name', arg);
    for (const [value, count] of [
      ['', 1],
      ['a', 1],
      ['abcdef', 1],
      ['ok', 0],
    ]) {
      grid.editor('edit', 'r1', 'name', value);
      grid.flush();
      check(
        all('[data-row=r1] [role=alert]').length === count,
        'alerts ' + value + ' ' + all('[role=alert]').length,
      );
    }
  }));
test('Numeric sort cycle, filter input and reset', async (p) => {
  const sort = action('sort', 'score');
  for (const [state, first] of [
    ['ascending', 'r2'],
    ['descending', 'r3'],
    ['none', 'r1'],
  ]) {
    await click(p, sort);
    assert.equal((await rows(p))[0], first);
    assert.equal(
      await p.locator('ui-grid-wasm-header[data-col=score]').getAttribute('aria-sort'),
      state,
    );
  }
  const input = p.locator(action('filter', 'name'));
  await input.fill('Beta');
  await settle(p);
  assert.deepEqual(await rows(p), ['r2']);
  await input.fill('');
  await settle(p);
  assert.equal((await rows(p)).length, 3);
});
test('Group disclosure, row navigation past headings and ungroup', async (p) => {
  const group = action('group', 'team');
  await click(p, group);
  assert.equal(await p.locator('ui-grid-wasm-group').count(), 2);
  await click(p, action('collapse'));
  assert.deepEqual(await rows(p), ['r2']);
  await click(p, action('collapse'));
  await keys(p, cell, [
    ['ArrowDown', 'r3/name'],
    ['ArrowDown', 'r2/name'],
  ]);
  await click(p, group);
  assert.equal(await p.locator('ui-grid-wasm-group').count(), 0);
});
test('Tree expand, collapse, filtering and cycle rejection', async (p) => {
  await p.evaluate(() => {
    grid.row('parent', 'r2', '', 'r1');
    grid.flush();
    let failed = false;
    try {
      grid.row('parent', 'r1', '', 'r2');
    } catch {
      failed = true;
    }
    check(failed, 'cycle');
  });
  assert.deepEqual(await rows(p), ['r1', 'r3']);
  await click(p, action('tree'));
  assert.equal((await rows(p)).length, 3);
  await click(p, action('tree'));
  await p.evaluate(() => {
    grid.filter('filter', '', 'name', 'Beta');
    grid.flush();
  });
  assert.deepEqual(await rows(p), ['r1', 'r2']);
  assert.equal(await p.locator(action('tree')).getAttribute('aria-expanded'), 'true');
  await p.evaluate(() => {
    grid.filter('filter', '', 'name', '');
    grid.flush();
  });
  assert.deepEqual(await rows(p), ['r1', 'r3']);
});
test('Measured detail slot, navigation past details and collapse', async (p) => {
  await p.evaluate(() => {
    grid.innerHTML = '<div slot="expandable-row-r1" style="height:260px">Details</div>';
    grid.set('details', '', '', true);
    grid.set('detailHeight', '', '', 90);
    grid.flush();
  });
  await click(p, action('detail'));
  await p.waitForFunction(() => q('.viewport').scrollHeight >= 4260);
  await keys(p, cell, [['ArrowDown', 'r2/name']]);
  await click(p, action('detail'));
  assert.equal(await p.locator('.viewport').evaluate((el) => el.scrollHeight), 4000);
}, 100);
test('Pagination buttons, external totals, locale and attribute removal', async (p) => {
  await p.evaluate(() => {
    grid.setAttribute('data-pagesize', '2');
    grid.flush();
  });
  await click(p, action('next'));
  assert.deepEqual(await rows(p), ['r3']);
  await click(p, action('previous'));
  assert.deepEqual(await rows(p), ['r1', 'r2']);
  await p.evaluate(() => {
    const before = q('output').textContent;
    grid.setAttribute('data-locale', '"fr"');
    grid.flush();
    check(q('output').textContent !== before, 'translation');
    grid.pager('externalTotal', '', '', 80);
    grid.pager('page', '', '', 35);
    grid.flush();
    check(/35.*40/.test(q('output').textContent), 'external page');
    grid.removeAttribute('data-pagesize');
    grid.flush();
    check(!q('output'), 'pagination disabled');
  });
});
test('Save and restore order, width, filter and selected row', (p) =>
  p.evaluate(() => {
    grid.header('move', '', 'team', 0);
    grid.header('width', '', 'name', 208);
    grid.row('select', 'r1', '', true);
    grid.filter('filter', '', 'name', 'Alpha');
    grid.set('save', '', '', null);
    grid.row('select', 'r1', '', false);
    grid.header('move', '', 'team', 2);
    grid.header('width', '', 'name', 113);
    grid.filter('filter', '', 'name', 'Beta');
    grid.flush();
    check(q('ui-grid-wasm-row').dataset.row === 'r2', 'changed');
    grid.set('restore', '', '', null);
    grid.flush();
    check(q('ui-grid-wasm-row[aria-selected=true]').dataset.row === 'r1', 'selection');
    check(q('ui-grid-wasm-header').dataset.col === 'team', 'order');
    check(q('ui-grid-wasm-cell[data-col=name]').offsetWidth === 208, 'width');
  }));
test('Pin both edges and unpin under horizontal overflow', (p) =>
  p.evaluate(() => {
    grid.header('width', '', 'score', 600);
    grid.header('pin', '', 'name', 'left');
    grid.header('pin', '', 'team', 'right');
    grid.flush();
    const frame = q('.viewport');
    frame.scrollLeft = 100;
    const cells = all('[data-row=r1] ui-grid-wasm-cell');
    check(frame.scrollLeft === 100, 'overflow');
    check(
      Math.abs(cells[0].getBoundingClientRect().left - frame.getBoundingClientRect().left) < 4,
      'left edge',
    );
    check(
      Math.abs(cells[2].getBoundingClientRect().right - frame.getBoundingClientRect().right) < 24,
      'right edge',
    );
    grid.header('pin', '', 'team', 'none');
    grid.flush();
    check(getComputedStyle(q('[data-row=r1] [data-col=team]')).position !== 'sticky', 'unpin');
  }));
test('Viewport resize, row height, virtual eviction and disabling virtualization', async (p) => {
  const before = (await rows(p)).length;
  await p.evaluate(() => grid.style.setProperty('--ui-grid-viewport-height', '360px'));
  await p.waitForFunction((n) => all('ui-grid-wasm-row').length > n, before);
  await p.evaluate(() => {
    grid.setAttribute('data-rowheight', '50');
    grid.flush();
    q('.viewport').scrollTop = 5000;
  });
  await p.waitForFunction(() => !!q('[data-row=r100]') && !q('[data-row=r1]'));
  await p.evaluate(() => {
    check(q('ui-grid-wasm-row').offsetHeight === 50, 'height');
    grid.setAttribute('data-virtual', 'false');
    grid.flush();
  });
  assert.equal((await rows(p)).length, 100);
}, 100);
test('Atomic scalar ingestion, duplicate rejection, cancel, clear and empty slot', (p) =>
  p.evaluate(() => {
    const reject = (fn) => {
      try {
        fn();
      } catch {
        return;
      }
      throw Error('accepted invalid value');
    };
    for (const value of [{}, [], null, NaN, Infinity, undefined]) {
      if (value !== null) grid.push('partial');
      reject(() => grid.push(value));
    }
    grid.push('drop');
    grid.set('cancelRow', '', '', null);
    reject(() => ['r1', 1, 2, 3].forEach((v) => grid.push(v)));
    ['extra', false, null, true].forEach((v) => grid.push(v));
    grid.flush();
    check(all('ui-grid-wasm-row').length === 4, 'commit');
    for (const part of ['cell', 'header', 'filter', 'editor', 'row', 'group', 'pager', 'template'])
      reject(() => grid[part]('unknown', '', '', null));
    grid.set('clear', '', '', null);
    grid.flush();
    check(!q('ui-grid-wasm-row') && q('slot[name=empty]'), 'clear');
  }));
test('CSV quoting, escaped HTML and batched updates', async (p) => {
  await p.evaluate(() => {
    window.renders = 0;
    grid.addEventListener('grid-render', () => renders++);
    grid.setAttribute('data-title', '"Updated"');
    grid.setAttribute('data-filtering', 'false');
    grid.cell('cell', 'r1', 'name', '<b>"A,B"</b>');
  });
  await settle(p);
  await p.evaluate(() => {
    check(renders === 1, 'batch ' + renders);
    check(!q('[data-action=filter]') && !q('b'), 'escaped');
    check(q('[role=grid]').getAttribute('aria-label') === 'Updated', 'label');
    check(grid.exportCsv().includes('"<b>""A,B""</b>"'), 'csv ' + grid.exportCsv());
  });
});
test('Custom cell element identity, bindings, click, eviction and direct slots', async (p) => {
  await p.evaluate(() => {
    customElements.define(
      'example-counter',
      class extends HTMLElement {
        constructor() {
          super();
          this.count = 0;
          this.onclick = () => this.count++;
        }
      },
    );
    grid.innerHTML =
      '<template slot="cell-name"><example-counter data-id="{{rowId}}">{{value}}</example-counter></template>';
  });
  await p.waitForFunction(() => !!grid.querySelector('example-counter'));
  await p.locator('example-counter').first().click();
  await p.evaluate(() => {
    window.item = grid.querySelector('example-counter');
    grid.cell('cell', 'r1', 'name', 'new text');
    grid.flush();
    check(
      item === grid.querySelector('example-counter') &&
        item.count === 1 &&
        item.dataset.id === 'r1' &&
        item.textContent === 'new text',
      'retention',
    );
    for (let i = 1; i <= 10; i++) {
      q('.viewport').scrollTop = i * 400;
      grid.flush();
    }
    check(
      grid.querySelectorAll('example-counter').length <= 64 + all('ui-grid-wasm-row').length,
      'eviction limit',
    );
  });
  await p.waitForFunction(() => !item.isConnected);
  await p.evaluate(() => {
    grid.querySelector('template').remove();
    grid.template('slot', '', 'team', true);
    grid.insertAdjacentHTML('beforeend', '<span slot="cell-team-r100">projected</span>');
    grid.flush();
    check(q('slot[name=cell-team-r100]').assignedElements()[0].textContent === 'projected', 'slot');
  });
  await settle(p);
  assert.equal(await p.locator('example-counter').count(), 0);
}, 100);
test('Independent instances, reconnect, disposal and late writes', (p) =>
  p.evaluate(() => {
    const other = document.createElement('ui-grid-wasm');
    document.body.append(other);
    other.header('column', '', 'name', 'Name');
    other.cell('cell', 'r1', 'name', 'Other');
    other.flush();
    check(other.exportCsv().includes('Other') && !grid.exportCsv().includes('Other'), 'isolation');
    grid.remove();
    document.body.append(grid);
    grid.flush();
    check(q('ui-grid-wasm-row'), 'reconnect');
    grid.dispose();
    grid.dispose();
    check(!root.firstChild, 'dispose');
    try {
      grid.cell('cell', 'r1', 'name', 'late');
    } catch {
      return;
    }
    throw Error('late write');
  }));
test('Horizontal scroll keeps header aligned after width changes', async (p) => {
  await p.evaluate(() => {
    grid.header('width', '', 'name', 550);
    grid.flush();
    q('.viewport').scrollLeft = 185;
  });
  await p.waitForFunction(() => q('.headings').scrollLeft === 185);
  await p.evaluate(() => {
    const header = q('ui-grid-wasm-header[data-col=score]'),
      cell = q('ui-grid-wasm-cell[data-col=score]');
    check(
      Math.abs(header.getBoundingClientRect().left - cell.getBoundingClientRect().left) < 1,
      'aligned',
    );
  });
});
test('Keyboard edges, editable Tab commit and avoiding shortcuts in inputs', async (p) => {
  await keys(p, cell, [
    ['ArrowLeft', 'r1/name'],
    ['ArrowUp', 'r1/name'],
  ]);
  await p.evaluate(() => {
    grid.set('editable', '', '', true);
    grid.flush();
  });
  const input = p.locator(cell + ' input');
  await p.locator(cell).dblclick();
  await input.fill('typed');
  await input.press('ArrowLeft');
  assert.ok(await input.evaluate((el) => root.activeElement === el));
  await input.press('Tab');
  await settle(p);
  assert.equal(
    await p.evaluate(() => root.activeElement.closest('[data-col]').dataset.col),
    'score',
  );
  assert.deepEqual(
    await p.evaluate(() => events.filter((e) => e.action === 'edit').map((e) => e.value)),
    ['typed'],
  );
});
test('One million rows, compressed scrollbar, last cell and keyboard return', async (p) => {
  await p.evaluate(() => {
    grid.set('reserve', '', '', 1000000);
    for (let i = 1; i <= 1000000; i++) {
      grid.push('r' + i);
      grid.push('Row ' + i);
      grid.push(i);
      grid.push(null);
    }
    grid.flush();
    const view = q('.viewport');
    view.scrollTop = view.scrollHeight;
    grid.flush();
    check(
      q('[data-row=r1000000]') && all('ui-grid-wasm-row').length < 20,
      'end row ' + view.scrollHeight + ' ' + all('ui-grid-wasm-row').at(-1)?.dataset.row,
    );
  });
  await keys(p, '[data-row=r1000000] [data-col=score]', [
    ['Control+Home', 'r1/score'],
    ['Control+End', 'r1000000/score'],
  ]);
  await p.evaluate(() => grid.dispose());
}, 0);

test(
  'Auto-registration upgrades existing markup without claiming vanilla tags',
  async (p) => {
    const status = await p.evaluate(async () => {
      const original = class extends HTMLElement {};
      customElements.define('ui-grid-element', original);
      document.body.innerHTML =
        '<ui-grid-element></ui-grid-element><ui-grid-wasm data-pagesize="2"></ui-grid-wasm>';
      const { ready } = await import('/dist/browser.js');
      await ready;
      const grid = document.querySelector('ui-grid-wasm');
      grid.header('column', '', 'name', 'Name');
      grid.cell('cell', 'x', 'name', 'ready');
      grid.flush();
      return [
        document.querySelector('ui-grid-element') instanceof original,
        !!customElements.get('ui-grid-template'),
        grid.shadowRoot.querySelector('ui-grid-wasm-cell').textContent,
        !!grid.shadowRoot.querySelector('output'),
      ];
    });
    assert.deepEqual(status, [true, false, 'ready', true]);
  },
  null,
);

test(
  'Failed WASM fetch retries with an explicit URL and shares initialization',
  async (p) => {
    const requests = [];
    await p.route('**/assets/engine.wasm', (route) => {
      requests.push(route.request().url());
      return route.fulfill({ path: 'dist/renderer.wasm', contentType: 'application/wasm' });
    });
    try {
      const result = await p.evaluate(async () => {
        const { registerWasmGrid } = await import('/dist/index.js');
        if (customElements.get('ui-grid-wasm')) throw Error('eager registration');
        let failed = false;
        try {
          await registerWasmGrid('/missing.wasm');
        } catch {
          failed = true;
        }
        if (!failed || customElements.get('ui-grid-wasm'))
          throw Error('failed load registered a grid');
        await Promise.all([
          registerWasmGrid('/assets/engine.wasm'),
          registerWasmGrid('/assets/engine.wasm'),
        ]);
        await registerWasmGrid();
        return !!customElements.get('ui-grid-wasm');
      });
      assert.equal(result, true);
      assert.equal(requests.length, 1);
    } finally {
      await p.unroute('**/assets/engine.wasm');
    }
  },
  null,
);

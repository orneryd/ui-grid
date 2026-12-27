import assert from 'node:assert/strict';
import { suite, drag, keys, settle } from './fixture.mjs';
const test = suite('Vanilla');
const name = '.body-cell[data-row=r1][data-column=name]';
const header = '.header-cell[data-column=name]';
const handle = header + ' .column-resizer';
const virtual = { enableVirtualization: true, virtualizationThreshold: 1, rowHeight: 40 };
const selection = { enableRowSelection: true, multiSelect: true, enableRowHeaderSelection: true };
const editor = 'ui-grid-cell-editor input';
test('Arrows, row wrapping, Tab, Shift+Tab and Home/End', (p) =>
  keys(p, name, [
    ['ArrowDown', 'r2/name'],
    ['ArrowRight', 'r2/score'],
    ['ArrowUp', 'r1/score'],
    ['Tab', 'r1/team'],
    ['Tab', 'r2/name'],
    ['Shift+Tab', 'r1/team'],
    ['Home', 'r1/name'],
    ['End', 'r1/team'],
    ['Control+End', 'r3/team'],
    ['Control+Home', 'r1/team'],
  ]));
test('Programmatic focus and navigation event', (p) =>
  p.evaluate(async () => {
    api.cellNav.on.navigate((to) => events.push(to?.row.id));
    await api.cellNav.scrollToFocus(data[2], grid.options.columnDefs[1]);
    const focus = api.cellNav.getFocusedCell();
    check(
      focus.row.id === 'r3' && focus.col.name === 'score' && events.includes('r3'),
      'focus event',
    );
    check(api.cellNav.getCurrentSelection()[0].row.id === 'r3', 'selection history');
    check(api.cellNav.rowColSelectIndex(focus) === 0, 'focused index');
    await api.cellNav.scrollToFocus(null, null);
    check(!api.cellNav.getFocusedCell(), 'reset');
  }));
test(
  'Printable key, Escape, Enter and Tab editing',
  async (p) => {
    await p.locator(name).press('x');
    assert.equal(await p.locator(editor).inputValue(), 'x');
    await p.locator(editor).press('Escape');
    await p.locator(name).press('Enter');
    assert.equal(await p.locator(editor).inputValue(), 'Alpha');
    await p.locator(editor).fill('First');
    await p.locator(editor).press('Tab');
    await p.waitForFunction(
      () => data[0].name === 'First' && q('ui-grid-cell-editor[data-column=score]'),
    );
    await p.locator(editor).fill('15');
    await p.locator(editor).press('Enter');
    await p.waitForFunction(() => Number(data[0].score) === 15);
  },
  3,
  {
    enableCellEdit: true,
    rowEditWaitInterval: -1,
    columnDefs: [
      { name: 'name', enableCellEdit: true },
      { name: 'score', type: 'number', enableCellEdit: true },
    ],
  },
);
test('Drag, minimum width, double-click auto-fit and resize event', async (p) => {
  await p.evaluate(() => api.core.on.columnSizeChanged((name, size) => events.push([name, size])));
  const width = () => p.locator(header).evaluate((el) => el.offsetWidth);
  const before = await width();
  await drag(p, handle, 40);
  assert.equal(await width(), before + 40);
  assert.deepEqual(await p.evaluate(() => events), [['name', before + 40 + 'px']]);
  await drag(p, handle, -160);
  assert.equal(await width(), 88);
  await p.locator(handle).dblclick();
  await settle(p);
  assert.equal(await p.evaluate(() => events.length), 3);
});
test(
  'Disable resizing, moving and pin controls',
  async (p) => {
    assert.equal(
      await p.locator('.column-resizer,.pin-trigger,.header-cell[draggable=true]').count(),
      0,
    );
  },
  3,
  { enableColumnResizing: false, enableColumnMoving: false, enablePinning: false },
);
test(
  'Drag column and commit new order',
  async (p) => {
    await p.evaluate(() => api.core.on.columnOrderChanged((order) => events.push(order)));
    await p.locator('.header-cell[data-column=score]').dragTo(p.locator(header));
    await p.waitForFunction(() => q('.header-cell[data-column]').dataset.column === 'score');
    assert.deepEqual(await p.evaluate(() => events), [['score', 'name', 'team']]);
  },
  3,
  { enableColumnMoving: true },
);
test(
  'Pin menu keyboard, click and unpin API',
  async (p) => {
    await p.locator(header + ' .pin-trigger').click();
    await p.waitForFunction(() => q('.pin-menu:not([inert]) [data-action=pin-left]'));
    await settle(p);
    await p.locator(header + ' [data-action=pin-left]').press('ArrowDown');
    assert.equal(await p.evaluate(() => root.activeElement.dataset.action), 'pin-right');
    await p.locator(header + ' [data-action=pin-left]').click();
    await p.waitForFunction(() => q('.header-cell[data-column=name]').dataset.pinned === 'true');
    await p.evaluate(() => api.pinning.pinColumn('name', 'none'));
    await p.waitForFunction(() => q('.header-cell[data-column=name]').dataset.pinned === 'false');
  },
  3,
  { enablePinning: true },
);
test(
  'Sort, filter, hide by reason and refresh',
  (p) =>
    p.evaluate(() => {
      const ids = () =>
        api.core
          .getVisibleRows()
          .map((row) => row.id)
          .join();
      api.core.sortColumn('score', 'asc');
      check(ids() === 'r2,r1,r3', 'order ' + ids());
      api.core.setFilter('team', 'East');
      check(ids() === 'r1,r3', 'filter');
      api.core.setRowInvisible('r1', 'a');
      api.core.setRowInvisible('r1', 'b');
      api.core.clearRowInvisible('r1', 'a');
      check(ids() === 'r3', 'visibility');
      api.core.clearRowInvisible('r1', 'b');
      api.core.clearAllFilters();
      api.core.refresh();
      check(ids() === 'r2,r1,r3', 'reset');
    }),
  3,
  { enableFiltering: true, enableSorting: true },
);
test(
  'Row checkbox, Shift range and modifier toggle',
  async (p) => {
    const box = (id) =>
      p.locator('.body-cell[data-row=' + id + '][data-column=selectionRowHeaderCol]');
    await box('r1').click();
    await box('r3').click({ modifiers: ['Shift'] });
    assert.equal(await p.evaluate(() => api.selection.getSelectedCount()), 3);
    await box('r2').click({ modifiers: ['ControlOrMeta'] });
    assert.deepEqual(await p.evaluate(() => api.selection.getSelectedRows().map((r) => r.id)), [
      'r1',
      'r3',
    ]);
  },
  3,
  selection,
);
test(
  'Select all, restrictions, batch events, clear and restore',
  async (p) => {
    await p.evaluate(() => mount({ isRowSelectable: (row) => row.entity.id !== 'r2' }));
    await settle(p);
    await p.evaluate(() => {
      api.selection.on.rowSelectionChangedBatch((rows) => events.push(rows.length));
      api.selection.selectAllRows();
      check(api.selection.getSelectedCount() === 2 && events[0] === 2, 'restricted batch');
      const state = api.saveState.save();
      api.selection.clearSelectedRows();
      check(!api.selection.getSelectedCount(), 'clear');
      api.saveState.restore(state);
      check(
        api.selection
          .getSelectedRows()
          .map((r) => r.id)
          .join() === 'r1,r3',
        'restore',
      );
    });
  },
  3,
  selection,
);
test(
  'Group rows, grouping event and ungroup',
  async (p) => {
    await p.evaluate(() => {
      api.core.on.groupingChanged((cols) => events.push(cols));
      api.core.groupByColumn('team');
    });
    await p.waitForFunction(() => all('ui-grid-group-row').length === 2);
    await p.evaluate(() => {
      check(events[0][0] === 'team', 'group event');
      api.core.groupByColumn('team');
    });
    await p.waitForFunction(() => !q('ui-grid-group-row'));
  },
  3,
  { enableGrouping: true },
);
test(
  'Filtered tree ancestors, transient expansion and collapse event',
  (p) =>
    p.evaluate(() => {
      api.treeBase.on.rowExpanded((row) => events.push('expand ' + row.id));
      api.treeBase.on.rowCollapsed((row) => events.push(row.id));
      api.core.setFilter('name', 'Needle');
      check(
        api.core.getVisibleRows().length === 2 && !api.treeView.getTreeView().p,
        'filter visibility',
      );
      api.treeBase.collapseRow('p');
      check(api.core.getVisibleRows().length === 1 && events[0] === 'p', 'collapse');
      api.core.clearAllFilters();
      api.treeBase.expandRow('p');
      check(
        api.treeView.getTreeView().p && api.treeBase.getRowChildren('p')[0].id === 'c',
        'children',
      );
      check(events.includes('expand p'), 'expand event');
      const expanded = api.treeView.getTreeView();
      api.treeBase.collapseAllRows();
      check(api.core.getVisibleRows().length === 1, 'collapse all');
      api.treeBase.expandAllRows();
      check(api.core.getVisibleRows().length === 2, 'expand all');
      api.treeBase.toggleRowTreeState('p');
      check(api.core.getVisibleRows().length === 1, 'toggle parent');
      api.treeView.setTreeView(expanded);
      check(api.treeBase.getRowChildren('p')[0]?.id === 'c', 'restore tree');
    }),
  3,
  {
    enableTreeView: true,
    enableFiltering: true,
    data: [{ id: 'p', name: 'Parent', children: [{ id: 'c', name: 'Needle' }] }],
  },
);
test(
  'Virtual detail expansion and collapse update geometry',
  async (p) => {
    await p.evaluate(() => api.expandable.toggleRowExpansion('r1'));
    await p.waitForFunction(
      () => q('.expandable-row[data-row=r1]') && q('.grid-virtual-spacer').offsetHeight === 4120,
    );
    await p.evaluate(() => api.expandable.collapseAllRows());
    await p.waitForFunction(
      () => !q('.expandable-row') && q('.grid-virtual-spacer').offsetHeight === 4000,
    );
  },
  100,
  { ...virtual, enableExpandable: true, expandableRowHeight: 120 },
);
test(
  'Local pages, range boundaries and page event',
  (p) =>
    p.evaluate(() => {
      const pg = api.pagination;
      pg.on.paginationChanged((page, size) => events.push([page, size]));
      check(pg.getTotalPages() === 3, 'total');
      pg.nextPage();
      check(pg.getPage() === 2 && events[0][1] === 10, 'next');
      pg.seek(3);
      check(
        pg.getFirstRowIndex() === 20 && pg.getLastRowIndex() === 22,
        'last ' + pg.getFirstRowIndex() + '/' + pg.getLastRowIndex(),
      );
      pg.previousPage();
      check(pg.getPage() === 2, 'previous');
      pg.setPageSize(5);
      check(pg.getTotalPages() === 5, 'resize page');
    }),
  23,
  { enablePagination: true, paginationPageSize: 10 },
);
test(
  'External page request keeps supplied records',
  (p) =>
    p.evaluate(() => {
      api.pagination.seek(7);
      check(api.pagination.getPage() === 7 && api.pagination.getTotalPages() === 9, 'external');
      check(api.core.getVisibleRows().length === 3, 'external slice');
    }),
  3,
  { enablePagination: true, paginationPageSize: 10, totalItems: 90, useExternalPagination: true },
);
test(
  'Virtual refresh preserves viewport and updates ARIA and spacer',
  async (p) => {
    await p.evaluate(() => {
      window.view = q('.grid-body-viewport');
      window.count = Number(q('[role=grid]').getAttribute('aria-rowcount'));
      grid.setData(data.slice(0, 30));
    });
    await p.waitForFunction(() => q('.grid-virtual-spacer').offsetHeight === 1200);
    await p.evaluate(() => {
      check(view === q('.grid-body-viewport'), 'viewport replaced');
      check(Number(q('[role=grid]').getAttribute('aria-rowcount')) === count - 70, 'row count');
      grid.setData(data);
    });
    await p.waitForFunction(() => q('.grid-virtual-spacer').offsetHeight === 4000);
  },
  100,
  virtual,
);
test(
  'Infinite loading down and up with completion',
  async (p) => {
    await p.evaluate(() => {
      api.infiniteScroll.on.needLoadMoreData(() => events.push('down'));
      api.infiniteScroll.on.needLoadMoreDataTop(() => events.push('up'));
      const view = q('.grid-body-viewport');
      view.scrollTop = view.scrollHeight;
    });
    await settle(p);
    await p.waitForFunction(() => events.includes('down'));
    await p.evaluate(async () => {
      await api.infiniteScroll.dataLoaded(true, true);
    });
    await settle(p);
    await p.evaluate(() => {
      q('.grid-body-viewport').scrollTop = 2000;
    });
    await settle(p);
    await p.evaluate(() => {
      q('.grid-body-viewport').scrollTop = 0;
    });
    await settle(p);
    await p.waitForFunction(() => events.includes('up'));
  },
  200,
  { ...virtual, infiniteScrollDown: true, infiniteScrollUp: true },
);
test(
  'CSV selection, separators and suppressed columns',
  (p) =>
    p.evaluate(() => {
      api.selection.selectRow(data[1]);
      api.exporter.setOptions({ csvColumnSeparator: ';', suppressColumns: ['team'] });
      check(api.exporter.getOptions().csvColumnSeparator === ';', 'separator override');
      check(
        api.exporter.getMenuItems().some((item) => item.shown()),
        'visible export menu',
      );
      const csv = api.exporter.buildCsv('selected');
      check(csv.includes('Beta;2') && !csv.includes('Alpha') && !csv.includes('West'), csv);
    }),
  3,
  selection,
);
test('PDF table and Excel typed sheet builders', (p) =>
  p.evaluate(() => {
    const table = api.exporter.buildPdfDocDefinition('visible', 'visible').content[0].table;
    check(table.headerRows === 1 && table.body.length === 4, 'pdf');
    const sheet = api.exporter.buildExcelSheetData('visible', 'visible');
    check(
      JSON.stringify(api.exporter.pdfExport().content[0].table) === JSON.stringify(table),
      'pdf output',
    );
    check(JSON.stringify(api.exporter.excelExport()) === JSON.stringify(sheet), 'excel output');
    check(sheet[0][0].value === 'NAME' && sheet[1][1].value === 12, 'excel');
  }));
test('CSV and JSON importer callbacks', async (p) => {
  await p.evaluate(() =>
    mount({ enableImporter: true, importerDataAddCallback: (rows) => events.push(rows) }),
  );
  await settle(p);
  await p.evaluate(() => {
    check(api.importer.getMenuItems()[0].shown(), 'import menu');
    api.importer.importText('NAME,TEAM\n"Smith, Ann",East', 'csv');
    api.importer.importText('[{"name":"Joe"}]', 'json');
    check(
      events[0][0].name === 'Smith, Ann' && events[1][0].name === 'Joe',
      JSON.stringify(events),
    );
  });
});
test(
  'Validation failure, messages and recovery',
  (p) =>
    p.evaluate(async () => {
      const col = grid.options.columnDefs[0],
        row = data[0];
      api.validate.on.validationFailed(() => events.push('failed'));
      await api.validate.runValidators(row, col, '', 'Alpha');
      check(
        api.validate.isInvalid(row, col) &&
          api.validate.getErrorMessages(row, col).length > 0 &&
          events.length,
        'invalid',
      );
      await api.validate.runValidators(row, col, 'valid', '');
      check(!api.validate.isInvalid(row, col), 'recovery');
    }),
  3,
  {
    enableCellEdit: true,
    columnDefs: [{ name: 'name', enableCellEdit: true, validators: { required: true } }],
  },
);
test(
  'Dirty rows, async save success, failure and retry',
  (p) =>
    p.evaluate(async () => {
      let retry = false;
      api.rowEdit.on.saveRow((row) =>
        api.rowEdit.setSavePromise(
          row,
          row.id === 'r1' || retry ? Promise.resolve() : Promise.reject(Error('expected')),
        ),
      );
      api.rowEdit.setRowsDirty(data.slice(0, 2));
      check(api.rowEdit.getDirtyRows().length === 2, 'dirty');
      check(api.rowEdit.getMenuItems()[0].shown(), 'save menu');
      await api.rowEdit.flushDirtyRows();
      check(
        api.rowEdit
          .getErrorRows()
          .map((row) => row.id)
          .join() === 'r2',
        'save error',
      );
      retry = true;
      await api.rowEdit.retryErroredRows();
      check(!api.rowEdit.getErrorRows().length, 'retry');
      api.rowEdit.setRowsClean(data);
      check(!api.rowEdit.getDirtyRows().length, 'clean');
    }),
  3,
  { enableCellEdit: true, rowEditWaitInterval: -1 },
);
test('Locale selection and translation', (p) =>
  p.evaluate(() => {
    const initial = api.i18n.getCurrentLang();
    api.i18n.add('fr', { paginationPrevious: 'Précédente test' });
    check(api.i18n.getSupportedLanguages().includes('fr'), 'supported language');
    check(api.i18n.get('fr').paginationPrevious === 'Précédente test', 'custom translation');
    api.i18n.on.languageChanged((lang) => events.push(lang));
    api.i18n.setCurrentLang('fr');
    check(
      events[0] === 'fr' &&
        api.i18n.get('fr').paginationPrevious !== api.i18n.get('en-US').paginationPrevious,
      'translation',
    );
    check(api.i18n.getCurrentLang() === 'fr' && initial !== 'fr', 'language');
  }));
test(
  'Custom filter and pagination tags with updates',
  async (p) => {
    await p.evaluate(() => {
      check(q('example-filter') && q('example-pager'), 'overrides');
      window.pager = q('example-pager');
      grid.options = { ...grid.options, paginationPageSize: 2 };
    });
    await p.waitForFunction(() => pager === q('example-pager') && pager.dataset.pageSize === '2');
  },
  3,
  {
    enablePagination: true,
    paginationPageSize: 1,
    enableFiltering: true,
    components: { filterCell: 'example-filter', pagination: 'example-pager' },
  },
);
test(
  'Framework filter slot addition and value change',
  async (p) => {
    await p.evaluate(() => {
      grid.addEventListener('filterSlotsChanged', (e) => events.push(e.detail));
      grid.setFrameworkRenderedSlots({ filters: ['name'] });
    });
    await p.waitForFunction(
      () =>
        q('slot[name=filter-name]') &&
        events.some((e) => e.added.some((s) => s.slotName === 'filter-name')),
    );
    await p.evaluate(() => api.core.setFilter('name', 'Al'));
    await p.waitForFunction(() => events.some((e) => e.updated?.some((s) => s.value === 'Al')));
  },
  3,
  { enableFiltering: true },
);
test('Theme parts, stylesheet application and removal', (p) =>
  p.evaluate(() => {
    check(q('[part=body-cell]') && q('[part=header-cell]'), 'parts');
    const cell = q('.body-cell'),
      before = getComputedStyle(cell).color;
    const remove = grid.addStyles('.body-cell{color:rgb(20, 30, 40)}');
    check(getComputedStyle(cell).color === 'rgb(20, 30, 40)', 'style');
    remove();
    check(getComputedStyle(cell).color === before, 'remove');
  }));
test('Benchmark callback identity and completion', (p) =>
  p.evaluate(async () => {
    api.core.on.benchmarkComplete((result) => events.push(result));
    const result = await api.core.benchmark(1);
    check(events.length === 1 && events[0] === result, 'benchmark event');
  }));
test(
  'Auto sizing and observed host resize preserve header alignment',
  async (p) => {
    await p.evaluate(() => {
      check(grid.clientHeight >= 450, 'minimum rows');
      window.original = q('.grid-body-viewport').clientWidth;
      grid.style.width = '440px';
    });
    await p.waitForFunction(() => q('.grid-body-viewport').clientWidth < original);
    await p.evaluate(() => {
      const head = q('.header-cell[data-column=score]').getBoundingClientRect();
      const cell = q('.body-cell[data-column=score]').getBoundingClientRect();
      check(
        Math.abs(head.left - cell.left) < 2 && Math.abs(head.width - cell.width) < 2,
        'alignment',
      );
    });
  },
  50,
  { ...virtual, enableAutoResize: true, minRowsToShow: 10, headerRowHeight: 50 },
);
test('Declarative attributes, row height and data replacement', async (p) => {
  await p.evaluate(() => {
    const other = document.createElement('ui-grid-element');
    other.setAttribute('grid-id', 'markup');
    other.setAttribute('column-defs', '[{"name":"name"}]');
    other.setAttribute('data', '[{"name":"Before"}]');
    other.setAttribute('row-height', '52');
    document.body.append(other);
    window.other = other;
  });
  await p.waitForFunction(() =>
    other.shadowRoot.querySelector('.body-cell[data-column=name]')?.textContent.includes('Before'),
  );
  await p.evaluate(() => {
    check(other.options.rowHeight === 52, 'row height');
    other.setAttribute('data', '[{"name":"After"}]');
  });
  await p.waitForFunction(() =>
    other.shadowRoot.querySelector('.body-cell[data-column=name]')?.textContent.includes('After'),
  );
});
test(
  'Drag selection across rows and select all shortcut',
  async (p) => {
    const first = p.locator(name);
    const start = await first.boundingBox(),
      end = await p.locator('.body-cell[data-row=r3][data-column=name]').boundingBox();
    await p.mouse.move(start.x + 12, start.y + 12);
    await p.mouse.down();
    try {
      await p.mouse.move(end.x + 12, end.y + 12, { steps: 12 });
    } finally {
      await p.mouse.up();
    }
    await settle(p);
    assert.equal(await p.evaluate(() => api.selection.getSelectedCount()), 3);
    await p.evaluate(() => api.selection.clearSelectedRows());
    await settle(p);
    await first.press('Control+a');
    await settle(p);
    assert.equal(await p.evaluate(() => api.selection.getSelectedCount()), 4);
  },
  4,
  { ...selection, enableFullRowSelection: true },
);
test('File picker and repeat CSV import', async (p) => {
  await p.evaluate(() =>
    mount({ enableImporter: true, importerDataAddCallback: (rows) => events.push(rows) }),
  );
  await settle(p);
  for (let i = 1; i <= 2; i++) {
    const [picker] = await Promise.all([
      p.waitForEvent('filechooser'),
      p.evaluate(() => api.importer.importAFile()),
    ]);
    await picker.setFiles({
      name: 'rows.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('NAME,TEAM\nSample,East'),
    });
    await p.waitForFunction((n) => events.length === n, i);
  }
  assert.deepEqual(await p.evaluate(() => events.map((rows) => rows[0].name)), [
    'Sample',
    'Sample',
  ]);
});
test('CSV download contains the displayed records', async (p) => {
  const [file] = await Promise.all([
    p.waitForEvent('download'),
    p.evaluate(() => api.exporter.csvExport('visible', 'visible')),
  ]);
  assert.match(file.suggestedFilename(), /\.csv$/);
  const stream = await file.createReadStream();
  let text = '';
  for await (const chunk of stream) text += chunk.toString();
  assert.match(text, /Alpha,12,East/);
  assert.match(text, /Gamma,30,East/);
  await file.delete();
});
test(
  'Custom validator errors, invalid rows and formatted feedback',
  (p) =>
    p.evaluate(async () => {
      const row = data[0],
        col = grid.options.columnDefs[0];
      api.validate.setValidator(
        'singleWord',
        () => (_, v) => !String(v).includes(' '),
        () => 'One word',
      );
      row.name = 'two words';
      await api.validate.runValidators(row, col, row.name, 'Alpha');
      check((await api.validate.getInvalidRows()).includes(row), 'invalid row');
      check(
        api.validate.getFormattedErrors(row, col).includes('One word') &&
          api.validate.getTitleFormattedErrors(row, col).includes('One word'),
        'messages',
      );
    }),
  3,
  {
    enableCellEdit: true,
    columnDefs: [{ name: 'name', enableCellEdit: true, validators: { singleWord: true } }],
  },
);
test(
  'Edit API begin, cancel and end events',
  async (p) => {
    await p.evaluate(() => {
      api.edit.on.beginCellEdit((row) => events.push(row.id));
      api.edit.on.cancelCellEdit((row) => events.push('cancel ' + row.id));
      api.edit.beginCellEdit('r2', 'name');
      check(api.edit.getEditingCell()?.rowId === 'r2', 'begin');
      api.edit.cancelCellEdit();
      check(!api.edit.getEditingCell(), 'cancel');
      api.edit.beginCellEdit('r1', 'name');
      api.edit.endCellEdit();
      check(!api.edit.getEditingCell() && events.join() === 'r2,cancel r2,r1', events.join());
    });
  },
  3,
  { enableCellEdit: true, columnDefs: [{ name: 'name', enableCellEdit: true }] },
);
test(
  'Selection by key, visible index, filtered rows and single selection',
  (p) =>
    p.evaluate(() => {
      const s = api.selection;
      s.selectRowByKey(true, 'name', 'Beta');
      check(s.getSelectedGridRows()[0].id === 'r2', 'key');
      s.unSelectRowByKey(true, 'name', 'Beta');
      s.selectRowByVisibleIndex(0);
      check(s.getSelectedRows()[0].id === 'r1', 'visible index');
      s.unSelectRowByVisibleIndex(0);
      check(s.getUnSelectedGridRows().length === 3, 'deselect');
      api.core.setFilter('team', 'East');
      s.selectAllVisibleRows();
      check(s.getSelectedCount() === 2, 'filtered rows');
      api.core.clearAllFilters();
      s.clearSelectedRows();
      s.setMultiSelect(false);
      s.selectRow(data[0]);
      s.selectRow(data[2]);
      check(s.getSelectedCount() === 1 && s.getSelectedRows()[0].id === 'r3', 'single selection');
    }),
  3,
  { ...selection, enableFiltering: true },
);
test('Vanilla cell template and data binding refresh', async (p) => {
  await p.evaluate(() => {
    grid.innerHTML = '<template slot="cell-name"><strong>{{value}}</strong></template>';
  });
  await p.waitForFunction(
    () => q('.body-cell[data-row=r1][data-column=name] strong')?.textContent === 'Alpha',
  );
  await p.evaluate(() => grid.setData([{ ...data[0], name: 'Rebound' }]));
  await p.waitForFunction(
    () => q('.body-cell[data-row=r1][data-column=name] strong')?.textContent === 'Rebound',
  );
});

test(
  'Refresh aliases preserve column order and clear grouping',
  async (p) => {
    await p.evaluate(() => {
      api.core.on.columnOrderChanged((order) => events.push(order.join()));
      api.core.moveColumn(1, 0);
      api.core.groupByColumn('team');
    });
    await p.waitForFunction(() => q('ui-grid-group-row'));
    await p.evaluate(() => {
      check(events.includes('score,name,team'), JSON.stringify(events));
      api.core.clearGrouping();
      api.core.refreshRows();
      api.core.queueRefresh();
      api.core.queueGridRefresh();
    });
    await p.waitForFunction(() => !q('ui-grid-group-row') && all('.ui-grid-data-row').length === 3);
    assert.equal(await p.locator('.header-label').first().innerText(), 'SCORE');
  },
  3,
  { enableGrouping: true, enableColumnMoving: true },
);

test(
  'Expand and collapse all detail rows',
  async (p) => {
    await p.evaluate(() => {
      api.expandable.expandAllRows();
    });
    await p.waitForFunction(() => all('.expandable-row').length === 3);
    await p.evaluate(() => api.expandable.toggleAllRows());
    await p.waitForFunction(() => !q('.expandable-row'));
    await p.evaluate(() => api.expandable.toggleAllRows());
    await p.waitForFunction(() => all('.expandable-row').length === 3);
  },
  3,
  { enableExpandable: true, expandableRowHeight: 60 },
);

test(
  'Selection commands, range and checkbox state',
  (p) =>
    p.evaluate(() => {
      const s = api.selection;
      s.on.rowSelectionChanged((row) => events.push(row.id));
      s.setModifierKeysToMultiSelect(false);
      s.toggleRowSelection(data[0]);
      check(events.includes('r1') && s.getUnSelectedRows().length === 2, 'toggle');
      s.shiftSelectRow(data[2]);
      check(s.getSelectAllState() && s.getSelectedCount() === 3, 'range');
      s.unSelectRow(data[1]);
      check(!s.getSelectAllState() && s.getUnSelectedRows()[0].id === 'r2', 'remove one');
    }),
  3,
  selection,
);

test(
  'Reset and rearm infinite scrolling after data removal',
  async (p) => {
    await p.evaluate(() => {
      api.infiniteScroll.on.needLoadMoreData(() => events.push('down'));
      api.infiniteScroll.setScrollDirections(false, false);
      q('.grid-body-viewport').scrollTop = 1200;
    });
    await settle(p);
    await p.evaluate(() => {
      const s = api.infiniteScroll;
      s.saveScrollPercentage();
      s.dataRemovedTop(false, false);
      s.dataRemovedBottom(false, false);
    });
    await settle(p);
    await p.evaluate(() => {
      check(q('.grid-body-viewport').scrollTop === 1200, 'position after refresh');
      api.infiniteScroll.resetScroll(false, true);
      check(q('.grid-body-viewport').scrollTop === 0, 'reset to top');
    });
    await settle(p);
    await p.evaluate(() => {
      check(events.length === 0, 'spurious load');
      q('.grid-body-viewport').scrollTop = 9000;
    });
    await p.waitForFunction(() => events.join() === 'down');
  },
  100,
  { ...virtual, infiniteScrollDown: true },
);

test('File object import and core CSV download', async (p) => {
  await p.evaluate(() =>
    mount({ enableImporter: true, importerDataAddCallback: (rows) => events.push(rows) }),
  );
  await settle(p);
  await p.evaluate(async () => {
    await api.importer.importThisFile(
      new File(['NAME,TEAM\nDirect,East'], 'direct.csv', { type: 'text/csv' }),
    );
    check(events[0][0].name === 'Direct', 'file import');
  });
  const [file] = await Promise.all([
    p.waitForEvent('download'),
    p.evaluate(() => api.core.exportCsv()),
  ]);
  assert.match(file.suggestedFilename(), /\.csv$/);
  await file.delete();
});

test('Event channels deliver the original payload once and release their subscribers', (p) =>
  p.evaluate(() => {
    const rows = api.core.getVisibleRows();
    const row = rows[0],
      col = grid.options.columnDefs[0];
    const position = { row, col };
    const key = new KeyboardEvent('keydown', { key: 'Enter' });
    const payload = {
      core: {
        renderingComplete: [api],
        filterChanged: [{ name: 'Alpha' }],
        rowsVisibleChanged: [rows],
        rowsRendered: [rows],
        scrollBegin: [],
        scrollEnd: [],
        canvasHeightChanged: [20, 40],
        gridDimensionChanged: [20, 100, 40, 200],
        sortChanged: ['name', 'asc'],
        groupingChanged: [['team']],
        columnOrderChanged: [['name', 'team', 'score']],
        columnSizeChanged: ['score', '200px'],
        benchmarkComplete: [api.core.benchmark(1)],
      },
      pagination: { paginationChanged: [2, 10] },
      expandable: { rowExpandedStateChanged: [row, true] },
      treeBase: { rowExpanded: [row], rowCollapsed: [row] },
      pinning: { columnPinned: ['name', 'left'] },
      infiniteScroll: { needLoadMoreData: [], needLoadMoreDataTop: [] },
      edit: {
        beginCellEdit: [data[0], col, key],
        afterCellEdit: [data[0], col, 'New', 'Alpha'],
        cancelCellEdit: [data[0], col],
      },
      selection: {
        rowSelectionChanged: [row, key],
        rowSelectionChangedBatch: [rows, key],
        rowFocusChanged: [row, key],
      },
      cellNav: {
        navigate: [position, null],
        viewPortKeyDown: [key, position],
        viewPortKeyPress: [new KeyboardEvent('keypress'), position],
      },
      validate: { validationFailed: [data[0], col, '', 'Alpha'] },
      rowEdit: { saveRow: [data[0]] },
    };
    const releases = [];
    const seen = [];
    const channels = [];
    for (const [name, group] of Object.entries(api)) {
      for (const [event, subscribe] of Object.entries(group.on ?? {})) {
        const id = name + '.' + event;
        releases.push(subscribe((...args) => seen.push({ id, args })));
        if (id === 'i18n.languageChanged') continue;
        const args = payload[name]?.[event];
        check(args && group.raise[event], id + ' has no fixture');
        channels.push({ id, args, raise: group.raise[event] });
      }
    }
    for (const { id, args, raise } of channels) {
      raise(...args);
      const event = seen.pop();
      check(
        !seen.length &&
          event?.id === id &&
          args.length === event.args.length &&
          args.every((arg, i) => event.args[i] === arg),
        id,
      );
    }
    for (const release of releases) release();
    for (const { args, raise } of channels) raise(...args);
    api.i18n.setCurrentLang('fr');
    check(!seen.length, 'listener retained');
  }));

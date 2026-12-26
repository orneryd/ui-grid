import { afterEach, describe, expect, it } from 'vitest';
import { defineStandaloneUiGridElement, UiGridStandaloneElement } from './ui-grid-standalone.element';

describe('standalone element option properties', () => {
  afterEach(() => { document.body.replaceChildren(); });

  it('exposes documented defaults and applies explicit property updates', async () => {
    await defineStandaloneUiGridElement('coverage-options-grid');
    const grid = document.createElement('coverage-options-grid') as UiGridStandaloneElement;
    const cases: Array<[keyof UiGridStandaloneElement, unknown, unknown]> = [
      ['gridId', '__ui-grid-pending__', 'orders'], ['title', '', 'Orders'],
      ['rowHeight', 40, 48], ['headerRowHeight', 50, 54], ['paginationPageSize', 25, 10],
      ['paginationCurrentPage', 1, 2], ['totalItems', undefined, 30], ['virtualizationThreshold', 40, 5],
      ['treeChildrenField', 'children', 'items'], ['treeIndent', 20, 12],
      ['expandableRowHeight', 150, 96], ['expandableRowHeaderWidth', 40, 36],
      ['emptyMessage', '', 'No rows'], ['infiniteScrollRowsFromEnd', 10, 4],
      ['enableSorting', true, false], ['enableFiltering', true, false], ['enableGrouping', true, false],
      ['enablePinning', true, false], ['enableColumnMoving', true, false], ['enableColumnResizing', true, false],
      ['enableCellEdit', false, true], ['enableCellEditOnFocus', false, true],
      ['enablePagination', false, true], ['enablePaginationControls', true, false],
      ['useExternalPagination', false, true], ['enableExpandable', false, true],
      ['enableTreeView', false, true], ['showTreeExpandNoChildren', false, true],
      ['treeRowHeaderAlwaysVisible', false, true], ['enableAutoResize', false, true],
      ['enableVirtualization', true, false], ['infiniteScrollUp', false, true], ['infiniteScrollDown', false, true],
      ['grouping', undefined, { groupBy: ['name'] }], ['paginationPageSizes', undefined, [10, 20]],
    ];
    for (const [key, expected] of cases) expect(grid[key], `default ${String(key)}`).toEqual(expected);
    expect(grid.data).toEqual([]);
    expect(grid.columnDefs).toEqual([]);
    grid.options = { id: 'grid', data: [{ id: '1', name: 'A' }], columnDefs: [{ name: 'name' }] };
    for (const [key, , value] of cases) {
      Reflect.set(grid, key, value);
      expect(grid[key], `set ${String(key)}`).toEqual(value);
    }
    grid.data = [{ id: '2', name: 'B' }];
    grid.columnDefs = [{ name: 'name', displayName: 'Customer' }];
    expect(grid.data).toEqual([{ id: '2', name: 'B' }]);
    expect(grid.columnDefs[0].displayName).toBe('Customer');
    expect(grid.options.id).toBe('orders');
  });
});

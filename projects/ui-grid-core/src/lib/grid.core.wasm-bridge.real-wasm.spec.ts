import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { SORT_DIRECTIONS } from './grid.constants';
import {
  GridRow,
  type GridColumnDef,
  type GridOptions,
  type GridSavedState,
  type SortState,
} from './grid.models';
import * as tsIdentity from './grid.core.identity';
import * as tsPagination from './grid.core.pagination';
import * as tsPinning from './grid.core.pinning';
import * as tsRowState from './grid.core.row-state';
import * as tsSorting from './grid.core.sorting';
import * as tsState from './grid.core.state';
import * as tsTree from './grid.core.tree';
import * as tsViewmodel from './grid.core.viewmodel';
import {
  addGridRowInvisibleReason,
  areAllGridRowsExpanded,
  buildGridSavedState,
  buildGridRows,
  filterAndFlattenGridTreeRows,
  buildGridSortState,
  buildInitialPinnedState,
  calculateVirtualWindow,
  clearGridRowInvisibleReason,
  clearWasmCoreModule,
  computePinnedOffset,
  getColumnPinDirection,
  getGridTreeRowChildren,
  expandAllGridRows,
  expandAllGridTreeRows,
  setGridTreeRowExpanded,
  gridTreeToggleLabel,
  gridExpandToggleLabel,
  isGridPrimaryColumn,
  getWasmCoreInitializationState,
  initWasmCore,
  isSafeStateKey,
  isWasmReady,
  normalizeBooleanMap,
  normalizeGridSavedState,
  paginateGridRows,
  pinColumnState,
  resolveGridPageSize,
  sanitizeDownloadFilename,
  seekGridPage,
  setUiGridWasmPackageLoader,
  sortGridRows,
  toggleGridRowExpanded,
  toggleGridTreeRowExpanded,
} from './grid.core.wasm-bridge';
import { setUiGridWasmAssetBase } from './ui-grid.wasm-path';

// Records which WASM entry points the bridge reaches while every call still
// executes the real wasm-bindgen export from the pinned package.
const wasmInvocationLog: string[] = [];

function recordWasmInvocations(module: object): object {
  return new Proxy(module, {
    get(target, property) {
      const value = Reflect.get(target, property) as unknown;
      if (typeof value !== 'function') {
        return value;
      }

      return (...args: unknown[]) => {
        wasmInvocationLog.push(String(property));
        return Reflect.apply(value as (...inner: unknown[]) => unknown, target, args);
      };
    },
  });
}

async function loadRealWasmPackage(): Promise<object> {
  const module = await import('@ornery/ui-grid-wasm/bundler');
  return recordWasmInvocations(module as unknown as object);
}

function makeRows(count: number): GridRow[] {
  return Array.from(
    { length: count },
    (_, index) => new GridRow(`r${index}`, { id: `r${index}`, value: index }, index),
  );
}

const baseOptions: GridOptions = { id: 'g', data: [], columnDefs: [] };
const paginatedOptions: GridOptions = {
  ...baseOptions,
  enablePagination: true,
  paginationPageSize: 25,
};

const sortColumns: GridColumnDef[] = [{ name: 'name' }, { name: 'revenue', type: 'number' }];

function makeSortRows(): GridRow[] {
  return [
    new GridRow('r1', { id: 'r1', name: 'Charlie', revenue: 200 }, 0),
    new GridRow('r2', { id: 'r2', name: 'alpha', revenue: 100 }, 1),
    new GridRow('r3', { id: 'r3', name: 'Beta', revenue: 300 }, 2),
  ];
}

function savedStateContext() {
  return {
    columnOrder: ['name', 'revenue', 'team'],
    activeFilters: { name: 'a' },
    sortState: { columnName: 'name', direction: SORT_DIRECTIONS.desc } as SortState,
    groupByColumns: ['team'],
    currentPage: 3,
    pageSize: 25,
    totalItems: 100,
    expandedRows: { r1: true },
    expandedTreeRows: { r1: false },
    pinnedColumns: { name: 'left' as const },
  };
}

describe('grid.core.wasm-bridge with the real @ornery/ui-grid-wasm package', () => {
  beforeAll(async () => {
    setUiGridWasmAssetBase(null);
    setUiGridWasmPackageLoader(loadRealWasmPackage);
    const ready = await initWasmCore();
    if (!ready) {
      throw new Error(
        'The pinned @ornery/ui-grid-wasm package did not initialize; these bridge tests require the real WASM binary.',
      );
    }
  });

  afterAll(() => {
    clearWasmCoreModule();
    setUiGridWasmPackageLoader(null);
    setUiGridWasmAssetBase(null);
  });

  describe('initialization', () => {
    it('initializes the pinned WASM package and reports the ready state', async () => {
      expect(isWasmReady()).toBe(true);
      expect(getWasmCoreInitializationState()).toBe('ready');
      await expect(initWasmCore()).resolves.toBe(true);

      const wasmPackage = await import('@ornery/ui-grid-wasm/bundler');
      expect(wasmPackage.version()).toMatch(/^\d+\.\d+\.\d+/);
    });

    it('reports loading while the real package import is in flight, then ready', async () => {
      clearWasmCoreModule();
      expect(isWasmReady()).toBe(false);
      expect(getWasmCoreInitializationState()).toBe('idle');

      const pending = initWasmCore();
      expect(getWasmCoreInitializationState()).toBe('loading');

      await expect(pending).resolves.toBe(true);
      expect(getWasmCoreInitializationState()).toBe('ready');
      expect(isWasmReady()).toBe(true);
    });
  });

  describe('row state', () => {
    it('toggles row expansion through WASM and leaves the caller map untouched', () => {
      const expandedRows: Readonly<Record<string, boolean>> = { r1: true };
      const start = wasmInvocationLog.length;

      const result = toggleGridRowExpanded(expandedRows, 'r2');

      expect(result).toEqual(tsRowState.toggleGridRowExpanded(expandedRows, 'r2'));
      expect(result).toEqual({ expanded: true, nextExpandedRows: { r1: true, r2: true } });
      expect(result.nextExpandedRows).not.toBe(expandedRows);
      expect(expandedRows).toEqual({ r1: true });
      expect(wasmInvocationLog.slice(start)).toContain('toggle_grid_row_expanded_js');
    });

    it('collapses an expanded row and agrees with the TypeScript engine on "all expanded"', () => {
      const rows = [new GridRow('r1', { id: 'r1' }, 0), new GridRow('r2', { id: 'r2' }, 1)];
      const expandedRows: Readonly<Record<string, boolean>> = { r1: true, r2: true };
      const start = wasmInvocationLog.length;

      expect(toggleGridRowExpanded(expandedRows, 'r1')).toEqual({
        expanded: false,
        nextExpandedRows: { r1: false, r2: true },
      });
      expect(areAllGridRowsExpanded(rows, expandedRows)).toBe(true);
      expect(areAllGridRowsExpanded(rows, expandedRows)).toBe(
        tsRowState.areAllGridRowsExpanded(rows, expandedRows),
      );
      expect(areAllGridRowsExpanded(rows, { r1: true })).toBe(false);
      expect(areAllGridRowsExpanded(rows, { r1: true })).toBe(
        tsRowState.areAllGridRowsExpanded(rows, { r1: true }),
      );
      expect(wasmInvocationLog.slice(start)).toEqual(
        expect.arrayContaining(['are_all_grid_rows_expanded_js']),
      );
    });

    it('toggles tree-view expansion without mutating the caller map', () => {
      const expandedTreeRows: Readonly<Record<string, boolean>> = { r1: true };
      const start = wasmInvocationLog.length;

      const result = toggleGridTreeRowExpanded(expandedTreeRows, 'r1');

      expect(result).toEqual(tsRowState.toggleGridTreeRowExpanded(expandedTreeRows, 'r1'));
      expect(result).toEqual({ expanded: false, nextExpandedTreeRows: { r1: false } });
      expect(expandedTreeRows).toEqual({ r1: true });
      expect(wasmInvocationLog.slice(start)).toContain('toggle_grid_tree_row_expanded_js');
    });

    it('adds and clears invisible reasons through WASM without sharing nested arrays', () => {
      const hiddenRowReasons: Readonly<Record<string, readonly string[]>> = { r1: ['group:team'] };
      const start = wasmInvocationLog.length;

      const added = addGridRowInvisibleReason(hiddenRowReasons, 'r1', 'filter:name');
      expect(added).toEqual(
        tsRowState.addGridRowInvisibleReason(hiddenRowReasons, 'r1', 'filter:name'),
      );
      expect(added).toEqual({ r1: ['group:team', 'filter:name'] });
      expect(hiddenRowReasons).toEqual({ r1: ['group:team'] });
      expect(added['r1']).not.toBe(hiddenRowReasons['r1']);

      const duplicate = addGridRowInvisibleReason(hiddenRowReasons, 'r1', 'group:team');
      expect(duplicate).toEqual({ r1: ['group:team'] });

      const removed = clearGridRowInvisibleReason(added, 'r1', 'filter:name');
      expect(removed).toEqual(tsRowState.clearGridRowInvisibleReason(added, 'r1', 'filter:name'));
      expect(removed).toEqual({ r1: ['group:team'] });

      const cleared = clearGridRowInvisibleReason({ r1: ['filter:name'] }, 'r1', 'filter:name');
      expect(cleared).toEqual(
        tsRowState.clearGridRowInvisibleReason({ r1: ['filter:name'] }, 'r1', 'filter:name'),
      );
      expect(cleared).toEqual({});

      expect(wasmInvocationLog.slice(start)).toEqual(
        expect.arrayContaining([
          'add_grid_row_invisible_reason_js',
          'clear_grid_row_invisible_reason_js',
        ]),
      );
    });
  });

  describe('pagination', () => {
    it('returns the requested page slice through WASM and preserves the caller row list', () => {
      const rows = makeRows(10);
      const idsBefore = rows.map((row) => row.id);
      const firstRow = rows[0];
      const start = wasmInvocationLog.length;

      const page2 = paginateGridRows(rows, paginatedOptions, 2, 3, 10);
      const tsPage2 = tsPagination.paginateGridRows(rows, paginatedOptions, 2, 3, 10);

      expect(page2.map((row) => row.id)).toEqual(['r3', 'r4', 'r5']);
      expect(page2.map((row) => row.id)).toEqual(tsPage2.map((row) => row.id));
      expect(page2.map((row) => row.entity)).toEqual(tsPage2.map((row) => row.entity));

      const lastPage = paginateGridRows(rows, paginatedOptions, 4, 3, 10);
      expect(lastPage.map((row) => row.id)).toEqual(['r9']);

      expect(rows.map((row) => row.id)).toEqual(idsBefore);
      expect(rows[0]).toBe(firstRow);
      expect(wasmInvocationLog.slice(start)).toContain('paginate_grid_rows_js');
    });

    it('keeps every row for unpaginated and externally paginated options', () => {
      const rows = makeRows(4);
      const externalOptions: GridOptions = {
        ...baseOptions,
        enablePagination: true,
        useExternalPagination: true,
      };

      const unpaginated = paginateGridRows(rows, baseOptions, 1, 2, 4);
      const external = paginateGridRows(rows, externalOptions, 1, 2, 4);

      expect(unpaginated.map((row) => row.id)).toEqual(['r0', 'r1', 'r2', 'r3']);
      expect(unpaginated.map((row) => row.id)).toEqual(
        tsPagination.paginateGridRows(rows, baseOptions, 1, 2, 4).map((row) => row.id),
      );
      expect(external.map((row) => row.id)).toEqual(['r0', 'r1', 'r2', 'r3']);
      expect(external.map((row) => row.id)).toEqual(
        tsPagination.paginateGridRows(rows, externalOptions, 1, 2, 4).map((row) => row.id),
      );
    });

    it('computes virtual windows and page bounds exactly like the TypeScript engine', () => {
      const request = {
        itemCount: 100,
        itemSize: 44,
        viewportHeight: 400,
        scrollTop: 500,
        overscan: 5,
      };
      const start = wasmInvocationLog.length;

      expect(calculateVirtualWindow(request)).toEqual(tsPagination.calculateVirtualWindow(request));
      expect(seekGridPage(3, 5)).toBe(3);
      expect(seekGridPage(3, 5)).toBe(tsPagination.seekGridPage(3, 5));
      expect(seekGridPage(10, 5)).toBe(5);
      expect(seekGridPage(10, 5)).toBe(tsPagination.seekGridPage(10, 5));
      expect(resolveGridPageSize(25)).toBe(25);
      expect(resolveGridPageSize(0)).toBe(tsPagination.resolveGridPageSize(0));
      expect(wasmInvocationLog.slice(start)).toEqual(
        expect.arrayContaining([
          'calculate_virtual_window_js',
          'seek_grid_page_js',
          'resolve_grid_page_size_js',
        ]),
      );
    });
  });

  it('returns live child rows and correct expansion states with real WASM', () => {
    const parent = new GridRow('p', { name: 'Parent' }, 0);
    const child = new GridRow('c', { name: 'Child' }, 1);
    parent.hasChildren = true;
    child.parentId = 'p';
    const rows = [parent, child];
    expect(expandAllGridRows(rows)).toEqual(tsRowState.expandAllGridRows(rows));
    expect(expandAllGridTreeRows(rows)).toEqual({ p: true });
    expect(setGridTreeRowExpanded({}, 'p', true)).toEqual({ p: true });
    expect(getGridTreeRowChildren(rows, 'p')[0]).toBe(child);
  });

  it('resolves toggle labels and the primary column with real WASM', () => {
    const labels = { ...tsViewmodel.resolveGridLabels() };
    expect(gridTreeToggleLabel(true, labels)).toBe(tsViewmodel.gridTreeToggleLabel(true, labels));
    expect(gridExpandToggleLabel(false, labels)).toBe(tsViewmodel.gridExpandToggleLabel(false, labels));
    const columns = [{ name: 'first' }, { name: 'second' }];
    expect(isGridPrimaryColumn(columns, columns[0])).toBe(true);
    expect(isGridPrimaryColumn(columns, columns[1])).toBe(false);
  });

  describe('tree row identity and filter state', () => {
    it('builds live rows from the supplied records and identity callback', () => {
      const data = [{ id: 'parent', name: 'Parent', children: [{ id: 'child', name: 'Match' }] }];
      const options: GridOptions = { id: 'tree', data, columnDefs: [{ name: 'name' }], enableTreeView: true, rowIdentity: row => String(row['id']) };
      const rows = buildGridRows(options, 44, {}, {});
      expect(rows.map(row => row.id)).toEqual(['parent', 'child']);
      expect(rows[0]).toBeInstanceOf(GridRow);
      expect(rows[0].entity).toBe(data[0]);
    });

    it('retains live row objects and updates filter reasons during tree filtering', () => {
      const data = [{ id: 'parent', name: 'Parent', children: [{ id: 'child', name: 'Match' }, { id: 'other', name: 'Other' }] }];
      const options: GridOptions = { id: 'tree', data, columnDefs: [{ name: 'name' }], enableTreeView: true, rowIdentity: row => String(row['id']) };
      const rows = tsTree.buildGridRows(options, 44, {}, {});
      const result = filterAndFlattenGridTreeRows(rows, options.columnDefs, options, { name: 'Match' }, { parent: true }, { columnName: null, direction: SORT_DIRECTIONS.none });
      expect(result).toEqual([rows[0], rows[1]]);
      expect(result[0]).toBe(rows[0]);
      expect(result[1]).toBe(rows[1]);
      expect(rows[2].invisibleReasons.has('filter:name')).toBe(true);
    });
  });

  describe('sorting', () => {
    it('preserves the original row instances when sorting and paginating', () => {
      const rows = makeSortRows();
      const sorted = sortGridRows(rows, sortColumns, baseOptions, { columnName: 'name', direction: SORT_DIRECTIONS.asc });
      for (const row of sorted) expect(rows.find(original => original.id === row.id)).toBe(row);
      const paged = paginateGridRows(rows, paginatedOptions, 1, 2, rows.length);
      expect(paged[0]).toBe(rows[0]);
      expect(paged[1]).toBe(rows[1]);
    });

    it('preserves distinct rows when identities are duplicated', () => {
      const first = new GridRow('duplicate', { name: 'B' }, 0);
      const second = new GridRow('duplicate', { name: 'A' }, 1);
      const sorted = sortGridRows([first, second], [{ name: 'name' }], baseOptions, { columnName: 'name', direction: SORT_DIRECTIONS.asc });
      expect(sorted).toEqual([second, first]);
      expect(sorted[0]).toBe(second);
      expect(sorted[1]).toBe(first);
    });

    it('sorts through WASM with the same order as the TypeScript engine', () => {
      const rows = makeSortRows();
      const idsBefore = rows.map((row) => row.id);
      const start = wasmInvocationLog.length;
      const cases: SortState[] = [
        { columnName: 'name', direction: SORT_DIRECTIONS.asc },
        { columnName: 'name', direction: SORT_DIRECTIONS.desc },
        { columnName: 'revenue', direction: SORT_DIRECTIONS.asc },
        { columnName: 'revenue', direction: SORT_DIRECTIONS.desc },
        { columnName: 'name', direction: SORT_DIRECTIONS.none },
      ];

      for (const sortState of cases) {
        expect(sortGridRows(rows, sortColumns, baseOptions, sortState).map((row) => row.id)).toEqual(
          tsSorting.sortGridRows(rows, sortColumns, baseOptions, sortState).map((row) => row.id),
        );
      }

      expect(
        sortGridRows(rows, sortColumns, baseOptions, {
          columnName: 'name',
          direction: SORT_DIRECTIONS.asc,
        }).map((row) => row.id),
      ).toEqual(['r2', 'r3', 'r1']);
      expect(
        sortGridRows(rows, sortColumns, baseOptions, {
          columnName: 'revenue',
          direction: SORT_DIRECTIONS.desc,
        }).map((row) => row.id),
      ).toEqual(['r3', 'r1', 'r2']);

      expect(rows.map((row) => row.id)).toEqual(idsBefore);
      expect(wasmInvocationLog.slice(start)).toContain('sort_grid_rows_js');
    });

    it('builds sort state through WASM like the TypeScript engine', () => {
      const start = wasmInvocationLog.length;

      expect(buildGridSortState('name')).toEqual(tsIdentity.buildGridSortState('name'));
      expect(buildGridSortState('revenue', SORT_DIRECTIONS.desc)).toEqual(
        tsIdentity.buildGridSortState('revenue', SORT_DIRECTIONS.desc),
      );
      expect(buildGridSortState('revenue', SORT_DIRECTIONS.desc)).toEqual({
        columnName: 'revenue',
        direction: 'desc',
      });
      expect(wasmInvocationLog.slice(start)).toContain('build_grid_sort_state_js');
    });

    it('routes callback columns to the TypeScript sorter instead of WASM', () => {
      const algorithm = vi.fn((left: unknown, right: unknown) =>
        String(right).localeCompare(String(left)),
      );
      const columns: GridColumnDef[] = [{ name: 'name', sortingAlgorithm: algorithm }];
      const rows = makeSortRows();
      const sortState: SortState = { columnName: 'name', direction: SORT_DIRECTIONS.asc };
      const start = wasmInvocationLog.length;

      const result = sortGridRows(rows, columns, baseOptions, sortState);

      expect(algorithm).toHaveBeenCalled();
      expect(result.map((row) => row.id)).toEqual(
        tsSorting.sortGridRows(rows, columns, baseOptions, sortState).map((row) => row.id),
      );
      expect(result.map((row) => row.id)).toEqual(['r1', 'r3', 'r2']);
      expect(wasmInvocationLog.slice(start)).not.toContain('sort_grid_rows_js');
    });

    it('routes valueGetter columns to the TypeScript sorter instead of WASM', () => {
      const columns: GridColumnDef[] = [
        { name: 'name', valueGetter: (row) => String(row['name']).length },
      ];
      const rows = makeSortRows();
      const sortState: SortState = { columnName: 'name', direction: SORT_DIRECTIONS.asc };
      const start = wasmInvocationLog.length;

      const result = sortGridRows(rows, columns, baseOptions, sortState);

      expect(result.map((row) => row.id)).toEqual(
        tsSorting.sortGridRows(rows, columns, baseOptions, sortState).map((row) => row.id),
      );
      expect(result.map((row) => row.id)).toEqual(['r3', 'r2', 'r1']);
      expect(wasmInvocationLog.slice(start)).not.toContain('sort_grid_rows_js');
    });
  });

  describe('pinning', () => {
    it('builds and updates pinned column state through WASM without mutating the caller state', () => {
      const columns: GridColumnDef[] = [
        { name: 'name', pinnedLeft: true },
        { name: 'revenue', pinnedRight: true },
        { name: 'team' },
      ];
      const start = wasmInvocationLog.length;

      const initial = buildInitialPinnedState(columns);
      expect(initial).toEqual(tsPinning.buildInitialPinnedState(columns));
      expect(initial).toEqual({ name: 'left', revenue: 'right' });

      const current: Readonly<Record<string, 'left' | 'right'>> = { name: 'left' };
      const pinned = pinColumnState(current, 'team', 'left');
      expect(pinned).toEqual(tsPinning.pinColumnState(current, 'team', 'left'));
      expect(pinned).toEqual({ name: 'left', team: 'left' });
      expect(pinned).not.toBe(current);
      expect(current).toEqual({ name: 'left' });

      const unpinned = pinColumnState(pinned, 'name', 'none');
      expect(unpinned).toEqual(tsPinning.pinColumnState(pinned, 'name', 'none'));
      expect(unpinned).toEqual({ team: 'left' });

      expect(getColumnPinDirection(pinned, { name: 'team' })).toBe('left');
      expect(getColumnPinDirection(pinned, { name: 'team' })).toBe(
        tsPinning.getColumnPinDirection(pinned, { name: 'team' }),
      );
      expect(getColumnPinDirection(pinned, { name: 'revenue' })).toBe('none');

      expect(wasmInvocationLog.slice(start)).toEqual(
        expect.arrayContaining([
          'build_initial_pinned_state_js',
          'pin_column_state_js',
          'get_column_pin_direction_js',
        ]),
      );
    });

    it('computes pinned offsets through WASM as calc() strings like the TypeScript engine', () => {
      const visibleColumns: GridColumnDef[] = [
        { name: 'a', width: '80px' },
        { name: 'b', width: '120px' },
        { name: 'c', width: '100px' },
      ];
      const leftPinned: Readonly<Record<string, 'left' | 'right'>> = { a: 'left', b: 'left' };
      const rightPinned: Readonly<Record<string, 'left' | 'right'>> = { b: 'right', c: 'right' };
      const start = wasmInvocationLog.length;

      expect(computePinnedOffset(visibleColumns, leftPinned, { name: 'b' })).toEqual(
        tsPinning.computePinnedOffset(visibleColumns, leftPinned, { name: 'b' }),
      );
      expect(computePinnedOffset(visibleColumns, leftPinned, { name: 'b' })).toEqual({
        side: 'left',
        offset: 'calc(80px)',
      });
      expect(computePinnedOffset(visibleColumns, rightPinned, { name: 'b' })).toEqual(
        tsPinning.computePinnedOffset(visibleColumns, rightPinned, { name: 'b' }),
      );
      expect(computePinnedOffset(visibleColumns, rightPinned, { name: 'b' })).toEqual({
        side: 'right',
        offset: 'calc(100px)',
      });
      expect(computePinnedOffset(visibleColumns, rightPinned, { name: 'a' })).toBeNull();
      expect(wasmInvocationLog.slice(start)).toContain('compute_pinned_offset_js');
    });
  });

  describe('saved state', () => {
    it('serializes saved state through WASM exactly like the TypeScript engine', () => {
      const context = savedStateContext();
      const start = wasmInvocationLog.length;

      const state = buildGridSavedState(context);

      expect(state).toEqual(tsState.buildGridSavedState(context));
      expect(state).toEqual({
        columnOrder: ['name', 'revenue', 'team'],
        filters: { name: 'a' },
        sort: { columnName: 'name', direction: 'desc' },
        grouping: ['team'],
        pagination: { paginationCurrentPage: 3, paginationPageSize: 25 },
        expandable: { r1: true },
        treeView: { r1: false },
        pinning: { name: 'left' },
      });
      expect(context.columnOrder).toEqual(['name', 'revenue', 'team']);
      expect(context.expandedRows).toEqual({ r1: true });
      expect(context.pinnedColumns).toEqual({ name: 'left' });
      expect(wasmInvocationLog.slice(start)).toContain('build_grid_saved_state_js');
    });

    it('omits pinning from saved state when the caller holds no pinned columns', () => {
      const context = { ...savedStateContext(), pinnedColumns: undefined };

      const state = buildGridSavedState(context);

      expect(state).toEqual(tsState.buildGridSavedState(context));
      expect(state.pinning).toBeUndefined();
    });

    it('normalizes fractional and string pagination like the TypeScript engine', () => {
      const state = { pagination: { paginationCurrentPage: '4.7', paginationPageSize: 25.6 } } as unknown as GridSavedState;
      expect(normalizeGridSavedState(state)).toEqual(tsState.normalizeGridSavedState(state));
      expect(normalizeGridSavedState(state).pagination).toEqual({ paginationCurrentPage: 4, paginationPageSize: 25 });
    });

    it('normalizes the saved state it just built without changing any value', () => {
      const context = savedStateContext();
      const start = wasmInvocationLog.length;

      const built = buildGridSavedState(context);
      const normalized = normalizeGridSavedState(built);

      expect(normalized).toEqual(built);
      expect(normalized).toEqual(
        tsState.normalizeGridSavedState(tsState.buildGridSavedState(context)),
      );
      expect(wasmInvocationLog.slice(start)).toEqual(
        expect.arrayContaining(['build_grid_saved_state_js', 'normalize_grid_saved_state_js']),
      );
    });

    it('normalizes persisted saved state through WASM and rejects unsafe keys', () => {
      const state = JSON.parse(
        JSON.stringify({
          columnOrder: ['name', '__proto__', 42, 'revenue'],
          filters: { name: 'a', constructor: 'blocked', bad: 5 },
          sort: { columnName: 'prototype', direction: 'sideways' },
          grouping: ['team', 'prototype'],
          pagination: { paginationCurrentPage: 0, paginationPageSize: 0 },
          expandable: { r1: true, r2: 'yes', constructor: true },
          treeView: { r1: false },
          pinning: { name: 'left', revenue: 'middle', prototype: 'left' },
        }),
      ) as GridSavedState;
      const start = wasmInvocationLog.length;

      const normalized = normalizeGridSavedState(state);

      expect(normalized).toEqual(tsState.normalizeGridSavedState(state));
      expect(normalized.columnOrder).toEqual(['name', 'revenue']);
      expect(normalized.filters).toEqual({ name: 'a' });
      expect(normalized.sort).toEqual({ columnName: null, direction: 'none' });
      expect(normalized.grouping).toEqual(['team']);
      expect(normalized.pagination).toEqual({
        paginationCurrentPage: 1,
        paginationPageSize: 0,
      });
      expect(normalized.expandable).toEqual({ r1: true });
      expect(normalized.treeView).toEqual({ r1: false });
      expect(normalized.pinning).toEqual({ name: 'left' });
      expect(wasmInvocationLog.slice(start)).toContain('normalize_grid_saved_state_js');
    });

    it('routes the saved-state guards through the real WASM engine', () => {
      const start = wasmInvocationLog.length;

      expect(isSafeStateKey('__proto__')).toBe(false);
      expect(isSafeStateKey('name')).toBe(true);
      expect(normalizeBooleanMap({ r1: true, r2: 'yes', constructor: true })).toEqual({
        r1: true,
      });
      expect(normalizeBooleanMap({ r1: true, r2: 'yes' })).toEqual(
        tsState.normalizeBooleanMap({ r1: true, r2: 'yes' }),
      );
      expect(sanitizeDownloadFilename('my grid/2024.csv')).toBe(
        tsState.sanitizeDownloadFilename('my grid/2024.csv'),
      );
      expect(sanitizeDownloadFilename('my grid/2024.csv')).toBe('my_grid_2024.csv');
      expect(wasmInvocationLog.slice(start)).toEqual(
        expect.arrayContaining([
          'is_safe_state_key_js',
          'normalize_boolean_map_js',
          'sanitize_download_filename_js',
        ]),
      );
    });
  });

  describe('TypeScript fallback', () => {
    it('keeps the same public outcomes when the WASM engine is cleared', async () => {
      clearWasmCoreModule();
      expect(isWasmReady()).toBe(false);
      const start = wasmInvocationLog.length;

      try {
        const rows = makeSortRows();
        const sortState: SortState = { columnName: 'name', direction: SORT_DIRECTIONS.asc };

        expect(sortGridRows(rows, sortColumns, baseOptions, sortState).map((row) => row.id)).toEqual(
          tsSorting.sortGridRows(rows, sortColumns, baseOptions, sortState).map((row) => row.id),
        );
        expect(paginateGridRows(rows, paginatedOptions, 1, 2, 3).map((row) => row.id)).toEqual(
          tsPagination.paginateGridRows(rows, paginatedOptions, 1, 2, 3).map((row) => row.id),
        );
        expect(toggleGridRowExpanded({ r1: true }, 'r2')).toEqual(
          tsRowState.toggleGridRowExpanded({ r1: true }, 'r2'),
        );
        expect(pinColumnState({ name: 'left' }, 'team', 'left')).toEqual(
          tsPinning.pinColumnState({ name: 'left' }, 'team', 'left'),
        );

        const context = savedStateContext();
        expect(buildGridSavedState(context)).toEqual(tsState.buildGridSavedState(context));

        expect(wasmInvocationLog.slice(start)).toEqual([]);
      } finally {
        await expect(initWasmCore()).resolves.toBe(true);
      }

      expect(getWasmCoreInitializationState()).toBe('ready');
    });
  });
});

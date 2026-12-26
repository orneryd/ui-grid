import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FILTER_CONDITIONS, SORT_DIRECTIONS } from '@ornery/ui-grid-core';
import type {
  DisplayItem,
  GridColumnDef,
  GridOptions,
  SortDirection,
  UiGridApi,
} from '@ornery/ui-grid-core';
import { useGridState } from './useGridState';

const gridData = [
  { id: 'r1', name: 'Gamma', status: 'Pilot', revenue: 300 },
  { id: 'r2', name: 'alpha', status: 'Active', revenue: 100 },
  { id: 'r3', name: 'Beta', status: 'Active', revenue: 200 },
  { id: 'r4', name: 'delta', status: 'Pilot', revenue: 400 },
];

function createOptions(overrides: Partial<GridOptions> = {}): GridOptions {
  return {
    id: 'state-spec-grid',
    data: gridData,
    rowIdentity: (row) => String(row['id']),
    enableSorting: true,
    enableFiltering: true,
    enableGrouping: true,
    columnDefs: [{ name: 'name' }, { name: 'status' }, { name: 'revenue' }],
    ...overrides,
  };
}

function renderGridState(options: GridOptions) {
  const apiRef: { current: UiGridApi | null } = { current: null };
  const rendered = renderHook(
    ({ gridOptions }: { gridOptions: GridOptions }) =>
      useGridState(gridOptions, (api) => {
        apiRef.current = api;
      }),
    { initialProps: { gridOptions: options } },
  );

  return {
    result: rendered.result,
    rerender: rendered.rerender,
    getApi: (): UiGridApi => {
      if (!apiRef.current) throw new Error('grid api was not registered');
      return apiRef.current;
    },
    rowIds: (): string[] => rendered.result.current.pipeline.visibleRows.map((row) => row.id),
  };
}

function findColumn(columns: readonly GridColumnDef[], name: string): GridColumnDef {
  const column = columns.find((candidate) => candidate.name === name);
  if (!column) throw new Error(`Expected visible column "${name}"`);
  return column;
}

function describeItems(items: readonly DisplayItem[]): string[] {
  return items.map((item) =>
    item.kind === 'group'
      ? `group:${item.id}:${item.count}:${item.collapsed ? 'collapsed' : 'expanded'}`
      : `row:${item.id}`,
  );
}

function groupAt(items: readonly DisplayItem[], index: number): Extract<DisplayItem, { kind: 'group' }> {
  const item = items[index];
  if (!item || item.kind !== 'group') throw new Error(`Expected a group item at index ${index}`);
  return item;
}

describe('useGridState state operations', () => {
  it('builds the initial pipeline from the supplied data and registers the grid api', () => {
    const grid = renderGridState(createOptions());

    expect(grid.getApi()).toBe(grid.result.current.gridApi);
    expect(grid.result.current.totalRows).toBe(4);
    expect(grid.result.current.visibleRowCount).toBe(4);
    expect(grid.rowIds()).toEqual(['r1', 'r2', 'r3', 'r4']);
    expect(grid.result.current.virtualizationEnabled).toBe(false);
    expect(describeItems(grid.result.current.displayItems)).toEqual([
      'row:r1',
      'row:r2',
      'row:r3',
      'row:r4',
    ]);
    expect(grid.result.current.paginationSummary()).toBe('1-4 of 4');
    expect(grid.result.current.showPaginationControls()).toBe(false);
    expect(grid.getApi().core.getVisibleRows().map((row) => row.id)).toEqual([
      'r1',
      'r2',
      'r3',
      'r4',
    ]);
  });

  it('cycles a column through ascending, descending and unsorted with case-insensitive ordering', () => {
    const grid = renderGridState(createOptions());
    const sortEvents: Array<[string | null, SortDirection]> = [];
    act(() => {
      grid.getApi().core.on.sortChanged((columnName, direction) => {
        sortEvents.push([columnName, direction]);
      });
    });

    const nameColumn = findColumn(grid.result.current.visibleColumns, 'name');

    act(() => grid.result.current.toggleSort(nameColumn));
    expect(grid.result.current.sortState).toEqual({
      columnName: 'name',
      direction: SORT_DIRECTIONS.asc,
    });
    expect(grid.rowIds()).toEqual(['r2', 'r3', 'r4', 'r1']);

    act(() => grid.result.current.toggleSort(nameColumn));
    expect(grid.result.current.sortState).toEqual({
      columnName: 'name',
      direction: SORT_DIRECTIONS.desc,
    });
    expect(grid.rowIds()).toEqual(['r1', 'r4', 'r3', 'r2']);

    act(() => grid.result.current.toggleSort(nameColumn));
    expect(grid.result.current.sortState).toEqual({
      columnName: null,
      direction: SORT_DIRECTIONS.none,
    });
    expect(grid.rowIds()).toEqual(['r1', 'r2', 'r3', 'r4']);

    expect(sortEvents).toEqual([
      ['name', SORT_DIRECTIONS.asc],
      ['name', SORT_DIRECTIONS.desc],
      [null, SORT_DIRECTIONS.none],
    ]);
  });

  it('honours the declarative sort supplied through the column definitions', () => {
    const grid = renderGridState(
      createOptions({
        columnDefs: [
          { name: 'name' },
          { name: 'status' },
          { name: 'revenue', sort: { direction: SORT_DIRECTIONS.desc } },
        ],
      }),
    );

    expect(grid.result.current.sortState).toEqual({
      columnName: 'revenue',
      direction: SORT_DIRECTIONS.desc,
    });
    expect(grid.rowIds()).toEqual(['r4', 'r1', 'r3', 'r2']);
  });

  it('ignores sort and grouping actions when the options disable them', () => {
    const grid = renderGridState(createOptions({ enableSorting: false, enableGrouping: false }));
    const nameColumn = findColumn(grid.result.current.visibleColumns, 'name');
    const statusColumn = findColumn(grid.result.current.visibleColumns, 'status');

    expect(grid.result.current.isColumnSortable(nameColumn)).toBe(false);
    expect(grid.result.current.isGroupingEnabled()).toBe(false);

    act(() => grid.result.current.toggleSort(nameColumn));
    act(() => grid.result.current.toggleGrouping(statusColumn));

    expect(grid.result.current.sortState).toEqual({
      columnName: null,
      direction: SORT_DIRECTIONS.none,
    });
    expect(grid.result.current.groupByColumns).toEqual([]);
    expect(grid.rowIds()).toEqual(['r1', 'r2', 'r3', 'r4']);
    expect(describeItems(grid.result.current.displayItems)).toEqual([
      'row:r1',
      'row:r2',
      'row:r3',
      'row:r4',
    ]);
  });

  it('filters with case-insensitive substring matching and clears filters', () => {
    const grid = renderGridState(createOptions());
    const statusColumn = findColumn(grid.result.current.visibleColumns, 'status');

    expect(grid.result.current.filterValue('status')).toBe('');

    act(() => grid.result.current.updateFilter('status', 'active'));
    expect(grid.result.current.activeFilters).toEqual({ status: 'active' });
    expect(grid.result.current.filterValue('status')).toBe('active');
    expect(grid.result.current.totalRows).toBe(2);
    expect(grid.result.current.visibleRowCount).toBe(2);
    expect(grid.rowIds()).toEqual(['r2', 'r3']);
    expect(grid.result.current.paginationSummary()).toBe('1-2 of 2');
    expect(grid.result.current.isFilterInputDisabled(statusColumn)).toBe(false);

    act(() => grid.result.current.updateFilter('name', 'et'));
    expect(grid.result.current.activeFilters).toEqual({ status: 'active', name: 'et' });
    expect(grid.rowIds()).toEqual(['r3']);

    act(() => grid.result.current.clearAllFilters());
    expect(grid.result.current.activeFilters).toEqual({});
    expect(grid.result.current.totalRows).toBe(4);
    expect(grid.rowIds()).toEqual(['r1', 'r2', 'r3', 'r4']);
  });

  it('applies column filter conditions against real numeric values', () => {
    const grid = renderGridState(
      createOptions({
        columnDefs: [
          { name: 'name' },
          { name: 'status' },
          { name: 'revenue', filter: { condition: FILTER_CONDITIONS.greaterThan } },
        ],
      }),
    );

    act(() => grid.result.current.updateFilter('revenue', '250'));
    expect(grid.rowIds()).toEqual(['r1', 'r4']);

    act(() => grid.result.current.updateFilter('revenue', '100'));
    expect(grid.rowIds()).toEqual(['r1', 'r3', 'r4']);
  });

  it('filters through the grid api and raises filterChanged with the new filter map', async () => {
    const grid = renderGridState(createOptions());
    const filterEvents: Array<Record<string, string>> = [];
    act(() => {
      grid.getApi().core.on.filterChanged((filters) => filterEvents.push(filters));
    });

    await act(async () => {
      grid.getApi().core.setFilter('status', 'Pilot');
      await Promise.resolve();
    });

    expect(grid.result.current.activeFilters).toEqual({ status: 'Pilot' });
    expect(grid.rowIds()).toEqual(['r1', 'r4']);
    expect(filterEvents).toEqual([{ status: 'Pilot' }]);
  });

  it('keeps consecutive filters and resets saved pagination through the API', async () => {
    const grid = renderGridState(createOptions({ enablePagination: true, paginationPageSize: 2 }));
    act(() => grid.result.current.nextPage());
    await act(async () => {
      grid.getApi().core.setFilter('status', 'Active');
      grid.getApi().core.setFilter('name', 'alpha');
      await Promise.resolve();
    });
    expect(grid.result.current.activeFilters).toEqual({ status: 'Active', name: 'alpha' });
    expect(grid.rowIds()).toEqual(['r2']);
    expect(grid.getApi().saveState.save().pagination?.paginationCurrentPage).toBe(1);
    await act(async () => {
      grid.getApi().core.clearAllFilters();
      await Promise.resolve();
    });
    expect(grid.result.current.activeFilters).toEqual({});
  });

  it('raises filterChanged with the filter map just applied by updateFilter', () => {
    const grid = renderGridState(createOptions());
    const filterEvents: Array<Record<string, string>> = [];
    act(() => {
      grid.getApi().core.on.filterChanged((filters) => filterEvents.push(filters));
    });

    act(() => grid.result.current.updateFilter('status', 'Active'));

    expect(grid.result.current.activeFilters).toEqual({ status: 'Active' });
    expect(filterEvents).toEqual([{ status: 'Active' }]);
  });

  it('paginates real rows, clamps page seeks and reports page boundaries', () => {
    const grid = renderGridState(
      createOptions({
        enablePagination: true,
        paginationPageSize: 2,
        paginationPageSizes: [2, 3, 10],
      }),
    );
    const paginationEvents: Array<[number, number]> = [];
    act(() => {
      grid.getApi().pagination.on.paginationChanged((page, pageSize) => {
        paginationEvents.push([page, pageSize]);
      });
    });

    expect(grid.result.current.pageSize).toBe(2);
    expect(grid.result.current.paginationCurrentPage).toBe(1);
    expect(grid.result.current.paginationTotalPages).toBe(2);
    expect(grid.result.current.paginationSelectedPageSize).toBe(2);
    expect(grid.rowIds()).toEqual(['r1', 'r2']);
    expect(grid.result.current.paginationSummary()).toBe('1-2 of 4');
    expect(grid.result.current.showPaginationControls()).toBe(true);
    expect(grid.getApi().pagination.getFirstRowIndex()).toBe(0);
    expect(grid.getApi().pagination.getLastRowIndex()).toBe(1);

    act(() => grid.result.current.nextPage());
    expect(grid.result.current.paginationCurrentPage).toBe(2);
    expect(grid.rowIds()).toEqual(['r3', 'r4']);
    expect(grid.result.current.paginationSummary()).toBe('3-4 of 4');
    expect(grid.getApi().pagination.getFirstRowIndex()).toBe(2);
    expect(grid.getApi().pagination.getLastRowIndex()).toBe(3);

    act(() => grid.result.current.nextPage());
    expect(grid.result.current.paginationCurrentPage).toBe(2);
    expect(grid.rowIds()).toEqual(['r3', 'r4']);

    act(() => grid.result.current.previousPage());
    expect(grid.result.current.paginationCurrentPage).toBe(1);
    expect(grid.rowIds()).toEqual(['r1', 'r2']);

    act(() => grid.getApi().pagination.seek(99));
    expect(grid.result.current.paginationCurrentPage).toBe(2);
    expect(grid.rowIds()).toEqual(['r3', 'r4']);

    act(() => grid.getApi().pagination.seek(0));
    expect(grid.result.current.paginationCurrentPage).toBe(1);

    act(() => grid.result.current.onPageSizeChange('3'));
    expect(grid.result.current.paginationSelectedPageSize).toBe(3);
    expect(grid.result.current.pageSize).toBe(3);
    expect(grid.result.current.paginationCurrentPage).toBe(1);
    expect(grid.result.current.paginationTotalPages).toBe(2);
    expect(grid.rowIds()).toEqual(['r1', 'r2', 'r3']);
    expect(grid.result.current.paginationSummary()).toBe('1-3 of 4');

    act(() => grid.result.current.updateFilter('status', 'Active'));
    expect(grid.result.current.totalRows).toBe(2);
    expect(grid.result.current.paginationCurrentPage).toBe(1);
    expect(grid.result.current.paginationTotalPages).toBe(1);
    expect(grid.rowIds()).toEqual(['r2', 'r3']);
    expect(grid.result.current.paginationSummary()).toBe('1-2 of 2');

    expect(paginationEvents[0]).toEqual([2, 2]);
    expect(paginationEvents.at(-1)).toEqual([1, 3]);
  });

  it('groups rows by a column, collapses and expands groups, then ungroups', () => {
    const grid = renderGridState(createOptions());
    const statusColumn = findColumn(grid.result.current.visibleColumns, 'status');
    const groupingEvents: string[][] = [];
    act(() => {
      grid.getApi().core.on.groupingChanged((grouping) => groupingEvents.push(grouping));
    });

    act(() => grid.result.current.toggleGrouping(statusColumn));
    expect(grid.result.current.groupByColumns).toEqual(['status']);
    expect(describeItems(grid.result.current.displayItems)).toEqual([
      'group:status:Pilot:2:expanded',
      'row:r1',
      'row:r4',
      'group:status:Active:2:expanded',
      'row:r2',
      'row:r3',
    ]);

    const pilotGroup = groupAt(grid.result.current.displayItems, 0);
    expect(pilotGroup).toMatchObject({
      id: 'status:Pilot',
      depth: 0,
      field: 'status',
      label: 'Pilot',
      count: 2,
    });

    act(() => grid.result.current.toggleGroup(pilotGroup));
    expect(grid.result.current.collapsedGroups).toEqual({ 'status:Pilot': true });
    expect(describeItems(grid.result.current.displayItems)).toEqual([
      'group:status:Pilot:2:collapsed',
      'group:status:Active:2:expanded',
      'row:r2',
      'row:r3',
    ]);

    act(() => grid.result.current.toggleGroup(groupAt(grid.result.current.displayItems, 0)));
    expect(describeItems(grid.result.current.displayItems)).toEqual([
      'group:status:Pilot:2:expanded',
      'row:r1',
      'row:r4',
      'group:status:Active:2:expanded',
      'row:r2',
      'row:r3',
    ]);

    act(() => grid.result.current.toggleGrouping(statusColumn));
    expect(grid.result.current.groupByColumns).toEqual([]);
    expect(describeItems(grid.result.current.displayItems)).toEqual([
      'row:r1',
      'row:r2',
      'row:r3',
      'row:r4',
    ]);
    expect(groupingEvents).toEqual([['status'], []]);
  });

  it('builds nested declarative groups and honours startCollapsed', () => {
    const grid = renderGridState(
      createOptions({
        id: 'nested-group-grid',
        grouping: { groupBy: ['status', 'name'] },
      }),
    );

    expect(grid.result.current.groupByColumns).toEqual(['status', 'name']);
    const items = grid.result.current.displayItems;
    expect(describeItems(items)).toEqual([
      'group:status:Pilot:2:expanded',
      'group:status:Pilot|name:Gamma:1:expanded',
      'row:r1',
      'group:status:Pilot|name:delta:1:expanded',
      'row:r4',
      'group:status:Active:2:expanded',
      'group:status:Active|name:alpha:1:expanded',
      'row:r2',
      'group:status:Active|name:Beta:1:expanded',
      'row:r3',
    ]);
    expect(groupAt(items, 0)).toMatchObject({ depth: 0, field: 'status', count: 2 });
    expect(groupAt(items, 1)).toMatchObject({ depth: 1, field: 'name', count: 1 });

    const collapsedGrid = renderGridState(
      createOptions({
        id: 'collapsed-group-grid',
        grouping: { groupBy: ['status', 'name'], startCollapsed: true },
      }),
    );
    expect(describeItems(collapsedGrid.result.current.displayItems)).toEqual([
      'group:status:Pilot:2:collapsed',
      'group:status:Active:2:collapsed',
    ]);
  });

  it('round-trips sort, filters, grouping and pagination through saveState and restore', () => {
    const grid = renderGridState(
      createOptions({
        id: 'saved-state-grid',
        enablePagination: true,
        paginationPageSize: 2,
        paginationPageSizes: [2, 3],
      }),
    );
    const nameColumn = findColumn(grid.result.current.visibleColumns, 'name');
    const statusColumn = findColumn(grid.result.current.visibleColumns, 'status');

    act(() => grid.result.current.updateFilter('status', 'Active'));
    act(() => grid.result.current.toggleSort(nameColumn));
    act(() => grid.result.current.toggleGrouping(statusColumn));

    expect(describeItems(grid.result.current.displayItems)).toEqual([
      'group:status:Active:2:expanded',
      'row:r2',
      'row:r3',
    ]);

    const saved = grid.getApi().saveState.save();
    expect(saved.columnOrder).toEqual(['name', 'status', 'revenue']);
    expect(saved.filters).toEqual({ status: 'Active' });
    expect(saved.sort).toEqual({ columnName: 'name', direction: SORT_DIRECTIONS.asc });
    expect(saved.grouping).toEqual(['status']);
    expect(saved.pagination).toEqual({
      paginationCurrentPage: 1,
      paginationPageSize: 2,
    });

    act(() => grid.result.current.clearAllFilters());
    act(() => grid.result.current.toggleSort(nameColumn));
    act(() => grid.result.current.toggleSort(nameColumn));
    act(() => grid.result.current.toggleGrouping(statusColumn));
    act(() => grid.result.current.onPageSizeChange('3'));
    act(() => grid.result.current.nextPage());

    expect(grid.result.current.activeFilters).toEqual({});
    expect(grid.result.current.sortState).toEqual({
      columnName: null,
      direction: SORT_DIRECTIONS.none,
    });
    expect(grid.result.current.groupByColumns).toEqual([]);
    expect(grid.result.current.paginationCurrentPage).toBe(2);
    expect(grid.rowIds()).toEqual(['r4']);

    const filterEvents: Array<Record<string, string>> = [];
    const groupingEvents: string[][] = [];
    const paginationEvents: Array<[number, number]> = [];
    act(() => {
      grid.getApi().core.on.filterChanged((filters) => filterEvents.push(filters));
      grid.getApi().core.on.groupingChanged((grouping) => groupingEvents.push(grouping));
      grid.getApi().pagination.on.paginationChanged((page, pageSize) => {
        paginationEvents.push([page, pageSize]);
      });
    });

    act(() => grid.getApi().saveState.restore(saved));

    expect(grid.result.current.activeFilters).toEqual({ status: 'Active' });
    expect(grid.result.current.sortState).toEqual({
      columnName: 'name',
      direction: SORT_DIRECTIONS.asc,
    });
    expect(grid.result.current.groupByColumns).toEqual(['status']);
    expect(grid.result.current.paginationCurrentPage).toBe(1);
    expect(grid.result.current.paginationSelectedPageSize).toBe(2);
    expect(grid.result.current.totalRows).toBe(2);
    expect(grid.rowIds()).toEqual(['r2', 'r3']);
    expect(describeItems(grid.result.current.displayItems)).toEqual([
      'group:status:Active:2:expanded',
      'row:r2',
      'row:r3',
    ]);
    expect(filterEvents).toEqual([{ status: 'Active' }]);
    expect(groupingEvents).toEqual([['status']]);
    expect(paginationEvents).toEqual([[1, 2]]);
  });

  it('saves the page that is actually shown after a filter shortens the result set', () => {
    const grid = renderGridState(
      createOptions({
        id: 'filter-page-grid',
        enablePagination: true,
        paginationPageSize: 2,
        paginationPageSizes: [2, 3],
      }),
    );

    act(() => grid.result.current.nextPage());
    expect(grid.result.current.paginationCurrentPage).toBe(2);

    act(() => grid.result.current.updateFilter('status', 'Active'));
    expect(grid.result.current.paginationCurrentPage).toBe(1);
    expect(grid.rowIds()).toEqual(['r2', 'r3']);

    expect(grid.getApi().saveState.save().pagination).toEqual({
      paginationCurrentPage: 1,
      paginationPageSize: 2,
    });
  });

  it('resets interactive state when the grid id changes', () => {
    const grid = renderGridState(createOptions());
    const nameColumn = findColumn(grid.result.current.visibleColumns, 'name');

    act(() => grid.result.current.updateFilter('status', 'Active'));
    act(() => grid.result.current.toggleSort(nameColumn));
    expect(grid.rowIds()).toEqual(['r2', 'r3']);

    grid.rerender({
      gridOptions: createOptions({
        id: 'replacement-grid',
        data: gridData.slice(0, 2),
        enablePagination: true,
        paginationPageSize: 1,
        paginationPageSizes: [1, 2],
        grouping: { groupBy: ['status'] },
      }),
    });

    expect(grid.result.current.activeFilters).toEqual({});
    expect(grid.result.current.sortState).toEqual({
      columnName: null,
      direction: SORT_DIRECTIONS.none,
    });
    expect(grid.result.current.groupByColumns).toEqual(['status']);
    expect(grid.result.current.totalRows).toBe(2);
    expect(grid.result.current.paginationCurrentPage).toBe(1);
    expect(grid.result.current.paginationTotalPages).toBe(2);
    expect(grid.rowIds()).toEqual(['r1']);
    expect(describeItems(grid.result.current.displayItems)).toEqual([
      'group:status:Pilot:1:expanded',
      'row:r1',
    ]);
  });

  it('hides rows through the grid api until every invisibility reason is cleared', () => {
    const grid = renderGridState(createOptions());

    act(() => grid.getApi().core.setRowInvisible('r2', 'policy'));
    expect(grid.rowIds()).toEqual(['r1', 'r3', 'r4']);
    expect(grid.result.current.totalRows).toBe(3);
    expect(grid.getApi().core.getVisibleRows().map((row) => row.id)).toEqual(['r1', 'r3', 'r4']);

    act(() => grid.getApi().core.setRowInvisible('r2', 'user'));
    act(() => grid.getApi().core.clearRowInvisible('r2', 'policy'));
    expect(grid.rowIds()).toEqual(['r1', 'r3', 'r4']);

    act(() => grid.getApi().core.clearRowInvisible('r2', 'user'));
    expect(grid.rowIds()).toEqual(['r1', 'r2', 'r3', 'r4']);
    expect(grid.result.current.totalRows).toBe(4);
  });
});

type GridResultLike = ReturnType<typeof useGridState>;
type GridRowLike = GridResultLike['pipeline']['visibleRows'][number];
type CellKeyDownEvent = Parameters<GridResultLike['handleCellKeyDown']>[2];
type EditorKeyDownEvent = Parameters<GridResultLike['handleEditorKeyDown']>[0];
type CellDoubleClickEvent = Parameters<GridResultLike['handleCellDoubleClick']>[2];
type EditorBlurEvent = Parameters<GridResultLike['handleEditorBlur']>[0];
type HeaderResizeEvent = Parameters<GridResultLike['handleHeaderResizeMouseDown']>[1];

const expandableRowTemplate = {
  createEmbeddedView: () => undefined,
} as unknown as GridOptions['expandableRowTemplate'];

interface KeyEventHarness {
  event: CellKeyDownEvent;
  preventDefault: ReturnType<typeof vi.fn>;
  stopPropagation: ReturnType<typeof vi.fn>;
}

function createKeyEvent(
  key: string,
  modifiers: { shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean } = {},
): KeyEventHarness {
  const preventDefault = vi.fn();
  const stopPropagation = vi.fn();
  const nativeEvent = new KeyboardEvent('keydown', {
    key,
    shiftKey: modifiers.shiftKey === true,
    ctrlKey: modifiers.ctrlKey === true,
    metaKey: modifiers.metaKey === true,
    altKey: modifiers.altKey === true,
    cancelable: true,
  });
  const event = {
    key,
    shiftKey: modifiers.shiftKey === true,
    ctrlKey: modifiers.ctrlKey === true,
    metaKey: modifiers.metaKey === true,
    altKey: modifiers.altKey === true,
    nativeEvent,
    preventDefault,
    stopPropagation,
  } as unknown as CellKeyDownEvent;

  return { event, preventDefault, stopPropagation };
}

function createEditorKeyEvent(key: string): EditorKeyDownEvent {
  return createKeyEvent(key).event as unknown as EditorKeyDownEvent;
}

function createDoubleClickEvent(): CellDoubleClickEvent {
  return {
    nativeEvent: new MouseEvent('dblclick', { bubbles: true }),
    preventDefault: vi.fn(),
    stopPropagation: vi.fn(),
  } as unknown as CellDoubleClickEvent;
}

function createResizeEvent(currentTarget: HTMLElement, clientX: number) {
  const preventDefault = vi.fn();
  const stopPropagation = vi.fn();
  const event = {
    currentTarget,
    clientX,
    preventDefault,
    stopPropagation,
  } as unknown as HeaderResizeEvent;

  return { event, preventDefault, stopPropagation };
}

function editableGridData() {
  return [
    { id: 'e1', name: 'Gamma', status: 'Pilot', revenue: 300 },
    { id: 'e2', name: 'alpha', status: 'Active', revenue: 100 },
    { id: 'e3', name: 'Beta', status: 'Active', revenue: 200 },
  ];
}

function createEditableOptions(overrides: Partial<GridOptions> = {}): GridOptions {
  return {
    id: 'editable-grid',
    data: editableGridData(),
    rowIdentity: (row) => String(row['id']),
    enableCellEdit: true,
    columnDefs: [
      { name: 'name', enableCellEdit: true },
      { name: 'status', enableCellEdit: false },
      { name: 'revenue', type: 'number' },
    ],
    ...overrides,
  };
}

function treeGridData() {
  return [
    {
      id: 'p1',
      name: 'Parent A',
      status: 'Active',
      children: [
        {
          id: 'c1',
          name: 'Child A1',
          status: 'Active',
          children: [{ id: 'g1', name: 'Leaf A1a', status: 'Pilot' }],
        },
        { id: 'c2', name: 'Child A2', status: 'Pilot' },
      ],
    },
    { id: 'p2', name: 'Parent B', status: 'Pilot' },
  ];
}

function rowAt(rows: readonly GridRowLike[], id: string): GridRowLike {
  const row = rows.find((candidate) => candidate.id === id);
  if (!row) throw new Error(`Expected row "${id}" in [${rows.map((entry) => entry.id).join(', ')}]`);
  return row;
}

function describeAllItems(items: readonly DisplayItem[]): string[] {
  return items.map((item) => {
    if (item.kind === 'group') return `group:${item.id}:${item.count}`;
    if (item.kind === 'expandable') return `detail:${item.row.id}`;
    return `row:${item.id}`;
  });
}

function setScrollWidth(element: HTMLElement, width: number): void {
  Object.defineProperty(element, 'scrollWidth', { configurable: true, value: width });
}

function rectOfWidth(width: number): DOMRect {
  return {
    width,
    height: 32,
    top: 0,
    left: 0,
    right: width,
    bottom: 32,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  } as DOMRect;
}

function restoreUrlStatic(name: 'createObjectURL' | 'revokeObjectURL', original: unknown): void {
  if (typeof original === 'function') {
    (URL as unknown as Record<string, unknown>)[name] = original;
    return;
  }

  Reflect.deleteProperty(URL as unknown as Record<string, unknown>, name);
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('useGridState cell focus interaction', () => {
  it('raises one begin-edit event when double-clicking a cell that edits on focus', () => {
    const grid = renderGridState(createEditableOptions({ enableCellEditOnFocus: true }));
    const column = findColumn(grid.result.current.visibleColumns, 'name');
    const row = rowAt(grid.result.current.pipeline.visibleRows, 'e1');
    const events: string[] = [];
    act(() => grid.getApi().edit.on.beginCellEdit((_entity, col) => events.push(col.name)));
    act(() => grid.result.current.handleCellDoubleClick(row, column, createDoubleClickEvent()));
    expect(events).toEqual(['name']);
    expect(grid.result.current.editingCell).toEqual({ rowId: 'e1', columnName: 'name' });
  });

  it('moves cell focus across real rows with arrow, tab and enter keys', () => {
    const grid = renderGridState(createEditableOptions({ enableCellEdit: false }));
    const nameColumn = findColumn(grid.result.current.visibleColumns, 'name');
    const revenueColumn = findColumn(grid.result.current.visibleColumns, 'revenue');

    act(() => grid.result.current.focusCell(rowAt(grid.result.current.pipeline.visibleRows, 'e1'), nameColumn));

    expect(grid.result.current.focusedCell).toEqual({ rowId: 'e1', columnName: 'name' });
    expect(grid.result.current.isFocusedCell(rowAt(grid.result.current.pipeline.visibleRows, 'e1'), nameColumn)).toBe(true);
    expect(grid.result.current.isFocusedRow(rowAt(grid.result.current.pipeline.visibleRows, 'e1'))).toBe(true);
    expect(grid.result.current.isFocusedRow(rowAt(grid.result.current.pipeline.visibleRows, 'e2'))).toBe(false);
    expect(grid.result.current.editingCell).toBeNull();

    const down = createKeyEvent('ArrowDown');
    act(() => grid.result.current.handleCellKeyDown(rowAt(grid.result.current.pipeline.visibleRows, 'e1'), nameColumn, down.event));
    expect(down.preventDefault).toHaveBeenCalledTimes(1);
    expect(down.stopPropagation).toHaveBeenCalledTimes(1);
    expect(grid.result.current.focusedCell).toEqual({ rowId: 'e2', columnName: 'name' });
    expect(grid.result.current.editingCell).toBeNull();

    const tab = createKeyEvent('Tab');
    act(() => grid.result.current.handleCellKeyDown(rowAt(grid.result.current.pipeline.visibleRows, 'e2'), revenueColumn, tab.event));
    expect(grid.result.current.focusedCell).toEqual({ rowId: 'e3', columnName: 'name' });

    const shiftTab = createKeyEvent('Tab', { shiftKey: true });
    act(() => grid.result.current.handleCellKeyDown(rowAt(grid.result.current.pipeline.visibleRows, 'e3'), nameColumn, shiftTab.event));
    expect(grid.result.current.focusedCell).toEqual({ rowId: 'e2', columnName: 'revenue' });

    const enter = createKeyEvent('Enter');
    act(() => grid.result.current.handleCellKeyDown(rowAt(grid.result.current.pipeline.visibleRows, 'e2'), revenueColumn, enter.event));
    expect(grid.result.current.focusedCell).toEqual({ rowId: 'e3', columnName: 'revenue' });

    const lastEnter = createKeyEvent('Enter');
    act(() => grid.result.current.handleCellKeyDown(rowAt(grid.result.current.pipeline.visibleRows, 'e3'), revenueColumn, lastEnter.event));
    expect(grid.result.current.focusedCell).toEqual({ rowId: 'e3', columnName: 'revenue' });
    expect(grid.result.current.editingCell).toBeNull();
  });

  it('starts editing from the api, a printable key, backspace and a double click', () => {
    const grid = renderGridState(createEditableOptions());
    const nameColumn = findColumn(grid.result.current.visibleColumns, 'name');
    const statusColumn = findColumn(grid.result.current.visibleColumns, 'status');
    const revenueColumn = findColumn(grid.result.current.visibleColumns, 'revenue');
    const beginEvents: Array<[string, string]> = [];
    act(() => {
      grid.getApi().edit.on.beginCellEdit((entity, column) => {
        beginEvents.push([String(entity['id']), column.name]);
      });
    });

    expect(grid.result.current.isCellEditable(rowAt(grid.result.current.pipeline.visibleRows, 'e1'), nameColumn)).toBe(true);
    expect(grid.result.current.isCellEditable(rowAt(grid.result.current.pipeline.visibleRows, 'e1'), statusColumn)).toBe(false);

    act(() => grid.getApi().edit.beginCellEdit('e1', 'name'));
    expect(grid.result.current.editingCell).toEqual({ rowId: 'e1', columnName: 'name' });
    expect(grid.result.current.focusedCell).toEqual({ rowId: 'e1', columnName: 'name' });
    expect(grid.result.current.editingValue).toBe('Gamma');
    expect(grid.result.current.editorInputType(nameColumn)).toBe('text');
    expect(grid.result.current.editorInputType(revenueColumn)).toBe('number');
    act(() => grid.result.current.handleEditorKeyDown(createEditorKeyEvent('Escape')));
    expect(grid.result.current.editingCell).toBeNull();

    const typed = createKeyEvent('x');
    act(() => grid.result.current.handleCellKeyDown(rowAt(grid.result.current.pipeline.visibleRows, 'e1'), revenueColumn, typed.event));
    expect(typed.preventDefault).toHaveBeenCalledTimes(1);
    expect(grid.result.current.editingCell).toEqual({ rowId: 'e1', columnName: 'revenue' });
    expect(grid.result.current.editingValue).toBe('x');
    act(() => grid.result.current.handleEditorKeyDown(createEditorKeyEvent('Escape')));
    expect(grid.result.current.editingCell).toBeNull();

    const backspace = createKeyEvent('Backspace');
    act(() => grid.result.current.handleCellKeyDown(rowAt(grid.result.current.pipeline.visibleRows, 'e1'), nameColumn, backspace.event));
    expect(grid.result.current.editingCell).toEqual({ rowId: 'e1', columnName: 'name' });
    expect(grid.result.current.editingValue).toBe('');
    act(() => grid.result.current.handleEditorKeyDown(createEditorKeyEvent('Escape')));
    expect(grid.result.current.editingCell).toBeNull();

    const ctrlTyped = createKeyEvent('x', { ctrlKey: true });
    act(() => grid.result.current.handleCellKeyDown(rowAt(grid.result.current.pipeline.visibleRows, 'e2'), nameColumn, ctrlTyped.event));
    expect(grid.result.current.editingCell).toBeNull();
    expect(grid.result.current.focusedCell).toEqual({ rowId: 'e2', columnName: 'name' });

    const f2 = createKeyEvent('F2');
    act(() => grid.result.current.handleCellKeyDown(rowAt(grid.result.current.pipeline.visibleRows, 'e2'), statusColumn, f2.event));
    expect(grid.result.current.editingCell).toBeNull();

    act(() => grid.result.current.handleCellDoubleClick(rowAt(grid.result.current.pipeline.visibleRows, 'e2'), nameColumn, createDoubleClickEvent()));
    expect(grid.result.current.editingCell).toEqual({ rowId: 'e2', columnName: 'name' });
    expect(grid.result.current.editingValue).toBe('alpha');

    expect(beginEvents).toEqual([
      ['e1', 'name'],
      ['e1', 'revenue'],
      ['e1', 'name'],
      ['e2', 'name'],
    ]);
  });

  it('commits a typed number editor value, mutates the row entity and advances focus', () => {
    const data = editableGridData();
    const grid = renderGridState(createEditableOptions({ id: 'commit-grid', data }));
    const revenueColumn = findColumn(grid.result.current.visibleColumns, 'revenue');
    const afterEvents: Array<[string, string, unknown, unknown]> = [];
    act(() => {
      grid.getApi().edit.on.afterCellEdit((entity, column, newValue, oldValue) => {
        afterEvents.push([String(entity['id']), column.name, newValue, oldValue]);
      });
    });

    act(() => grid.getApi().edit.beginCellEdit('e1', 'revenue'));
    expect(grid.result.current.editingCell).toEqual({ rowId: 'e1', columnName: 'revenue' });
    expect(grid.result.current.editingValue).toBe('300');
    expect(grid.result.current.isEditingCell(rowAt(grid.result.current.pipeline.visibleRows, 'e1'), revenueColumn)).toBe(true);
    expect(grid.result.current.isFocusedRow(rowAt(grid.result.current.pipeline.visibleRows, 'e1'))).toBe(true);

    act(() => grid.result.current.updateEditingValue('450'));
    expect(grid.result.current.editingValue).toBe('450');

    act(() => grid.result.current.handleEditorKeyDown(createEditorKeyEvent('Enter')));

    expect(grid.result.current.editingCell).toBeNull();
    expect(grid.result.current.editingValue).toBe('');
    expect(data[0]?.['revenue']).toBe(450);
    expect(afterEvents).toEqual([['e1', 'revenue', 450, 300]]);
    expect(grid.result.current.focusedCell).toEqual({ rowId: 'e2', columnName: 'revenue' });
    expect(grid.result.current.displayValue(rowAt(grid.result.current.pipeline.visibleRows, 'e1'), revenueColumn)).toBe('450');
    expect(grid.result.current.pipeline.totalItems).toBe(3);
  });

  it('cancels edits with escape and keeps the previous value for an invalid number', () => {
    const data = editableGridData();
    const grid = renderGridState(createEditableOptions({ id: 'cancel-grid', data }));
    const cancelEvents: Array<[string, string]> = [];
    act(() => {
      grid.getApi().edit.on.cancelCellEdit((entity, column) => {
        cancelEvents.push([String(entity['id']), column.name]);
      });
    });

    act(() => grid.getApi().edit.beginCellEdit('e1', 'name'));
    act(() => grid.result.current.updateEditingValue('Changed'));
    act(() => grid.result.current.handleEditorKeyDown(createEditorKeyEvent('Escape')));

    expect(data[0]?.['name']).toBe('Gamma');
    expect(grid.result.current.editingCell).toBeNull();
    expect(grid.result.current.editingValue).toBe('');
    expect(cancelEvents).toEqual([['e1', 'name']]);

    act(() => grid.getApi().edit.beginCellEdit('e3', 'revenue'));
    act(() => grid.result.current.updateEditingValue('not-a-number'));
    act(() => grid.result.current.handleEditorKeyDown(createEditorKeyEvent('Enter')));

    expect(data[2]?.['revenue']).toBe(200);
    expect(grid.result.current.editingCell).toBeNull();
    expect(grid.result.current.editingValue).toBe('');
  });

  it('commits an editor blur only for the editor that belongs to the editing cell', () => {
    const data = editableGridData();
    const grid = renderGridState(createEditableOptions({ id: 'blur-grid', data }));
    const editor = document.createElement('input');
    editor.dataset['rowId'] = 'e1';
    editor.dataset['colName'] = 'name';

    act(() => grid.getApi().edit.beginCellEdit('e1', 'name'));
    act(() => grid.result.current.updateEditingValue('Gamma II'));

    const foreignEditor = document.createElement('input');
    foreignEditor.dataset['rowId'] = 'e2';
    foreignEditor.dataset['colName'] = 'name';
    act(() => grid.result.current.handleEditorBlur({ target: foreignEditor } as unknown as EditorBlurEvent));
    expect(grid.result.current.editingCell).toEqual({ rowId: 'e1', columnName: 'name' });
    expect(data[0]?.['name']).toBe('Gamma');

    act(() => grid.result.current.handleEditorBlur({ target: editor } as unknown as EditorBlurEvent));
    expect(grid.result.current.editingCell).toBeNull();
    expect(data[0]?.['name']).toBe('Gamma II');
    expect(grid.result.current.editingValue).toBe('');
  });

  it('gates editing with column flags and a cellEditableCondition over real rows', () => {
    const grid = renderGridState(
      createEditableOptions({
        id: 'condition-grid',
        cellEditableCondition: (context) => context.row['status'] === 'Active',
        columnDefs: [
          { name: 'name' },
          { name: 'status', enableCellEdit: false },
          { name: 'revenue', type: 'number' },
        ],
      }),
    );
    const nameColumn = findColumn(grid.result.current.visibleColumns, 'name');
    const statusColumn = findColumn(grid.result.current.visibleColumns, 'status');

    expect(grid.result.current.isCellEditable(rowAt(grid.result.current.pipeline.visibleRows, 'e1'), nameColumn)).toBe(false);
    expect(grid.result.current.isCellEditable(rowAt(grid.result.current.pipeline.visibleRows, 'e2'), nameColumn)).toBe(true);
    expect(grid.result.current.isCellEditable(rowAt(grid.result.current.pipeline.visibleRows, 'e2'), statusColumn)).toBe(false);

    const blockedF2 = createKeyEvent('F2');
    act(() => grid.result.current.handleCellKeyDown(rowAt(grid.result.current.pipeline.visibleRows, 'e1'), nameColumn, blockedF2.event));
    expect(grid.result.current.editingCell).toBeNull();
    expect(grid.result.current.focusedCell).toEqual({ rowId: 'e1', columnName: 'name' });

    const allowedF2 = createKeyEvent('F2');
    act(() => grid.result.current.handleCellKeyDown(rowAt(grid.result.current.pipeline.visibleRows, 'e2'), nameColumn, allowedF2.event));
    expect(grid.result.current.editingCell).toEqual({ rowId: 'e2', columnName: 'name' });
    expect(grid.result.current.editingValue).toBe('alpha');
  });

  it('begins editing when focus lands on a column configured to edit on focus', () => {
    const grid = renderGridState(
      createEditableOptions({
        id: 'edit-on-focus-grid',
        enableCellEditOnFocus: true,
        columnDefs: [
          { name: 'name', enableCellEditOnFocus: true },
          { name: 'status', enableCellEdit: false },
          { name: 'revenue', type: 'number', enableCellEditOnFocus: false },
        ],
      }),
    );
    const nameColumn = findColumn(grid.result.current.visibleColumns, 'name');
    const revenueColumn = findColumn(grid.result.current.visibleColumns, 'revenue');

    expect(grid.result.current.shouldEditOnFocus(nameColumn)).toBe(true);
    expect(grid.result.current.shouldEditOnFocus(revenueColumn)).toBe(false);

    act(() => grid.result.current.focusCell(rowAt(grid.result.current.pipeline.visibleRows, 'e1'), nameColumn));
    expect(grid.result.current.focusedCell).toEqual({ rowId: 'e1', columnName: 'name' });
    expect(grid.result.current.editingCell).toEqual({ rowId: 'e1', columnName: 'name' });
    expect(grid.result.current.editingValue).toBe('Gamma');
    expect(grid.result.current.isEditingCell(rowAt(grid.result.current.pipeline.visibleRows, 'e1'), nameColumn)).toBe(true);

    act(() => grid.result.current.handleEditorKeyDown(createEditorKeyEvent('Escape')));
    expect(grid.result.current.editingCell).toBeNull();

    act(() => grid.result.current.focusCell(rowAt(grid.result.current.pipeline.visibleRows, 'e1'), revenueColumn));
    expect(grid.result.current.focusedCell).toEqual({ rowId: 'e1', columnName: 'revenue' });
    expect(grid.result.current.editingCell).toBeNull();
  });
});

describe('useGridState expandable rows and tree view', () => {
  it('inserts a detail row when a row expands and raises the expansion state', () => {
    const grid = renderGridState(
      createOptions({ id: 'expandable-grid', enableExpandable: true, expandableRowTemplate }),
    );
    const nameColumn = findColumn(grid.result.current.visibleColumns, 'name');
    const statusColumn = findColumn(grid.result.current.visibleColumns, 'status');
    const expansionEvents: Array<[string, boolean]> = [];
    act(() => {
      grid.getApi().expandable.on.rowExpandedStateChanged((row, expanded) => {
        expansionEvents.push([row.id, expanded]);
      });
    });

    expect(describeAllItems(grid.result.current.displayItems)).toEqual(['row:r1', 'row:r2', 'row:r3', 'row:r4']);
    expect(grid.result.current.showExpandToggle(rowAt(grid.result.current.pipeline.visibleRows, 'r2'), nameColumn)).toBe(true);
    expect(grid.result.current.showExpandToggle(rowAt(grid.result.current.pipeline.visibleRows, 'r2'), statusColumn)).toBe(false);
    expect(grid.result.current.expandToggleLabel(rowAt(grid.result.current.pipeline.visibleRows, 'r2'))).toBe(grid.result.current.labels.expandDetail);
    expect(grid.result.current.expandableFeature).toBe(true);

    act(() => grid.result.current.toggleRowExpansion(rowAt(grid.result.current.pipeline.visibleRows, 'r2')));

    expect(grid.result.current.expandedRows).toEqual({ r2: true });
    expect(describeAllItems(grid.result.current.displayItems)).toEqual(['row:r1', 'row:r2', 'detail:r2', 'row:r3', 'row:r4']);
    const detail = grid.result.current.displayItems[2];
    if (detail?.kind !== 'expandable') throw new Error('Expected an expandable display item for row r2');
    expect(detail.row.id).toBe('r2');
    expect(grid.result.current.isExpandableItem(detail)).toBe(true);
    expect(grid.result.current.isRowItem(detail)).toBe(false);
    expect(grid.result.current.expandToggleLabel(rowAt(grid.result.current.pipeline.visibleRows, 'r2'))).toBe(grid.result.current.labels.collapseDetail);
    expect(grid.result.current.expandedContext(rowAt(grid.result.current.pipeline.visibleRows, 'r2'))).toMatchObject({
      row: gridData[1],
      rowIndex: 1,
      expanded: true,
    });
    expect(expansionEvents).toEqual([['r2', true]]);

    act(() => grid.getApi().expandable.expandAllRows());
    expect(grid.result.current.expandedRows).toEqual({ r1: true, r2: true, r3: true, r4: true });
    expect(describeAllItems(grid.result.current.displayItems)).toEqual([
      'row:r1',
      'detail:r1',
      'row:r2',
      'detail:r2',
      'row:r3',
      'detail:r3',
      'row:r4',
      'detail:r4',
    ]);

    act(() => grid.getApi().expandable.collapseAllRows());
    expect(grid.result.current.expandedRows).toEqual({});
    expect(describeAllItems(grid.result.current.displayItems)).toEqual(['row:r1', 'row:r2', 'row:r3', 'row:r4']);

    act(() => grid.result.current.toggleRowExpansion(rowAt(grid.result.current.pipeline.visibleRows, 'r1')));
    act(() => grid.result.current.toggleRowExpansion(rowAt(grid.result.current.pipeline.visibleRows, 'r1')));
    expect(grid.result.current.expandedRows).toEqual({ r1: false });
    expect(describeAllItems(grid.result.current.displayItems)).toEqual(['row:r1', 'row:r2', 'row:r3', 'row:r4']);
    expect(expansionEvents).toEqual([
      ['r2', true],
      ['r1', true],
      ['r1', false],
    ]);
  });

  it('ignores expansion toggles when expandable rows are not configured', () => {
    const withoutTemplate = renderGridState(createOptions({ id: 'no-template-grid', enableExpandable: true }));
    expect(
      withoutTemplate.result.current.showExpandToggle(
        rowAt(withoutTemplate.result.current.pipeline.visibleRows, 'r1'),
        findColumn(withoutTemplate.result.current.visibleColumns, 'name'),
      ),
    ).toBe(false);
    act(() => withoutTemplate.result.current.toggleRowExpansion(rowAt(withoutTemplate.result.current.pipeline.visibleRows, 'r1')));
    expect(withoutTemplate.result.current.expandedRows).toEqual({});
    expect(describeAllItems(withoutTemplate.result.current.displayItems)).toEqual(['row:r1', 'row:r2', 'row:r3', 'row:r4']);

    const disabled = renderGridState(
      createOptions({ id: 'disabled-expandable-grid', enableExpandable: false, expandableRowTemplate }),
    );
    act(() => disabled.result.current.toggleRowExpansion(rowAt(disabled.result.current.pipeline.visibleRows, 'r2')));
    expect(disabled.result.current.expandedRows).toEqual({});
    expect(describeAllItems(disabled.result.current.displayItems)).toEqual(['row:r1', 'row:r2', 'row:r3', 'row:r4']);
  });

  it('expands and collapses a nested tree and reports tree row state', () => {
    const grid = renderGridState(
      createOptions({ id: 'tree-grid', data: treeGridData(), enableTreeView: true }),
    );
    const nameColumn = findColumn(grid.result.current.visibleColumns, 'name');
    const statusColumn = findColumn(grid.result.current.visibleColumns, 'status');
    const expandedEvents: string[] = [];
    const collapsedEvents: string[] = [];
    act(() => {
      grid.getApi().treeBase.on.rowExpanded((row) => expandedEvents.push(row.id));
      grid.getApi().treeBase.on.rowCollapsed((row) => collapsedEvents.push(row.id));
    });

    expect(grid.result.current.groupByColumns).toEqual([]);
    expect(grid.result.current.isGroupingEnabled()).toBe(false);
    expect(grid.result.current.treeViewFeature).toBe(true);
    expect(grid.rowIds()).toEqual(['p1', 'p2']);
    expect(grid.result.current.totalRows).toBe(2);

    const root = rowAt(grid.result.current.pipeline.visibleRows, 'p1');
    expect(root.treeLevel).toBe(0);
    expect(root.parentId).toBeNull();
    expect(root.hasChildren).toBe(true);
    expect(root.childCount).toBe(2);
    expect(grid.getApi().treeBase.getRowChildren(root).map((row) => row.id)).toEqual(['c1', 'c2']);
    expect(grid.result.current.showTreeToggle(root, nameColumn)).toBe(true);
    expect(grid.result.current.showTreeToggle(root, statusColumn)).toBe(false);
    expect(grid.result.current.isTreeRowExpanded(root)).toBe(false);
    expect(grid.result.current.treeToggleLabel(root)).toBe(grid.result.current.labels.treeExpand);
    expect(grid.result.current.cellIndent(root, nameColumn)).toBe('0px');

    act(() => grid.result.current.toggleTreeRow(root));

    expect(grid.result.current.expandedTreeRows).toEqual({ p1: true });
    expect(grid.rowIds()).toEqual(['p1', 'c1', 'c2', 'p2']);
    expect(grid.result.current.totalRows).toBe(4);
    expect(expandedEvents).toEqual(['p1']);
    expect(grid.result.current.treeToggleLabel(root)).toBe(grid.result.current.labels.treeCollapse);

    const child = rowAt(grid.result.current.pipeline.visibleRows, 'c1');
    expect(child.treeLevel).toBe(1);
    expect(child.parentId).toBe('p1');
    expect(grid.result.current.cellIndent(child, nameColumn)).toBe('10px');
    expect(grid.result.current.cellIndent(child, statusColumn)).toBe('0px');
    expect(grid.result.current.isTreeRowExpanded(child)).toBe(false);

    act(() => grid.result.current.toggleTreeRow(child));

    expect(grid.rowIds()).toEqual(['p1', 'c1', 'g1', 'c2', 'p2']);
    expect(expandedEvents).toEqual(['p1', 'c1']);
    const leaf = rowAt(grid.result.current.pipeline.visibleRows, 'g1');
    expect(leaf.treeLevel).toBe(2);
    expect(leaf.hasChildren).toBe(false);
    expect(grid.getApi().treeBase.getRowChildren(child).map((row) => row.id)).toEqual(['g1']);
    expect(grid.getApi().treeView.getTreeView()).toEqual({ p1: true, c1: true });

    act(() => grid.getApi().treeBase.toggleRowTreeState(root));

    expect(grid.rowIds()).toEqual(['p1', 'p2']);
    expect(collapsedEvents).toEqual(['p1']);
    expect(grid.result.current.totalRows).toBe(2);

    act(() => grid.getApi().treeBase.expandAllRows());
    expect(grid.result.current.expandedTreeRows).toEqual({ p1: true, c1: true });
    expect(grid.rowIds()).toEqual(['p1', 'c1', 'g1', 'c2', 'p2']);

    act(() => grid.getApi().treeBase.collapseAllRows());
    expect(grid.result.current.expandedTreeRows).toEqual({});
    expect(grid.rowIds()).toEqual(['p1', 'p2']);
  });

  it('round-trips expanded rows and pinned columns through saveState and restore', () => {
    const grid = renderGridState(
      createOptions({
        id: 'expandable-state-grid',
        enableExpandable: true,
        expandableRowTemplate,
        enablePinning: true,
      }),
    );
    const statusColumn = () => findColumn(grid.result.current.visibleColumns, 'status');

    act(() => grid.result.current.toggleRowExpansion(rowAt(grid.result.current.pipeline.visibleRows, 'r2')));
    act(() => grid.result.current.togglePin(statusColumn()));

    expect(grid.result.current.isPinned(statusColumn())).toBe(true);
    expect(grid.result.current.visibleColumns.map((column) => column.name)).toEqual(['status', 'name', 'revenue']);
    expect(describeAllItems(grid.result.current.displayItems)).toEqual(['row:r1', 'row:r2', 'detail:r2', 'row:r3', 'row:r4']);

    const saved = grid.getApi().saveState.save();
    expect(saved.expandable).toEqual({ r2: true });
    expect(saved.pinning).toEqual({ status: 'left' });
    expect(saved.columnOrder).toEqual(['name', 'status', 'revenue']);

    act(() => grid.getApi().expandable.collapseAllRows());
    act(() => grid.getApi().pinning.pinColumn('status', 'none'));
    expect(grid.result.current.expandedRows).toEqual({});
    expect(grid.result.current.isPinned(statusColumn())).toBe(false);
    expect(grid.result.current.visibleColumns.map((column) => column.name)).toEqual(['name', 'status', 'revenue']);

    const pinnedEvents: Array<[string, string]> = [];
    act(() => {
      grid.getApi().pinning.on.columnPinned((columnName, direction) => {
        pinnedEvents.push([columnName, direction]);
      });
    });

    act(() => grid.getApi().saveState.restore(saved));

    expect(grid.result.current.expandedRows).toEqual({ r2: true });
    expect(grid.result.current.isPinned(statusColumn())).toBe(true);
    expect(grid.result.current.visibleColumns.map((column) => column.name)).toEqual(['status', 'name', 'revenue']);
    expect(describeAllItems(grid.result.current.displayItems)).toEqual(['row:r1', 'row:r2', 'detail:r2', 'row:r3', 'row:r4']);
    expect(pinnedEvents).toEqual([['status', 'left']]);
  });
});

describe('useGridState column pinning, moving and resizing', () => {
  const sizedColumns: GridColumnDef[] = [
    { name: 'name', width: '120px' },
    { name: 'status', width: '80px' },
    { name: 'revenue', width: '100px' },
  ];

  it('pins columns left and right, reorders them and cycles back to unpinned', () => {
    const grid = renderGridState(
      createOptions({ id: 'pinned-grid', enablePinning: true, columnDefs: sizedColumns }),
    );
    const columnNames = () => grid.result.current.visibleColumns.map((column) => column.name);
    const pinnedEvents: Array<[string, string]> = [];
    act(() => {
      grid.getApi().pinning.on.columnPinned((columnName, direction) => {
        pinnedEvents.push([columnName, direction]);
      });
    });

    expect(grid.result.current.isPinningEnabled()).toBe(true);
    expect(grid.result.current.pinningFeature).toBe(true);
    expect(grid.result.current.isPinned(findColumn(grid.result.current.visibleColumns, 'revenue'))).toBe(false);
    expect(grid.result.current.pinnedOffset(findColumn(grid.result.current.visibleColumns, 'revenue'))).toBeNull();
    expect(grid.result.current.gridTemplateColumns).toBe('120px 80px 100px');

    act(() => grid.result.current.togglePin(findColumn(grid.result.current.visibleColumns, 'revenue')));
    expect(columnNames()).toEqual(['revenue', 'name', 'status']);
    expect(grid.result.current.pinnedOffset(findColumn(grid.result.current.visibleColumns, 'revenue'))).toEqual({ side: 'left', offset: '0px' });
    expect(grid.result.current.gridTemplateColumns).toBe('100px 120px 80px');

    act(() => grid.result.current.togglePin(findColumn(grid.result.current.visibleColumns, 'name')));
    expect(columnNames()).toEqual(['revenue', 'name', 'status']);
    expect(grid.result.current.pinnedOffset(findColumn(grid.result.current.visibleColumns, 'name'))).toEqual({ side: 'left', offset: 'calc(100px)' });

    act(() => grid.getApi().pinning.pinColumn('status', 'right'));
    expect(columnNames()).toEqual(['revenue', 'name', 'status']);
    expect(grid.result.current.pinnedOffset(findColumn(grid.result.current.visibleColumns, 'status'))).toEqual({ side: 'right', offset: '0px' });

    act(() => grid.result.current.togglePin(findColumn(grid.result.current.visibleColumns, 'status')));
    expect(grid.result.current.pinnedOffset(findColumn(grid.result.current.visibleColumns, 'status'))).toBeNull();

    act(() => grid.result.current.togglePin(findColumn(grid.result.current.visibleColumns, 'status')));
    expect(columnNames()).toEqual(['revenue', 'name', 'status']);
    expect(grid.result.current.pinnedOffset(findColumn(grid.result.current.visibleColumns, 'status'))).toEqual({ side: 'left', offset: 'calc(100px + 120px)' });
    expect(grid.result.current.gridTemplateColumns).toBe('100px 120px 80px');

    act(() => grid.result.current.togglePin(findColumn(grid.result.current.visibleColumns, 'status')));
    act(() => grid.result.current.togglePin(findColumn(grid.result.current.visibleColumns, 'status')));
    expect(grid.result.current.isPinned(findColumn(grid.result.current.visibleColumns, 'status'))).toBe(false);

    act(() => grid.result.current.togglePin(findColumn(grid.result.current.visibleColumns, 'revenue')));
    act(() => grid.result.current.togglePin(findColumn(grid.result.current.visibleColumns, 'revenue')));
    act(() => grid.result.current.togglePin(findColumn(grid.result.current.visibleColumns, 'name')));
    act(() => grid.result.current.togglePin(findColumn(grid.result.current.visibleColumns, 'name')));

    expect(grid.result.current.isPinned(findColumn(grid.result.current.visibleColumns, 'revenue'))).toBe(false);
    expect(grid.result.current.isPinned(findColumn(grid.result.current.visibleColumns, 'name'))).toBe(false);
    expect(grid.result.current.isPinned(findColumn(grid.result.current.visibleColumns, 'status'))).toBe(false);
    expect(columnNames()).toEqual(['name', 'status', 'revenue']);
    expect(grid.result.current.gridTemplateColumns).toBe('120px 80px 100px');
    expect(pinnedEvents).toEqual([
      ['revenue', 'left'],
      ['name', 'left'],
      ['status', 'right'],
      ['status', 'none'],
      ['status', 'left'],
      ['status', 'right'],
      ['status', 'none'],
      ['revenue', 'right'],
      ['revenue', 'none'],
      ['name', 'right'],
      ['name', 'none'],
    ]);
  });

  it('applies declarative pinnedLeft and pinnedRight column definitions', () => {
    const grid = renderGridState(
      createOptions({
        id: 'declarative-pin-grid',
        enablePinning: true,
        columnDefs: [
          { name: 'name' },
          { name: 'status', pinnedLeft: true },
          { name: 'revenue', pinnedRight: true },
        ],
      }),
    );

    expect(grid.result.current.visibleColumns.map((column) => column.name)).toEqual(['status', 'name', 'revenue']);
    expect(grid.result.current.pinnedOffset(findColumn(grid.result.current.visibleColumns, 'status'))).toEqual({ side: 'left', offset: '0px' });
    expect(grid.result.current.pinnedOffset(findColumn(grid.result.current.visibleColumns, 'revenue'))).toEqual({ side: 'right', offset: '0px' });
    expect(grid.result.current.isPinned(findColumn(grid.result.current.visibleColumns, 'name'))).toBe(false);
  });

  it('ignores pinning when the grid option is disabled', () => {
    const grid = renderGridState(createOptions({ id: 'unpinnable-grid', enablePinning: false }));
    const pinnedEvents: string[] = [];
    act(() => {
      grid.getApi().pinning.on.columnPinned((columnName) => pinnedEvents.push(columnName));
    });

    expect(grid.result.current.isPinningEnabled()).toBe(false);
    expect(grid.result.current.isColumnPinnable(findColumn(grid.result.current.visibleColumns, 'name'))).toBe(false);

    act(() => grid.result.current.togglePin(findColumn(grid.result.current.visibleColumns, 'name')));
    act(() => grid.getApi().pinning.pinColumn('name', 'left'));

    expect(grid.result.current.isPinned(findColumn(grid.result.current.visibleColumns, 'name'))).toBe(false);
    expect(grid.result.current.visibleColumns.map((column) => column.name)).toEqual(['name', 'status', 'revenue']);
    expect(pinnedEvents).toEqual([]);
  });

  it('moves columns by index and by visible neighbour when column moving is enabled', () => {
    const grid = renderGridState(
      createOptions({ id: 'moving-grid', enableColumnMoving: true }),
    );
    const columnNames = () => grid.result.current.visibleColumns.map((column) => column.name);
    const orderEvents: string[][] = [];
    act(() => {
      grid.getApi().core.on.columnOrderChanged((order) => orderEvents.push(order));
    });

    act(() => grid.result.current.moveColumn(0, 2));
    expect(columnNames()).toEqual(['status', 'revenue', 'name']);
    expect(orderEvents).toEqual([['status', 'revenue', 'name']]);
    expect(grid.getApi().saveState.save().columnOrder).toEqual(['status', 'revenue', 'name']);

    act(() => grid.result.current.moveVisibleColumn('revenue', 'status'));
    expect(columnNames()).toEqual(['revenue', 'status', 'name']);
    expect(orderEvents.at(-1)).toEqual(['revenue', 'status', 'name']);

    act(() => grid.result.current.moveVisibleColumn('status', 'status'));
    expect(orderEvents).toHaveLength(2);
    expect(grid.getApi().saveState.save().columnOrder).toEqual(['revenue', 'status', 'name']);

    act(() => grid.result.current.moveColumn(2, 0));
    expect(columnNames()).toEqual(['name', 'revenue', 'status']);
    expect(orderEvents.at(-1)).toEqual(['name', 'revenue', 'status']);
    expect(grid.getApi().saveState.save().columnOrder).toEqual(['name', 'revenue', 'status']);
  });

  it('keeps the column order when column moving is disabled', () => {
    const grid = renderGridState(createOptions({ id: 'static-grid' }));
    const orderEvents: string[][] = [];
    act(() => {
      grid.getApi().core.on.columnOrderChanged((order) => orderEvents.push(order));
    });

    act(() => grid.result.current.moveColumn(0, 2));
    act(() => grid.result.current.moveVisibleColumn('revenue', 'name'));

    expect(grid.result.current.visibleColumns.map((column) => column.name)).toEqual(['name', 'status', 'revenue']);
    expect(orderEvents).toEqual([]);
  });

  it('resizes a column by dragging the header grip and clamps the committed width', () => {
    const grid = renderGridState(createOptions({ id: 'resize-grid' }));
    const headerCell = document.createElement('div');
    headerCell.className = 'header-cell';
    const grip = document.createElement('span');
    headerCell.appendChild(grip);
    document.body.appendChild(headerCell);
    headerCell.getBoundingClientRect = () => rectOfWidth(176);
    const nameColumn = () => findColumn(grid.result.current.visibleColumns, 'name');

    expect(grid.result.current.canResizeColumns()).toBe(true);
    expect(grid.result.current.columnWidth(nameColumn())).toBe('minmax(11rem, 1fr)');

    const first = createResizeEvent(grip, 100);
    act(() => grid.result.current.handleHeaderResizeMouseDown(nameColumn(), first.event));
    expect(first.preventDefault).toHaveBeenCalledTimes(1);
    expect(first.stopPropagation).toHaveBeenCalledTimes(1);

    act(() => {
      window.dispatchEvent(new MouseEvent('mousemove', { clientX: 160 }));
    });
    expect(grid.result.current.columnWidth(nameColumn())).toBe('minmax(11rem, 1fr)');

    act(() => {
      window.dispatchEvent(new MouseEvent('mouseup'));
    });
    expect(grid.result.current.columnWidth(nameColumn())).toBe('236px');
    expect(grid.result.current.gridTemplateColumns).toBe('236px minmax(11rem, 1fr) minmax(11rem, 1fr)');

    const second = createResizeEvent(grip, 200);
    act(() => grid.result.current.handleHeaderResizeMouseDown(nameColumn(), second.event));
    act(() => {
      window.dispatchEvent(new MouseEvent('mousemove', { clientX: -200 }));
      window.dispatchEvent(new MouseEvent('mouseup'));
    });
    expect(grid.result.current.columnWidth(nameColumn())).toBe('88px');
  });

  it('does not resize when column resizing is disabled', () => {
    const grid = renderGridState(createOptions({ id: 'no-resize-grid', enableColumnResizing: false }));
    const headerCell = document.createElement('div');
    headerCell.className = 'header-cell';
    const grip = document.createElement('span');
    headerCell.appendChild(grip);
    document.body.appendChild(headerCell);
    headerCell.getBoundingClientRect = () => rectOfWidth(176);
    const nameColumn = () => findColumn(grid.result.current.visibleColumns, 'name');

    expect(grid.result.current.canResizeColumns()).toBe(false);

    const event = createResizeEvent(grip, 100);
    act(() => grid.result.current.handleHeaderResizeMouseDown(nameColumn(), event.event));
    expect(event.preventDefault).not.toHaveBeenCalled();

    act(() => {
      window.dispatchEvent(new MouseEvent('mousemove', { clientX: 260 }));
      window.dispatchEvent(new MouseEvent('mouseup'));
    });
    expect(grid.result.current.columnWidth(nameColumn())).toBe('minmax(11rem, 1fr)');
  });

  it('auto-sizes a column from the widest rendered cell', () => {
    const grid = renderGridState(createOptions({ id: 'autosize-grid' }));
    const container = document.createElement('div');
    const headerCell = document.createElement('div');
    headerCell.className = 'header-cell';
    headerCell.setAttribute('data-col-name', 'name');
    setScrollWidth(headerCell, 72);
    const bodyCell = document.createElement('div');
    bodyCell.className = 'body-cell';
    bodyCell.setAttribute('data-col-name', 'name');
    const cellShell = document.createElement('div');
    cellShell.className = 'cell-shell';
    setScrollWidth(cellShell, 128);
    bodyCell.appendChild(cellShell);
    container.append(headerCell, bodyCell);
    grid.result.current.gridContainerRef.current = container;
    const nameColumn = () => findColumn(grid.result.current.visibleColumns, 'name');
    const event = createResizeEvent(headerCell, 0);

    act(() => grid.result.current.autoSizeColumn(nameColumn(), event.event));

    expect(grid.result.current.columnWidth(nameColumn())).toBe('140px');
    expect(grid.result.current.gridTemplateColumns).toBe('140px minmax(11rem, 1fr) minmax(11rem, 1fr)');
  });
});

describe('useGridState CSV export and infinite scrolling', () => {
  it('exports the filtered rows as CSV with a sanitized filename', () => {
    const csvChunks: string[] = [];
    class CapturingBlob {
      constructor(parts: readonly unknown[]) {
        csvChunks.push(String(parts[0] ?? ''));
      }
    }

    vi.stubGlobal('Blob', CapturingBlob);
    const createObjectURL = vi.fn((_blob: unknown) => 'blob:grid-csv');
    const revokeObjectURL = vi.fn((_url: string) => undefined);
    const urlStatics = URL as unknown as Record<string, unknown>;
    const originalCreate = urlStatics['createObjectURL'];
    const originalRevoke = urlStatics['revokeObjectURL'];
    urlStatics['createObjectURL'] = createObjectURL;
    urlStatics['revokeObjectURL'] = revokeObjectURL;
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    try {
      const grid = renderGridState(createOptions({ id: 'csv grid' }));
      expect(grid.result.current.csvExportFeature).toBe(true);

      act(() => grid.result.current.updateFilter('status', 'Active'));
      expect(grid.rowIds()).toEqual(['r2', 'r3']);

      act(() => grid.getApi().core.exportCsv());

      expect(csvChunks).toEqual(['Name,Status,Revenue\nalpha,Active,100\nBeta,Active,200']);
      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:grid-csv');
      const anchor = clickSpy.mock.instances[0] as unknown as HTMLAnchorElement;
      expect(anchor.download).toBe('csv_grid.csv');
      expect(anchor.getAttribute('href')).toBe('blob:grid-csv');
    } finally {
      clickSpy.mockRestore();
      restoreUrlStatic('createObjectURL', originalCreate);
      restoreUrlStatic('revokeObjectURL', originalRevoke);
      vi.unstubAllGlobals();
    }
  });

  it('requests more rows when the viewport reaches the end and reports the scroll lifecycle', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const grid = renderGridState(
        createOptions({
          id: 'infinite-grid',
          virtualizationThreshold: 1,
          infiniteScrollRowsFromEnd: 1,
          infiniteScrollDown: true,
          infiniteScrollUp: false,
        }),
      );
      const bottomRequests = vi.fn();
      const topRequests = vi.fn();
      const scrollBegin = vi.fn();
      const scrollEnd = vi.fn();
      act(() => {
        grid.getApi().infiniteScroll.on.needLoadMoreData(bottomRequests);
        grid.getApi().infiniteScroll.on.needLoadMoreDataTop(topRequests);
        grid.getApi().core.on.scrollBegin(scrollBegin);
        grid.getApi().core.on.scrollEnd(scrollEnd);
      });

      expect(grid.result.current.infiniteScrollFeature).toBe(true);
      expect(grid.result.current.virtualizationEnabled).toBe(true);
      expect(grid.result.current.infiniteScrollState).toEqual({
        scrollUp: false,
        scrollDown: true,
        dataLoading: false,
        previousVisibleRows: 0,
      });

      act(() => grid.result.current.onViewportScroll(0));
      expect(scrollBegin).toHaveBeenCalledTimes(1);
      expect(bottomRequests).toHaveBeenCalledTimes(1);
      expect(topRequests).not.toHaveBeenCalled();
      expect(grid.result.current.infiniteScrollState).toEqual({
        scrollUp: false,
        scrollDown: true,
        dataLoading: true,
        previousVisibleRows: 4,
      });

      act(() => grid.result.current.onViewportScroll(1));
      expect(bottomRequests).toHaveBeenCalledTimes(1);
      expect(scrollBegin).toHaveBeenCalledTimes(1);

      act(() => {
        vi.advanceTimersByTime(120);
      });
      expect(scrollEnd).toHaveBeenCalledTimes(1);

      await act(async () => {
        await grid.getApi().infiniteScroll.dataLoaded();
      });
      expect(grid.result.current.infiniteScrollState.dataLoading).toBe(false);

      act(() => grid.result.current.onViewportScroll(2));
      expect(bottomRequests).toHaveBeenCalledTimes(2);
      expect(scrollBegin).toHaveBeenCalledTimes(2);

      act(() => grid.getApi().infiniteScroll.setScrollDirections(true, false));
      expect(grid.result.current.infiniteScrollState).toMatchObject({ scrollUp: true, scrollDown: false });
    } finally {
      vi.useRealTimers();
    }
  });

  it('requests rows above the viewport when scrolling up is enabled', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const grid = renderGridState(
        createOptions({
          id: 'infinite-top-grid',
          virtualizationThreshold: 1,
          infiniteScrollRowsFromEnd: 1,
          infiniteScrollUp: true,
          infiniteScrollDown: false,
        }),
      );
      const bottomRequests = vi.fn();
      const topRequests = vi.fn();
      act(() => {
        grid.getApi().infiniteScroll.on.needLoadMoreData(bottomRequests);
        grid.getApi().infiniteScroll.on.needLoadMoreDataTop(topRequests);
      });

      act(() => grid.result.current.onViewportScroll(0));

      expect(topRequests).toHaveBeenCalledTimes(1);
      expect(bottomRequests).not.toHaveBeenCalled();
      expect(grid.result.current.infiniteScrollState).toEqual({
        scrollUp: true,
        scrollDown: false,
        dataLoading: true,
        previousVisibleRows: 4,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not request more data while virtualization is inactive', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const grid = renderGridState(
        createOptions({ id: 'non-virtual-grid', infiniteScrollRowsFromEnd: 1, infiniteScrollDown: true }),
      );
      const requests = vi.fn();
      const scrollBegin = vi.fn();
      act(() => {
        grid.getApi().infiniteScroll.on.needLoadMoreData(requests);
        grid.getApi().core.on.scrollBegin(scrollBegin);
      });

      expect(grid.result.current.virtualizationEnabled).toBe(false);

      act(() => grid.result.current.onViewportScroll(0));

      expect(requests).not.toHaveBeenCalled();
      expect(scrollBegin).toHaveBeenCalledTimes(1);
      expect(grid.result.current.infiniteScrollState.dataLoading).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('useGridState focus and editor DOM behavior', () => {
  it('focuses the destination cell and selects an editor within the grid host', async () => {
    const grid = renderGridState(createEditableOptions());
    const host = document.createElement('div');
    host.innerHTML = '<button class="body-cell" data-row-id="e2" data-col-name="name"></button><input class="cell-editor" data-row-id="e2" data-col-name="name" value="alpha">';
    document.body.append(host);
    grid.result.current.gridContainerRef.current = host;
    const name = findColumn(grid.result.current.visibleColumns, 'name');
    const first = rowAt(grid.result.current.pipeline.visibleRows, 'e1');
    act(() => grid.result.current.handleCellKeyDown(first, name, createKeyEvent('ArrowDown').event));
    expect(grid.result.current.focusedCell).toEqual({ rowId: 'e2', columnName: 'name' });
    expect(document.activeElement).toBe(host.querySelector('button'));
    const input = host.querySelector('input')!;
    const select = vi.spyOn(input, 'select');
    act(() => grid.getApi().edit.beginCellEdit('e2', 'name'));
    await act(async () => { await new Promise<void>(resolve => requestAnimationFrame(() => resolve())); });
    expect(document.activeElement).toBe(input);
    expect(select).toHaveBeenCalled();
  });

  it('commits editor values on tab and arrow keys and moves to the adjacent cell', () => {
    const data = editableGridData();
    const grid = renderGridState(createEditableOptions({ data }));
    act(() => grid.getApi().edit.beginCellEdit('e1', 'name'));
    act(() => grid.result.current.updateEditingValue('Changed'));
    act(() => grid.result.current.handleEditorKeyDown(createEditorKeyEvent('Tab')));
    expect(data[0].name).toBe('Changed');
    expect(grid.result.current.focusedCell).toEqual({ rowId: 'e1', columnName: 'status' });
    act(() => grid.getApi().edit.beginCellEdit('e1', 'name'));
    act(() => grid.result.current.updateEditingValue('Again'));
    act(() => grid.result.current.handleEditorKeyDown(createEditorKeyEvent('ArrowDown')));
    expect(data[0].name).toBe('Again');
    expect(grid.result.current.focusedCell).toEqual({ rowId: 'e2', columnName: 'name' });
  });
});

describe('useGridState public operation coverage', () => {
  it('reports benchmark results and raises the completion event', async () => {
    const grid = renderGridState(createOptions());
    const listener = vi.fn();
    act(() => grid.getApi().core.on.benchmarkComplete(listener));
    let result: Awaited<ReturnType<UiGridApi['core']['benchmark']>> | undefined;
    await act(async () => { result = await grid.getApi().core.benchmark(3); });
    expect(result).toMatchObject({ iterations: 3, visibleRows: 4, renderedItems: 4 });
    expect(result!.totalMs).toBeGreaterThanOrEqual(0);
    expect(grid.result.current.benchmarkResult).toEqual(result);
    expect(listener).toHaveBeenCalledWith(result);
  });

  it('moves focus left, right and up and respects the grid edges', () => {
    const grid = renderGridState(createEditableOptions({ enableCellEdit: false }));
    const name = findColumn(grid.result.current.visibleColumns, 'name');
    const status = findColumn(grid.result.current.visibleColumns, 'status');
    const first = rowAt(grid.result.current.pipeline.visibleRows, 'e1');
    const second = rowAt(grid.result.current.pipeline.visibleRows, 'e2');
    act(() => grid.result.current.handleCellKeyDown(second, status, createKeyEvent('ArrowLeft').event));
    expect(grid.result.current.focusedCell).toEqual({ rowId: 'e2', columnName: 'name' });
    act(() => grid.result.current.handleCellKeyDown(second, name, createKeyEvent('ArrowUp').event));
    expect(grid.result.current.focusedCell).toEqual({ rowId: 'e1', columnName: 'name' });
    act(() => grid.result.current.handleCellKeyDown(first, name, createKeyEvent('ArrowRight').event));
    expect(grid.result.current.focusedCell).toEqual({ rowId: 'e1', columnName: 'status' });
    act(() => grid.result.current.handleCellKeyDown(first, name, createKeyEvent('ArrowUp').event));
    expect(grid.result.current.focusedCell).toEqual({ rowId: 'e1', columnName: 'name' });
  });

  it('keeps infinite-scroll directions and row counts consistent across resets', () => {
    const grid = renderGridState(createOptions({ virtualizationThreshold: 1, infiniteScrollDown: true }));
    act(() => grid.getApi().infiniteScroll.saveScrollPercentage());
    expect(grid.result.current.infiniteScrollState.previousVisibleRows).toBe(4);
    act(() => grid.getApi().infiniteScroll.dataRemovedTop(true, false));
    expect(grid.result.current.infiniteScrollState).toMatchObject({ scrollUp: true, scrollDown: false, dataLoading: false });
    act(() => grid.getApi().infiniteScroll.dataRemovedBottom(false, true));
    expect(grid.result.current.infiniteScrollState).toMatchObject({ scrollUp: false, scrollDown: true, dataLoading: false });
    act(() => grid.getApi().infiniteScroll.resetScroll(false, false));
    expect(grid.result.current.infiniteScrollState).toMatchObject({ scrollUp: false, scrollDown: false, dataLoading: false });
  });

  it('expands and collapses individual tree rows through the public API', () => {
    const grid = renderGridState(createOptions({ data: treeGridData(), enableTreeView: true }));
    act(() => grid.getApi().treeBase.expandRow('p1'));
    expect(grid.rowIds()).toEqual(['p1', 'c1', 'c2', 'p2']);
    act(() => grid.getApi().treeBase.expandRow('c1'));
    expect(grid.rowIds()).toContain('g1');
    act(() => grid.getApi().treeBase.collapseRow('p1'));
    expect(grid.rowIds()).toEqual(['p1', 'p2']);
  });
});

describe('useGridState reverse editor navigation', () => {
  it('commits and moves to the previous row or column', () => {
    const data = editableGridData();
    const grid = renderGridState(createEditableOptions({ data }));
    act(() => grid.getApi().edit.beginCellEdit('e2', 'revenue'));
    act(() => grid.result.current.updateEditingValue('123'));
    act(() => grid.result.current.handleEditorKeyDown(createKeyEvent('Enter', { shiftKey: true }).event as unknown as EditorKeyDownEvent));
    expect(data[1].revenue).toBe(123);
    expect(grid.result.current.focusedCell).toEqual({ rowId: 'e1', columnName: 'revenue' });
    act(() => grid.getApi().edit.beginCellEdit('e2', 'revenue'));
    act(() => grid.result.current.updateEditingValue('456'));
    act(() => grid.result.current.handleEditorKeyDown(createKeyEvent('Tab', { shiftKey: true }).event as unknown as EditorKeyDownEvent));
    expect(data[1].revenue).toBe(456);
    expect(grid.result.current.focusedCell).toEqual({ rowId: 'e2', columnName: 'status' });
    act(() => grid.getApi().edit.beginCellEdit('e2', 'name'));
    act(() => grid.result.current.handleEditorKeyDown(createEditorKeyEvent('ArrowUp')));
    expect(grid.result.current.focusedCell).toEqual({ rowId: 'e1', columnName: 'name' });
  });
});

describe('useGridState focus with unusual identities', () => {
  it('finds a cell with a numeric row id when native CSS escaping is unavailable', () => {
    vi.stubGlobal('CSS', {});
    const grid = renderGridState(createEditableOptions({ data: [{ id: '1', name: 'One' }, { id: '2', name: 'Two' }] }));
    const host = document.createElement('div');
    const cell = document.createElement('button');
    cell.className = 'body-cell';
    cell.dataset['rowId'] = '2';
    cell.dataset['colName'] = 'name';
    host.append(cell);
    document.body.append(host);
    grid.result.current.gridContainerRef.current = host;
    const first = rowAt(grid.result.current.pipeline.visibleRows, '1');
    const column = findColumn(grid.result.current.visibleColumns, 'name');
    act(() => grid.result.current.handleCellKeyDown(first, column, createKeyEvent('ArrowDown').event));
    expect(grid.result.current.focusedCell).toEqual({ rowId: '2', columnName: 'name' });
    expect(document.activeElement).toBe(cell);
  });
});

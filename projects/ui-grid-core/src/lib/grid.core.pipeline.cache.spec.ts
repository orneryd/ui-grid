import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SORT_DIRECTIONS } from './grid.constants';
import {
  buildGridPipeline,
  clearGridPipelineRowsCache,
  getCachedGridPipelineRows,
} from './grid.core.pipeline';
import type { BuildGridPipelineContext } from './grid.core.types';
import type { GridColumnDef, GridOptions, GridRecord, GridRow } from './grid.models';

const COLUMNS: GridColumnDef[] = [
  { name: 'name' },
  { name: 'status' },
  { name: 'revenue', type: 'number' },
];

function makeData(): GridRecord[] {
  return [
    { id: 'r1', name: 'Alpha', status: 'Active', revenue: 200 },
    { id: 'r2', name: 'Beta', status: 'Pilot', revenue: 100 },
    { id: 'r3', name: 'Gamma', status: 'Active', revenue: 300 },
    { id: 'r4', name: 'Delta', status: 'Active', revenue: 150 },
  ];
}

function makeOptions(data: readonly GridRecord[] = makeData()): GridOptions {
  return {
    id: 'coverage-grid',
    data,
    columnDefs: COLUMNS,
    rowIdentity: (row) => String(row['id']),
    enableSorting: true,
    enableFiltering: true,
    enableGrouping: false,
  };
}

function makeContext(overrides: Partial<BuildGridPipelineContext> = {}): BuildGridPipelineContext {
  return {
    options: makeOptions(),
    columns: COLUMNS,
    activeFilters: {},
    sortState: { columnName: 'name', direction: SORT_DIRECTIONS.asc },
    groupByColumns: [],
    collapsedGroups: {},
    hiddenRowReasons: {},
    expandedRows: {},
    expandedTreeRows: {},
    currentPage: 1,
    pageSize: 10,
    rowSize: 30,
    ...overrides,
  };
}

function ids(rows: readonly GridRow[]): string[] {
  return rows.map((row) => row.id);
}

function findCachedRow(context: BuildGridPipelineContext, rowId: string): GridRow {
  const row = getCachedGridPipelineRows(context).find((candidate) => candidate.id === rowId);
  if (!row) {
    throw new Error(`expected cached row ${rowId}`);
  }
  return row;
}

beforeEach(() => {
  clearGridPipelineRowsCache();
});

describe('grid pipeline row cache', () => {
  it('reuses the built row set for an unchanged context', () => {
    const context = makeContext();

    const first = getCachedGridPipelineRows(context);
    const second = getCachedGridPipelineRows(context);

    expect(second).toBe(first);
    expect(ids(second)).toEqual(['r1', 'r2', 'r3', 'r4']);
  });

  it('rebuilds rows when any cache input identity changes', () => {
    const context = makeContext();
    const baseline = getCachedGridPipelineRows(context);

    expect(getCachedGridPipelineRows({ ...context, rowSize: 44 })).not.toBe(baseline);
    expect(getCachedGridPipelineRows({ ...context, expandedRows: { r1: true } })).not.toBe(baseline);
    expect(getCachedGridPipelineRows({ ...context, hiddenRowReasons: { r1: ['manual'] } })).not.toBe(
      baseline,
    );
    expect(getCachedGridPipelineRows({ ...context, options: { ...context.options } })).not.toBe(
      baseline,
    );
    expect(
      getCachedGridPipelineRows({
        ...context,
        options: { ...context.options, data: [...context.options.data] },
      }),
    ).not.toBe(baseline);
  });

  it('applies expansion and hidden reasons when it rebuilds', () => {
    const context = makeContext({
      expandedRows: { r1: true },
      hiddenRowReasons: { r3: ['manual'] },
    });

    const rows = getCachedGridPipelineRows(context);

    expect(rows[0].expanded).toBe(true);
    expect(rows[1].expanded).toBe(false);
    expect(rows[2].visible).toBe(false);
    expect([...rows[2].invisibleReasons]).toEqual(['manual']);
  });

  it('clearGridPipelineRowsCache forces a fresh row set with the same identities', () => {
    const context = makeContext();
    const baseline = getCachedGridPipelineRows(context);

    clearGridPipelineRowsCache();
    const rebuilt = getCachedGridPipelineRows(context);

    expect(rebuilt).not.toBe(baseline);
    expect(ids(rebuilt)).toEqual(ids(baseline));
    expect(rebuilt[0]).not.toBe(baseline[0]);
  });
});

describe('grid pipeline filter reason hygiene', () => {
  it('restores rows hidden by a filter once the filters are cleared on a cached row set', () => {
    const context = makeContext({ activeFilters: { status: 'Active' } });

    // Rows are name-sorted: Alpha, Beta, Delta, Gamma.
    const filtered = buildGridPipeline(context);
    expect(ids(filtered.visibleRows)).toEqual(['r1', 'r4', 'r3']);

    const filteredOut = findCachedRow(context, 'r2');
    expect(filteredOut.visible).toBe(false);
    expect([...filteredOut.invisibleReasons]).toEqual(['filter:status']);

    const unfiltered = buildGridPipeline({ ...context, activeFilters: {} });

    expect(ids(unfiltered.visibleRows)).toEqual(['r1', 'r2', 'r4', 'r3']);
    expect(filteredOut.visible).toBe(true);
    expect(filteredOut.invisibleReasons.size).toBe(0);
  });

  it('keeps a consumer-invisible row hidden after its filter reason is cleared', () => {
    const context = makeContext({ activeFilters: { status: 'Active' } });

    buildGridPipeline(context);
    const hidden = findCachedRow(context, 'r2');
    expect([...hidden.invisibleReasons]).toEqual(['filter:status']);

    // Same path as `gridApi.core.setRowInvisible(row, 'manual')` while a filter
    // is active: both reasons now apply to the cached row.
    hidden.setThisRowInvisible('manual');

    const unfiltered = buildGridPipeline({ ...context, activeFilters: {} });

    expect(ids(unfiltered.visibleRows)).toEqual(['r1', 'r4', 'r3']);
    expect(hidden.visible).toBe(false);
    expect([...hidden.invisibleReasons]).toEqual(['manual']);
  });

  it('re-exposes filtered rows when filtering is disabled on the same options object', () => {
    const context = makeContext({ activeFilters: { status: 'Active' } });

    expect(ids(buildGridPipeline(context).visibleRows)).toEqual(['r1', 'r4', 'r3']);

    // Same options identity so the row cache is reused; this is the path where
    // stale `filter:` reasons would otherwise keep rows invisible forever.
    context.options.enableFiltering = false;
    const result = buildGridPipeline(context);

    expect(ids(result.visibleRows)).toEqual(['r1', 'r2', 'r4', 'r3']);
    expect(findCachedRow(context, 'r2').visible).toBe(true);
  });

  it('ignores active filters from the first pass when filtering starts disabled', () => {
    const context = makeContext({
      options: { ...makeOptions(), enableFiltering: false },
      activeFilters: { status: 'Active' },
    });

    const result = buildGridPipeline(context);

    expect(ids(result.visibleRows)).toEqual(['r1', 'r2', 'r4', 'r3']);
    expect(findCachedRow(context, 'r2').invisibleReasons.size).toBe(0);
  });

  it('hides and re-shows rows across filter term changes without rebuilding rows', () => {
    const context = makeContext({ activeFilters: { name: 'm' } });

    const rows = getCachedGridPipelineRows(context);
    expect(ids(buildGridPipeline(context).visibleRows)).toEqual(['r3']);

    const withBeta = buildGridPipeline({ ...context, activeFilters: { name: 'Beta' } });
    expect(ids(withBeta.visibleRows)).toEqual(['r2']);

    const cleared = buildGridPipeline({ ...context, activeFilters: {} });
    expect(ids(cleared.visibleRows)).toEqual(['r1', 'r2', 'r4', 'r3']);

    expect(getCachedGridPipelineRows({ ...context, activeFilters: {} })).toBe(rows);
  });
});

describe('grid pipeline result assembly', () => {
  it('reports totals, display items and virtualization for a small data set', () => {
    const context = makeContext();

    const result = buildGridPipeline(context);

    expect(result.totalItems).toBe(4);
    expect(result.virtualizationEnabled).toBe(false);
    expect(result.visibleRows).toHaveLength(4);
    expect(result.displayItems.filter((item) => item.kind === 'row')).toHaveLength(4);
  });

  it('honours external pagination totals without slicing the visible rows', () => {
    const context = makeContext({
      options: {
        ...makeOptions(),
        enablePagination: true,
        useExternalPagination: true,
        totalItems: 500,
        paginationPageSize: 2,
      },
      pageSize: 2,
    });

    const result = buildGridPipeline(context);

    expect(result.totalItems).toBe(500);
    expect(result.visibleRows).toHaveLength(4);
  });

  it('measures the pass with the injected clock', () => {
    const times = [1000, 1037];
    const now = vi.fn(() => times.shift() ?? 1037);

    const result = buildGridPipeline(makeContext({ now }));

    expect(now).toHaveBeenCalledTimes(2);
    expect(result.pipelineMs).toBe(37);
  });
});

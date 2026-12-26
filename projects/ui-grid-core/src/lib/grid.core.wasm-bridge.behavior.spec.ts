import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as bridge from './grid.core.wasm-bridge';
import * as pagination from './grid.core.pagination';
import * as infinite from './grid.core.infinite-scroll';
import * as edit from './grid.core.edit';
import type { GridOptions } from './grid.models';

const options: GridOptions = { id: 'bridge', data: [], columnDefs: [], enablePagination: true, paginationPageSize: 10, enableVirtualization: true };
const idle = { scrollUp: false, scrollDown: false, dataLoading: false, previousVisibleRows: 0 };

describe('real WASM bridge behavior', () => {
  beforeAll(async () => {
    bridge.setUiGridWasmPackageLoader(() => import('@ornery/ui-grid-wasm/bundler'));
    expect(await bridge.initWasmCore()).toBe(true);
  });
  afterAll(() => {
    bridge.clearWasmCoreModule();
    bridge.setUiGridWasmPackageLoader(null);
  });

  it('preserves pagination and virtualization results through the bridge', () => {
    for (const count of [0, 1, 37]) {
      expect(bridge.getEffectivePageSize(options, 10, count)).toEqual(pagination.getEffectivePageSize(options, 10, count));
      expect(bridge.getTotalPagesValue(options, count, 10)).toEqual(pagination.getTotalPagesValue(options, count, 10));
      expect(bridge.isVirtualizationEnabled(options, count)).toEqual(pagination.isVirtualizationEnabled(options, count));
    }
  });

  it('preserves infinite-scroll state and requests through the bridge', () => {
    for (const up of [false, true]) for (const down of [false, true]) {
      const state = { ...idle, scrollUp: up, scrollDown: down };
      const context = { state, startIndex: 0, visibleRows: 100, viewportRows: 20, threshold: 5 };
      expect(bridge.resetInfiniteScrollState(up, down)).toEqual(infinite.resetInfiniteScrollState(up, down));
      expect(bridge.setInfiniteScrollDirectionsState(idle, up, down)).toEqual(infinite.setInfiniteScrollDirectionsState(idle, up, down));
      expect(bridge.completeInfiniteScrollDataLoad(state, up, down)).toEqual(infinite.completeInfiniteScrollDataLoad(state, up, down));
      expect(bridge.saveInfiniteScrollPercentage(state, 20)).toEqual(infinite.saveInfiniteScrollPercentage(state, 20));
      expect(bridge.maybeRequestInfiniteScrollData(context)).toEqual(infinite.maybeRequestInfiniteScrollData(context));
    }
  });

  it('preserves edit sessions, typed values and keyboard decisions through the bridge', () => {
    for (const key of ['a', 'Enter', 'ArrowLeft']) {
      expect(bridge.isPrintableGridKey(key, false, false, false)).toEqual(edit.isPrintableGridKey(key, false, false, false));
    }
    expect(bridge.beginGridEditSession('r1', 'name', 'new')).toEqual(edit.beginGridEditSession('r1', 'name', 'new'));
    expect(bridge.isGridCellPosition({ rowId: 'r1', columnName: 'name' }, 'r1', 'name')).toBe(true);
    expect(bridge.clearGridEditSession()).toEqual(edit.clearGridEditSession());
    for (const value of [null, 42, 'text']) {
      expect(bridge.stringifyGridEditorValue(value)).toEqual(edit.stringifyGridEditorValue(value));
    }
    const column = { name: 'amount', type: 'number' as const };
    expect(bridge.parseGridEditedValue(column, '12', 5)).toEqual(edit.parseGridEditedValue(column, '12', 5));
    expect(bridge.shouldGridEditOnFocus(options, column)).toEqual(edit.shouldGridEditOnFocus(options, column));
  });
});

import { afterAll, describe, expect, it } from 'vitest';
import { SORT_DIRECTIONS } from './grid.constants';
import type { GridOptions } from './grid.models';
import { buildGridRows, clearWasmCoreModule, filterAndFlattenGridTreeRows, initWasmCore, setUiGridWasmPackageLoader } from './grid.core.wasm-bridge';

const data = [{ id: 'p', name: 'Parent', children: [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta' }] }];
const columns = [{ name: 'name' }];
const options: GridOptions = { id: 'tree', data, columnDefs: columns, enableTreeView: true, rowIdentity: row => String(row['id']) };
const sort = { columnName: null, direction: SORT_DIRECTIONS.none };

describe('tree filtering', () => {
  afterAll(() => { clearWasmCoreModule(); setUiGridWasmPackageLoader(null); });

  it('reveals matching descendants without changing saved expansion', () => {
    const rows = buildGridRows(options, 44, {}, {});
    const expanded = {};
    const result = filterAndFlattenGridTreeRows(rows, columns, options, { name: 'Alpha' }, expanded, sort);
    expect(result.map(row => row.id)).toEqual(['p', 'a']);
    expect(result[1]).toBe(rows[1]);
    expect(expanded).toEqual({});
    expect(filterAndFlattenGridTreeRows(rows, columns, options, { name: 'Alpha' }, { p: false }, sort).map(row => row.id)).toEqual(['p', 'a']);
    expect(filterAndFlattenGridTreeRows(rows, columns, options, {}, expanded, sort).map(row => row.id)).toEqual(['p']);
  });

  it('does not reveal manually hidden subtrees or expand for whitespace and disabled filters', () => {
    const hidden = buildGridRows(options, 44, { p: ['user'] }, {});
    expect(filterAndFlattenGridTreeRows(hidden, columns, options, { name: 'Alpha' }, {}, sort)).toEqual([]);
    const rows = buildGridRows(options, 44, {}, {});
    expect(filterAndFlattenGridTreeRows(rows, columns, options, { name: '  ' }, {}, sort).map(row => row.id)).toEqual(['p']);
    expect(filterAndFlattenGridTreeRows(rows, columns, { ...options, enableFiltering: false }, { name: 'Alpha' }, {}, sort).map(row => row.id)).toEqual(['p']);
  });

  it('uses the same behavior when the real WASM package is enabled', async () => {
    setUiGridWasmPackageLoader(() => import('@ornery/ui-grid-wasm/bundler'));
    expect(await initWasmCore()).toBe(true);
    const rows = buildGridRows(options, 44, {}, {});
    const result = filterAndFlattenGridTreeRows(rows, columns, options, { name: 'Alpha' }, {}, sort);
    expect(result.map(row => row.id)).toEqual(['p', 'a']);
    expect(result[1]).toBe(rows[1]);
  });
});

import { act, renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { GridOptions, UiGridApi } from '@ornery/ui-grid-core';
import { useGridState } from './useGridState';

it('reveals matching tree rows without persisting derived expansion', () => {
  let api!: UiGridApi;
  const options: GridOptions = {
    id: 'react-tree-filter', data: [{ id: 'p', name: 'Parent', children: [{ id: 'c', name: 'Child' }] }],
    columnDefs: [{ name: 'name' }], enableTreeView: true, rowIdentity: row => String(row['id']),
  };
  const { result } = renderHook(() => useGridState(options, registered => { api = registered; }));
  expect(result.current.pipeline.visibleRows.map(row => row.id)).toEqual(['p']);
  act(() => result.current.updateFilter('name', 'Child'));
  expect(result.current.pipeline.visibleRows.map(row => row.id)).toEqual(['p', 'c']);
  expect(result.current.isTreeRowExpanded(result.current.pipeline.visibleRows[0])).toBe(true);
  expect(api.treeView.getTreeView()).toEqual({});
  act(() => api.treeBase.toggleRowTreeState('p'));
  expect(result.current.pipeline.visibleRows.map(row => row.id)).toEqual(['p']);
  expect(result.current.isTreeRowExpanded(result.current.pipeline.visibleRows[0])).toBe(false);
  expect(api.treeView.getTreeView()).toEqual({});
  act(() => result.current.updateFilter('name', 'Chil'));
  expect(result.current.pipeline.visibleRows.map(row => row.id)).toEqual(['p', 'c']);
  act(() => result.current.clearAllFilters());
  expect(result.current.pipeline.visibleRows.map(row => row.id)).toEqual(['p']);
});

it('supports bulk collapse, filter changes and saved tree state', () => {
  let api!: UiGridApi;
  const options: GridOptions = {
    id: 'react-tree-bulk', data: [{ id: 'p', name: 'Parent', children: [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta' }] }],
    columnDefs: [{ name: 'name' }], enableTreeView: true, rowIdentity: row => String(row['id']),
  };
  const { result } = renderHook(() => useGridState(options, registered => { api = registered; }));
  act(() => result.current.updateFilter('name', 'Alpha'));
  expect(result.current.pipeline.visibleRows.map(row => row.id)).toEqual(['p', 'a']);
  act(() => api.treeBase.collapseAllRows());
  expect(result.current.pipeline.visibleRows.map(row => row.id)).toEqual(['p']);
  act(() => result.current.updateFilter('name', 'Beta'));
  expect(result.current.pipeline.visibleRows.map(row => row.id)).toEqual(['p', 'b']);
  act(() => api.treeBase.expandAllRows());
  expect(result.current.pipeline.visibleRows.map(row => row.id)).toEqual(['p', 'b']);
  act(() => api.treeView.setTreeView({ p: false }));
  expect(result.current.pipeline.visibleRows.map(row => row.id)).toEqual(['p']);
  act(() => api.saveState.restore({ treeView: { p: true } }));
  expect(result.current.pipeline.visibleRows.map(row => row.id)).toEqual(['p', 'b']);
  act(() => api.treeView.setTreeView({}));
  expect(result.current.pipeline.visibleRows.map(row => row.id)).toEqual(['p', 'b']);
  act(() => result.current.clearAllFilters());
  expect(result.current.pipeline.visibleRows.map(row => row.id)).toEqual(['p']);
});

import { afterEach, describe, expect, it } from 'vitest';
import type { UiGridApi } from '@ornery/ui-grid-core/typescript';
import { createVanillaGridController } from './grid-controller';

afterEach(() => { document.body.innerHTML = ''; });

async function waitFor(assertion: () => boolean): Promise<void> {
  const deadline = Date.now() + 5000;
  while (!assertion()) {
    if (Date.now() >= deadline) throw new Error('Timed out waiting for tree update');
    await new Promise(resolve => setTimeout(resolve, 10));
  }
}

describe('filtering tree rows', () => {
  it('reveals a matching descendant and preserves interactive tree controls', () => {
    let api!: UiGridApi;
    const controller = createVanillaGridController({
      id: 'filtered-tree',
      data: [
        { id: 'parent', name: 'Parent', children: [{ id: 'branch', name: 'Branch', children: [{ id: 'match', name: 'Needle' }, { id: 'other', name: 'Other' }] }] },
        { id: 'unrelated', name: 'Unrelated' },
      ],
      columnDefs: [{ name: 'name' }], enableTreeView: true, enableFiltering: true,
      rowIdentity: row => String(row['id']), onRegisterApi: registered => { api = registered as UiGridApi; },
    });
    expect(api.core.getVisibleRows().map(row => row.id)).toEqual(['parent', 'unrelated']);
    api.core.setFilter('name', 'Needle');
    expect(api.core.getVisibleRows().map(row => row.id)).toEqual(['parent', 'branch', 'match']);
    const parent = api.core.getVisibleRows()[0];
    expect(controller.isTreeRowExpanded(parent)).toBe(true);
    expect(controller.getState().expandedTreeRows).toEqual({});
    api.treeBase.collapseRow('parent');
    expect(api.core.getVisibleRows().map(row => row.id)).toEqual(['parent']);
    expect(controller.isTreeRowExpanded(parent)).toBe(false);
    api.treeBase.expandRow('parent');
    expect(api.core.getVisibleRows().map(row => row.id)).toEqual(['parent', 'branch', 'match']);
    api.core.clearAllFilters();
    expect(api.core.getVisibleRows().map(row => row.id)).toEqual(['parent', 'branch', 'unrelated']);
    expect(controller.getState().expandedTreeRows).toEqual({ parent: true });
  });
});

it('keeps filter-driven expansion out of saved state and resets temporary collapses for a new filter', () => {
  let api!: UiGridApi;
  const controller = createVanillaGridController({
    id: 'tree-state', data: [{ id: 'p', name: 'Parent', children: [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta' }] }],
    columnDefs: [{ name: 'name' }], enableTreeView: true,
    rowIdentity: row => String(row['id']), onRegisterApi: registered => { api = registered as UiGridApi; },
  });
  const events: string[] = [];
  api.treeBase.on.rowCollapsed(row => events.push(`collapsed:${row.id}`));
  api.treeBase.on.rowExpanded(row => events.push(`expanded:${row.id}`));
  const savedTree = api.saveState.save().treeView;
  api.core.setFilter('name', 'Alpha');
  expect(api.core.getVisibleRows().map(row => row.id)).toEqual(['p', 'a']);
  expect(api.treeView.getTreeView()).toEqual({});
  expect(api.saveState.save().treeView).toEqual(savedTree);
  api.treeBase.toggleRowTreeState('p');
  expect(api.core.getVisibleRows().map(row => row.id)).toEqual(['p']);
  expect(events).toEqual(['collapsed:p']);
  api.core.setFilter('name', 'Beta');
  expect(api.core.getVisibleRows().map(row => row.id)).toEqual(['p', 'b']);
  api.core.clearAllFilters();
  expect(api.core.getVisibleRows().map(row => row.id)).toEqual(['p']);
  expect(controller.getState().expandedTreeRows).toEqual({});
});

it('handles collapse-all, expand-all and filter changes on a revealed tree', () => {
  let api!: UiGridApi;
  createVanillaGridController({
    id: 'tree-bulk', data: [{ id: 'p', name: 'Parent', children: [{ id: 'c', name: 'Child' }] }],
    columnDefs: [{ name: 'name' }], enableTreeView: true,
    rowIdentity: row => String(row['id']), onRegisterApi: registered => { api = registered as UiGridApi; },
  });
  api.core.setFilter('name', 'Child');
  expect(api.core.getVisibleRows().map(row => row.id)).toEqual(['p', 'c']);
  api.treeBase.collapseAllRows();
  expect(api.core.getVisibleRows().map(row => row.id)).toEqual(['p']);
  api.treeBase.expandAllRows();
  expect(api.core.getVisibleRows().map(row => row.id)).toEqual(['p', 'c']);
  api.core.setFilter('name', 'no match');
  expect(api.core.getVisibleRows()).toEqual([]);
});

it('renders and toggles the effective expansion of a filtered tree', async () => {
  const { mountVanillaUiGrid } = await import('./index');
  const container = document.createElement('div');
  document.body.append(container);
  let api!: UiGridApi;
  const grid = await mountVanillaUiGrid(container, {
    id: 'tree-ui', data: [{ id: 'p', name: 'Parent', children: [{ id: 'c', name: 'Child' }] }],
    columnDefs: [{ name: 'name' }], enableTreeView: true,
    rowIdentity: row => String(row['id']), onRegisterApi: registered => { api = registered as UiGridApi; },
  });
  api.core.setFilter('name', 'Child');
  const root = grid.shadowRoot!;
  await waitFor(() => Boolean(root.querySelector('.body-cell[data-row="c"]')));
  const toggle = root.querySelector<HTMLElement>('[data-action="toggle-tree"][data-row="p"]')!;
  expect(toggle.getAttribute('aria-label')).toMatch(/collapse/i);
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  expect(root.querySelector('.body-cell[data-row="c"]')).not.toBeNull();
  toggle.click();
  await waitFor(() => !root.querySelector('.body-cell[data-row="c"]'));
  expect(root.querySelector('.body-cell[data-row="c"]')).toBeNull();
  expect(root.querySelector('[data-action="toggle-tree"][data-row="p"]')?.getAttribute('aria-label')).toMatch(/expand/i);
  expect(root.querySelector('[data-action="toggle-tree"][data-row="p"]')?.getAttribute('aria-expanded')).toBe('false');
  grid.remove();
  container.remove();
});

it('restores a previously expanded branch after a temporary filtered collapse', () => {
  let api!: UiGridApi;
  const controller = createVanillaGridController({
    id: 'tree-restore', data: [{ id: 'p', name: 'Parent', children: [{ id: 'c', name: 'Child' }] }],
    columnDefs: [{ name: 'name' }], enableTreeView: true,
    rowIdentity: row => String(row['id']), onRegisterApi: registered => { api = registered as UiGridApi; },
  });
  api.treeView.setTreeView({ p: true });
  api.core.setFilter('name', 'Child');
  expect(controller.isTreeRowExpanded(api.core.getVisibleRows()[0])).toBe(true);
  api.treeBase.toggleRowTreeState('p');
  expect(api.treeView.getTreeView()).toEqual({});
  api.treeView.setTreeView({ p: false });
  expect(api.core.getVisibleRows().map(row => row.id)).toEqual(['p']);
  api.treeView.setTreeView({ p: true });
  expect(api.core.getVisibleRows().map(row => row.id)).toEqual(['p', 'c']);
  api.core.clearAllFilters();
  expect(api.treeView.getTreeView()).toEqual({ p: true });
  expect(api.core.getVisibleRows().map(row => row.id)).toEqual(['p', 'c']);
});

it('reveals new matching descendants when grid data changes while filtering', () => {
  let api!: UiGridApi;
  const controller = createVanillaGridController({
    id: 'tree-refresh', data: [{ id: 'p', name: 'Parent', children: [{ id: 'a', name: 'Alpha' }] }],
    columnDefs: [{ name: 'name' }], enableTreeView: true,
    rowIdentity: row => String(row['id']), onRegisterApi: registered => { api = registered as UiGridApi; },
  });
  api.core.setFilter('name', 'Needle');
  expect(api.core.getVisibleRows()).toEqual([]);
  controller.refreshData([{ id: 'p', name: 'Parent', children: [{ id: 'b', name: 'Needle' }] }]);
  expect(api.core.getVisibleRows().map(row => row.id)).toEqual(['p', 'b']);
  expect(controller.isTreeRowExpanded(api.core.getVisibleRows()[0])).toBe(true);
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SORT_DIRECTIONS, clearRustWasmGridEngine } from '@ornery/ui-grid-core';

import {
  createVanillaGridController,
  type GridOptions,
  type UiGridApi,
  type VanillaGridController,
} from './index';

/**
 * Behavioural tests for the public `VanillaGridController` surface.
 *
 * The element-level suites cover rendering and DOM wiring; this file drives
 * the controller directly so state transitions, option reconciliation and
 * the DOM-free hooks (viewport, benchmark, importer/exporter/rowEdit
 * handlers) are pinned without a shadow root in the way.
 */

interface Row extends Record<string, unknown> {
  id: string;
  name: string;
  status?: string;
  score?: number;
  children?: Row[];
}

function defaultData(): Row[] {
  return [
    { id: 'r1', name: 'Alpha', status: 'Active' },
    { id: 'r2', name: 'Beta', status: 'Pilot' },
    { id: 'r3', name: 'Gamma', status: 'Draft' },
    { id: 'r4', name: 'Delta', status: 'Active' },
  ];
}

const controllers: VanillaGridController[] = [];

interface Harness {
  controller: VanillaGridController;
  api: UiGridApi;
  options: GridOptions;
}

function baseOptions(overrides: Partial<GridOptions> = {}): GridOptions {
  let capturedApi: UiGridApi | undefined;
  const options: GridOptions = {
    id: 'controller-behaviour-grid',
    data: defaultData(),
    columnDefs: [
      { name: 'name', displayName: 'Name' },
      { name: 'status', displayName: 'Status' },
    ],
    rowIdentity: (entity) => String(entity['id']),
    onRegisterApi: (api) => {
      capturedApi = api as UiGridApi;
    },
    ...overrides,
  };
  Object.defineProperty(options, '__api', { enumerable: false, get: () => capturedApi });
  return options;
}

function makeController(overrides: Partial<GridOptions> = {}): Harness {
  const options = baseOptions(overrides);
  const controller = createVanillaGridController(options);
  controllers.push(controller);
  const api = (options as unknown as { __api: UiGridApi | undefined }).__api;
  if (!api) throw new Error('onRegisterApi was never invoked');
  return { controller, api, options };
}

function visibleIds(controller: VanillaGridController): string[] {
  return controller.getSnapshot().pipeline.visibleRows.map((row) => row.id);
}

function stubAnchorDownloads(): Array<{
  href: string;
  download: string;
  click: ReturnType<typeof vi.fn>;
}> {
  const anchors: Array<{ href: string; download: string; click: ReturnType<typeof vi.fn> }> = [];
  const originalCreateElement = document.createElement.bind(document);
  vi.spyOn(document, 'createElement').mockImplementation(((
    tagName: string,
    creationOptions?: ElementCreationOptions,
  ) => {
    if (tagName === 'a') {
      const anchor = { href: '', download: '', click: vi.fn() };
      anchors.push(anchor);
      return anchor as unknown as HTMLElement;
    }
    return originalCreateElement(tagName, creationOptions);
  }) as typeof document.createElement);
  return anchors;
}

function stubObjectUrls(): { create: ReturnType<typeof vi.fn>; revoke: ReturnType<typeof vi.fn> } {
  const create = vi.fn(() => 'blob:mock-url');
  const revoke = vi.fn();
  vi.stubGlobal('URL', { createObjectURL: create, revokeObjectURL: revoke });
  return { create, revoke };
}

describe('vanilla grid controller public behaviour', () => {
  beforeEach(() => {
    controllers.length = 0;
  });

  afterEach(() => {
    for (const controller of controllers.splice(0)) {
      controller.dispose();
    }
    clearRustWasmGridEngine();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('setOptions reconciliation', () => {
    it('keeps interactive sort and filters when the data is replaced', () => {
      const { controller, options } = makeController();
      controller.setFilter('status', 'Active');
      controller.sortColumn('name', SORT_DIRECTIONS.asc);
      expect(visibleIds(controller)).toEqual(['r1', 'r4']);

      controller.setOptions({
        ...options,
        data: [
          { id: 'n1', name: 'Zulu', status: 'Active' },
          { id: 'n2', name: 'Able', status: 'Draft' },
        ],
      });

      expect(controller.getSnapshot().activeFilters).toEqual({ status: 'Active' });
      expect(controller.getSnapshot().sortState).toEqual({
        columnName: 'name',
        direction: SORT_DIRECTIONS.asc,
      });
      expect(visibleIds(controller)).toEqual(['n1']);
    });

    it('only applies paginationCurrentPage when the consumer value changes', () => {
      const tenRows: Row[] = Array.from({ length: 10 }, (_, index) => ({
        id: `r${index}`,
        name: `Row ${index}`,
        status: 'Active',
      }));
      const { controller, options } = makeController({
        data: tenRows,
        paginationPageSize: 2,
      });

      controller.seekPage(3);
      expect(controller.getSnapshot().currentPage).toBe(3);

      controller.setOptions({ ...options });
      expect(controller.getSnapshot().currentPage).toBe(3);

      controller.setOptions({ ...options, paginationCurrentPage: 2.6 });
      expect(controller.getSnapshot().currentPage).toBe(2);

      controller.setOptions({ ...options, paginationCurrentPage: Number.NaN });
      expect(controller.getSnapshot().currentPage).toBe(1);
    });

    it('reconciles column order against the incoming column definitions', () => {
      const { controller, options } = makeController({
        enableColumnMoving: true,
        columnDefs: [{ name: 'name' }, { name: 'status' }],
      });
      controller.moveVisibleColumn('status', 'name');
      expect(controller.getState().columnOrder).toEqual(['status', 'name']);

      controller.setOptions({
        ...options,
        columnDefs: [{ name: 'name' }, { name: 'status' }, { name: 'note' }],
      });
      expect(controller.getState().columnOrder).toEqual(['status', 'name', 'note']);
      expect(controller.getSnapshot().visibleColumns.map((column) => column.name)).toEqual([
        'status',
        'name',
        'note',
      ]);

      controller.setOptions({ ...options, columnDefs: [{ name: 'name' }] });
      expect(controller.getState().columnOrder).toEqual(['name']);
    });

    it('does not clobber interactive grouping unless the declarative value changes', () => {
      const { controller, options } = makeController({
        enableGrouping: true,
        grouping: { groupBy: ['status'] },
      });
      expect(controller.getSnapshot().groupByColumns).toEqual(['status']);

      controller.toggleGrouping('name');
      expect(controller.getSnapshot().groupByColumns).toEqual(['status', 'name']);

      controller.setOptions({ ...options });
      expect(controller.getSnapshot().groupByColumns).toEqual(['status', 'name']);

      controller.setOptions({ ...options, grouping: undefined });
      expect(controller.getSnapshot().groupByColumns).toEqual(['status', 'name']);

      controller.setOptions({ ...options });
      expect(controller.getSnapshot().groupByColumns).toEqual(['status']);

      controller.toggleGrouping('status');
      expect(controller.getSnapshot().groupByColumns).toEqual([]);
    });

    it('does not re-pin columns the user un-pinned unless the pin config changes', () => {
      const { controller, options } = makeController({
        enablePinning: true,
        columnDefs: [{ name: 'name' }, { name: 'status', pinnedLeft: true }],
      });
      expect(controller.getSnapshot().pinnedColumns).toEqual({ status: 'left' });

      controller.pinColumn('status', 'none');
      expect(controller.getSnapshot().pinnedColumns).toEqual({});

      controller.setOptions({ ...options });
      expect(controller.getSnapshot().pinnedColumns).toEqual({});

      controller.setOptions({
        ...options,
        columnDefs: [{ name: 'name' }, { name: 'status', pinnedRight: true }],
      });
      expect(controller.getSnapshot().pinnedColumns).toEqual({ status: 'right' });
    });

    it('re-seeds infinite-scroll directions only when the options value flips', () => {
      const { controller, api, options } = makeController({
        enableInfiniteScroll: true,
        infiniteScrollUp: true,
        infiniteScrollDown: true,
      });
      expect(controller.getInfiniteScrollState()).toMatchObject({
        scrollUp: true,
        scrollDown: true,
      });

      api.infiniteScroll.setScrollDirections(false, false);
      expect(controller.getInfiniteScrollState()).toMatchObject({
        scrollUp: false,
        scrollDown: false,
      });

      controller.setOptions({ ...options });
      expect(controller.getInfiniteScrollState()).toMatchObject({
        scrollUp: false,
        scrollDown: false,
      });

      controller.setOptions({ ...options, infiniteScrollUp: false });
      expect(controller.getInfiniteScrollState()).toMatchObject({
        scrollUp: false,
        scrollDown: true,
      });
    });

    it('adopts the incoming column order when the grid started without columns', () => {
      const { controller, options } = makeController({ columnDefs: [] });
      expect(controller.getState().columnOrder).toEqual([]);

      controller.setOptions({
        ...options,
        columnDefs: [{ name: 'name' }, { name: 'status' }],
      });
      expect(controller.getState().columnOrder).toEqual(['name', 'status']);
      expect(controller.getSnapshot().visibleColumns.map((column) => column.name)).toEqual([
        'name',
        'status',
      ]);
    });

    it('restores the declared pins when the pin configuration is reintroduced', () => {
      const { controller, options } = makeController({
        enablePinning: true,
        columnDefs: [{ name: 'name' }, { name: 'status', pinnedLeft: true }],
      });

      controller.pinColumn('status', 'right');
      expect(controller.getSnapshot().pinnedColumns).toEqual({ status: 'right' });

      controller.setOptions({ ...options, columnDefs: [{ name: 'name' }, { name: 'status' }] });
      expect(controller.getSnapshot().pinnedColumns).toEqual({ status: 'right' });

      controller.setOptions({ ...options });
      expect(controller.getSnapshot().pinnedColumns).toEqual({ status: 'left' });
    });
  });

  describe('refreshData and subscription lifecycle', () => {
    it('rebuilds the pipeline from new data without losing sort or filter state', () => {
      const { controller } = makeController();
      controller.setFilter('status', 'Active');
      controller.sortColumn('name', SORT_DIRECTIONS.asc);
      const snapshots: number[] = [];
      const unsubscribe = controller.subscribe((snapshot) => {
        snapshots.push(snapshot.pipeline.visibleRows.length);
      });
      expect(snapshots).toEqual([2]);

      controller.refreshData([
        { id: 'n2', name: 'Zulu', status: 'Active' },
        { id: 'n1', name: 'Able', status: 'Draft' },
      ]);

      expect(snapshots).toEqual([2, 1]);
      expect(visibleIds(controller)).toEqual(['n2']);
      expect(controller.getSnapshot().activeFilters).toEqual({ status: 'Active' });
      unsubscribe();
    });

    it('stops notifying after unsubscribe and dispose', () => {
      const { controller } = makeController();
      const listener = vi.fn();
      const unsubscribe = controller.subscribe(listener);
      expect(listener).toHaveBeenCalledTimes(1);

      controller.setFilter('status', 'Active');
      expect(listener).toHaveBeenCalledTimes(2);

      unsubscribe();
      controller.setFilter('status', 'Draft');
      expect(listener).toHaveBeenCalledTimes(2);

      const second = vi.fn();
      controller.subscribe(second);
      controller.dispose();
      controller.setFilter('status', 'Pilot');
      expect(second).toHaveBeenCalledTimes(1);
      expect(() => controller.dispose()).not.toThrow();
    });
  });

  describe('display items and grouping', () => {
    it('reports group and row display items and hides rows of collapsed groups', () => {
      const { controller } = makeController({
        enableGrouping: true,
        grouping: { groupBy: ['status'] },
      });

      const items = controller.getDisplayItems();
      const group = items[0];
      if (!group || group.kind !== 'group') throw new Error('expected a leading group item');
      expect(group.field).toBe('status');
      expect(group.count).toBe(2);
      expect(group.collapsed).toBe(false);
      expect(items.filter((item) => item.kind === 'row')).toHaveLength(4);

      controller.setCollapsedGroup(group.id, true);
      const collapsedItems = controller.getDisplayItems();
      const collapsedGroup = collapsedItems.find((item) => item.kind === 'group');
      expect(collapsedGroup?.kind === 'group' ? collapsedGroup.collapsed : null).toBe(true);
      expect(collapsedItems.filter((item) => item.kind === 'row').length).toBeLessThan(4);
    });

    it('emits an expandable display item only while the row is expanded', () => {
      const { controller } = makeController({
        enableExpandable: true,
        expandableRowTemplate: {},
      });
      expect(controller.getDisplayItems().some((item) => item.kind === 'expandable')).toBe(false);

      controller.toggleRowExpansion('r1');
      const expandable = controller.getDisplayItems().find((item) => item.kind === 'expandable');
      expect(expandable?.id).toBe('r1:expandable');
      expect(controller.getDisplayItems()).toHaveLength(5);
    });
  });

  describe('expandable rows', () => {
    it('raises rowExpandedStateChanged and tracks expanded state across toggles', () => {
      const { controller, api } = makeController({
        enableExpandable: true,
        expandableRowTemplate: {},
      });
      const events: Array<[string, boolean]> = [];
      api.expandable.on.rowExpandedStateChanged((row, expanded) => {
        events.push([row.id, expanded]);
      });

      controller.toggleRowExpansion('r1');
      expect(events).toEqual([['r1', true]]);
      expect(controller.getState().expandedRows).toEqual({ r1: true });

      controller.toggleRowExpansion('r1');
      expect(events).toEqual([
        ['r1', true],
        ['r1', false],
      ]);
      expect(controller.getState().expandedRows).toEqual({ r1: false });
    });

    it('ignores expansion requests when no expandable template is configured', () => {
      const { controller, api } = makeController({ enableExpandable: true });
      const listener = vi.fn();
      api.expandable.on.rowExpandedStateChanged(listener);

      controller.toggleRowExpansion('r1');
      expect(listener).not.toHaveBeenCalled();
      expect(controller.getState().expandedRows).toEqual({});
      expect(controller.isExpandableEnabled()).toBe(false);

      controller.setOptions({
        ...controller.getOptions(),
        expandableRowTemplate: {},
      });
      expect(controller.isExpandableEnabled()).toBe(true);
    });

    it('expandAllRows, toggleAllRows and collapseAllRows drive the whole data set', () => {
      const { controller, api } = makeController({
        enableExpandable: true,
        expandableRowTemplate: {},
      });

      controller.expandAllRows();
      expect(controller.getState().expandedRows).toEqual({
        r1: true,
        r2: true,
        r3: true,
        r4: true,
      });

      api.expandable.toggleAllRows();
      expect(controller.getState().expandedRows).toEqual({});

      api.expandable.toggleAllRows();
      expect(Object.keys(controller.getState().expandedRows ?? {})).toHaveLength(4);

      controller.collapseAllRows();
      expect(controller.getState().expandedRows).toEqual({});
    });

    it('expands and collapses every row through the expandable API', () => {
      const { controller, api } = makeController({
        enableExpandable: true,
        expandableRowTemplate: {},
      });

      api.expandable.expandAllRows();
      expect(controller.getState().expandedRows).toEqual({
        r1: true,
        r2: true,
        r3: true,
        r4: true,
      });

      api.expandable.collapseAllRows();
      expect(controller.getState().expandedRows).toEqual({});
    });
  });

  describe('tree rows', () => {
    function treeHarness(): Harness {
      return makeController({
        enableTreeView: true,
        data: [
          {
            id: 'p1',
            name: 'Parent',
            status: 'Active',
            children: [{ id: 'c1', name: 'Child', status: 'Active' }],
          },
          { id: 'p2', name: 'Leaf', status: 'Draft' },
        ],
      });
    }

    it('starts collapsed and reveals children only after expanding', () => {
      const { controller, api } = treeHarness();
      expect(visibleIds(controller)).toEqual(['p1', 'p2']);

      const expanded: string[] = [];
      const collapsed: string[] = [];
      api.treeBase.on.rowExpanded((row) => expanded.push(row.id));
      api.treeBase.on.rowCollapsed((row) => collapsed.push(row.id));

      api.treeBase.toggleRowTreeState('p1');
      expect(expanded).toEqual(['p1']);
      expect(visibleIds(controller)).toEqual(['p1', 'c1', 'p2']);
      expect(api.treeView.getTreeView()).toEqual({ p1: true });
      expect(api.treeBase.getRowChildren('p1').map((row) => row.id)).toEqual(['c1']);

      const parent = controller.findRowByIdPublic('p1');
      if (!parent) throw new Error('expected parent row');
      expect(controller.isTreeRowExpanded(parent)).toBe(true);
      expect(controller.treeToggleLabel(parent)).toBe(controller.getSnapshot().labels.treeCollapse);

      api.treeBase.toggleRowTreeState('p1');
      expect(collapsed).toEqual(['p1']);
      expect(visibleIds(controller)).toEqual(['p1', 'p2']);
      expect(controller.treeToggleLabel(parent)).toBe(controller.getSnapshot().labels.treeExpand);
      expect(controller.getState().expandedTreeRows).toEqual({ p1: false });

      api.treeBase.expandRow('p1');
      expect(visibleIds(controller)).toEqual(['p1', 'c1', 'p2']);
      api.treeBase.collapseRow('p1');
      expect(visibleIds(controller)).toEqual(['p1', 'p2']);
    });

    it('expandAllTreeRows only expands rows that actually have children', () => {
      const { controller, api } = treeHarness();

      controller.expandAllTreeRows();
      expect(controller.getState().expandedTreeRows).toEqual({ p1: true });
      expect(visibleIds(controller)).toEqual(['p1', 'c1', 'p2']);

      controller.collapseAllTreeRows();
      expect(controller.getState().expandedTreeRows).toEqual({});
      expect(visibleIds(controller)).toEqual(['p1', 'p2']);

      api.treeBase.expandAllRows();
      expect(controller.getState().expandedTreeRows).toEqual({ p1: true });
    });

    it('setTreeRowExpanded accepts entities and clears state on collapse', () => {
      const { controller, options } = treeHarness();
      const leaf = options.data[1]!;

      controller.setTreeRowExpanded(leaf, true);
      expect(controller.getState().expandedTreeRows).toEqual({ p2: true });

      controller.setTreeRowExpanded('p2', false);
      expect(controller.getState().expandedTreeRows).toEqual({});
    });

    it('collapses all tree rows and applies a whole tree view through the API', () => {
      const { controller, api } = treeHarness();

      api.treeBase.expandAllRows();
      expect(controller.getState().expandedTreeRows).toEqual({ p1: true });

      api.treeBase.collapseAllRows();
      expect(controller.getState().expandedTreeRows).toEqual({});
      expect(visibleIds(controller)).toEqual(['p1', 'p2']);

      api.treeView.setTreeView({ p1: true });
      expect(api.treeView.getTreeView()).toEqual({ p1: true });
      expect(visibleIds(controller)).toEqual(['p1', 'c1', 'p2']);
    });

    it('shows the tree toggle on the primary column only and honors showTreeExpandNoChildren', () => {
      const { controller, options } = treeHarness();
      const columns = controller.getSnapshot().visibleColumns;
      const nameColumn = columns.find((column) => column.name === 'name')!;
      const statusColumn = columns.find((column) => column.name === 'status')!;
      const parent = controller.findRowByIdPublic('p1')!;
      const leaf = controller.findRowByIdPublic('p2')!;

      expect(controller.isTreeEnabled()).toBe(true);
      expect(controller.showTreeToggle(parent, nameColumn)).toBe(true);
      expect(controller.showTreeToggle(parent, statusColumn)).toBe(false);
      expect(controller.showTreeToggle(leaf, nameColumn)).toBe(true);

      controller.setOptions({ ...options, showTreeExpandNoChildren: false });
      expect(controller.showTreeToggle(leaf, nameColumn)).toBe(false);
      expect(controller.showTreeToggle(parent, nameColumn)).toBe(true);
    });
  });

  describe('column layout and viewport', () => {
    it('floors and clamps the viewport width used for template columns', () => {
      const { controller } = makeController({
        columnDefs: [{ name: 'name', displayName: 'Name' }],
      });
      expect(controller.getSnapshot().gridTemplateColumns).toBe('minmax(11rem, 1fr)');

      controller.setViewportWidth(500.9);
      expect(controller.getViewportWidth()).toBe(498);
      expect(controller.getSnapshot().gridTemplateColumns).toBe('498px');

      controller.setViewportWidth(-10);
      expect(controller.getViewportWidth()).toBe(0);
      expect(controller.getSnapshot().gridTemplateColumns).toBe('minmax(11rem, 1fr)');
    });

    it('computes template columns for a drag-resize without mutating column state', () => {
      const { controller } = makeController({
        columnDefs: [{ name: 'name', displayName: 'Name' }],
      });
      controller.setViewportWidth(400);

      expect(controller.buildTemplateColumnsWithOverride('name', 300.9)).toBe('301px');
      expect(controller.buildTemplateColumnsWithOverride('name', 40)).toBe('88px');
      expect(controller.getSnapshot().visibleColumns[0]!.width).toBeUndefined();

      controller.setColumnWidthOverride('name', 120);
      expect(controller.getSnapshot().visibleColumns[0]!.width).toBe('120px');
      expect(controller.getState().columnWidthOverrides).toEqual({ name: '120px' });
    });

    it('reports column resizing and pagination-control capability from options', () => {
      const { controller } = makeController();
      expect(controller.canResizeColumns()).toBe(true);
      expect(controller.shouldShowPaginationControls()).toBe(false);

      controller.setOptions({ ...controller.getOptions(), enableColumnResizing: false });
      expect(controller.canResizeColumns()).toBe(false);

      controller.setOptions({ ...controller.getOptions(), paginationPageSize: 10 });
      expect(controller.shouldShowPaginationControls()).toBe(true);

      controller.setOptions({
        ...controller.getOptions(),
        paginationPageSize: 10,
        enablePaginationControls: false,
      });
      expect(controller.shouldShowPaginationControls()).toBe(false);
    });
  });

  describe('cell editability and labels', () => {
    it('evaluates cellEditableCondition per row and respects the column opt-in', () => {
      const { controller, options } = makeController({
        enableCellEdit: true,
        columnDefs: [
          { name: 'name', displayName: 'Name', enableCellEdit: true },
          {
            name: 'status',
            displayName: 'Status',
            enableCellEdit: true,
            cellEditableCondition: ({ row }) => row['status'] === 'Active',
          },
        ],
      });
      const columns = controller.getSnapshot().visibleColumns;
      const nameColumn = columns.find((column) => column.name === 'name')!;
      const statusColumn = columns.find((column) => column.name === 'status')!;

      const active = controller.findRowByIdPublic('r1')!;
      const pilot = controller.findRowByIdPublic('r2')!;
      expect(controller.isCellEditable(active, nameColumn)).toBe(true);
      expect(controller.isCellEditable(active, statusColumn)).toBe(true);
      expect(controller.isCellEditable(pilot, statusColumn)).toBe(false);

      controller.setOptions({ ...options, cellEditableCondition: false });
      expect(controller.isCellEditable(active, nameColumn)).toBe(false);
    });

    it('derives header, group and singular/plural group labels', () => {
      const { controller } = makeController();
      const columns = controller.getSnapshot().visibleColumns;
      const labels = controller.getSnapshot().labels;

      expect(controller.headerLabel(columns[0]!)).toBe('Name');
      expect(controller.headerLabel({ name: 'createdAt' })).toBe('Created At');

      const group = {
        kind: 'group' as const,
        id: 'status:Active',
        depth: 0,
        field: 'status',
        label: 'Active',
        count: 2,
        collapsed: false,
      };
      expect(controller.groupColumnLabel(group)).toBe('Status');
      expect(controller.groupColumnLabel({ ...group, field: 'missing' })).toBe('missing');
      expect(controller.groupRowsSuffix(group)).toBe(labels.groupRowsSuffix);
      expect(controller.groupRowsSuffix({ ...group, count: 1 })).toBe('row');
      expect(controller.groupDisclosureLabel(group)).toBe(labels.groupCollapse);
      expect(controller.groupDisclosureLabel({ ...group, collapsed: true })).toBe(
        labels.groupExpand,
      );
    });

    it('falls back to the bundled singular group suffix for a translated plural', () => {
      const { controller } = makeController({ labels: { groupRowsSuffix: 'lignes' } });
      const group = {
        kind: 'group' as const,
        id: 'status:Active',
        depth: 0,
        field: 'status',
        label: 'Active',
        count: 1,
        collapsed: false,
      };
      expect(controller.groupRowsSuffix(group)).toBe('ligne');
      expect(controller.groupRowsSuffix({ ...group, count: 3 })).toBe('lignes');
    });
  });

  describe('cell editing', () => {
    it('opens, updates and commits an edit session onto the entity', () => {
      const { controller, options, api } = makeController({
        enableCellEdit: true,
        columnDefs: [{ name: 'name', displayName: 'Name', enableCellEdit: true }],
      });
      const afterEdit = vi.fn();
      api.edit.on.afterCellEdit(afterEdit);

      controller.beginCellEdit('r1', 'name', null, '');
      expect(controller.getSnapshot().editingCell).toEqual({ rowId: 'r1', columnName: 'name' });
      expect(controller.getSnapshot().editingValue).toBe('');
      expect(controller.isEditingCell('r1', 'name')).toBe(true);
      expect(controller.getEditingCellKey()).toBe('r1 name');

      controller.updateEditingValue('Alpha!');
      expect(controller.getSnapshot().editingValue).toBe('Alpha!');

      controller.commitCellEdit();
      expect(options.data[0]!['name']).toBe('Alpha!');
      expect(controller.getSnapshot().editingCell).toBeNull();
      expect(controller.getSnapshot().editingValue).toBe('');
      expect(controller.getEditingCellKey()).toBeNull();
      expect(afterEdit).toHaveBeenCalledWith(
        options.data[0],
        options.columnDefs[0],
        'Alpha!',
        'Alpha',
      );
    });

    it('cancels an edit without touching the entity', () => {
      const { controller, options, api } = makeController({
        enableCellEdit: true,
        columnDefs: [{ name: 'name', displayName: 'Name', enableCellEdit: true }],
      });
      const cancelled = vi.fn();
      api.edit.on.cancelCellEdit(cancelled);

      controller.beginCellEdit('r1', 'name');
      controller.updateEditingValue('Discarded');
      controller.cancelCellEdit();

      expect(options.data[0]!['name']).toBe('Alpha');
      expect(controller.getSnapshot().editingCell).toBeNull();
      expect(cancelled).toHaveBeenCalledTimes(1);
    });

    it('keeps the previous value when a numeric edit cannot be parsed', () => {
      const { controller, options } = makeController({
        enableCellEdit: true,
        data: [{ id: 'r1', name: 'Alpha', score: 7 }],
        columnDefs: [
          { name: 'name', displayName: 'Name' },
          { name: 'score', displayName: 'Score', type: 'number', enableCellEdit: true },
        ],
      });

      controller.beginCellEdit('r1', 'score');
      expect(controller.getSnapshot().editingValue).toBe('7');
      controller.updateEditingValue('not-a-number');
      controller.commitCellEdit();
      expect(options.data[0]!['score']).toBe(7);

      controller.beginCellEdit('r1', 'score');
      controller.updateEditingValue('42');
      controller.commitCellEdit();
      expect(options.data[0]!['score']).toBe(42);
    });

    it('opens, ends and cancels edits through the edit API', () => {
      const { options, api } = makeController({
        enableCellEdit: true,
        columnDefs: [{ name: 'name', displayName: 'Name', enableCellEdit: true }],
      });

      api.edit.beginCellEdit('r1', 'name');
      expect(api.edit.getEditingCell()).toEqual({ rowId: 'r1', columnName: 'name' });
      api.edit.endCellEdit();
      expect(api.edit.getEditingCell()).toBeNull();
      expect(options.data[0]!['name']).toBe('Alpha');

      api.edit.beginCellEdit('r1', 'name');
      api.edit.cancelCellEdit();
      expect(api.edit.getEditingCell()).toBeNull();
    });

    it('re-runs declared validators after an edit commits', async () => {
      const { controller, options, api } = makeController({
        enableCellEdit: true,
        columnDefs: [
          {
            name: 'name',
            displayName: 'Name',
            enableCellEdit: true,
            validators: { required: true },
          },
        ],
      });
      const column = options.columnDefs[0]!;
      const entity = options.data[0]!;

      controller.beginCellEdit('r1', 'name');
      controller.updateEditingValue('');
      controller.commitCellEdit();
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(api.validate.isInvalid(entity, column)).toBe(true);
      expect(api.validate.getErrorMessages(entity, column)).toEqual(['Field required']);
    });

    it('treats commit and cancel without an active session as no-ops', () => {
      const { controller, api } = makeController({
        enableCellEdit: true,
        columnDefs: [{ name: 'name', displayName: 'Name', enableCellEdit: true }],
      });
      const afterEdit = vi.fn();
      const cancelled = vi.fn();
      api.edit.on.afterCellEdit(afterEdit);
      api.edit.on.cancelCellEdit(cancelled);

      expect(() => controller.commitCellEdit()).not.toThrow();
      expect(() => controller.cancelCellEdit()).not.toThrow();
      expect(afterEdit).not.toHaveBeenCalled();
      expect(cancelled).not.toHaveBeenCalled();

      controller.beginCellEdit('missing-row', 'name');
      controller.beginCellEdit('r1', 'missing-column');
      expect(controller.getSnapshot().editingCell).toBeNull();
    });
  });

  describe('selection', () => {
    it('selects and unselects rows by visible index and by key', () => {
      const { controller, api } = makeController({ enableRowSelection: true });

      api.selection.selectRowByVisibleIndex(1);
      expect([...api.selection.getSelectedRows().map((entity) => entity['id'])]).toEqual(['r2']);
      api.selection.unSelectRowByVisibleIndex(1);
      expect(api.selection.getSelectedCount()).toBe(0);

      api.selection.selectRowByKey(true, 'id', 'r3');
      expect([...api.selection.getSelectedRows().map((entity) => entity['id'])]).toEqual(['r3']);
      api.selection.unSelectRowByKey(false, 'id', 'r3');
      expect(api.selection.getSelectedCount()).toBe(0);
    });

    it('only searches the rows supplied to lookInRows when selecting by key', () => {
      const { api } = makeController({ enableRowSelection: true });
      const firstRowOnly = api.core.getVisibleRows().slice(0, 1);

      api.selection.selectRowByKey(false, 'id', 'r3', null, firstRowOnly);
      expect(api.selection.getSelectedCount()).toBe(0);

      api.selection.selectRowByKey(false, 'id', 'r1', null, firstRowOnly);
      expect(api.selection.getSelectedCount()).toBe(1);
    });

    it('reports the unselected rows and grid rows alongside the selection', () => {
      const { api } = makeController({ enableRowSelection: true });
      expect(api.selection.getUnSelectedRows()).toHaveLength(4);

      api.selection.selectRow(api.core.getVisibleRows()[0]!.entity);
      expect(api.selection.getSelectedGridRows().map((row) => row.id)).toEqual(['r1']);
      expect(api.selection.getUnSelectedGridRows().map((row) => row.id)).toEqual([
        'r2',
        'r3',
        'r4',
      ]);
      expect(api.selection.getUnSelectedRows().map((entity) => entity['id'])).toEqual([
        'r2',
        'r3',
        'r4',
      ]);
    });

    it('switches to single-select when setMultiSelect(false) is called', () => {
      const { controller, api, options } = makeController({ enableRowSelection: true });
      controller.setMultiSelect(false);
      expect(controller.getResolvedSelectionOptions().multiSelect).toBe(false);

      api.selection.selectRow(options.data[0]!);
      api.selection.selectRow(options.data[1]!);
      expect(api.selection.getSelectedGridRows().map((row) => row.id)).toEqual(['r2']);
      expect(api.selection.getSelectedCount()).toBe(1);

      api.selection.selectAllRows();
      expect(api.selection.getSelectedCount()).toBe(1);
    });

    it('exposes modifierKeysToMultiSelect through the resolved selection options', () => {
      const { controller, api } = makeController({ enableRowSelection: true });
      expect(controller.getResolvedSelectionOptions().modifierKeysToMultiSelect).toBe(false);
      api.selection.setModifierKeysToMultiSelect(true);
      expect(controller.getResolvedSelectionOptions().modifierKeysToMultiSelect).toBe(true);
    });

    it('honors noUnselect when toggling an already-selected row', () => {
      const { api, options } = makeController({ enableRowSelection: true, noUnselect: true });
      const entity = options.data[0]!;
      api.selection.selectRow(entity);
      api.selection.toggleRowSelection(entity);
      expect(api.selection.getSelectedCount()).toBe(1);
      expect(api.selection.getSelectedRows()).toEqual([entity]);
    });

    it('raises one rowSelectionChanged per row when batch events are disabled', () => {
      const { api } = makeController({
        enableRowSelection: true,
        enableSelectionBatchEvent: false,
      });
      const single = vi.fn();
      const batch = vi.fn();
      api.selection.on.rowSelectionChanged(single);
      api.selection.on.rowSelectionChangedBatch(batch);

      api.selection.selectAllRows();
      expect(batch).not.toHaveBeenCalled();
      expect(single).toHaveBeenCalledTimes(4);
    });

    it('raises a single batch event by default when several rows change', () => {
      const { api } = makeController({ enableRowSelection: true });
      const batch = vi.fn();
      api.selection.on.rowSelectionChangedBatch(batch);

      api.selection.selectAllRows();
      expect(batch).toHaveBeenCalledTimes(1);
      expect(api.selection.getSelectedCount()).toBe(4);
      expect(api.selection.getSelectAllState()).toBe(true);
    });

    it('respects isRowSelectable for bulk selection and toggles', () => {
      const { api, options } = makeController({
        enableRowSelection: true,
        isRowSelectable: (row) => row.entity['status'] !== 'Pilot',
      });

      api.selection.selectAllRows();
      expect(api.selection.getSelectedGridRows().map((row) => row.id)).toEqual(['r1', 'r3', 'r4']);

      api.selection.toggleRowSelection(options.data[1]!);
      expect(api.selection.getSelectedCount()).toBe(3);
    });

    it('does not raise selection events for no-op unselect requests', () => {
      const { api, options } = makeController({ enableRowSelection: true });
      const single = vi.fn();
      api.selection.on.rowSelectionChanged(single);

      api.selection.unSelectRow(options.data[0]!);
      api.selection.unSelectRowByVisibleIndex(0);
      expect(single).not.toHaveBeenCalled();
    });

    it('moves focus between rows and clears it on unfocus', () => {
      const { controller, api, options } = makeController({ enableRowSelection: true });
      const focusEvents: Array<[string, boolean]> = [];
      api.selection.on.rowFocusChanged((row, evt) => {
        focusEvents.push([row.id, evt !== undefined && evt !== null]);
      });

      controller.setRowFocused('r2', true);
      expect(controller.getSnapshot().focusedRowId).toBe('r2');
      expect(controller.findRowByIdPublic('r2')?.isFocused).toBe(true);

      controller.setRowFocused('r3', true);
      expect(controller.getSnapshot().focusedRowId).toBe('r3');
      expect(controller.findRowByIdPublic('r2')?.isFocused).toBe(false);

      controller.setRowFocused('r3', false);
      expect(controller.getSnapshot().focusedRowId).toBeNull();
      expect(focusEvents.map(([id]) => id)).toEqual(['r2', 'r3', 'r3']);

      controller.setRowFocused('missing', true);
      expect(controller.getSnapshot().focusedRowId).toBeNull();
      expect(focusEvents).toHaveLength(3);
      expect(options.data).toHaveLength(4);
    });

    it('exposes the live selection state', () => {
      const { controller, api, options } = makeController({ enableRowSelection: true });
      controller.selectRow(options.data[0]!);
      controller.setRowFocused('r1', true);

      const state = controller.getRowSelectionState();
      expect([...state.selectedRowIds]).toEqual(['r1']);
      expect(state.focusedRowId).toBe('r1');
      expect(api.selection.getSelectedCount()).toBe(1);
    });
  });

  describe('cell navigation', () => {
    it('tracks appended focus selections, dedupes them and reports their index', async () => {
      const { controller, api, options } = makeController();
      const nameColumn = options.columnDefs[0]!;
      const statusColumn = options.columnDefs[1]!;
      const events: Array<[string | null, string | null]> = [];
      api.cellNav.on.navigate((newRowCol, oldRowCol) => {
        events.push([newRowCol?.col.name ?? null, oldRowCol?.col.name ?? null]);
      });

      await api.cellNav.scrollToFocus(options.data[0]!, nameColumn);
      expect(events.at(-1)).toEqual(['name', null]);

      controller.setCellNavFocus('r2', 'status', { appendToSelection: true });
      expect(events.at(-1)).toEqual(['status', 'name']);
      expect(api.cellNav.getCurrentSelection().map((rowCol) => rowCol.col.name)).toEqual([
        'name',
        'status',
      ]);

      controller.setCellNavFocus('r1', 'name', { appendToSelection: true });
      const selection = api.cellNav.getCurrentSelection();
      expect(selection.map((rowCol) => `${rowCol.row.id}:${rowCol.col.name}`)).toEqual([
        'r2:status',
        'r1:name',
      ]);
      const rowCol = api.cellNav.getFocusedCell();
      if (!rowCol) throw new Error('expected a focused cell');
      expect(api.cellNav.rowColSelectIndex(rowCol)).toBe(1);
    });

    it('clears focus and history when navigating to null', () => {
      const { controller, api, options } = makeController();
      controller.setCellNavFocus('r1', 'name');
      expect(api.cellNav.getFocusedCell()).not.toBeNull();

      controller.setCellNavFocus(null, null);
      expect(api.cellNav.getFocusedCell()).toBeNull();
      expect(api.cellNav.getCurrentSelection()).toEqual([]);

      const row = controller.findRowByIdPublic('r1');
      if (!row) throw new Error('expected row r1');
      expect(api.cellNav.rowColSelectIndex({ row, col: options.columnDefs[0]! })).toBe(-1);
    });

    it('raises keydown and keypress with the focused row/column', () => {
      const { controller, api } = makeController();
      const keyDown: Array<[string, string]> = [];
      const keyPress: Array<[string, string]> = [];
      api.cellNav.on.viewPortKeyDown((event, rowCol) => {
        keyDown.push([event.key, rowCol?.col.name ?? '']);
      });
      api.cellNav.on.viewPortKeyPress((event, rowCol) => {
        keyPress.push([event.key, rowCol?.col.name ?? '']);
      });

      controller.setCellNavFocus('r2', 'status');
      controller.raiseCellNavKeyEvent(
        'keydown',
        new KeyboardEvent('keydown', { key: 'ArrowDown' }),
      );
      controller.raiseCellNavKeyEvent('keypress', new KeyboardEvent('keypress', { key: 'x' }));

      expect(keyDown).toEqual([['ArrowDown', 'status']]);
      expect(keyPress).toEqual([['x', 'status']]);
    });

    it('delegates scrollToFocus to the registered scroll handler', async () => {
      const { controller, api, options } = makeController();
      const scrollRequest = vi.fn();
      controller.setCellNavScrollHandler(scrollRequest);

      await api.cellNav.scrollToFocus(options.data[1]!, options.columnDefs[1]!);
      expect(scrollRequest).toHaveBeenLastCalledWith('r2', 'status');
      expect(api.cellNav.getFocusedCell()?.row.id).toBe('r2');

      await api.cellNav.scrollToFocus(null, null);
      expect(scrollRequest).toHaveBeenLastCalledWith(null, null);
      expect(api.cellNav.getFocusedCell()).toBeNull();
    });
  });

  describe('infinite scroll evaluation', () => {
    it('requests more data at the bottom once and blocks while loading', async () => {
      const { controller, api } = makeController({
        enableInfiniteScroll: true,
        infiniteScrollDown: true,
        infiniteScrollUp: false,
        infiniteScrollRowsFromEnd: 5,
      });
      const bottom = vi.fn();
      api.infiniteScroll.on.needLoadMoreData(bottom);

      controller.evaluateInfiniteScroll(10, 50, 10);
      expect(bottom).not.toHaveBeenCalled();

      controller.evaluateInfiniteScroll(45, 50, 10);
      expect(bottom).toHaveBeenCalledTimes(1);
      expect(controller.getInfiniteScrollState().dataLoading).toBe(true);

      controller.evaluateInfiniteScroll(46, 50, 10);
      expect(bottom).toHaveBeenCalledTimes(1);

      await api.infiniteScroll.dataLoaded(true, true);
      expect(controller.getInfiniteScrollState().dataLoading).toBe(false);

      controller.evaluateInfiniteScroll(46, 50, 10);
      expect(bottom).toHaveBeenCalledTimes(2);
    });

    it('requests more data at the top only when the up direction is enabled', () => {
      const { controller, api } = makeController({
        enableInfiniteScroll: true,
        infiniteScrollUp: true,
        infiniteScrollDown: false,
        infiniteScrollRowsFromEnd: 5,
      });
      const top = vi.fn();
      const bottom = vi.fn();
      api.infiniteScroll.on.needLoadMoreDataTop(top);
      api.infiniteScroll.on.needLoadMoreData(bottom);

      controller.evaluateInfiniteScroll(2, 50, 10);
      expect(top).toHaveBeenCalledTimes(1);
      expect(bottom).not.toHaveBeenCalled();
    });

    it('never requests data when infinite scroll is disabled', () => {
      const { controller, api } = makeController({
        enableInfiniteScroll: false,
        infiniteScrollDown: true,
      });
      const bottom = vi.fn();
      api.infiniteScroll.on.needLoadMoreData(bottom);

      controller.evaluateInfiniteScroll(45, 50, 10);
      expect(bottom).not.toHaveBeenCalled();
      expect(controller.getInfiniteScrollState().dataLoading).toBe(false);
    });

    it('drives the registered reset handler and tolerates a null handler', () => {
      const { controller, api } = makeController();
      const reset = vi.fn();
      controller.setInfiniteScrollResetHandler(reset);

      api.infiniteScroll.resetScroll(false, true);
      expect(reset).toHaveBeenCalledTimes(1);
      expect(controller.getInfiniteScrollState()).toMatchObject({
        scrollUp: false,
        scrollDown: true,
        dataLoading: false,
      });

      controller.setInfiniteScrollResetHandler(null);
      expect(() => api.infiniteScroll.resetScroll()).not.toThrow();
    });
  });

  describe('row visibility API', () => {
    it('hides and unhides rows with reason bookkeeping', () => {
      const { controller, api, options } = makeController();

      api.core.setRowInvisible('r2');
      expect(api.core.getVisibleRows().map((row) => row.id)).toEqual(['r1', 'r3', 'r4']);

      api.core.setRowInvisible(options.data[1]!, 'manual');
      api.core.setRowInvisible('r2', 'audit');
      api.core.clearRowInvisible('r2', 'manual');
      expect(visibleIds(controller)).not.toContain('r2');

      api.core.clearRowInvisible('r2');
      expect(visibleIds(controller)).toEqual(['r1', 'r2', 'r3', 'r4']);
    });

    it('ignores clearing a row that is not hidden', () => {
      const { api } = makeController();
      const before = api.core.getVisibleRows().map((row) => row.id);
      expect(() => api.core.clearRowInvisible('r1', 'manual')).not.toThrow();
      expect(api.core.getVisibleRows().map((row) => row.id)).toEqual(before);
    });

    it('unhides a row when its only invisibility reason is cleared', () => {
      const { api } = makeController();
      api.core.setRowInvisible('r2', 'manual');
      expect(api.core.getVisibleRows().map((row) => row.id)).not.toContain('r2');

      api.core.clearRowInvisible('r2', 'manual');
      expect(api.core.getVisibleRows().map((row) => row.id)).toEqual(['r1', 'r2', 'r3', 'r4']);
    });
  });

  describe('benchmark', () => {
    it('runs the requested iterations and raises benchmarkComplete', async () => {
      const { api } = makeController();
      const completed = vi.fn();
      api.core.on.benchmarkComplete(completed);

      const result = await api.core.benchmark(3);

      expect(result.iterations).toBe(3);
      expect(result.visibleRows).toBe(4);
      expect(result.renderedItems).toBe(4);
      expect(result.averageMs).toBe(result.totalMs / 3);
      expect(completed).toHaveBeenCalledWith(result);
    });

    it('prefers a registered benchmark handler and falls back when it is cleared', async () => {
      const { controller, api, options } = makeController({ benchmark: { iterations: 7 } });
      const handler = vi.fn(
        async (
          iterations?: number,
        ): Promise<{
          iterations: number;
          totalMs: number;
          averageMs: number;
          visibleRows: number;
          renderedItems: number;
        }> => ({
          iterations: iterations ?? 0,
          totalMs: 10,
          averageMs: 5,
          visibleRows: 1,
          renderedItems: 1,
        }),
      );
      controller.setBenchmarkHandler(handler);

      const fromHandler = await api.core.benchmark(2);
      expect(handler).toHaveBeenCalledWith(2);
      expect(fromHandler).toMatchObject({ iterations: 2, totalMs: 10, visibleRows: 1 });

      controller.setBenchmarkHandler(null);
      const fallback = await api.core.benchmark();
      expect(fallback.iterations).toBe(7);
      expect(fallback.visibleRows).toBe(options.data.length);
    });
  });

  describe('validation', () => {
    it('reports formatted and title errors and lists invalid rows', async () => {
      const { controller, api, options } = makeController({
        columnDefs: [{ name: 'name', displayName: 'Name', validators: { required: true } }],
        data: [
          { id: 'r1', name: '' },
          { id: 'r2', name: 'Beta' },
        ],
      });
      const column = options.columnDefs[0]!;
      const entity = options.data[0]!;

      const failures = await api.validate.runValidators(entity, column, '', 'previous');
      expect(failures).toEqual(['required']);
      expect(api.validate.isInvalid(entity, column)).toBe(true);
      expect(api.validate.getErrorMessages(entity, column)).toEqual(['Field required']);
      expect(api.validate.getFormattedErrors(entity, column)).toBe(
        '<p><b>Error:</b></p>Field required<br/>',
      );
      expect(api.validate.getTitleFormattedErrors(entity, column)).toBe('Error:\nField required');

      await expect(api.validate.getInvalidRows()).resolves.toEqual([entity]);
      expect(controller.getValidatorRegistry().getMessage('required', true)).toBe('Field required');
    });

    it('re-registers built-in validator messages when labels change via setOptions', () => {
      const { controller, options } = makeController({
        columnDefs: [{ name: 'name', displayName: 'Name', validators: { required: true } }],
      });
      expect(controller.getValidatorRegistry().getMessage('required', true)).toBe('Field required');

      controller.setOptions({
        ...options,
        labels: { validateRequired: 'Champ requis', validateError: 'Erreur :' },
      });

      expect(controller.getValidatorRegistry().getMessage('required', true)).toBe('Champ requis');
      expect(controller.getSnapshot().labels.validateError).toBe('Erreur :');
    });

    it('re-resolves built-in validator messages when the active language changes', () => {
      const { controller, api } = makeController();
      try {
        expect(controller.getValidatorRegistry().getMessage('required', true)).toBe(
          'Field required',
        );

        api.i18n.setCurrentLang('fr');

        expect(controller.getValidatorRegistry().getMessage('required', true)).toBe('Champ requis');
        expect(controller.getSnapshot().labels.validateRequired).toBe('Champ requis');
      } finally {
        api.i18n.setCurrentLang('en-US');
      }
    });
  });

  describe('importer', () => {
    it('routes importAFile through the registered file-picker handler and tolerates null', () => {
      const { controller, api } = makeController();
      const picker = vi.fn();
      controller.setImporterFilePickerHandler(picker);
      api.importer.importAFile();
      expect(picker).toHaveBeenCalledTimes(1);

      controller.setImporterFilePickerHandler(null);
      expect(() => api.importer.importAFile()).not.toThrow();
    });

    it('parses JSON text and appends the imported rows', () => {
      const { controller, api } = makeController({
        columnDefs: [{ name: 'name' }, { name: 'status' }],
      });

      api.importer.importText('[{"id":"n1","name":"New","status":"Active"}]', 'json');

      expect(controller.getOptions().data).toHaveLength(5);
      expect(visibleIds(controller)).toContain('n1');
      expect(api.core.getVisibleRows().at(-1)?.entity['name']).toBe('New');
    });

    it('prefers the consumer dataAddCallback over mutating options data', () => {
      const dataAddCallback = vi.fn();
      const { controller, api } = makeController({ importerDataAddCallback: dataAddCallback });

      api.importer.importText('[{"id":"n1","name":"New"}]', 'json');

      expect(dataAddCallback).toHaveBeenCalledWith([{ id: 'n1', name: 'New' }]);
      expect(controller.getOptions().data).toHaveLength(4);
    });

    it('parses CSV text using column headers', () => {
      const { controller, api } = makeController({
        columnDefs: [{ name: 'id' }, { name: 'name' }],
      });

      api.importer.importText('id,name\nn1,Imported', 'csv');

      expect(controller.getOptions().data).toHaveLength(5);
      expect(api.core.getVisibleRows().at(-1)?.entity).toMatchObject({
        id: 'n1',
        name: 'Imported',
      });
    });

    it('reports invalid JSON through the consumer error callback', () => {
      const errorCallback = vi.fn();
      const { controller, api } = makeController({ importerErrorCallback: errorCallback });

      api.importer.importText('{ not json', 'json');

      expect(errorCallback).toHaveBeenCalledWith(
        'importer.invalidJson',
        expect.stringContaining('valid json'),
        '{ not json',
      );
      expect(controller.getOptions().data).toHaveLength(4);
    });

    it('imports a File object asynchronously', async () => {
      const { controller, api } = makeController({
        columnDefs: [{ name: 'id' }, { name: 'name' }],
      });
      const file = new File(['[{"id":"n9","name":"File Row"}]'], 'rows.json', {
        type: 'application/json',
      });

      await api.importer.importThisFile(file);

      expect(controller.getOptions().data).toHaveLength(5);
      expect(visibleIds(controller)).toContain('n9');
    });

    it('resolves importThisFile without importing when FileReader is unavailable', async () => {
      vi.stubGlobal('FileReader', undefined);
      const { controller, api } = makeController();
      const file = new File(['[{"id":"n9","name":"X"}]'], 'rows.json', {
        type: 'application/json',
      });

      await expect(api.importer.importThisFile(file)).resolves.toBeUndefined();
      expect(controller.getOptions().data).toHaveLength(4);
    });

    it('reports unparsable and unusable CSV through the error callback', () => {
      const errorCallback = vi.fn();
      const { api } = makeController({
        columnDefs: [{ name: 'name' }],
        importerErrorCallback: errorCallback,
      });

      api.importer.importText('', 'csv');
      expect(errorCallback).toHaveBeenNthCalledWith(
        1,
        'importer.invalidCsv',
        expect.stringContaining('valid csv'),
        '',
      );

      api.importer.importText('name', 'csv');
      expect(errorCallback).toHaveBeenNthCalledWith(
        2,
        'importer.noObjects',
        expect.stringContaining('not able to be derived'),
        'name',
      );
    });

    it('only contributes a menu item when the importer is enabled', () => {
      const disabled = makeController();
      expect(disabled.api.importer.getMenuItems()).toEqual([]);

      const enabled = makeController({ enableImporter: true });
      const items = enabled.api.importer.getMenuItems();
      expect(items).toHaveLength(1);
      expect(items[0]!.title).toBe(enabled.controller.getSnapshot().labels.importerTitle);
      expect(items[0]!.shown()).toBe(true);

      const picker = vi.fn();
      enabled.controller.setImporterFilePickerHandler(picker);
      items[0]!.action();
      expect(picker).toHaveBeenCalledTimes(1);

      const hidden = makeController({ enableImporter: true, importerShowMenu: false });
      expect(hidden.api.importer.getMenuItems()).toEqual([]);
    });
  });

  describe('exporter', () => {
    it('builds CSV for visible and all rows and honors option overrides', () => {
      const { controller, api } = makeController();
      expect(api.exporter.buildCsv('visible', 'visible')).toBe(
        'Name,Status\nAlpha,Active\nBeta,Pilot\nGamma,Draft\nDelta,Active',
      );

      controller.setFilter('status', 'Active');
      expect(api.exporter.buildCsv('visible', 'visible')).toBe(
        'Name,Status\nAlpha,Active\nDelta,Active',
      );
      expect(api.exporter.buildCsv('all', 'all')).toContain('Beta,Pilot');

      api.exporter.setOptions({ csvColumnSeparator: ';' });
      expect(api.exporter.buildCsv('visible', 'visible')).toBe(
        'Name;Status\nAlpha;Active\nDelta;Active',
      );
    });

    it('exposes grid-level exporter options through getOptions', () => {
      const { api } = makeController({ exporterCsvColumnSeparator: ';' });
      expect(api.exporter.getOptions().csvColumnSeparator).toBe(';');
      expect(api.exporter.buildCsv('visible', 'visible')).toContain('Name;Status');
    });

    it('quotes CSV values containing separators and quotes', () => {
      const { api } = makeController({
        data: [{ id: 'r1', name: 'A, "B"', status: 'Active' }],
      });
      expect(api.exporter.buildCsv('all', 'all')).toBe('Name,Status\n"A, ""B""",Active');
    });

    it('builds Excel sheet data and PDF doc definitions', () => {
      const { api } = makeController();
      const sheet = api.exporter.buildExcelSheetData('all', 'all');
      expect(sheet).toHaveLength(5);
      expect(sheet[0]![0]!.value).toBe('Name');

      const doc = api.exporter.buildPdfDocDefinition('visible', 'visible');
      expect(doc.content[0]!.table.body).toHaveLength(5);
      expect(
        doc.content[0]!.table.body[0]!.map((cell) => (typeof cell === 'string' ? cell : cell.text)),
      ).toEqual(['Name', 'Status']);
    });

    it('gates the selected export menu items on selection state', () => {
      const { controller, api, options } = makeController({ enableRowSelection: true });
      const items = api.exporter.getMenuItems();
      expect(items).toHaveLength(9);

      const selectedCsv = items.find(
        (item) => item.title === controller.getSnapshot().labels.exporterSelectedAsCsv,
      );
      if (!selectedCsv) throw new Error('expected a selected-rows CSV menu item');
      expect(selectedCsv.shown()).toBe(false);

      api.selection.selectRow(options.data[0]!);
      expect(selectedCsv.shown()).toBe(true);
    });

    it('downloads CSV through an object URL and releases it', () => {
      const { api, options } = makeController({ exporterCsvFilename: 'rows.csv' });
      const anchors = stubAnchorDownloads();
      const urls = stubObjectUrls();

      api.exporter.csvExport('visible', 'visible');

      expect(urls.create).toHaveBeenCalledTimes(1);
      expect(anchors).toHaveLength(1);
      expect(anchors[0]!.download).toBe('rows.csv');
      expect(anchors[0]!.click).toHaveBeenCalledTimes(1);
      expect(urls.revoke).toHaveBeenCalledWith('blob:mock-url');
      expect(options.data).toHaveLength(4);
    });

    it('returns Excel sheet data unmodified when ExcelBuilder is absent', () => {
      const { api } = makeController();
      const sheet = api.exporter.excelExport('visible', 'visible');
      expect(sheet[0]![0]!.value).toBe('Name');
      expect(sheet).toHaveLength(5);
    });

    it('uses the ExcelBuilder global to download a workbook', async () => {
      const setData = vi.fn();
      const addWorksheet = vi.fn();
      const createFile = vi.fn(async () => new Blob(['xlsx']));
      class FakeWorksheet {
        constructor(readonly config: { name: string }) {}
        setData = setData;
      }
      class FakeWorkbook {
        addWorksheet = addWorksheet;
      }
      const win = window as unknown as { ExcelBuilder?: unknown };
      win.ExcelBuilder = {
        Worksheet: FakeWorksheet,
        Workbook: FakeWorkbook,
        Builder: { createFile },
      };
      stubObjectUrls();
      const anchors = stubAnchorDownloads();

      try {
        const { api } = makeController({ exporterExcelFilename: 'rows.xlsx' });
        const sheet = api.exporter.excelExport('all', 'all');

        expect(setData).toHaveBeenCalledWith(sheet);
        expect(addWorksheet).toHaveBeenCalledTimes(1);
        expect(createFile).toHaveBeenCalledWith(expect.any(FakeWorkbook), { type: 'blob' });

        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(anchors).toHaveLength(1);
        expect(anchors[0]!.download).toBe('rows.xlsx');
        expect(anchors[0]!.click).toHaveBeenCalledTimes(1);
      } finally {
        delete win.ExcelBuilder;
      }
    });

    it('downloads a PDF when a filename is configured and opens it otherwise', () => {
      const open = vi.fn();
      const download = vi.fn();
      const createPdf = vi.fn(() => ({ open, download }));
      const win = window as unknown as { pdfMake?: unknown };
      win.pdfMake = { createPdf };

      try {
        const { controller, api, options } = makeController();
        controller.setOptions({ ...options, exporterPdfFilename: 'rows.pdf' });
        api.exporter.pdfExport('visible', 'visible');
        expect(download).toHaveBeenCalledWith('rows.pdf');
        expect(open).not.toHaveBeenCalled();

        controller.setOptions({ ...options });
        api.exporter.pdfExport('visible', 'visible');
        expect(open).toHaveBeenCalledTimes(1);
        expect(download).toHaveBeenCalledTimes(1);
      } finally {
        delete win.pdfMake;
      }
    });

    it('runs exporter menu actions for CSV, PDF and Excel without loaded renderers', () => {
      const { controller, api } = makeController();
      stubObjectUrls();
      const anchors = stubAnchorDownloads();
      const labels = controller.getSnapshot().labels;
      const items = api.exporter.getMenuItems();
      const csvItem = items.find((item) => item.title === labels.exporterVisibleAsCsv);
      const pdfItem = items.find((item) => item.title === labels.exporterAllAsPdf);
      const excelItem = items.find((item) => item.title === labels.exporterAllAsExcel);
      if (!csvItem || !pdfItem || !excelItem) throw new Error('expected export menu items');

      csvItem.action();
      expect(anchors).toHaveLength(1);
      expect(anchors[0]!.download).toBe('download.csv');

      expect(() => pdfItem.action()).not.toThrow();
      expect(() => excelItem.action()).not.toThrow();
    });

    it('returns the PDF doc definition when pdfMake is unavailable', () => {
      const { api } = makeController();
      const doc = api.exporter.pdfExport('all', 'all');
      expect(doc.content[0]!.table.body).toHaveLength(5);
    });
  });

  describe('row edit', () => {
    it('reports dirty, saving and clean state around a flush', async () => {
      const { controller, api, options } = makeController({ rowEditWaitInterval: -1 });
      const entity = options.data[0]!;
      let resolveSave: (() => void) | null = null;
      api.rowEdit.on.saveRow((rowEntity) => {
        api.rowEdit.setSavePromise(
          rowEntity,
          new Promise<void>((resolve) => {
            resolveSave = resolve;
          }),
        );
      });

      expect(controller.getRowEditState()).toEqual({
        dirtyRowIds: [],
        errorRowIds: [],
        savingRowIds: [],
      });

      api.rowEdit.setRowsDirty([entity]);
      expect(controller.getRowEditState().dirtyRowIds).toEqual(['r1']);
      expect(api.rowEdit.getMenuItems()[0]!.shown()).toBe(true);

      const flushed = api.rowEdit.flushDirtyRows();
      expect(controller.getRowEditState().savingRowIds).toEqual(['r1']);

      resolveSave!();
      await flushed;
      expect(controller.getRowEditState()).toEqual({
        dirtyRowIds: [],
        errorRowIds: [],
        savingRowIds: [],
      });
      expect(api.rowEdit.getMenuItems()[0]!.shown()).toBe(false);
    });

    it('flushes and retries through the row-edit menu actions', async () => {
      const { controller, api, options } = makeController({ rowEditWaitInterval: -1 });
      const saveRow = vi.fn();
      api.rowEdit.on.saveRow((rowEntity) => {
        saveRow(rowEntity);
        api.rowEdit.setSavePromise(rowEntity, Promise.resolve());
      });

      const menuItems = api.rowEdit.getMenuItems();
      expect(menuItems.map((item) => item.title)).toEqual([
        controller.getSnapshot().labels.rowEditFlushAll,
        controller.getSnapshot().labels.rowEditRetryErrors,
      ]);

      api.rowEdit.setRowsDirty([options.data[0]!]);
      menuItems[0]!.action();
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(saveRow).toHaveBeenCalledTimes(1);
      expect(controller.getRowEditState().dirtyRowIds).toEqual([]);

      menuItems[1]!.action();
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(saveRow).toHaveBeenCalledTimes(1);
    });

    it('reuses the in-flight save promise for concurrent flushes', async () => {
      const { controller, api, options } = makeController({ rowEditWaitInterval: -1 });
      const saveRow = vi.fn();
      let resolveSave: (() => void) | null = null;
      api.rowEdit.on.saveRow((rowEntity) => {
        saveRow(rowEntity);
        api.rowEdit.setSavePromise(
          rowEntity,
          new Promise<void>((resolve) => {
            resolveSave = resolve;
          }),
        );
      });

      api.rowEdit.setRowsDirty([options.data[0]!]);
      const first = api.rowEdit.flushDirtyRows();
      const second = api.rowEdit.flushDirtyRows();
      expect(saveRow).toHaveBeenCalledTimes(1);

      resolveSave!();
      await Promise.all([first, second]);
      expect(controller.getRowEditState().dirtyRowIds).toEqual([]);
    });

    it('moves a rejected save into error state and retries it', async () => {
      const { controller, api, options } = makeController({ rowEditWaitInterval: -1 });
      const entity = options.data[0]!;
      let shouldFail = true;
      api.rowEdit.on.saveRow((rowEntity) => {
        api.rowEdit.setSavePromise(
          rowEntity,
          shouldFail ? Promise.reject(new Error('save failed')) : Promise.resolve(),
        );
      });

      api.rowEdit.setRowsDirty([entity]);
      await api.rowEdit.flushDirtyRows();

      const failed = controller.getRowEditState();
      expect(failed.errorRowIds).toEqual(['r1']);
      expect(failed.dirtyRowIds).toEqual(['r1']);
      expect(failed.savingRowIds).toEqual([]);
      expect(api.rowEdit.getMenuItems()[1]!.shown()).toBe(true);

      shouldFail = false;
      await api.rowEdit.retryErroredRows();

      expect(controller.getRowEditState()).toEqual({
        dirtyRowIds: [],
        errorRowIds: [],
        savingRowIds: [],
      });
      expect(api.rowEdit.getMenuItems()[1]!.shown()).toBe(false);
    });
  });

  describe('core, pinning and pagination API bindings', () => {
    it('routes sort, group-by and clear-grouping through the core API', () => {
      const { controller, api } = makeController({ enableGrouping: true });
      const sortEvents: Array<[string | null, string]> = [];
      api.core.on.sortChanged((columnName, direction) => sortEvents.push([columnName, direction]));
      const groupingEvents: string[][] = [];
      api.core.on.groupingChanged((groupBy) => groupingEvents.push(groupBy));

      api.core.sortColumn('name', SORT_DIRECTIONS.desc);
      expect(controller.getSnapshot().sortState).toEqual({
        columnName: 'name',
        direction: SORT_DIRECTIONS.desc,
      });
      expect(sortEvents.at(-1)).toEqual(['name', SORT_DIRECTIONS.desc]);

      api.core.groupByColumn('status');
      expect(controller.getSnapshot().groupByColumns).toEqual(['status']);

      api.core.clearGrouping();
      expect(controller.getSnapshot().groupByColumns).toEqual([]);
      expect(groupingEvents).toEqual([['status'], []]);
    });

    it('pins columns through the pinning API and raises columnPinned', () => {
      const { controller, api } = makeController({ enablePinning: true });
      const events: Array<[string, string]> = [];
      api.pinning.on.columnPinned((columnName, direction) => events.push([columnName, direction]));

      api.pinning.pinColumn('status', 'right');
      expect(controller.getSnapshot().pinnedColumns).toEqual({ status: 'right' });
      expect(events).toEqual([['status', 'right']]);
    });

    it('drives pagination through the API and raises paginationChanged', () => {
      const tenRows: Row[] = Array.from({ length: 10 }, (_, index) => ({
        id: `r${index}`,
        name: `Row ${index}`,
        status: 'Active',
      }));
      const { api } = makeController({ data: tenRows, paginationPageSize: 2 });
      const events: Array<[number, number]> = [];
      api.pagination.on.paginationChanged((page, pageSize) => events.push([page, pageSize]));

      api.pagination.nextPage();
      expect(api.pagination.getPage()).toBe(2);
      api.pagination.nextPage();
      expect(api.pagination.getPage()).toBe(3);
      api.pagination.previousPage();
      expect(api.pagination.getPage()).toBe(2);
      api.pagination.seek(99);
      expect(api.pagination.getPage()).toBe(5);
      expect(api.pagination.getTotalPages()).toBe(5);

      api.pagination.setPageSize(3);
      expect(api.pagination.getPage()).toBe(1);
      expect(api.pagination.getTotalPages()).toBe(4);
      expect(api.pagination.getFirstRowIndex()).toBe(0);
      expect(api.pagination.getLastRowIndex()).toBe(2);
      expect(events.at(-1)).toEqual([1, 3]);
    });
  });

  describe('saveState scroll and focus restoration', () => {
    it('restores focus to null and fills missing scroll offsets from the snapshot', () => {
      const { controller, api } = makeController();
      const restore = vi.fn<(scrollTop: number, scrollLeft: number) => void>();
      controller.setSaveStateScrollHandlers(() => ({ scrollTop: 5, scrollLeft: 7 }), restore);

      controller.setCellNavFocus('r1', 'name');
      controller.setState({ focusedCell: null });
      expect(api.cellNav.getFocusedCell()).toBeNull();
      expect(controller.getState().focusedCell).toBeNull();

      controller.setState({ scrollTop: 40 });
      expect(restore).toHaveBeenLastCalledWith(40, 7);

      controller.setState({ scrollLeft: 11 });
      expect(restore).toHaveBeenLastCalledWith(5, 11);

      controller.setState({ focusedCell: { rowId: 'r2', columnName: 'status' } });
      expect(api.cellNav.getFocusedCell()?.row.id).toBe('r2');
      expect(api.cellNav.getCurrentSelection()).toHaveLength(1);
    });
  });

  describe('sort and page commands', () => {
    it('cycles sort direction through asc, desc and none', () => {
      const { controller } = makeController();

      controller.toggleSort('name');
      expect(controller.getSnapshot().sortState).toEqual({
        columnName: 'name',
        direction: SORT_DIRECTIONS.asc,
      });

      controller.toggleSort('name');
      expect(controller.getSnapshot().sortState).toEqual({
        columnName: 'name',
        direction: SORT_DIRECTIONS.desc,
      });
      expect(visibleIds(controller)).toEqual(['r3', 'r4', 'r2', 'r1']);

      controller.toggleSort('name');
      expect(controller.getSnapshot().sortState).toEqual({
        columnName: 'name',
        direction: SORT_DIRECTIONS.none,
      });
      expect(visibleIds(controller)).toEqual(['r1', 'r2', 'r3', 'r4']);
    });

    it('clamps page navigation to the available pages', () => {
      const { controller } = makeController({ paginationPageSize: 2 });
      controller.seekPage(-1);
      expect(controller.getSnapshot().currentPage).toBe(1);

      controller.seekPage(99);
      expect(controller.getSnapshot().currentPage).toBe(2);
      expect(controller.getSnapshot().totalPages).toBe(2);
    });
  });

  describe('programmatic column moves', () => {
    it('moves visible columns and raises columnOrderChanged', () => {
      const { controller, api } = makeController({
        enableColumnMoving: true,
        columnDefs: [{ name: 'name' }, { name: 'status' }, { name: 'note' }],
      });
      const orderEvents: string[][] = [];
      api.core.on.columnOrderChanged((order) => orderEvents.push(order));

      controller.moveVisibleColumn('note', 'name');
      expect(orderEvents.at(-1)).toEqual(['note', 'name', 'status']);
      expect(controller.getSnapshot().visibleColumns.map((column) => column.name)).toEqual([
        'note',
        'name',
        'status',
      ]);

      controller.moveVisibleColumn('note', 'note');
      controller.moveVisibleColumn('missing', 'name');
      expect(orderEvents).toHaveLength(1);

      api.core.moveColumn(0, 1);
      expect(orderEvents.at(-1)).toEqual(['name', 'note', 'status']);
    });

    it('ignores moves when column moving is disabled', () => {
      const { controller, api } = makeController({
        columnDefs: [{ name: 'name' }, { name: 'status' }],
      });
      const orderEvents: string[][] = [];
      api.core.on.columnOrderChanged((order) => orderEvents.push(order));

      controller.moveVisibleColumn('status', 'name');
      expect(controller.getState().columnOrder).toEqual(['name', 'status']);
      expect(orderEvents).toHaveLength(0);
    });
  });
});

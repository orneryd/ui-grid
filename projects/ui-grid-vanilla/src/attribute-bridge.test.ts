import { describe, expect, it, vi } from 'vitest';
import { parseBoolean, parseGridAttributeOptions, parseJson, parseNumber, parseTriStateBoolean } from './attribute-bridge';

describe('declarative grid attributes', () => {
  it('maps scalar, flag, selection, and JSON attributes into grid options', () => {
    const el = document.createElement('div');
    const attrs: Record<string, string> = {
      'grid-id': 'orders', title: 'Orders', 'empty-message': 'No orders', 'tree-children-field': 'items',
      'row-height': '44', 'header-row-height': '52', 'pagination-page-size': '10',
      'pagination-current-page': '2', 'total-items': '42', 'virtualization-threshold': '5',
      'tree-indent': '12', 'expandable-row-height': '100', 'expandable-row-header-width': '36',
      'infinite-scroll-rows-from-end': '3', 'selection-row-header-width': '32',
      'column-defs': '[{"name":"name"}]', data: '[{"name":"A"}]',
      grouping: '{"groupBy":["name"]}', 'pagination-page-sizes': '[10,25]',
    };
    const presentFlags = [
      'enable-sorting', 'enable-filtering', 'enable-grouping', 'enable-pinning',
      'enable-column-moving', 'enable-column-resizing', 'enable-cell-edit', 'enable-cell-edit-on-focus',
      'enable-pagination', 'enable-pagination-controls', 'use-external-pagination', 'enable-expandable',
      'enable-tree-view', 'show-tree-expand-no-children', 'tree-row-header-always-visible',
      'enable-auto-resize', 'enable-virtualization', 'infinite-scroll-up', 'infinite-scroll-down',
    ];
    const triStateFlags = [
      'enable-infinite-scroll', 'enable-row-selection', 'multi-select', 'no-unselect',
      'modifier-keys-to-multi-select', 'enable-row-header-selection', 'enable-full-row-selection',
      'enable-focus-row-on-row-header-click', 'enable-select-row-on-focus', 'enable-select-all',
      'enable-selection-batch-event', 'enable-footer-total-selected',
    ];
    for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
    for (const name of presentFlags) el.setAttribute(name, '');
    for (const name of triStateFlags) el.setAttribute(name, 'false');
    const options = parseGridAttributeOptions(el);
    expect(options).toMatchObject({
      id: 'orders', title: 'Orders', emptyMessage: 'No orders', treeChildrenField: 'items',
      rowHeight: 44, headerRowHeight: 52, paginationPageSize: 10, paginationCurrentPage: 2,
      totalItems: 42, virtualizationThreshold: 5, treeIndent: 12, expandableRowHeight: 100,
      expandableRowHeaderWidth: 36, infiniteScrollRowsFromEnd: 3, selectionRowHeaderWidth: 32,
      columnDefs: [{ name: 'name' }], data: [{ name: 'A' }], grouping: { groupBy: ['name'] },
      paginationPageSizes: [10, 25],
    });
    const property = (name: string) => name.replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase());
    for (const name of presentFlags) expect(options).toHaveProperty(property(name), true);
    for (const name of triStateFlags) expect(options).toHaveProperty(property(name), false);
  });

  it('handles missing, malformed, and explicit false values without inventing options', () => {
    const el = document.createElement('div');
    expect(parseGridAttributeOptions(el)).toEqual({});
    expect(parseBoolean(el, 'flag')).toBeUndefined();
    el.setAttribute('flag', 'false');
    expect(parseBoolean(el, 'flag')).toBe(true);
    for (const value of ['false', '0', ' OFF ']) {
      el.setAttribute('flag', value);
      expect(parseTriStateBoolean(el, 'flag')).toBe(false);
    }
    el.setAttribute('flag', 'true');
    expect(parseTriStateBoolean(el, 'flag')).toBe(true);
    el.setAttribute('number', 'Infinity');
    expect(parseNumber(el, 'number')).toBeUndefined();
    el.setAttribute('number', '0');
    expect(parseNumber(el, 'number')).toBe(0);
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    el.setAttribute('data', '{broken');
    expect(parseJson(el, 'data')).toBeUndefined();
    expect(warning).toHaveBeenCalledOnce();
    el.setAttribute('grouping', 'null');
    el.setAttribute('pagination-page-sizes', 'null');
    expect(parseGridAttributeOptions(el)).toEqual({ paginationPageSizes: null });
    warning.mockRestore();
  });
});

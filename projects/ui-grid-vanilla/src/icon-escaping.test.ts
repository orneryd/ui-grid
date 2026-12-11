import { describe, expect, it } from 'vitest';
import { iconMarkup } from './templates';
import { mountVanillaUiGrid } from './index';

describe('icon markup attributes', () => {
  it('treats SVG icon fields as attribute values', () => {
    const holder = document.createElement('div');
    holder.innerHTML = iconMarkup('control-icon', '0 0 24 24" data-injected="yes', 'M0 0" data-injected="yes');
    expect(holder.querySelector('[data-injected]')).toBeNull();
    expect(holder.querySelector('path')?.getAttribute('d')).toBe('M0 0" data-injected="yes');
  });

  it('keeps group and pagination icon overrides inside their attributes', async () => {
    const container = document.createElement('div');
    document.body.append(container);
    const grid = await mountVanillaUiGrid(container, {
      id: 'icons', data: [{ id: '1', name: 'A' }, { id: '2', name: 'A' }],
      columnDefs: [{ name: 'name' }], enableGrouping: true, grouping: { groupBy: ['name'] },
      enablePagination: true, paginationPageSize: 1,
      labels: { paginationNext: '<img data-injected="yes">' },
      iconOverrides: { groupExpanded: { path: 'M0" data-injected="yes' }, paginationNext: { path: 'M0" data-injected="yes' } },
    } as any);
    expect(grid.shadowRoot!.querySelector('[data-injected]')).toBeNull();
    const group = grid.shadowRoot!.querySelector('ui-grid-group-row');
    expect(group?.getAttribute('data-icon-path')).toBe('M0" data-injected="yes');
    const pager = grid.shadowRoot!.querySelector('ui-grid-pagination');
    expect(pager?.shadowRoot?.querySelector('[data-injected]')).toBeNull();
    expect(pager?.shadowRoot?.querySelector('[data-action=page-next]')?.getAttribute('aria-label')).toBe('<img data-injected="yes">');
    expect(pager?.shadowRoot?.querySelector('[data-action=page-next] path')?.getAttribute('d')).toBe('M0\" data-injected=\"yes');
    container.remove();
  });
});

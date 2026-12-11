import { afterEach, describe, expect, it } from 'vitest';
import { mountVanillaUiGrid } from './index';

describe('per-grid building components', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('uses custom tags only in the configured grid and patches their attributes', async () => {
    const first = document.createElement('div');
    const second = document.createElement('div');
    document.body.append(first, second);
    const options = {
      id: 'custom-components',
      data: [{ id: '1', name: 'Alpha' }, { id: '2', name: 'Beta' }],
      columnDefs: [{ name: 'name' }],
      enableFiltering: true,
      enablePagination: true,
      paginationPageSize: 1,
      components: { filterCell: 'example-filter', pagination: 'example-pager' },
    };
    const custom = await mountVanillaUiGrid(first, options);
    const standard = await mountVanillaUiGrid(second, { ...options, id: 'standard', components: undefined });
    const root = custom.shadowRoot!;
    const filter = root.querySelector('example-filter')!;
    const pager = root.querySelector('example-pager')!;
    expect(filter).not.toBeNull();
    expect(pager.getAttribute('data-range-label')).toContain('1');
    expect(standard.shadowRoot!.querySelector('ui-grid-filter-cell')).not.toBeNull();
    expect(standard.shadowRoot!.querySelector('ui-grid-pagination')).not.toBeNull();
    custom.options = { ...options, paginationPageSize: 2, labels: { filterPlaceholder: 'Find' } };
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(root.querySelector('example-filter')).toBe(filter);
    expect(filter.getAttribute('data-placeholder')).toBe('Find');
    expect(root.querySelector('example-pager')).toBe(pager);
    expect(pager.getAttribute('data-page-size')).toBe('2');
    custom.options = { ...custom.options, components: { pagination: 'example-pager', filterCell: 'example-filter' } };
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(root.querySelector('example-filter')).toBe(filter);
    custom.options = { ...options, components: undefined };
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(root.querySelector('ui-grid-filter-cell')).not.toBeNull();
    expect(root.querySelector('example-filter')).toBeNull();
  });
  it('renders and patches a custom group row', async () => {
    const container = document.createElement('div');
    document.body.append(container);
    const grid = await mountVanillaUiGrid(container, {
      id: 'custom-group',
      data: [{ id: '1', status: 'Open' }, { id: '2', status: 'Open' }],
      columnDefs: [{ name: 'status' }],
      enableGrouping: true,
      grouping: { groupBy: ['status'] },
      components: { groupRow: 'example-group' },
    });
    const group = grid.shadowRoot!.querySelector('example-group')!;
    expect(group.getAttribute('data-count')).toBe('2');
    expect((group as HTMLElement).style.gridColumn).toBe('1 / -1');
    grid.options = { ...grid.options, columnDefs: [{ name: 'status', displayName: 'State' }] };
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(grid.shadowRoot!.querySelector('example-group')).toBe(group);
    expect(group.getAttribute('data-column-label')).toBe('State');
  });

  it('rejects unsafe component tag markup', async () => {
    const container = document.createElement('div');
    document.body.append(container);
    const grid = await mountVanillaUiGrid(container, {
      id: 'invalid-component', data: [{ name: 'A' }], columnDefs: [{ name: 'name' }],
      enableFiltering: true, components: { filterCell: 'x-filter><img src=x>', headerCell: 'x-header><img src=x>', bodyCell: 'x-body><img src=x>' },
    });
    expect(grid.shadowRoot!.querySelector('ui-grid-filter-cell')).not.toBeNull();
    expect(grid.shadowRoot!.querySelector('ui-grid-header-cell')).not.toBeNull();
    expect(grid.shadowRoot!.querySelector('ui-grid-body-cell')).not.toBeNull();
    expect(grid.shadowRoot!.querySelector('img')).toBeNull();
  });

  it('routes input from a custom filter through the grid', async () => {
    class ExampleFilter extends HTMLElement {
      connectedCallback() {
        this.className = 'filter-cell';
        const input = document.createElement('input');
        input.dataset['role'] = 'filter';
        input.dataset['column'] = this.getAttribute('data-column')!;
        this.append(input);
      }
    }
    if (!customElements.get('example-input-filter')) customElements.define('example-input-filter', ExampleFilter);
    const container = document.createElement('div');
    document.body.append(container);
    const grid = await mountVanillaUiGrid(container, {
      id: 'interactive-filter', data: [{ name: 'Alpha' }, { name: 'Beta' }],
      columnDefs: [{ name: 'name' }], enableFiltering: true,
      components: { filterCell: 'example-input-filter' },
    });
    const input = grid.shadowRoot!.querySelector('example-input-filter input') as HTMLInputElement;
    input.value = 'Alpha';
    input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(grid.shadowRoot!.querySelectorAll('.body-cell')).toHaveLength(1);
    expect(grid.shadowRoot!.querySelector('.body-cell')?.textContent).toContain('Alpha');
  });

  it('supports per-grid header and body tags across patching and option changes', async () => {
    class ExampleHeader extends HTMLElement {}
    class ExampleBody extends HTMLElement {
      connectedCallback() { this.setAttribute('part', 'body-cell custom-part'); }
    }
    if (!customElements.get('example-header')) customElements.define('example-header', ExampleHeader);
    if (!customElements.get('example-body')) customElements.define('example-body', ExampleBody);
    const first = document.createElement('div');
    const second = document.createElement('div');
    document.body.append(first, second);
    const options = {
      id: 'custom-cells', data: [{ id: '1', name: 'Alpha' }, { id: '2', name: 'Gamma' }],
      columnDefs: [{ name: 'name' }], enableSorting: true,
      components: { headerCell: 'example-header', bodyCell: 'example-body' },
    };
    const custom = await mountVanillaUiGrid(first, options);
    const standard = await mountVanillaUiGrid(second, { ...options, id: 'default-cells', components: undefined });
    const root = custom.shadowRoot!;
    const header = root.querySelector('example-header')!;
    const body = root.querySelector('example-body')!;
    expect(header).toBeInstanceOf(customElements.get('example-header')!);
    expect(body).toBeInstanceOf(customElements.get('example-body')!);
    expect(header.getAttribute('role')).toBe('columnheader');
    expect(body.getAttribute('role')).toBe('gridcell');
    expect(body.textContent).toContain('Alpha');
    expect(standard.shadowRoot!.querySelector('ui-grid-header-cell')).not.toBeNull();
    expect(standard.shadowRoot!.querySelector('ui-grid-body-cell')).not.toBeNull();
    custom.options = { ...options, data: [{ id: '1', name: 'Beta' }, { id: '2', name: 'Gamma' }] };
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(root.querySelector('example-body')).toBe(body);
    expect(body.textContent).toContain('Beta');
    (header.querySelector('[data-action=sort]') as HTMLButtonElement).click();
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(root.querySelectorAll('example-body')).toHaveLength(2);
    expect(root.querySelector('example-header')?.getAttribute('data-sort-active')).toBe('true');
    custom.options = { ...custom.options, components: undefined };
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(root.querySelector('example-header')).toBeNull();
    expect(root.querySelector('example-body')).toBeNull();
    expect(root.querySelector('ui-grid-header-cell')).not.toBeNull();
    expect(root.querySelector('ui-grid-body-cell')?.textContent).toContain('Beta');
  });

  it('keeps keyboard navigation working with custom body cells', async () => {
    const container = document.createElement('div');
    document.body.append(container);
    const grid = await mountVanillaUiGrid(container, {
      id: 'custom-keyboard', data: [{ id: '1', name: 'Alpha', status: 'Open' }],
      rowIdentity: row => String(row.id), columnDefs: [{ name: 'name' }, { name: 'status' }],
      components: { bodyCell: 'example-keyboard-cell' },
    });
    const first = grid.shadowRoot!.querySelector<HTMLElement>('example-keyboard-cell[data-column="name"]')!;
    const second = grid.shadowRoot!.querySelector<HTMLElement>('example-keyboard-cell[data-column="status"]')!;
    first.focus();
    first.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true, composed: true }));
    expect(grid.shadowRoot!.activeElement).toBe(second);
  });

  it('preserves framework slots inside custom cells when data changes', async () => {
    const container = document.createElement('div');
    document.body.append(container);
    const grid = await mountVanillaUiGrid(container, {
      id: 'custom-slots', data: [{ id: '1', name: 'Alpha' }],
      rowIdentity: row => String(row.id), columnDefs: [{ name: 'name' }],
      components: { headerCell: 'example-slot-header', bodyCell: 'example-slot-body' },
    });
    grid.setFrameworkRenderedSlots({ headers: ['name'], cells: ['name'] });
    await new Promise(resolve => setTimeout(resolve, 50));
    const root = grid.shadowRoot!;
    expect(root.querySelector('example-slot-header slot')).not.toBeNull();
    const cellSlot = root.querySelector('example-slot-body slot');
    expect(cellSlot).not.toBeNull();
    grid.options = { ...grid.options, data: [{ id: '1', name: 'Beta' }] };
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(root.querySelector('example-slot-body slot')).toBe(cellSlot);
  });

});

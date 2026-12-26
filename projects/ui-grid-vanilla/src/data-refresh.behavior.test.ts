import { afterEach, describe, expect, it } from 'vitest';
import { mountVanillaUiGrid } from './index';

async function settleFrame() {
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
}

describe('standalone grid data refresh', () => {
  afterEach(() => { document.body.replaceChildren(); });

  it('patches same-identity rows and rebuilds when rows are inserted or reordered', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const grid = await mountVanillaUiGrid(host, {
      id: 'refresh-grid',
      rowIdentity: row => String(row.id),
      columnDefs: [{ name: 'name' }, { name: 'status' }],
      data: [{ id: 'a', name: 'Alpha', status: 'Open' }, { id: 'b', name: 'Beta', status: 'Closed' }],
      enableVirtualization: false,
    }, undefined, 'coverage-refresh-grid');
    const root = grid.shadowRoot!;
    const cell = root.querySelector<HTMLElement>('[data-row="a"][data-column="name"]')!;
    expect(cell.textContent).toContain('Alpha');

    grid.setData([{ id: 'a', name: 'Updated', status: 'Open' }, { id: 'b', name: 'Beta', status: 'Closed' }]);
    await settleFrame();
    expect(root.querySelector('[data-row="a"][data-column="name"]')).toBe(cell);
    expect(cell.textContent).toContain('Updated');

    grid.setData([{ id: 'b', name: 'Beta', status: 'Closed' }, { id: 'c', name: 'New', status: 'Open' }]);
    await settleFrame();
    expect(root.querySelector('[data-row="a"][data-column="name"]')).toBeNull();
    expect(root.querySelector('[data-row="c"][data-column="name"]')?.textContent).toContain('New');
    expect([...root.querySelectorAll('[data-column="name"][data-row]')].map(node => node.getAttribute('data-row')))
      .toEqual(['b', 'c']);
  });

  it('coalesces rapid data updates to the latest value', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const grid = await mountVanillaUiGrid(host, {
      id: 'coalesced-grid', data: [{ id: 'a', name: 'Initial' }],
      rowIdentity: row => String(row.id), columnDefs: [{ name: 'name' }],
    }, undefined, 'coverage-refresh-grid');
    grid.setData([{ id: 'a', name: 'Intermediate' }]);
    grid.setData([{ id: 'a', name: 'Latest' }]);
    await settleFrame();
    expect(grid.shadowRoot?.textContent).toContain('Latest');
    expect(grid.shadowRoot?.textContent).not.toContain('Intermediate');
  });

  it('refreshes virtual windows when row identities and row counts change', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const makeRows = (prefix: string, count: number) => Array.from({ length: count }, (_, i) => ({
      id: `${prefix}-${i}`, name: `${prefix} row ${i}`,
    }));
    const grid = await mountVanillaUiGrid(host, {
      id: 'virtual-refresh', data: makeRows('old', 50), rowIdentity: row => String(row.id),
      columnDefs: [{ name: 'name' }], enableVirtualization: true, virtualizationThreshold: 1,
    }, undefined, 'coverage-refresh-grid');
    expect(grid.shadowRoot?.textContent).toContain('old row 0');
    grid.setData(makeRows('new', 30));
    await settleFrame();
    expect(grid.shadowRoot?.textContent).toContain('new row 0');
    expect(grid.shadowRoot?.textContent).not.toContain('old row 0');
    expect(grid.shadowRoot?.querySelector('[role="grid"]')?.getAttribute('aria-rowcount')).toBe('32');
  });

  it('updates grouped rows when the grouping key changes', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const grid = await mountVanillaUiGrid(host, {
      id: 'group-refresh', data: [{ id: 'a', name: 'Alpha', status: 'Open' }],
      rowIdentity: row => String(row.id), columnDefs: [{ name: 'name' }, { name: 'status' }],
      enableGrouping: true, grouping: { groupBy: ['status'] }, enableVirtualization: false,
    }, undefined, 'coverage-refresh-grid');
    expect(grid.shadowRoot?.textContent).toContain('Open');
    grid.setData([{ id: 'a', name: 'Alpha', status: 'Closed' }]);
    await settleFrame();
    expect(grid.shadowRoot?.textContent).toContain('Closed');
    expect(grid.shadowRoot?.textContent).not.toContain('Open');
  });
});

import { afterEach, expect, it } from 'vitest';
import { mountVanillaUiGrid } from './index';

async function settleFrames() {
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
}

afterEach(() => { document.body.replaceChildren(); });

it('updates accessible row count and virtual scroll height when data length changes', async () => {
  const target = document.createElement('div');
  document.body.append(target);
  const rows = Array.from({ length: 70 }, (_, index) => ({ id: String(index), name: `Row ${index}` }));
  const grid = await mountVanillaUiGrid(target, {
    id: 'virtual-data-refresh', data: rows.slice(0, 50), rowIdentity: row => String(row.id),
    columnDefs: [{ name: 'name' }], rowHeight: 40,
    enableVirtualization: true, virtualizationThreshold: 1,
  }, undefined, 'coverage-virtual-data-grid');
  const root = grid.shadowRoot!;
  const frame = root.querySelector<HTMLElement>('[role="grid"]')!;
  const viewport = root.querySelector<HTMLElement>('.grid-body-viewport')!;
  expect(frame.getAttribute('aria-rowcount')).toBe('52');
  expect(root.querySelector<HTMLElement>('.grid-virtual-spacer')?.style.height).toBe('2000px');

  // The visible prefix retains the same object identities; only offscreen rows change.
  grid.setData(rows.slice(0, 30));
  await settleFrames();
  expect(frame.getAttribute('aria-rowcount')).toBe('32');
  expect(root.querySelector<HTMLElement>('.grid-virtual-spacer')?.style.height).toBe('1200px');
  expect(root.querySelector('.grid-body-viewport')).toBe(viewport);

  grid.setData(rows);
  await settleFrames();
  expect(frame.getAttribute('aria-rowcount')).toBe('72');
  expect(root.querySelector<HTMLElement>('.grid-virtual-spacer')?.style.height).toBe('2800px');
  expect(root.querySelector('.grid-body-viewport')).toBe(viewport);
});

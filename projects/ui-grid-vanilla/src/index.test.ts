import { beforeEach, describe, expect, it, vi } from 'vitest';

import { defineUiGridElement, mountVanillaUiGrid } from './index';

describe('mountVanillaUiGrid', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.clearAllMocks();
  });

  it('defines and mounts the standalone element with the provided options', async () => {
    const target = document.getElementById('app');
    if (!target) {
      throw new Error('Expected test root element');
    }

    const options = {
      id: 'vanilla-demo-grid',
      data: [{ name: 'Alice' }],
      columnDefs: [{ name: 'name' }],
    };

    const grid = await mountVanillaUiGrid(target, options);

    expect(customElements.get('ui-grid-element')).toBeDefined();
    expect(grid.tagName.toLowerCase()).toBe('ui-grid-element');
    expect(grid.options).toStrictEqual(options);
    expect(target.firstElementChild).toBe(grid);
  });

  it('retains custom tags passed after an empty third argument', async () => {
    const target = document.getElementById('app')!;
    const options = { id: 'custom', data: [{ name: 'Alice' }], columnDefs: [{ name: 'name' }] };
    await defineUiGridElement();
    const grid = await mountVanillaUiGrid(target, options, undefined, 'custom-ui-grid');
    expect(grid.localName).toBe('custom-ui-grid');
    expect(target.firstElementChild).toBe(grid);
    expect(grid.options).toStrictEqual(options);
  });

  it('exposes defineUiGridElement compatibility alias', async () => {
    await defineUiGridElement('ui-grid-element');
    await defineUiGridElement('ui-grid-element');
    expect(customElements.get('ui-grid-element')).toBeDefined();
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearRustWasmGridEngine, clearWasmCoreModule, isWasmReady, registerRustWasmGridEngine } from '@ornery/ui-grid-core';
import { buildGridPipeline } from '@ornery/ui-grid-core/typescript';

import { defineUiGridElement, mountVanillaUiGrid, registerVanillaUiGridRustModule } from './index';

describe('mountVanillaUiGrid', () => {
  beforeEach(() => {
    clearWasmCoreModule();
    clearRustWasmGridEngine();
    document.body.innerHTML = '<div id="app"></div>';
    vi.clearAllMocks();
  });

  afterEach(() => {
    document.body.replaceChildren();
    clearWasmCoreModule();
    clearRustWasmGridEngine();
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

  it('supports the new third-argument custom tag without initializing WASM', async () => {
    const grid = await mountVanillaUiGrid(document.getElementById('app')!, {
      id: 'new-custom-tag', data: [{ name: 'Alice' }], columnDefs: [{ name: 'name' }],
    }, 'new-custom-ui-grid');
    expect(grid.localName).toBe('new-custom-ui-grid');
    expect(isWasmReady()).toBe(false);
  });

  it('restores the registration helper and routes grid operations to the registered bridge', async () => {
    const initialize = vi.fn(async (_input?: unknown) => undefined);
    const columnWidth = vi.fn(() => '177px');
    const module = { default: initialize, grid_column_width_js: columnWidth };
    const input = { customAsset: true };
    await registerVanillaUiGridRustModule(module, input);
    expect(initialize).toHaveBeenCalledExactlyOnceWith(input);
    expect(isWasmReady()).toBe(true);
    const grid = await mountVanillaUiGrid(document.getElementById('app')!, {
      id: 'legacy-registered', data: [{ name: 'Alice' }], columnDefs: [{ name: 'name' }],
    });
    expect(grid.shadowRoot?.textContent).toContain('Alice');
    expect(columnWidth).toHaveBeenCalled();
  });

  it('accepts the old module argument and fourth-argument custom tag', async () => {
    const initialize = vi.fn(async () => undefined);
    const columnWidth = vi.fn(() => '188px');
    const module = { default: initialize, grid_column_width_js: columnWidth };
    const grid = await mountVanillaUiGrid(document.getElementById('app')!, {
      id: 'legacy-mount', data: [{ name: 'Alice' }], columnDefs: [{ name: 'name' }],
    }, module, 'legacy-wasm-ui-grid');
    expect(initialize).toHaveBeenCalledOnce();
    expect(grid.localName).toBe('legacy-wasm-ui-grid');
    expect(grid.shadowRoot?.textContent).toContain('Alice');
    expect(columnWidth).toHaveBeenCalled();
  });

  it('uses the registered pipeline when the legacy bridge is explicitly enabled', async () => {
    const pipeline = vi.fn(buildGridPipeline);
    registerRustWasmGridEngine({ buildPipeline: pipeline });
    await registerVanillaUiGridRustModule({ default: async () => undefined });
    const grid = await mountVanillaUiGrid(document.getElementById('app')!, {
      id: 'legacy-pipeline', data: [{ name: 'Alice' }], columnDefs: [{ name: 'name' }],
    });
    expect(grid.shadowRoot?.textContent).toContain('Alice');
    expect(pipeline).toHaveBeenCalled();
  });

  it('retains the previous TypeScript fallback when legacy initialization fails', async () => {
    const initialize = vi.fn(async () => { throw new Error('unavailable'); });
    const grid = await mountVanillaUiGrid(document.getElementById('app')!, {
      id: 'legacy-fallback', data: [{ name: 'Alice' }], columnDefs: [{ name: 'name' }],
    }, { default: initialize });
    expect(initialize).toHaveBeenCalledOnce();
    expect(isWasmReady()).toBe(false);
    expect(grid.shadowRoot?.textContent).toContain('Alice');
  });

  it('propagates initialization errors when the registration helper is called directly', async () => {
    await expect(registerVanillaUiGridRustModule({ default: async () => { throw new Error('unavailable'); } }))
      .rejects.toThrow('unavailable');
    expect(isWasmReady()).toBe(false);
  });
});

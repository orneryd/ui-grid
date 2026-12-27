import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { afterEach, expect, it, vi } from 'vitest';
import { clearRustWasmGridEngine, clearWasmCoreModule, isWasmReady } from '@ornery/ui-grid-core';
import { mountVanillaUiGrid } from './index';

const require = createRequire(import.meta.url);

afterEach(() => {
  document.body.replaceChildren();
  clearWasmCoreModule();
  clearRustWasmGridEngine();
});

it('runs the installed WASM module through the legacy mount argument', async () => {
  const wasm = await import('@ornery/ui-grid-wasm/web');
  const bytes = readFileSync(require.resolve('@ornery/ui-grid-wasm/web/ui_grid_wasm_bg.wasm'));
  const width = vi.fn(wasm.grid_column_width_js);
  const module = {
    ...wasm,
    default: async () => wasm.default({ module_or_path: bytes }),
    grid_column_width_js: width,
  };
  const target = document.createElement('div');
  document.body.append(target);
  const grid = await mountVanillaUiGrid(target, {
    id: 'real-legacy-wasm', data: [{ name: 'Ada' }], columnDefs: [{ name: 'name', width: 150 }],
  }, module, 'real-legacy-wasm-grid');
  expect(grid.localName).toBe('real-legacy-wasm-grid');
  expect(isWasmReady()).toBe(true);
  expect(width).toHaveBeenCalled();
  expect(grid.shadowRoot?.textContent).toContain('Ada');
});

import initialize, { DomGrid } from '../vendor/ui_grid_dom.js';
import { defineWasmGrid } from './wasm-dom.js';
import type { WasmGridElement } from './wasm-dom.js';
export type { Scalar, WasmGridElement } from './wasm-dom.js';

declare global {
  interface HTMLElementTagNameMap {
    'ui-grid-wasm': WasmGridElement;
  }
}

let registered: CustomElementConstructor | undefined;

/**
 * Initialize one shared runtime and upgrade every <ui-grid-wasm> in this document.
 * Pass an asset URL when your bundler serves WASM from a separate location.
 */
export async function registerWasmGrid(wasmUrl?: string | URL): Promise<void> {
  if (typeof customElements === 'undefined') throw Error('Register UI Grid in a browser');
  if (registered) return;
  if (customElements.get('ui-grid-wasm'))
    throw Error('Another component already owns ui-grid-wasm');
  await initialize({ module_or_path: wasmUrl ?? new URL('./renderer.wasm', import.meta.url) });
  const existing = customElements.get('ui-grid-wasm');
  if (existing && existing === registered) return;
  if (existing) throw Error('Another component already owns ui-grid-wasm');
  defineWasmGrid({ DomGrid });
  registered = customElements.get('ui-grid-wasm');
}

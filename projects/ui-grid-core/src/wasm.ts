import {
  enableUiGridWasmEngine as enableConfiguredUiGridWasmEngine,
  setUiGridWasmPackageLoader,
} from '@ornery/ui-grid-core';

/**
 * Opt-in WASM engine. Loads `@ornery/ui-grid-wasm` (install it next to core)
 * for consumers of the core engine registry. The vanilla element imports
 * the dedicated TypeScript entry and remains independent of this registry.
 */
export async function enableUiGridWasmEngine(): Promise<void> {
  setUiGridWasmPackageLoader(async () => {
    if (typeof window === 'undefined') {
      return import('@ornery/ui-grid-wasm/bundler');
    }
    const module = await import('@ornery/ui-grid-wasm/web');
    await module.default();
    return module;
  });
  await enableConfiguredUiGridWasmEngine();
}

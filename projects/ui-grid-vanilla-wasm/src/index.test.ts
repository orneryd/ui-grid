import { expect, it, vi } from 'vitest';
import { registerWasmGrid } from './index';
import { readFile } from 'node:fs/promises';

it('shares startup, retries a failed binary and registers existing markup once', async () => {
  const bytes = await readFile('vendor/renderer.wasm');
  const fetcher = vi.fn().mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce(bytes);
  vi.stubGlobal('fetch', fetcher);
  const grid = document.createElement('ui-grid-wasm');
  document.body.append(grid);
  try {
    await expect(registerWasmGrid()).rejects.toThrow('offline');
    expect(customElements.get('ui-grid-wasm')).toBeUndefined();
    await Promise.all([registerWasmGrid('/retry.wasm'), registerWasmGrid('/retry.wasm')]);
    await (
      await import('./browser')
    ).ready;
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[1][0]).toBe('/retry.wasm');
    expect(customElements.get('ui-grid-wasm')).toBeDefined();
  } finally {
    grid.remove();
    vi.unstubAllGlobals();
  }
});

import { expect, it, vi } from 'vitest';
import { readFile } from 'node:fs/promises';

it('does not start a download on the server or override an existing registration', async () => {
  const { registerWasmGrid } = await import('./index');
  const fetcher = vi.fn();
  const registry = { get: vi.fn().mockReturnValue(class extends HTMLElement {}), define: vi.fn() };
  vi.stubGlobal('fetch', fetcher);
  try {
    vi.stubGlobal('customElements', undefined);
    await expect(registerWasmGrid()).rejects.toThrow('in a browser');
    vi.stubGlobal('customElements', registry);
    await expect(registerWasmGrid()).rejects.toThrow('already owns');
    expect(fetcher).not.toHaveBeenCalled();
    expect(registry.define).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

it('leaves a competing element intact if it is registered during initialization', async () => {
  const registry = {
    get: vi
      .fn()
      .mockReturnValueOnce(undefined)
      .mockReturnValue(class extends HTMLElement {}),
    define: vi.fn(),
  };
  vi.stubGlobal('customElements', registry);
  try {
    vi.resetModules();
    const bytes = await readFile('vendor/renderer.wasm');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(bytes));
    const other = await import('./index');
    await expect(other.registerWasmGrid()).rejects.toThrow('already owns');
    expect(registry.define).not.toHaveBeenCalled();
  } finally {
    vi.resetModules();
    vi.unstubAllGlobals();
  }
});

it('shares startup, retries a failed binary and registers existing markup once', async () => {
  const bytes = await readFile('vendor/renderer.wasm');
  const { registerWasmGrid } = await import('./index');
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

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GridRow, type GridColumnDef } from './grid.models';
import {
  clearGridFilterReasons,
  clearWasmCoreModule,
  configureWasmSerializationAudit,
  findGridRowById,
  getWasmCoreInitializationState,
  gridColumnWidth,
  gridEditorInputType,
  gridSortAriaSort,
  initWasmCore,
  inspectWasmSerializationPayload,
  isWasmReady,
  registerWasmCoreModule,
  sanitizeDownloadFilename,
  setUiGridWasmPackageLoader,
} from './grid.core.wasm-bridge';
import { setUiGridWasmAssetBase } from './ui-grid.wasm-path';

type WasmModuleStub = Record<string, unknown>;
type LocalStorageStub = { getItem: (key: string) => string | null };

const initialLocalStorageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

function createDeferred<T>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
} {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

// The audit reads `globalThis.localStorage` directly, so tests replace the property instead of
// relying on vi.stubGlobal (which would need a storage implementation in the node environment).
function stubLocalStorage(storage: LocalStorageStub): void {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    writable: true,
    value: storage,
  });
}

function restoreLocalStorage(): void {
  if (initialLocalStorageDescriptor) {
    Object.defineProperty(globalThis, 'localStorage', initialLocalStorageDescriptor);
    return;
  }

  Reflect.deleteProperty(globalThis, 'localStorage');
}

function resetWasmBridgeState(): void {
  clearWasmCoreModule();
  setUiGridWasmPackageLoader(null);
  setUiGridWasmAssetBase(null);
  // A disable pass clears the warn-once signature set so tests start from a clean slate.
  configureWasmSerializationAudit({
    enabled: false,
    warnOnce: false,
    maxDepth: 4,
    sizeThresholdBytes: 8_192,
  });
  configureWasmSerializationAudit({ enabled: true, warnOnce: true });
  delete (globalThis as { __UI_GRID_WASM_AUDIT__?: boolean }).__UI_GRID_WASM_AUDIT__;
  restoreLocalStorage();
  vi.restoreAllMocks();
}

describe('grid.core.wasm-bridge initialization races', () => {
  beforeEach(resetWasmBridgeState);
  afterEach(resetWasmBridgeState);

  it('discards an in-flight package load that settles after the module was cleared', async () => {
    const loaderResult = createDeferred<WasmModuleStub>();
    const loader = vi.fn(() => loaderResult.promise);
    setUiGridWasmPackageLoader(loader);

    const pendingInitialization = initWasmCore();
    expect(getWasmCoreInitializationState()).toBe('loading');

    clearWasmCoreModule();
    expect(getWasmCoreInitializationState()).toBe('idle');
    expect(isWasmReady()).toBe(false);

    loaderResult.resolve({ grid_sort_aria_sort_js: () => 'stale-wasm-aria-sort' });

    // The stale generation reports "not ready" even though its module resolved.
    await expect(pendingInitialization).resolves.toBe(false);
    expect(loader).toHaveBeenCalledTimes(1);
    expect(isWasmReady()).toBe(false);
    expect(getWasmCoreInitializationState()).toBe('idle');
    // The discarded module never becomes the active implementation.
    expect(gridSortAriaSort('asc')).toBe('ascending');
  });

  it('keeps a newer registered module when an older package load rejects afterwards', async () => {
    const loaderResult = createDeferred<WasmModuleStub>();
    setUiGridWasmPackageLoader(() => loaderResult.promise);

    const pendingInitialization = initWasmCore();
    expect(getWasmCoreInitializationState()).toBe('loading');

    registerWasmCoreModule({ grid_sort_aria_sort_js: () => 'registered-wasm-aria-sort' });
    expect(getWasmCoreInitializationState()).toBe('ready');

    loaderResult.reject(new Error('package load finished late'));
    await expect(pendingInitialization).resolves.toBe(false);

    // A stale rejection must not downgrade a ready bridge to `failed`.
    expect(getWasmCoreInitializationState()).toBe('ready');
    expect(isWasmReady()).toBe(true);
    expect(gridSortAriaSort('desc')).toBe('registered-wasm-aria-sort');
  });

  it('lets an in-flight package load finish when a loader is replaced mid-flight', async () => {
    const firstLoad = createDeferred<WasmModuleStub>();
    setUiGridWasmPackageLoader(() => firstLoad.promise);
    const pendingInitialization = initWasmCore();
    expect(getWasmCoreInitializationState()).toBe('loading');

    const replacementLoader = vi.fn(async () => ({
      grid_sort_aria_sort_js: () => 'replacement-wasm-aria-sort',
    }));
    setUiGridWasmPackageLoader(replacementLoader);

    // Swapping the loader during an active load must not restart initialization.
    expect(getWasmCoreInitializationState()).toBe('loading');

    firstLoad.resolve({ grid_sort_aria_sort_js: () => 'first-load-wasm-aria-sort' });
    await expect(pendingInitialization).resolves.toBe(true);

    expect(replacementLoader).not.toHaveBeenCalled();
    expect(getWasmCoreInitializationState()).toBe('ready');
    expect(gridSortAriaSort('asc')).toBe('first-load-wasm-aria-sort');
  });

  it('memoizes a package load failure per source and retries once another loader is registered', async () => {
    const failingLoader = vi.fn(async () => {
      throw new Error('wasm package unavailable');
    });
    setUiGridWasmPackageLoader(failingLoader);

    await expect(initWasmCore()).resolves.toBe(false);
    expect(getWasmCoreInitializationState()).toBe('failed');
    await expect(initWasmCore()).resolves.toBe(false);
    expect(failingLoader).toHaveBeenCalledTimes(1);
    expect(getWasmCoreInitializationState()).toBe('failed');

    setUiGridWasmPackageLoader(async () => ({
      grid_sort_aria_sort_js: () => 'recovered-wasm-aria-sort',
    }));
    expect(getWasmCoreInitializationState()).toBe('idle');

    await expect(initWasmCore()).resolves.toBe(true);
    expect(getWasmCoreInitializationState()).toBe('ready');
    expect(gridSortAriaSort('asc')).toBe('recovered-wasm-aria-sort');
  });

  it('keeps serving a loaded module after the package loader is cleared, then reverts to TypeScript on reset', async () => {
    setUiGridWasmPackageLoader(async () => ({
      grid_sort_aria_sort_js: () => 'loaded-wasm-aria-sort',
    }));

    await expect(initWasmCore()).resolves.toBe(true);
    expect(gridSortAriaSort('asc')).toBe('loaded-wasm-aria-sort');

    setUiGridWasmPackageLoader(null);
    expect(getWasmCoreInitializationState()).toBe('ready');
    expect(gridSortAriaSort('asc')).toBe('loaded-wasm-aria-sort');

    clearWasmCoreModule();
    expect(getWasmCoreInitializationState()).toBe('idle');
    expect(isWasmReady()).toBe(false);
    expect(gridSortAriaSort('asc')).toBe('ascending');
  });
});

describe('grid.core.wasm-bridge wasm invocation fallbacks', () => {
  beforeEach(resetWasmBridgeState);
  afterEach(resetWasmBridgeState);

  it('returns module-computed values for public bridge helpers', () => {
    registerWasmCoreModule({
      grid_column_width_js: (column: GridColumnDef) => `wasm-width:${column.name}`,
      grid_editor_input_type_js: (column: GridColumnDef) => `wasm-input:${column.type ?? 'text'}`,
      sanitize_download_filename_js: (value: string) => `wasm-file:${value}`,
    });

    expect(gridColumnWidth({ name: 'email' })).toBe('wasm-width:email');
    expect(gridEditorInputType({ name: 'age', type: 'number' })).toBe('wasm-input:number');
    expect(sanitizeDownloadFilename('Q3 report.csv')).toBe('wasm-file:Q3 report.csv');
  });

  it('falls back to the TypeScript implementation when a module method throws', () => {
    registerWasmCoreModule({
      grid_column_width_js: () => {
        throw new Error('wasm trap');
      },
      sanitize_download_filename_js: () => {
        throw new Error('wasm trap');
      },
    });

    expect(gridColumnWidth({ name: 'email', width: '240px' })).toBe('240px');
    expect(gridColumnWidth({ name: 'email' })).toBe('minmax(11rem, 1fr)');
    expect(sanitizeDownloadFilename('Q3 report.csv')).toBe('Q3_report.csv');
    expect(sanitizeDownloadFilename('///')).toBe('ui-grid');
  });

  it('falls back to the TypeScript implementation when a registered module lacks the method', () => {
    registerWasmCoreModule({});

    expect(gridColumnWidth({ name: 'email', width: '18rem' })).toBe('18rem');
    expect(gridEditorInputType({ name: 'created', type: 'date' })).toBe('date');
    expect(sanitizeDownloadFilename('a/b.csv')).toBe('a_b.csv');
    expect(gridSortAriaSort('none')).toBe('none');
  });

  it('applies the row filter state returned by the module to the live GridRow instance', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const row = new GridRow('row-1', { name: 'Alice' }, 0);
    row.setThisRowInvisible('filter:name');
    row.setThisRowInvisible('group:legacy');
    const wasmRowIds: string[] = [];

    registerWasmCoreModule({
      clear_grid_filter_reasons_js: (wasmRow: GridRow) => {
        wasmRowIds.push(wasmRow.id);
        return { visible: true, invisibleReasons: ['group:team'] };
      },
    });

    clearGridFilterReasons(row);

    expect(wasmRowIds).toEqual(['row-1']);
    // The module result replaces the row reasons wholesale instead of appending to them.
    expect([...row.invisibleReasons]).toEqual(['group:team']);
    expect(row.visible).toBe(true);
    expect(findGridRowById([row], 'row-1')).toBe(row);
  });
});

describe('grid.core.wasm-bridge serialization audit', () => {
  beforeEach(resetWasmBridgeState);
  afterEach(resetWasmBridgeState);

  it('warns once per audited call signature while passing arguments and results through', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    configureWasmSerializationAudit({ sizeThresholdBytes: 4, warnOnce: true });
    registerWasmCoreModule({ grid_sort_aria_sort_js: (direction: string) => `wasm:${direction}` });

    expect(gridSortAriaSort('asc')).toBe('wasm:asc');
    expect(warn).toHaveBeenCalledTimes(1);

    const [prefix, methodName, details] = warn.mock.calls[0];
    expect(prefix).toBe('[ui-grid][wasm-audit]');
    expect(methodName).toBe('grid_sort_aria_sort_js');
    expect(details).toMatchObject({ estimatedBytes: 5, thresholdBytes: 4, issues: [] });

    // Same method, same 1 KB byte bucket, no new issues → same warn-once signature.
    expect(gridSortAriaSort('desc')).toBe('wasm:desc');
    expect(warn).toHaveBeenCalledTimes(1);

    registerWasmCoreModule({
      grid_sort_aria_sort_js: (direction: string) => `wasm:${direction}`,
      grid_column_width_js: (column: GridColumnDef) => `wasm-width:${column.name}`,
    });
    expect(gridColumnWidth({ name: 'email' })).toBe('wasm-width:email');
    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn.mock.calls[1][1]).toBe('grid_column_width_js');

    configureWasmSerializationAudit({ warnOnce: false });
    expect(gridSortAriaSort('asc')).toBe('wasm:asc');
    expect(warn).toHaveBeenCalledTimes(3);

    configureWasmSerializationAudit({ enabled: false });
    stubLocalStorage({ getItem: () => null });
    expect(gridSortAriaSort('asc')).toBe('wasm:asc');
    expect(warn).toHaveBeenCalledTimes(3);
  });

  it('warns about payload issues even under the size threshold and dedupes identical issue signatures', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    configureWasmSerializationAudit({ sizeThresholdBytes: 8_192, warnOnce: true });
    registerWasmCoreModule({
      grid_editor_input_type_js: (column: GridColumnDef) => `wasm-input:${column.name}`,
    });

    const columnWithCallback: GridColumnDef = { name: 'email', valueGetter: () => 'x' };
    expect(gridEditorInputType(columnWithCallback)).toBe('wasm-input:email');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][1]).toBe('grid_editor_input_type_js');
    expect(warn.mock.calls[0][2]).toMatchObject({
      thresholdBytes: 8_192,
      issues: [{ path: 'arg0.valueGetter', kind: 'function' }],
    });

    // A different callback instance produces the same path/kind signature, so the warn stays deduped.
    expect(gridEditorInputType({ name: 'email', valueGetter: () => 'y' })).toBe('wasm-input:email');
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('reads audit opt-in from the global flag and from localStorage', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    stubLocalStorage({ getItem: () => null });
    configureWasmSerializationAudit({ enabled: false, sizeThresholdBytes: 1, warnOnce: true });
    registerWasmCoreModule({ grid_sort_aria_sort_js: () => 'wasm-aria-sort' });

    expect(gridSortAriaSort('asc')).toBe('wasm-aria-sort');
    expect(warn).not.toHaveBeenCalled();

    (globalThis as { __UI_GRID_WASM_AUDIT__?: boolean }).__UI_GRID_WASM_AUDIT__ = true;
    expect(gridSortAriaSort('asc')).toBe('wasm-aria-sort');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][1]).toBe('grid_sort_aria_sort_js');

    delete (globalThis as { __UI_GRID_WASM_AUDIT__?: boolean }).__UI_GRID_WASM_AUDIT__;
    stubLocalStorage({
      getItem: (key: string) => (key === 'ui-grid:wasm-audit' ? '1' : null),
    });
    registerWasmCoreModule({
      grid_column_width_js: (column: GridColumnDef) => `wasm:${column.name}`,
    });
    warn.mockClear();

    expect(gridColumnWidth({ name: 'email' })).toBe('wasm:email');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][1]).toBe('grid_column_width_js');
  });

  it('treats an unreadable or disabled localStorage opt-in as audit off', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    stubLocalStorage({ getItem: () => null });
    configureWasmSerializationAudit({ enabled: false, sizeThresholdBytes: 1, warnOnce: true });
    registerWasmCoreModule({
      grid_column_width_js: (column: GridColumnDef) => `wasm:${column.name}`,
    });

    expect(gridColumnWidth({ name: 'no-opt-in' })).toBe('wasm:no-opt-in');
    expect(warn).not.toHaveBeenCalled();

    stubLocalStorage({
      getItem: () => {
        throw new Error('storage blocked');
      },
    });
    expect(gridColumnWidth({ name: 'blocked' })).toBe('wasm:blocked');
    expect(warn).not.toHaveBeenCalled();

    stubLocalStorage({ getItem: () => '0' });
    expect(gridColumnWidth({ name: 'off' })).toBe('wasm:off');
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('inspectWasmSerializationPayload classification', () => {
  it('classifies each non-serializable payload kind', () => {
    class Money {
      constructor(readonly cents: number) {}
    }

    const report = inspectWasmSerializationPayload([
      () => undefined,
      new Date(Date.UTC(2024, 0, 1)),
      /^ali/i,
      new Map([['a', 1]]),
      new Set([1]),
      new Uint8Array([1, 2, 3]),
      new Error('boom'),
      Promise.resolve(1),
      new Money(1200),
    ]);

    expect(report.issues).toEqual([
      { path: 'arg0', kind: 'function' },
      { path: 'arg1', kind: 'date', constructorName: 'Date' },
      { path: 'arg2', kind: 'regexp', constructorName: 'RegExp' },
      { path: 'arg3', kind: 'map', constructorName: 'Map' },
      { path: 'arg4', kind: 'set', constructorName: 'Set' },
      { path: 'arg5', kind: 'binary', constructorName: 'Uint8Array' },
      { path: 'arg6', kind: 'error', constructorName: 'Error' },
      { path: 'arg7', kind: 'promise', constructorName: 'Promise' },
      { path: 'arg8', kind: 'class-instance', constructorName: 'Money' },
    ]);
    expect(report.estimatedBytes).toBeGreaterThan(0);
  });

  it('treats maxDepth as a per-node budget for reported issues', () => {
    const payload = [{ nested: { deeper: { deepest: () => 1 } } }];

    expect(inspectWasmSerializationPayload(payload, { maxDepth: 0 }).issues).toEqual([]);
    expect(inspectWasmSerializationPayload(payload, { maxDepth: 2 }).issues).toEqual([]);
    expect(inspectWasmSerializationPayload(payload, { maxDepth: 3 }).issues).toEqual([
      { path: 'arg0.nested.deeper.deepest', kind: 'function' },
    ]);
  });

  it('separates circular references from shared-object aliasing and serialized size', () => {
    const node: Record<string, unknown> = { id: 'a' };
    node['self'] = node;
    const shared = { id: 'shared' };

    const circular = inspectWasmSerializationPayload([node]);
    expect(circular.issues).toEqual([{ path: 'arg0.self', kind: 'circular-reference' }]);
    // JSON.stringify throws for the circular payload, so the audit reports 0 bytes rather than throwing.
    expect(circular.estimatedBytes).toBe(0);

    const aliased = inspectWasmSerializationPayload([{ left: shared, right: shared }]);
    expect(aliased.issues).toEqual([]);
    expect(inspectWasmSerializationPayload([shared, shared]).issues).toEqual([]);
    expect(aliased.estimatedBytes).toBeGreaterThan(0);
  });

  it('caps reported issues at 25 for arrays and object properties', () => {
    const functions = Array.from({ length: 40 }, (_, index) => () => index);
    const arrayReport = inspectWasmSerializationPayload([functions]);

    expect(arrayReport.issues).toHaveLength(25);
    expect(arrayReport.issues[0].path).toBe('arg0[0]');
    expect(arrayReport.issues[24].path).toBe('arg0[24]');

    const callbackMap = Object.fromEntries(
      Array.from({ length: 40 }, (_, index) => [`key${index}`, () => index]),
    );
    const objectReport = inspectWasmSerializationPayload([callbackMap]);

    expect(objectReport.issues).toHaveLength(25);
    expect(objectReport.issues[24].path).toBe('arg0.key24');
  });
});

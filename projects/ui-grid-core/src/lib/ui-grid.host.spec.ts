import { afterEach, describe, expect, it, vi } from 'vitest';

import type { GridCellPosition } from './grid.models';
import {
  downloadGridCsvFile,
  focusGridEditor,
  focusGridRenderedCell,
  observeGridHostSize,
} from './ui-grid.host';

interface FocusableElement {
  focus: (options?: FocusOptions) => void;
  select: () => void;
}

interface ShadowHarness {
  host: HTMLElement;
  elements: Map<string, FocusableElement>;
  querySelector: ReturnType<typeof vi.fn>;
  activeElement: { current: FocusableElement | null };
}

function createShadowHarness(): ShadowHarness {
  const elements = new Map<string, FocusableElement>();
  const activeElement: { current: FocusableElement | null } = { current: null };
  const querySelector = vi.fn((selector: string) => elements.get(selector) ?? null);
  const shadowRoot = {
    get activeElement() {
      return activeElement.current;
    },
    querySelector,
  };

  return {
    host: { shadowRoot } as unknown as HTMLElement,
    elements,
    querySelector,
    activeElement,
  };
}

/** Mounts a focusable node on the given selector; focusing records it as the
 * shadow root's active element unless `claimsFocus` is false. */
function mountElement(
  harness: ShadowHarness,
  selector: string,
  options: { claimsFocus?: boolean; rejectsFocusOptions?: boolean } = {},
): FocusableElement {
  const { claimsFocus = true, rejectsFocusOptions = false } = options;
  const element: FocusableElement = {
    focus: vi.fn((focusOptions?: FocusOptions) => {
      if (rejectsFocusOptions && focusOptions) {
        throw new TypeError('focus options unsupported');
      }
      if (claimsFocus) {
        harness.activeElement.current = element;
      }
    }),
    select: vi.fn(),
  };
  harness.elements.set(selector, element);
  return element;
}

interface RafHarness {
  queue: FrameRequestCallback[];
  drain: () => void;
}

function installAnimationFrames(): RafHarness {
  const queue: FrameRequestCallback[] = [];
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback): number => {
    queue.push(callback);
    return queue.length;
  });

  return {
    queue,
    drain: () => {
      for (let guard = 0; queue.length > 0 && guard < 20; guard += 1) {
        const callback = queue.shift();
        callback?.(0);
      }
    },
  };
}

const ROW_CELL: GridCellPosition = { rowId: 'r1', columnName: 'name' };
const BODY_CELL_SELECTOR = '.body-cell[data-row-id="r1"][data-col-name="name"]';
const EDITOR_SELECTOR = '.cell-editor[data-row-id="r1"][data-col-name="name"]';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('observeGridHostSize', () => {
  it('returns null when ResizeObserver is unavailable', () => {
    vi.stubGlobal('ResizeObserver', undefined);

    expect(observeGridHostSize({} as HTMLElement, vi.fn())).toBeNull();
  });

  it('observes the host and reports rounded content box dimensions', () => {
    const instances: Array<{
      observed: Element[];
      emit: (entries: ResizeObserverEntry[]) => void;
    }> = [];

    class FakeResizeObserver {
      readonly observed: Element[] = [];

      constructor(private readonly callback: ResizeObserverCallback) {
        instances.push(this);
      }

      observe(target: Element): void {
        this.observed.push(target);
      }

      unobserve(): void {}

      disconnect(): void {}

      emit(entries: ResizeObserverEntry[]): void {
        this.callback(entries, this as unknown as ResizeObserver);
      }
    }

    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    const onSizeChange = vi.fn();
    const host = {} as HTMLElement;

    const observer = observeGridHostSize(host, onSizeChange);

    expect(observer).toBe(instances[0]);
    expect(instances[0].observed).toEqual([host]);

    instances[0].emit([{ contentRect: { height: 123.4, width: 456.7 } } as ResizeObserverEntry]);
    expect(onSizeChange).toHaveBeenCalledWith({ height: 123, width: 457 });

    instances[0].emit([{ contentRect: { height: 0, width: 0 } } as ResizeObserverEntry]);
    expect(onSizeChange).toHaveBeenLastCalledWith({ height: 0, width: 0 });
  });

  it('ignores empty observer batches', () => {
    const callbacks: ResizeObserverCallback[] = [];

    class FakeResizeObserver {
      constructor(callback: ResizeObserverCallback) {
        callbacks.push(callback);
      }

      observe(): void {}

      unobserve(): void {}

      disconnect(): void {}
    }

    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    const onSizeChange = vi.fn();

    observeGridHostSize({} as HTMLElement, onSizeChange);
    callbacks[0]([], {} as ResizeObserver);

    expect(onSizeChange).not.toHaveBeenCalled();
  });
});

describe('focusGridRenderedCell', () => {
  it('focuses the rendered body cell with preventScroll on the first pass', async () => {
    const harness = createShadowHarness();
    const raf = installAnimationFrames();
    const cell = mountElement(harness, BODY_CELL_SELECTOR);

    focusGridRenderedCell(harness.host, ROW_CELL, () => true);
    expect(cell.focus).toHaveBeenCalledWith({ preventScroll: true });

    await Promise.resolve();
    expect(harness.querySelector).toHaveBeenCalledWith(BODY_CELL_SELECTOR);
    expect(raf.queue).toHaveLength(0);
  });

  it('stops retrying once the cell is current and focused', async () => {
    const harness = createShadowHarness();
    const raf = installAnimationFrames();
    mountElement(harness, BODY_CELL_SELECTOR);

    focusGridRenderedCell(harness.host, ROW_CELL, () => true);
    await Promise.resolve();
    raf.drain();
    await Promise.resolve();
    raf.drain();

    expect(raf.queue).toHaveLength(0);
    expect(harness.querySelector).toHaveBeenCalledWith(BODY_CELL_SELECTOR);
  });

  it('does nothing when the position is stale', async () => {
    const harness = createShadowHarness();
    const raf = installAnimationFrames();
    const cell = mountElement(harness, BODY_CELL_SELECTOR);

    focusGridRenderedCell(harness.host, ROW_CELL, () => false);
    await Promise.resolve();

    expect(harness.querySelector).not.toHaveBeenCalled();
    expect(cell.focus).not.toHaveBeenCalled();
    expect(raf.queue).toHaveLength(0);
  });

  it('retries on the next frame when the cell is not rendered yet', async () => {
    const harness = createShadowHarness();
    const raf = installAnimationFrames();

    focusGridRenderedCell(harness.host, ROW_CELL, () => true);
    await Promise.resolve();
    expect(raf.queue).toHaveLength(2);

    const cell = mountElement(harness, BODY_CELL_SELECTOR);
    raf.drain();

    expect(cell.focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(raf.queue).toHaveLength(0);
  });

  it('gives up after the bounded frame retry when the cell never renders', async () => {
    const harness = createShadowHarness();
    const raf = installAnimationFrames();

    focusGridRenderedCell(harness.host, ROW_CELL, () => true);
    await Promise.resolve();
    raf.drain();

    expect(raf.queue).toHaveLength(0);

    const cell = mountElement(harness, BODY_CELL_SELECTOR);
    expect(cell.focus).not.toHaveBeenCalled();
  });

  it('retries when focus does not settle on the target', async () => {
    const harness = createShadowHarness();
    const raf = installAnimationFrames();
    mountElement(harness, BODY_CELL_SELECTOR, { claimsFocus: false });

    focusGridRenderedCell(harness.host, ROW_CELL, () => true);

    expect(raf.queue).toHaveLength(1);
    await Promise.resolve();
    expect(raf.queue).toHaveLength(2);
  });

  it('falls back to focus() when preventScroll is rejected', async () => {
    const harness = createShadowHarness();
    installAnimationFrames();
    const cell = mountElement(harness, BODY_CELL_SELECTOR, { rejectsFocusOptions: true });

    focusGridRenderedCell(harness.host, ROW_CELL, () => true);

    expect(cell.focus).toHaveBeenCalledTimes(2);
    expect(cell.focus).toHaveBeenNthCalledWith(1, { preventScroll: true });
    expect(cell.focus).toHaveBeenNthCalledWith(2);
    await Promise.resolve();
  });
});

describe('focusGridEditor', () => {
  it('focuses and selects the mounted editor input', () => {
    const harness = createShadowHarness();
    installAnimationFrames();
    const input = mountElement(harness, EDITOR_SELECTOR);
    const order: string[] = [];
    vi.mocked(input.focus).mockImplementation(() => {
      order.push('focus');
      harness.activeElement.current = input;
    });
    vi.mocked(input.select).mockImplementation(() => {
      order.push('select');
    });

    focusGridEditor(harness.host, ROW_CELL, () => true);

    expect(harness.querySelector).toHaveBeenCalledWith(EDITOR_SELECTOR);
    expect(input.focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(input.select).toHaveBeenCalledTimes(1);
    expect(order).toEqual(['focus', 'select']);
  });

  it('retries once on the next frame when the editor input is missing', () => {
    const harness = createShadowHarness();
    const raf = installAnimationFrames();

    focusGridEditor(harness.host, ROW_CELL, () => true);
    expect(raf.queue).toHaveLength(1);

    const input = mountElement(harness, EDITOR_SELECTOR);
    raf.drain();

    expect(input.focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(input.select).toHaveBeenCalledTimes(1);
  });

  it('does nothing when the edit session moved on', () => {
    const harness = createShadowHarness();
    const raf = installAnimationFrames();
    mountElement(harness, EDITOR_SELECTOR);

    focusGridEditor(harness.host, ROW_CELL, () => false);

    expect(harness.querySelector).not.toHaveBeenCalled();
    expect(raf.queue).toHaveLength(0);
  });

  it('falls back to focus() when preventScroll is rejected', () => {
    const harness = createShadowHarness();
    installAnimationFrames();
    const input = mountElement(harness, EDITOR_SELECTOR, { rejectsFocusOptions: true });

    focusGridEditor(harness.host, ROW_CELL, () => true);

    expect(input.focus).toHaveBeenNthCalledWith(1, { preventScroll: true });
    expect(input.focus).toHaveBeenNthCalledWith(2);
    expect(input.select).toHaveBeenCalledTimes(1);
  });
});

describe('downloadGridCsvFile', () => {
  it('does nothing without a document', () => {
    const createObjectURL = vi.fn(() => 'blob:mock');
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL: vi.fn() });
    vi.stubGlobal('document', undefined);

    expect(() => downloadGridCsvFile('a,b', 'export.csv')).not.toThrow();
    expect(createObjectURL).not.toHaveBeenCalled();
  });

  it('does nothing when Blob is unavailable', () => {
    const createObjectURL = vi.fn(() => 'blob:mock');
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL: vi.fn() });
    vi.stubGlobal('Blob', undefined);
    vi.stubGlobal('document', { createElement: vi.fn() });

    downloadGridCsvFile('a,b', 'export.csv');

    expect(createObjectURL).not.toHaveBeenCalled();
  });

  it('downloads the csv through a temporary anchor and releases the object url', async () => {
    const createObjectURL = vi.fn((_blob: Blob) => 'blob:mock-url');
    const revokeObjectURL = vi.fn((_url: string) => {});
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });
    const link = { href: '', download: '', click: vi.fn() };
    const createElement = vi.fn(() => link);
    vi.stubGlobal('document', { createElement });

    downloadGridCsvFile('name\nAlpha', 'people_2024.csv');

    expect(createElement).toHaveBeenCalledWith('a');
    expect(link.href).toBe('blob:mock-url');
    expect(link.download).toBe('people_2024.csv');
    expect(link.click).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');

    const blob = createObjectURL.mock.calls[0][0];
    expect(blob.type).toBe('text/csv;charset=utf-8');
    await expect(blob.text()).resolves.toBe('name\nAlpha');
  });
});

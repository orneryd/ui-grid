import React from 'react';
import { render, cleanup, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import type {
  GridBenchmarkResult,
  GridCellTemplateContext,
  GridExpandableTemplateContext,
  GridHeaderTemplateContext,
  GridOptions,
  UiGridApi,
} from '@ornery/ui-grid-core';
import { UiGridStandaloneElement } from '@ornery/ui-grid-vanilla';
import type { FrameworkEmptyStateSlot, FrameworkFilterSlot } from '@ornery/ui-grid-vanilla';
import { UiGrid } from './UiGrid';

interface SpecRow {
  [key: string]: unknown;
  id: string;
  name: string;
  status: string;
  account: { owner: string } | null;
}

const rows: SpecRow[] = [
  { id: 'row-1', name: 'Gamma', status: 'Pilot', account: { owner: 'Mina Patel' } },
  { id: 'row-2', name: 'alpha', status: 'Active', account: { owner: 'Casey Tran' } },
  { id: 'row-3', name: 'Beta', status: 'Active', account: null },
];

function createOptions(overrides: Partial<GridOptions> = {}): GridOptions {
  return {
    id: 'behavior-grid',
    data: rows,
    rowIdentity: (row) => String(row['id']),
    enableSorting: true,
    enableFiltering: true,
    columnDefs: [
      { name: 'name', displayName: 'Customer' },
      { name: 'status' },
      { name: 'owner', field: 'account.owner' },
    ],
    ...overrides,
  };
}

type GridElement = HTMLElement & { options: GridOptions };

function createApiCapture() {
  const calls: UiGridApi[] = [];
  let resolveReady!: (api: UiGridApi) => void;
  const ready = new Promise<UiGridApi>((resolve) => {
    resolveReady = resolve;
  });
  return {
    calls,
    ready,
    register(api: UiGridApi) {
      calls.push(api);
      resolveReady(api);
    },
    latest(): UiGridApi {
      const api = calls.at(-1);
      if (!api) throw new Error('onRegisterApi has not been called yet');
      return api;
    },
  };
}

async function waitForElement(container: HTMLElement): Promise<GridElement> {
  return waitFor(() => {
    const el = container.querySelector<GridElement>('ui-grid-element');
    if (!el) throw new Error('ui-grid-element is not mounted');
    return el;
  });
}

async function renderRegistered(ui: (register: (api: UiGridApi) => void) => React.ReactElement) {
  const capture = createApiCapture();
  const view = render(ui(capture.register));
  await act(async () => {
    await capture.ready;
  });
  const element = await waitForElement(view.container);
  return { ...view, capture, element, api: capture.latest() };
}

function cellSlot(columnName: string, row: SpecRow, value: unknown, rowIndex = 0) {
  return {
    slotName: `cell-${columnName}-${row.id}`,
    columnName,
    rowId: row.id,
    rowIndex,
    context: {
      $implicit: value,
      value,
      row: row as unknown as Record<string, unknown>,
      column: { name: columnName },
      rowIndex,
    },
  };
}

function dispatchSlots(
  element: Element,
  eventName: string,
  detail: { added?: unknown[]; removed?: unknown[]; updated?: unknown[] },
) {
  element.dispatchEvent(
    new CustomEvent(eventName, {
      detail: { added: [], removed: [], ...detail },
    }),
  );
}

const nameRenderer = (ctx: GridCellTemplateContext) => <span>{String(ctx.value)}</span>;
const ownerRenderer = (ctx: GridCellTemplateContext) => <span>{String(ctx.value ?? 'none')}</span>;

describe('UiGrid lifecycle', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('applies host className/styles and removes the element plus slot wrappers on unmount', async () => {
    const { container, unmount } = render(
      <UiGrid
        options={createOptions()}
        onRegisterApi={() => undefined}
        className="spec-grid-host"
        cellRenderers={{ status: nameRenderer }}
      />,
    );

    const host = container.firstElementChild as HTMLElement;
    expect(host.className).toBe('spec-grid-host');
    expect(host.style.display).toBe('block');
    expect(host.style.height).toBe('100%');

    const element = await waitForElement(container);
    await waitFor(() => {
      if (!container.querySelector('[slot="cell-status-row-1"]')) {
        throw new Error('cell slot wrapper not created');
      }
    });
    expect(container.querySelectorAll('ui-grid-element')).toHaveLength(1);

    unmount();

    expect(container.innerHTML).toBe('');
    expect(document.querySelector('ui-grid-element')).toBeNull();
    expect(document.querySelector('[slot="cell-status-row-1"]')).toBeNull();
    expect(element.isConnected).toBe(false);
  });

  it('does not append an element when unmounted before the vanilla definition resolves', async () => {
    // Fresh module instance so `definePromise` starts unresolved even when
    // earlier tests in this file already mounted a grid.
    vi.resetModules();
    const { UiGrid: FreshUiGrid } = await import('./UiGrid');
    const { container, unmount } = render(<FreshUiGrid options={createOptions()} />);

    unmount();

    await act(async () => {
      await import('@ornery/ui-grid-vanilla');
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.innerHTML).toBe('');
    expect(document.querySelector('ui-grid-element')).toBeNull();
  });
});

describe('UiGrid api registration callbacks', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('passes the same wrapped api to the prop and options onRegisterApi callbacks', async () => {
    const propCallback = vi.fn();
    const optionsCallback = vi.fn();
    const capture = createApiCapture();
    render(
      <UiGrid
        options={createOptions({ onRegisterApi: optionsCallback })}
        onRegisterApi={(api) => {
          capture.register(api);
          propCallback(api);
        }}
      />,
    );

    await act(async () => {
      await capture.ready;
    });

    expect(propCallback).toHaveBeenCalled();
    expect(propCallback.mock.calls.map(([api]) => api)).toEqual(
      optionsCallback.mock.calls.map(([api]) => api),
    );
    const api = capture.latest();
    expect(api).toBe(propCallback.mock.calls.at(-1)![0]);
    expect(api).toBe(optionsCallback.mock.calls.at(-1)![0]);
    expect(typeof api.core.benchmark).toBe('function');
    expect(typeof api.core.on.benchmarkComplete).toBe('function');
  });

  it('re-registers on options updates and stops forwarding to listeners of the stale api', async () => {
    const capture = createApiCapture();
    const initialOptions = createOptions();
    const { container, rerender } = render(
      <UiGrid options={initialOptions} onRegisterApi={capture.register} />,
    );
    await act(async () => {
      await capture.ready;
    });
    await waitForElement(container);
    const staleApi = capture.latest();
    const staleListener = vi.fn();
    expect(typeof staleApi.core.on.benchmarkComplete(staleListener)).toBe('function');

    rerender(
      <UiGrid
        options={{ ...initialOptions, title: 'Updated grid' }}
        onRegisterApi={capture.register}
      />,
    );
    await waitFor(() => {
      if (capture.calls.length < 2) throw new Error('api was not re-registered');
    });

    const freshApi = capture.latest();
    expect(freshApi).not.toBe(staleApi);
    const freshListener = vi.fn();
    freshApi.core.on.benchmarkComplete(freshListener);

    const result = await freshApi.core.benchmark(1);

    expect(freshListener).toHaveBeenCalled();
    expect(freshListener.mock.calls.at(-1)![0]).toBe(result);
    // The old wrapper's forwarding subscription must be gone; otherwise the
    // element-raised benchmarkComplete still reaches the stale listener.
    expect(staleListener).not.toHaveBeenCalled();
  });

  it('does not re-register when only the onRegisterApi prop changes', async () => {
    const firstPropCallback = vi.fn();
    const secondPropCallback = vi.fn();
    const options = createOptions();
    const { rerender } = render(<UiGrid options={options} onRegisterApi={firstPropCallback} />);
    await waitFor(() => {
      if (firstPropCallback.mock.calls.length === 0) throw new Error('api not registered');
    });
    const registrations = firstPropCallback.mock.calls.length;

    rerender(<UiGrid options={options} onRegisterApi={secondPropCallback} />);

    expect(firstPropCallback).toHaveBeenCalledTimes(registrations);
    expect(secondPropCallback).not.toHaveBeenCalled();
  });
});

describe('UiGrid benchmark api', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('forwards single-iteration results and resolves an aggregate for the configured iterations', async () => {
    const { api } = await renderRegistered((register) => (
      <UiGrid options={createOptions({ benchmark: { iterations: 2 } })} onRegisterApi={register} />
    ));
    const listener = vi.fn<(result: GridBenchmarkResult) => void>();
    api.core.on.benchmarkComplete(listener);

    const result = await api.core.benchmark();

    expect(result.iterations).toBe(2);
    expect(result.totalMs).toBeGreaterThanOrEqual(0);
    expect(result.averageMs).toBeCloseTo(result.totalMs / 2, 10);
    expect(result.visibleRows).toBe(3);
    expect(result.renderedItems).toBe(3);

    const forwarded = listener.mock.calls.slice(0, -1).map(([forwardedResult]) => forwardedResult);
    expect(forwarded.length).toBeGreaterThanOrEqual(2);
    expect(forwarded.every((forwardedResult) => forwardedResult.iterations === 1)).toBe(true);
    expect(listener.mock.calls.at(-1)![0]).toBe(result);
  });

  it('honours an explicit iteration count and clamps it to at least one', async () => {
    const { api } = await renderRegistered((register) => (
      <UiGrid options={createOptions()} onRegisterApi={register} />
    ));

    const three = await api.core.benchmark(3);
    expect(three.iterations).toBe(3);
    expect(three.averageMs).toBeCloseTo(three.totalMs / 3, 10);

    const zero = await api.core.benchmark(0);
    expect(zero.iterations).toBe(1);

    const negative = await api.core.benchmark(-4);
    expect(negative.iterations).toBe(1);
  });

  it('falls back to 25 iterations when no benchmark option is configured', async () => {
    const { api } = await renderRegistered((register) => (
      <UiGrid options={createOptions()} onRegisterApi={register} />
    ));

    const result = await api.core.benchmark();

    expect(result.iterations).toBe(25);
    expect(result.averageMs).toBeCloseTo(result.totalMs / 25, 10);
  });

  it('stops delivering results after a benchmarkComplete listener unsubscribes', async () => {
    const { api } = await renderRegistered((register) => (
      <UiGrid options={createOptions()} onRegisterApi={register} />
    ));
    const listener = vi.fn();
    const unsubscribe = api.core.on.benchmarkComplete(listener);

    expect(typeof unsubscribe).toBe('function');
    unsubscribe();

    const result = await api.core.benchmark(1);

    expect(result.iterations).toBe(1);
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('UiGrid component updates', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('refreshes cell slot contexts in place when row data changes, including nested fields', async () => {
    const captures = createApiCapture();
    const initialOptions = createOptions();
    const ownerSpy = vi.fn(ownerRenderer);
    const nameSpy = vi.fn(nameRenderer);
    const renderers = { owner: ownerSpy, name: nameSpy };

    const { container, rerender } = render(
      <UiGrid
        options={initialOptions}
        onRegisterApi={captures.register}
        cellRenderers={renderers}
      />,
    );
    await act(async () => {
      await captures.ready;
    });
    await waitFor(() => {
      expect(container.querySelector('[slot="cell-owner-row-1"]')?.textContent).toBe('Mina Patel');
      expect(container.querySelector('[slot="cell-owner-row-3"]')?.textContent).toBe('none');
    });

    const ownerWrapper = container.querySelector('[slot="cell-owner-row-1"]')!;
    const sparseWrapper = container.querySelector('[slot="cell-owner-row-3"]')!;
    const updatedRowOne: SpecRow = {
      ...rows[0],
      name: 'Gamma Prime',
      account: { owner: 'Mina Patel Jr' },
    };
    const updatedRowTwo: SpecRow = { ...rows[1], account: { owner: 'Casey Tran Jr' } };
    // account stays null: the nested-field lookup must fall back to undefined
    // instead of throwing while refreshing this slot.
    const updatedRowThree: SpecRow = { ...rows[2], name: 'Beta Prime' };

    rerender(
      <UiGrid
        options={{
          ...initialOptions,
          data: [updatedRowOne, updatedRowTwo, updatedRowThree],
        }}
        onRegisterApi={captures.register}
        cellRenderers={renderers}
      />,
    );

    await waitFor(() => {
      expect(ownerWrapper.textContent).toBe('Mina Patel Jr');
    });
    expect(container.querySelector('[slot="cell-owner-row-1"]')).toBe(ownerWrapper);
    expect(container.querySelector('[slot="cell-name-row-1"]')?.textContent).toBe('Gamma Prime');
    expect(container.querySelector('[slot="cell-name-row-3"]')?.textContent).toBe('Beta Prime');
    expect(container.querySelector('[slot="cell-owner-row-3"]')).toBe(sparseWrapper);
    expect(sparseWrapper.textContent).toBe('none');
    expect(ownerSpy).toHaveBeenCalledWith(
      expect.objectContaining({ value: 'Mina Patel Jr', row: updatedRowOne }),
    );
  });

  it.each([
    { label: 'custom', rowIdentity: (row: Record<string, unknown>) => `key-${row['id']}`, rowId: 'key-row-1' },
    { label: 'default', rowIdentity: undefined, rowId: 'behavior-grid-0' },
  ])('refreshes existing cell slots with $label row identity', async ({ rowIdentity, rowId }) => {
    const captures = createApiCapture();
    const options = createOptions({ rowIdentity });
    const renderers = { name: nameRenderer };
    const { container, rerender } = render(<UiGrid options={options} onRegisterApi={captures.register} cellRenderers={renderers} />);
    await act(async () => { await captures.ready; });
    const selector = `[slot="cell-name-${rowId}"]`;
    await waitFor(() => expect(container.querySelector(selector)?.textContent).toBe('Gamma'));
    const wrapper = container.querySelector(selector)!;
    const updated = { ...rows[0], name: 'Changed' };
    rerender(<UiGrid options={{ ...options, data: [updated, rows[1], rows[2]] }} onRegisterApi={captures.register} cellRenderers={renderers} />);
    await waitFor(() => expect(wrapper.textContent).toBe('Changed'));
    expect(container.querySelector(selector)).toBe(wrapper);
  });

  it('leaves slots for unknown rows untouched when the data no longer contains them', async () => {
    const captures = createApiCapture();
    const initialOptions = createOptions();
    const renderers = { name: nameRenderer };
    const { container, rerender } = render(
      <UiGrid
        options={initialOptions}
        onRegisterApi={captures.register}
        cellRenderers={renderers}
      />,
    );
    await act(async () => {
      await captures.ready;
    });
    const element = await waitForElement(container);
    await waitFor(() => {
      expect(container.querySelector('[slot="cell-name-row-1"]')?.textContent).toBe('Gamma');
    });

    const ghostRow: SpecRow = { id: 'row-ghost', name: 'Ghost', status: 'N/A', account: null };
    await act(async () => {
      dispatchSlots(element, 'cellSlotsChanged', {
        added: [cellSlot('name', ghostRow, 'Ghost')],
      });
    });
    const ghostWrapper = container.querySelector('[slot="cell-name-row-ghost"]')!;
    expect(ghostWrapper.textContent).toBe('Ghost');

    rerender(
      <UiGrid
        options={{ ...initialOptions, data: [{ ...rows[0], name: 'Gamma Two' }] }}
        onRegisterApi={captures.register}
        cellRenderers={renderers}
      />,
    );

    await waitFor(() => {
      expect(container.querySelector('[slot="cell-name-row-1"]')?.textContent).toBe('Gamma Two');
    });
    // The refresh effect has no row for the ghost slot, so it must neither
    // throw nor rewrite the projected content.
    expect(container.querySelector('[slot="cell-name-row-ghost"]')).toBe(ghostWrapper);
    expect(ghostWrapper.textContent).toBe('Ghost');
  });

  it('reuses the wrapper when a delta removes and re-adds the same slot name', async () => {
    const { container, element } = await renderRegistered((register) => (
      <UiGrid
        options={createOptions()}
        onRegisterApi={register}
        headerRenderers={{
          status: (ctx: GridHeaderTemplateContext) => (
            <b>{String(ctx.column.displayName ?? 'status')}</b>
          ),
        }}
      />
    ));
    await waitFor(() => {
      expect(container.querySelector('[slot="header-status"]')?.textContent).toBe('status');
    });
    const wrapper = container.querySelector('[slot="header-status"]')!;

    await act(async () => {
      dispatchSlots(element, 'headerSlotsChanged', {
        removed: [{ slotName: 'header-status', columnName: 'status', context: {} }],
        added: [
          {
            slotName: 'header-status',
            columnName: 'status',
            context: { column: { name: 'status', displayName: 'Status (renamed)' } },
          },
        ],
      });
    });

    expect(container.querySelector('[slot="header-status"]')).toBe(wrapper);
    expect(wrapper.textContent).toBe('Status (renamed)');
  });
});

describe('UiGrid framework slot configuration', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('registers renderer key sets once and only re-registers structural changes', async () => {
    const spy = vi.spyOn(UiGridStandaloneElement.prototype, 'setFrameworkRenderedSlots');
    const options = createOptions();
    const cell = (ctx: GridCellTemplateContext) => String(ctx.value);
    const header = (ctx: GridHeaderTemplateContext) => String(ctx.column.name);
    const filter = (slot: FrameworkFilterSlot) => String(slot.columnName);
    const expandable = (ctx: GridExpandableTemplateContext) => String(ctx.row['id']);
    const empty = (slot: FrameworkEmptyStateSlot) => String(slot.heading);

    const { rerender } = render(
      <UiGrid
        options={options}
        onRegisterApi={() => undefined}
        cellRenderers={{ status: cell }}
        headerRenderers={{ name: header }}
        filterRenderers={{ status: filter }}
        expandableRowRenderer={expandable}
        emptyStateRenderer={empty}
      />,
    );

    await waitFor(() => {
      if (spy.mock.calls.length === 0) throw new Error('slot config was not registered');
    });
    expect(spy.mock.calls[0][0]).toEqual({
      cells: ['status'],
      headers: ['name'],
      filters: ['status'],
      expandableRow: true,
      emptyState: true,
    });
    expect(spy.mock.calls.length).toBe(1);

    rerender(
      <UiGrid
        options={options}
        onRegisterApi={() => undefined}
        cellRenderers={{ status: cell }}
        headerRenderers={{ name: header }}
        filterRenderers={{ status: filter }}
        expandableRowRenderer={expandable}
        emptyStateRenderer={empty}
      />,
    );
    expect(spy.mock.calls.length).toBe(1);

    rerender(
      <UiGrid
        options={options}
        onRegisterApi={() => undefined}
        cellRenderers={{ status: cell }}
        headerRenderers={{ name: header, status: header }}
        filterRenderers={{ status: filter }}
        expandableRowRenderer={expandable}
        emptyStateRenderer={empty}
      />,
    );

    await waitFor(() => {
      if (spy.mock.calls.length < 2) throw new Error('structural change was not re-registered');
    });
    expect(spy.mock.calls.at(-1)![0]).toEqual({
      cells: ['status'],
      headers: ['name', 'status'],
      filters: ['status'],
      expandableRow: true,
      emptyState: true,
    });
  });
});

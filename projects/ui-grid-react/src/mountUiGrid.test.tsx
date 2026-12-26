import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SORT_DIRECTIONS } from '@ornery/ui-grid-core';
import type { GridOptions, GridRecord, UiGridApi } from '@ornery/ui-grid-core';

import type { UiGridProps } from './UiGrid';
import { datePickerCell, mountUiGrid, styledCell, updateUiGrid } from './mountUiGrid';

const rows: GridRecord[] = [
  { id: 'r1', name: 'Alpha', status: 'Active', due: '2024-01-15' },
  { id: 'r2', name: 'Beta', status: 'Pilot', due: '2024-02-20' },
];

function createOptions(overrides: Partial<GridOptions> = {}): GridOptions {
  return {
    id: 'mount-spec-grid',
    data: rows,
    rowIdentity: (row) => String(row['id']),
    enableSorting: false,
    enableFiltering: false,
    enableGrouping: false,
    enableColumnMoving: false,
    columnDefs: [{ name: 'name' }, { name: 'status' }],
    ...overrides,
  };
}

interface TrackedMount {
  host: Element | DocumentFragment;
  root: Root;
  unmounted: boolean;
}

const trackedMounts: TrackedMount[] = [];

function mountGrid(host: Element | DocumentFragment, props: UiGridProps): TrackedMount {
  let root: Root | undefined;
  act(() => {
    root = mountUiGrid(host, props);
  });
  const mount: TrackedMount = { host, root: root as Root, unmounted: false };
  trackedMounts.push(mount);
  return mount;
}

function unmountGrid(mount: TrackedMount): void {
  if (mount.unmounted) return;
  mount.unmounted = true;
  act(() => mount.root.unmount());
}

async function gridElement(
  host: Element | DocumentFragment,
): Promise<HTMLElement & { options: GridOptions }> {
  return waitFor(() => {
    const element = host.querySelector('ui-grid-element');
    if (!element) throw new Error('ui-grid-element not mounted yet');
    return element as HTMLElement & { options: GridOptions };
  });
}

function shadowOf(element: Element): ShadowRoot {
  if (!element.shadowRoot) throw new Error('grid element has no shadow root');
  return element.shadowRoot;
}

function bodyCellTexts(element: Element): string[] {
  return Array.from(shadowOf(element).querySelectorAll('.body-cell')).map(
    (node) => node.textContent?.trim() ?? '',
  );
}

function latestApi(onRegisterApi: ReturnType<typeof vi.fn>): UiGridApi {
  const calls = onRegisterApi.mock.calls;
  expect(calls.length).toBeGreaterThan(0);
  return calls[calls.length - 1][0] as UiGridApi;
}

function dispatchCellSlots(element: HTMLElement, slots: Array<Record<string, unknown>>): void {
  element.dispatchEvent(
    new CustomEvent('cellSlotsChanged', { detail: { added: slots, removed: [] } }),
  );
}

afterEach(() => {
  for (const mount of trackedMounts.splice(0)) unmountGrid(mount);
  document.body.innerHTML = '';
});

describe('mountUiGrid', () => {
  it('mounts a grid element into the host, applies options and registers the API', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const onRegisterApi = vi.fn();
    const options = createOptions({ onRegisterApi });

    mountGrid(host, { options });

    const element = await gridElement(host);
    expect(host.childElementCount).toBe(1);
    expect(element.options.data).toBe(rows);
    expect(Array.from(element.options.columnDefs ?? []).map((column) => column.name)).toEqual([
      'name',
      'status',
    ]);

    await waitFor(() => expect(onRegisterApi).toHaveBeenCalled());
    const api = latestApi(onRegisterApi);
    expect(api.core.getVisibleRows().map((row) => row.entity['name'])).toEqual(['Alpha', 'Beta']);

    const headers = Array.from(shadowOf(element).querySelectorAll('.header-label')).map((node) =>
      node.textContent?.trim(),
    );
    expect(headers).toEqual(['Name', 'Status']);
    expect(bodyCellTexts(element)).toEqual(expect.arrayContaining(['Alpha', 'Pilot']));
  });

  it('accepts a DocumentFragment container and unmounts cleanly', async () => {
    const fragment = document.createDocumentFragment();

    const mount = mountGrid(fragment, { options: createOptions() });

    const element = await gridElement(fragment);
    expect(fragment.contains(element)).toBe(true);

    unmountGrid(mount);
    expect(fragment.querySelector('ui-grid-element')).toBeNull();
    expect(fragment.childElementCount).toBe(0);
  });

  it('removes the rendered grid from the host when the root is unmounted', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);

    const mount = mountGrid(host, { options: createOptions() });
    await gridElement(host);

    unmountGrid(mount);

    expect(host.querySelector('ui-grid-element')).toBeNull();
    expect(host.childElementCount).toBe(0);
  });
});

describe('updateUiGrid', () => {
  it('applies new options to the already-mounted element instead of remounting', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const mount = mountGrid(host, { options: createOptions() });
    const element = await gridElement(host);
    await waitFor(() => expect(bodyCellTexts(element)).toEqual(expect.arrayContaining(['Alpha'])));

    const nextRows: GridRecord[] = [{ id: 'r3', name: 'Gamma', status: 'Pilot' }];
    act(() => {
      updateUiGrid(mount.root, { options: createOptions({ data: nextRows }) });
    });

    await waitFor(() => {
      const cells = bodyCellTexts(element);
      expect(cells).toEqual(expect.arrayContaining(['Gamma']));
      expect(cells).not.toEqual(expect.arrayContaining(['Alpha']));
    });
    expect(host.querySelector('ui-grid-element')).toBe(element);
    expect(host.childElementCount).toBe(1);
    expect(element.options.data).toBe(nextRows);
  });

  it('keeps the interactive sort when new options arrive', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const onRegisterApi = vi.fn();
    const unsorted: GridRecord[] = [
      { id: 'r1', name: 'Zulu', status: 'Active' },
      { id: 'r2', name: 'Alpha', status: 'Pilot' },
    ];
    const mount = mountGrid(host, {
      options: createOptions({
        data: unsorted,
        enableSorting: true,
        onRegisterApi,
      }),
    });
    await gridElement(host);
    await waitFor(() => expect(onRegisterApi).toHaveBeenCalled());

    act(() => latestApi(onRegisterApi).core.sortColumn('name', SORT_DIRECTIONS.asc));
    expect(latestApi(onRegisterApi).core.getVisibleRows().map((row) => row.entity['name'])).toEqual([
      'Alpha',
      'Zulu',
    ]);

    const refreshed: GridRecord[] = [
      { id: 'r1', name: 'Bravo', status: 'Active' },
      { id: 'r2', name: 'Alpha', status: 'Pilot' },
    ];
    act(() => {
      updateUiGrid(mount.root, {
        options: createOptions({ data: refreshed, enableSorting: true, onRegisterApi }),
      });
    });

    expect(latestApi(onRegisterApi).core.getVisibleRows().map((row) => row.entity['name'])).toEqual([
      'Alpha',
      'Bravo',
    ]);
  });

  it('re-renders an existing cell portal when a new renderer is supplied', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const mount = mountGrid(host, {
      options: createOptions(),
      cellRenderers: { status: ({ value }) => <b>{`first:${String(value)}`}</b> },
    });
    const element = await gridElement(host);

    await act(async () => {
      dispatchCellSlots(element, [
        {
          slotName: 'cell-status-r1',
          columnName: 'status',
          rowId: 'r1',
          context: {
            $implicit: 'Active',
            value: 'Active',
            row: rows[0],
            column: { name: 'status' },
            rowIndex: 0,
          },
        },
      ]);
    });
    const wrapper = host.querySelector('[slot="cell-status-r1"]');
    expect(wrapper?.textContent).toBe('first:Active');

    act(() => {
      updateUiGrid(mount.root, {
        options: createOptions(),
        cellRenderers: { status: ({ value }) => styledCell(String(value), 'teal') },
      });
    });

    await waitFor(() => {
      const span = host.querySelector('[slot="cell-status-r1"] > span');
      expect(span?.textContent).toBe('Active');
      expect((span as HTMLElement).style.color).toBe('teal');
    });
  });
});

describe('styledCell', () => {
  it('renders tabular numbers in the requested color', () => {
    const { container } = render(<div>{styledCell('1,234.50', 'tomato')}</div>);

    const span = container.querySelector('span');
    expect(span).toBeTruthy();
    expect(span?.textContent).toBe('1,234.50');
    expect(span?.style.color).toBe('tomato');
    expect(span?.style.fontVariantNumeric).toBe('tabular-nums');
    expect(span?.childElementCount).toBe(0);
  });

  it('merges extra styles over the defaults', () => {
    const { container } = render(
      <div>{styledCell('42', 'red', { color: 'blue', fontWeight: '700' })}</div>,
    );

    const span = container.querySelector('span');
    expect(span?.style.color).toBe('blue');
    expect(span?.style.fontWeight).toBe('700');
    expect(span?.style.fontVariantNumeric).toBe('tabular-nums');
  });
});

describe('datePickerCell', () => {
  it('renders a date input with the given value and merged styles', () => {
    const { container } = render(
      <div>{datePickerCell('2024-05-01', vi.fn(), { fontSize: '1rem' })}</div>,
    );

    const input = container.querySelector('input');
    expect(input?.type).toBe('date');
    expect(input?.value).toBe('2024-05-01');
    expect(input?.style.fontSize).toBe('1rem');
    expect(input?.style.borderRadius).toBe('6px');
    expect(input?.style.padding).toBe('0.2rem 0.4rem');
    expect(input?.style.getPropertyValue('background')).toContain('--ui-grid-surface');
  });

  it('normalizes a missing value to an empty string', () => {
    const { container } = render(<div>{datePickerCell('', vi.fn())}</div>);

    expect(container.querySelector('input')?.value).toBe('');
  });

  it('calls back with the edited value', () => {
    const onChange = vi.fn();
    const { container } = render(<div>{datePickerCell('2024-05-01', onChange)}</div>);
    const input = container.querySelector('input');

    fireEvent.change(input as HTMLInputElement, { target: { value: '2024-12-31' } });

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('2024-12-31');
  });

  it('omits the change handler when none is supplied', () => {
    const node = datePickerCell('2024-05-01') as React.ReactElement<{ onChange?: unknown }>;

    expect(React.isValidElement(node)).toBe(true);
    expect(node.props.onChange).toBeUndefined();
  });

  it('renders editable date cells through a mounted grid', async () => {
    const onDateChange = vi.fn();
    const host = document.createElement('div');
    document.body.appendChild(host);
    mountGrid(host, {
      options: createOptions({ columnDefs: [{ name: 'name' }, { name: 'due' }] }),
      cellRenderers: {
        due: ({ value }) => datePickerCell(String(value ?? ''), onDateChange),
      },
    });
    const element = await gridElement(host);

    await act(async () => {
      dispatchCellSlots(element, [
        {
          slotName: 'cell-due-r1',
          columnName: 'due',
          rowId: 'r1',
          context: {
            $implicit: '2024-01-15',
            value: '2024-01-15',
            row: rows[0],
            column: { name: 'due' },
            rowIndex: 0,
          },
        },
      ]);
    });

    const input = await waitFor(() => {
      const found = host.querySelector<HTMLInputElement>('[slot="cell-due-r1"] input');
      if (!found) throw new Error('date input portal not rendered yet');
      return found;
    });
    expect(input.type).toBe('date');
    expect(input.value).toBe('2024-01-15');

    fireEvent.change(input, { target: { value: '2024-06-09' } });

    expect(onDateChange).toHaveBeenCalledTimes(1);
    expect(onDateChange).toHaveBeenCalledWith('2024-06-09');
  });
});

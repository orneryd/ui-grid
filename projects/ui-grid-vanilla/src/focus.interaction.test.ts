import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { clearRustWasmGridEngine } from '@ornery/ui-grid-core';

import {
  mountVanillaUiGrid,
  type GridOptions,
  type UiGridApi,
  type VanillaUiGridElement,
} from './index';

/**
 * DOM integration tests for the focus / selection paths in `focus.ts` that the
 * existing suites leave uncovered: keyboard jumps that have to wait for a
 * virtualized body rebuild, the focused-cell fallback when a key event is
 * routed to the scroll container, focus loss, the modifier branches of the
 * row-selection click helpers and `keyDownOverrides` matching.
 */

const TAG = 'ui-grid-element-vanilla-focus-interaction';

interface Row extends Record<string, unknown> {
  id: string;
  name: string;
  status: string;
}

async function waitFor<T>(resolve: () => T | null | undefined, timeoutMs = 5000): Promise<T> {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    const value = resolve();
    if (value) return value;
    await new Promise((next) => window.setTimeout(next, 10));
  }
  throw new Error('Timed out waiting for expected element state');
}

function rows(count: number): Row[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `r${index + 1}`,
    name: `Name ${index + 1}`,
    status: index % 2 === 0 ? 'Active' : 'Pilot',
  }));
}

function baseOptions(overrides: Partial<GridOptions> = {}): GridOptions {
  let capturedApi: UiGridApi | undefined;
  const options: GridOptions = {
    id: 'focus-interaction-grid',
    data: rows(4),
    columnDefs: [
      { name: 'name', displayName: 'Name' },
      { name: 'status', displayName: 'Status' },
    ],
    rowIdentity: (entity) => String((entity as Row).id),
    enableRowSelection: false,
    enableFiltering: false,
    onRegisterApi: (api) => {
      capturedApi = api as UiGridApi;
    },
    ...overrides,
  };
  Object.defineProperty(options, '__api', { enumerable: false, get: () => capturedApi });
  return options;
}

function getApi(options: GridOptions): UiGridApi {
  const api = (options as unknown as { __api: UiGridApi | undefined }).__api;
  if (!api) throw new Error('Grid API was never registered');
  return api;
}

async function mountGrid(options: GridOptions): Promise<{
  grid: VanillaUiGridElement;
  shadow: ShadowRoot;
}> {
  const target = document.getElementById('app')!;
  const grid = await mountVanillaUiGrid(target, options, undefined, TAG);
  const shadow = await waitFor(() => grid.shadowRoot);
  await waitFor(() => shadow.querySelector('.body-cell[data-row][data-column]'));
  return { grid, shadow };
}

function cellIn(root: ShadowRoot, rowId: string, columnName: string): HTMLElement {
  const cell = root.querySelector<HTMLElement>(
    `.body-cell[data-row="${rowId}"][data-column="${columnName}"]`,
  );
  if (!cell) throw new Error(`Cell ${rowId}/${columnName} not rendered`);
  return cell;
}

function dispatchClick(
  target: EventTarget,
  opts: { shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean } = {},
): MouseEvent {
  const event = new MouseEvent('click', {
    bubbles: true,
    cancelable: true,
    composed: true,
    shiftKey: !!opts.shiftKey,
    ctrlKey: !!opts.ctrlKey,
    metaKey: !!opts.metaKey,
  });
  target.dispatchEvent(event);
  return event;
}

function pressKey(
  target: EventTarget,
  key: string,
  opts: { shiftKey?: boolean; ctrlKey?: boolean; altKey?: boolean; metaKey?: boolean } = {},
): KeyboardEvent {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    composed: true,
    shiftKey: !!opts.shiftKey,
    ctrlKey: !!opts.ctrlKey,
    altKey: !!opts.altKey,
    metaKey: !!opts.metaKey,
  });
  target.dispatchEvent(event);
  return event;
}

function selectedIds(options: GridOptions): string[] {
  return getApi(options)
    .selection.getSelectedRows()
    .map((row) => String((row as Row).id))
    .sort();
}

describe('vanilla grid focus interactions', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
  });

  afterEach(() => {
    clearRustWasmGridEngine();
    document.body.innerHTML = '';
  });

  describe('virtualized keyboard focus', () => {
    it('Ctrl+End scrolls the last row into view and focuses it after the body rebuilds', async () => {
      const options = baseOptions({
        data: rows(200),
        rowHeight: 20,
        virtualizationThreshold: 1,
      });
      const { shadow } = await mountGrid(options);
      const api = getApi(options);
      const viewport = shadow.querySelector<HTMLElement>('.grid-body-viewport');
      expect(viewport).not.toBeNull();
      // happy-dom performs no layout pass; give the windowing math a viewport.
      Object.defineProperty(viewport!, 'clientHeight', { configurable: true, value: 200 });

      const start = cellIn(shadow, 'r1', 'name');
      dispatchClick(start);
      expect(shadow.activeElement).toBe(start);

      const endEvent = pressKey(shadow.activeElement as HTMLElement, 'End', { ctrlKey: true });
      expect(endEvent.defaultPrevented).toBe(true);

      // The jump target is far below the rendered window: the viewport is
      // scrolled there and the tracked focus cell moves immediately.
      expect(viewport!.scrollTop).toBeGreaterThan(0);
      expect(api.cellNav.getFocusedCell()?.row.id).toBe('r200');

      // A browser dispatches `scroll` for the programmatic scrollTop change;
      // replay it so the virtual body rebuilds, then the pending focus retry
      // can land on the row.
      viewport!.dispatchEvent(new Event('scroll', { bubbles: true }));
      await waitFor(() => {
        const active = shadow.activeElement as HTMLElement | null;
        return active?.dataset['row'] === 'r200' && active.dataset['column'] === 'name'
          ? active
          : null;
      });
      expect(cellIn(shadow, 'r200', 'name').classList.contains('cell-focused')).toBe(true);
    });
  });

  describe('focused-cell fallback', () => {
    it('navigates from the tracked cell when the key event lands on the scroll container', async () => {
      const options = baseOptions({});
      const { shadow } = await mountGrid(options);
      dispatchClick(cellIn(shadow, 'r1', 'name'));

      // Browsers can deliver the keydown to the scrolling container instead of
      // the focused cell; the element then falls back to `focusedCell`.
      const table = shadow.querySelector<HTMLElement>('.grid-table');
      expect(table).not.toBeNull();
      const event = pressKey(table!, 'ArrowDown');

      expect(event.defaultPrevented).toBe(true);
      expect(shadow.activeElement).toBe(cellIn(shadow, 'r2', 'name'));
    });

    it('stops navigating once focus leaves the cells', async () => {
      const options = baseOptions({});
      const { shadow } = await mountGrid(options);
      const start = cellIn(shadow, 'r1', 'name');
      dispatchClick(start);
      expect(start.classList.contains('cell-focused')).toBe(true);

      start.blur();
      await waitFor(() => (shadow.activeElement === null ? {} : null));

      const table = shadow.querySelector<HTMLElement>('.grid-table')!;
      pressKey(table, 'ArrowDown');

      // The tracked cell was cleared on focusout, so the stray key must not
      // resurrect navigation from the stale cell.
      const focusedCells = [...shadow.querySelectorAll<HTMLElement>('.body-cell.cell-focused')];
      expect(focusedCells).toEqual([start]);
      expect(shadow.activeElement).not.toBe(cellIn(shadow, 'r2', 'name'));
    });
  });

  describe('full-row selection click modifiers', () => {
    function fullRowOptions(overrides: Partial<GridOptions> = {}): GridOptions {
      return baseOptions({
        enableRowSelection: true,
        enableRowHeaderSelection: false,
        ...overrides,
      });
    }

    it('shift-click extends the selection from the last selected row', async () => {
      const options = fullRowOptions();
      const { shadow } = await mountGrid(options);

      dispatchClick(cellIn(shadow, 'r1', 'name'));
      await waitFor(() => (selectedIds(options).length === 1 ? {} : null));
      dispatchClick(cellIn(shadow, 'r3', 'name'), { shiftKey: true });

      await waitFor(() => (selectedIds(options).length === 3 ? {} : null));
      expect(selectedIds(options)).toEqual(['r1', 'r2', 'r3']);
    });

    it('ctrl-click toggles a single row without clearing the others', async () => {
      const options = fullRowOptions();
      const { shadow } = await mountGrid(options);

      dispatchClick(cellIn(shadow, 'r1', 'name'));
      await waitFor(() => (selectedIds(options).length === 1 ? {} : null));
      dispatchClick(cellIn(shadow, 'r3', 'name'), { ctrlKey: true });

      await waitFor(() => (selectedIds(options).length === 2 ? {} : null));
      expect(selectedIds(options)).toEqual(['r1', 'r3']);
    });

    it('plain clicks replace the selection when modifierKeysToMultiSelect is set', async () => {
      const options = fullRowOptions({ modifierKeysToMultiSelect: true });
      const { shadow } = await mountGrid(options);

      dispatchClick(cellIn(shadow, 'r1', 'name'));
      await waitFor(() => (selectedIds(options).length === 1 ? {} : null));
      dispatchClick(cellIn(shadow, 'r2', 'name'));

      await waitFor(() => (selectedIds(options).length === 1 ? {} : null));
      expect(selectedIds(options)).toEqual(['r2']);

      // The modifier still adds to the selection.
      dispatchClick(cellIn(shadow, 'r4', 'name'), { ctrlKey: true });
      await waitFor(() => (selectedIds(options).length === 2 ? {} : null));
      expect(selectedIds(options)).toEqual(['r2', 'r4']);
    });

    it('checkbox clicks replace the selection when modifierKeysToMultiSelect is set', async () => {
      const options = baseOptions({
        enableRowSelection: true,
        modifierKeysToMultiSelect: true,
      });
      const { shadow } = await mountGrid(options);

      dispatchClick(cellIn(shadow, 'r1', 'selectionRowHeaderCol'));
      await waitFor(() => (selectedIds(options).length === 1 ? {} : null));
      dispatchClick(cellIn(shadow, 'r2', 'selectionRowHeaderCol'));

      await waitFor(() => (selectedIds(options).length === 1 ? {} : null));
      expect(selectedIds(options)).toEqual(['r2']);
    });
  });

  describe('keyDownOverrides matching', () => {
    it('only swallows the keys and modifiers it declares', async () => {
      const options = baseOptions({
        enableCellEdit: true,
        enableRowSelection: true,
        enableRowHeaderSelection: false,
        keyDownOverrides: [{ key: 'a', ctrlKey: true, altKey: false, metaKey: false }],
      });
      const { shadow } = await mountGrid(options);
      const api = getApi(options);
      const overrides = vi.fn();
      api.cellNav.on.viewPortKeyDown(overrides);

      const cell = cellIn(shadow, 'r1', 'name');
      dispatchClick(cell);

      // Plain "a" does not match the Ctrl-scoped override: it types.
      pressKey(shadow.activeElement as HTMLElement, 'a');
      await waitFor(() =>
        shadow.querySelector('ui-grid-cell-editor[data-row="r1"][data-column="name"]'),
      );
      expect(overrides).not.toHaveBeenCalled();

      pressKey(
        shadow.querySelector<HTMLInputElement>(
          'ui-grid-cell-editor[data-row="r1"][data-column="name"] input',
        )!,
        'Escape',
      );
      await waitFor(() => (shadow.querySelector('ui-grid-cell-editor') ? null : {}));

      // Ctrl+A matches: forwarded to the consumer and the built-in select-all
      // is skipped.
      dispatchClick(cellIn(shadow, 'r1', 'name'));
      pressKey(shadow.activeElement as HTMLElement, 'a', { ctrlKey: true });
      expect(overrides).toHaveBeenCalledTimes(1);
      expect(api.selection.getSelectedCount()).toBe(0);

      // Cmd+A does not match the Ctrl-scoped override, so select-all runs.
      pressKey(shadow.activeElement as HTMLElement, 'a', { metaKey: true });
      expect(overrides).toHaveBeenCalledTimes(1);
      expect(api.selection.getSelectedCount()).toBe(4);

      // Alt+A matches neither the override nor the typing shortcut.
      const altEvent = pressKey(shadow.activeElement as HTMLElement, 'a', { altKey: true });
      expect(altEvent.defaultPrevented).toBe(false);
      expect(overrides).toHaveBeenCalledTimes(1);
      expect(shadow.querySelector('ui-grid-cell-editor')).toBeNull();
    });
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { clearRustWasmGridEngine } from '@ornery/ui-grid-core';

import {
  mountVanillaUiGrid,
  type GridOptions,
  type UiGridApi,
  type VanillaUiGridElement,
} from './index';

/**
 * DOM integration tests for the user-interaction paths in `events.ts` that the
 * existing suites leave uncovered: pin-menu commands, column resizing (drag and
 * double-click auto-fit), header drag-and-drop reordering, cell-editing
 * gestures, drag-painting selection, wheel forwarding and the pagination /
 * infinite-scroll wiring.
 *
 * Every test drives the real custom element with the events a browser would
 * deliver and asserts a user-visible outcome (DOM state or a public-API
 * event). No timers are advanced arbitrarily — waits poll a condition or flush
 * the two animation frames the render pipeline actually schedules.
 */

const TAG = 'ui-grid-element-vanilla-events-interaction';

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

async function settleFrames(): Promise<void> {
  await new Promise((next) => requestAnimationFrame(() => next(undefined)));
  await new Promise((next) => requestAnimationFrame(() => next(undefined)));
  await new Promise((next) => window.setTimeout(next, 0));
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
    id: 'events-interaction-grid',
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

function selectedIds(options: GridOptions): string[] {
  return getApi(options)
    .selection.getSelectedRows()
    .map((row) => String((row as Row).id))
    .sort();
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

function headerIn(root: ShadowRoot, columnName: string): HTMLElement {
  const header = root.querySelector<HTMLElement>(`.header-cell[data-column="${columnName}"]`);
  if (!header) throw new Error(`Header cell ${columnName} not rendered`);
  return header;
}

function headerOrder(root: ShadowRoot): string[] {
  return [...root.querySelectorAll<HTMLElement>('.header-cell[data-column]')].map(
    (header) => header.dataset['column'] ?? '',
  );
}

function bodyTracks(root: ShadowRoot): string {
  return root.querySelector<HTMLElement>('.body-grid')?.style.gridTemplateColumns ?? '';
}

function dispatchClick(target: EventTarget): MouseEvent {
  const event = new MouseEvent('click', { bubbles: true, cancelable: true, composed: true });
  target.dispatchEvent(event);
  return event;
}

function pressKey(
  target: EventTarget,
  key: string,
  opts: { shiftKey?: boolean; ctrlKey?: boolean } = {},
): KeyboardEvent {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    composed: true,
    shiftKey: !!opts.shiftKey,
    ctrlKey: !!opts.ctrlKey,
  });
  target.dispatchEvent(event);
  return event;
}

function dispatchMouse(
  target: EventTarget,
  type: 'mousedown' | 'mousemove' | 'mouseup',
  opts: { clientX?: number; button?: number } = {},
): MouseEvent {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    composed: true,
    clientX: opts.clientX ?? 0,
    button: opts.button ?? 0,
  });
  target.dispatchEvent(event);
  return event;
}

function dispatchDblClick(target: EventTarget): MouseEvent {
  const event = new MouseEvent('dblclick', {
    bubbles: true,
    cancelable: true,
    composed: true,
  });
  target.dispatchEvent(event);
  return event;
}

interface FakeDataTransfer {
  effectAllowed: string;
  dropEffect: string;
  setData(type: string, value: string): void;
  getData(type: string): string;
}

function createDataTransfer(): FakeDataTransfer {
  const store = new Map<string, string>();
  return {
    effectAllowed: '',
    dropEffect: '',
    setData(type, value) {
      store.set(type, value);
    },
    getData(type) {
      return store.get(type) ?? '';
    },
  };
}

/**
 * happy-dom does not implement DragEvent, so the drag payload is attached to a
 * plain Event. The element's handlers only read `dataTransfer`/`relatedTarget`,
 * which is exactly what a browser's DragEvent exposes.
 */
function dispatchDrag(
  target: EventTarget,
  type: string,
  dataTransfer: FakeDataTransfer | null,
  relatedTarget?: EventTarget | null,
): Event {
  const event = new Event(type, { bubbles: true, cancelable: true, composed: true });
  if (dataTransfer) {
    Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });
  }
  if (relatedTarget !== undefined) {
    Object.defineProperty(event, 'relatedTarget', { value: relatedTarget });
  }
  target.dispatchEvent(event);
  return event;
}

function dispatchWheel(target: EventTarget, deltaX: number, deltaY: number): Event {
  const event = new Event('wheel', { bubbles: true, cancelable: true, composed: true });
  Object.defineProperty(event, 'deltaX', { value: deltaX });
  Object.defineProperty(event, 'deltaY', { value: deltaY });
  target.dispatchEvent(event);
  return event;
}

async function openPinMenu(root: ShadowRoot, columnName: string): Promise<HTMLElement> {
  const trigger = headerIn(root, columnName).querySelector<HTMLElement>('.pin-trigger');
  if (!trigger) throw new Error(`Pin trigger for ${columnName} not rendered`);
  dispatchClick(trigger);
  return waitFor(() =>
    root.querySelector<HTMLElement>(
      `.header-cell[data-column="${columnName}"][data-pin-menu-open="true"] .pin-trigger`,
    ),
  );
}

function pinMenuItem(root: ShadowRoot, columnName: string, action: string): HTMLElement {
  const item = root.querySelector<HTMLElement>(
    `.header-cell[data-column="${columnName}"] .pin-menu [data-action="${action}"]`,
  );
  if (!item) throw new Error(`Pin menu item ${action} for ${columnName} not rendered`);
  return item;
}

describe('vanilla grid event interactions', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
  });

  afterEach(() => {
    clearRustWasmGridEngine();
    document.body.innerHTML = '';
  });

  describe('pin menu commands', () => {
    it('pins a column left from the menu and hands focus back to the trigger', async () => {
      const options = baseOptions({ enablePinning: true });
      const { shadow } = await mountGrid(options);
      const api = getApi(options);
      const pinned: Array<[string, string]> = [];
      api.pinning.on.columnPinned((columnName, direction) => {
        pinned.push([columnName, direction]);
      });

      await openPinMenu(shadow, 'name');
      dispatchClick(pinMenuItem(shadow, 'name', 'pin-left'));

      const header = await waitFor(() => {
        const candidate = shadow.querySelector<HTMLElement>('.header-cell[data-column="name"]');
        return candidate?.dataset['pinned'] === 'true' ? candidate : null;
      });
      expect(pinned).toEqual([['name', 'left']]);
      // Sticky offset is written onto the header cell so the column leaves the
      // scroll flow on the left edge.
      expect(header.getAttribute('style')).toContain('left:0px');
      // The menu is dismissed and focus returns to the pin trigger.
      expect(shadow.querySelector('.pin-menu')?.hasAttribute('inert')).toBe(true);
      const trigger = header.querySelector<HTMLElement>('.pin-trigger');
      expect(shadow.activeElement).toBe(trigger);
      // A pinned column's trigger no longer advertises a popup menu.
      expect(trigger?.hasAttribute('aria-haspopup')).toBe(false);
      expect(trigger?.hasAttribute('aria-expanded')).toBe(false);
    });

    it('pins a column right from the menu', async () => {
      const options = baseOptions({ enablePinning: true });
      const { shadow } = await mountGrid(options);
      const api = getApi(options);
      const pinned: Array<[string, string]> = [];
      api.pinning.on.columnPinned((columnName, direction) => {
        pinned.push([columnName, direction]);
      });

      await openPinMenu(shadow, 'status');
      dispatchClick(pinMenuItem(shadow, 'status', 'pin-right'));

      const header = await waitFor(() => {
        const candidate = shadow.querySelector<HTMLElement>('.header-cell[data-column="status"]');
        return candidate?.dataset['pinned'] === 'true' ? candidate : null;
      });
      expect(pinned).toEqual([['status', 'right']]);
      expect(header.dataset['pinned-right-first']).toBe('true');
      expect(header.getAttribute('style')).toContain('right:0px');
      expect(shadow.querySelector('.pin-menu')?.hasAttribute('inert')).toBe(true);
    });

    it('clicking the trigger of a pinned column unpins it without opening the menu', async () => {
      const options = baseOptions({ enablePinning: true });
      const { shadow } = await mountGrid(options);
      const api = getApi(options);
      const pinned: Array<[string, string]> = [];
      api.pinning.on.columnPinned((columnName, direction) => {
        pinned.push([columnName, direction]);
      });

      await openPinMenu(shadow, 'name');
      dispatchClick(pinMenuItem(shadow, 'name', 'pin-left'));
      await waitFor(() => (headerIn(shadow, 'name').dataset['pinned'] === 'true' ? {} : null));

      const trigger = headerIn(shadow, 'name').querySelector<HTMLElement>('.pin-trigger');
      dispatchClick(trigger!);

      await waitFor(() => (headerIn(shadow, 'name').dataset['pinned'] === 'false' ? {} : null));
      expect(pinned).toEqual([
        ['name', 'left'],
        ['name', 'none'],
      ]);
      // The trigger toggled off the pin instead of opening the menu.
      expect(headerIn(shadow, 'name').dataset['pin-menu-open']).toBe('false');
      expect(shadow.querySelector('.pin-menu')?.hasAttribute('inert')).toBe(true);
    });

    it('clicking the trigger again closes its own open menu and restores focus', async () => {
      const options = baseOptions({ enablePinning: true });
      const { shadow } = await mountGrid(options);

      await openPinMenu(shadow, 'name');
      await waitFor(() =>
        (shadow.activeElement as HTMLElement | null)?.dataset['action'] === 'pin-left' ? {} : null,
      );

      const trigger = headerIn(shadow, 'name').querySelector<HTMLElement>('.pin-trigger');
      dispatchClick(trigger!);

      expect(headerIn(shadow, 'name').dataset['pin-menu-open']).toBe('false');
      expect(shadow.querySelector('.pin-menu')?.hasAttribute('inert')).toBe(true);
      expect(shadow.activeElement).toBe(trigger);
      expect(trigger?.getAttribute('aria-expanded')).toBe('false');
      expect(trigger?.hasAttribute('tabindex')).toBe(false);
    });

    it('dismisses the open pin menu on an outside action without running that action', async () => {
      const options = baseOptions({ enablePinning: true, enableSorting: true });
      const { shadow } = await mountGrid(options);
      const api = getApi(options);
      const sortChanges: Array<[string | null, string]> = [];
      api.core.on.sortChanged((columnName, direction) => {
        sortChanges.push([columnName, direction]);
      });

      await openPinMenu(shadow, 'name');

      // The sort control of another column is not inside the open menu's
      // `.pin-control`, so it must only dismiss the menu.
      const sortButton = headerIn(shadow, 'status').querySelector<HTMLElement>(
        '[data-action="sort"]',
      );
      expect(sortButton).not.toBeNull();
      dispatchClick(sortButton!);

      expect(shadow.querySelector('.pin-menu')?.hasAttribute('inert')).toBe(true);
      expect(headerIn(shadow, 'status').dataset['sort-active']).toBe('false');
      expect(sortChanges).toEqual([]);
    });

    it('navigates the pin menu with the arrow, Home and End keys', async () => {
      const options = baseOptions({ enablePinning: true });
      const { shadow } = await mountGrid(options);

      await openPinMenu(shadow, 'name');
      const first = await waitFor(() =>
        (shadow.activeElement as HTMLElement | null)?.dataset['action'] === 'pin-left'
          ? (shadow.activeElement as HTMLElement)
          : null,
      );

      const activeAction = (): string | undefined =>
        (shadow.activeElement as HTMLElement | null)?.dataset['action'];

      const upEvent = pressKey(first, 'ArrowUp');
      expect(upEvent.defaultPrevented).toBe(true);
      expect(activeAction()).toBe('pin-right');
      pressKey(shadow.activeElement as HTMLElement, 'ArrowDown');
      expect(activeAction()).toBe('pin-left');
      pressKey(shadow.activeElement as HTMLElement, 'End');
      expect(activeAction()).toBe('pin-right');
      pressKey(shadow.activeElement as HTMLElement, 'Home');
      expect(activeAction()).toBe('pin-left');
      pressKey(shadow.activeElement as HTMLElement, 'ArrowLeft');
      expect(activeAction()).toBe('pin-right');
    });
  });

  describe('column resizing', () => {
    it('writes the dragged width while dragging and commits it once on mouseup', async () => {
      const options = baseOptions({ enableColumnResizing: true });
      const { shadow } = await mountGrid(options);
      const api = getApi(options);
      const sizes: Array<[string, string]> = [];
      api.core.on.columnSizeChanged((columnName, width) => {
        sizes.push([columnName, width]);
      });

      const header = headerIn(shadow, 'name');
      const startWidth = header.getBoundingClientRect().width;
      const resizer = header.querySelector<HTMLElement>('.column-resizer[data-column="name"]');
      expect(resizer).not.toBeNull();

      dispatchMouse(resizer!, 'mousedown', { clientX: 100 });
      dispatchMouse(window, 'mousemove', { clientX: 240 });

      // During the drag the grid tracks are updated in place so the column
      // follows the pointer without a full refresh.
      const expectedDuringDrag = `${Math.max(88, Math.round(startWidth + 140))}px`;
      expect(
        shadow.querySelector<HTMLElement>('.header-grid')?.style.gridTemplateColumns,
      ).toContain(expectedDuringDrag);
      expect(sizes).toEqual([]);

      dispatchMouse(window, 'mouseup');
      expect(sizes).toEqual([['name', expectedDuringDrag]]);

      // The committed width survives the refresh that follows.
      await waitFor(() => (bodyTracks(shadow).includes(expectedDuringDrag) ? {} : null));
    });

    it('clamps a drag past the left edge to the 88px minimum', async () => {
      const options = baseOptions({ enableColumnResizing: true });
      const { shadow } = await mountGrid(options);
      const api = getApi(options);
      const sizes: Array<[string, string]> = [];
      api.core.on.columnSizeChanged((columnName, width) => {
        sizes.push([columnName, width]);
      });

      const resizer = headerIn(shadow, 'name').querySelector<HTMLElement>(
        '.column-resizer[data-column="name"]',
      );
      dispatchMouse(resizer!, 'mousedown', { clientX: 300 });
      dispatchMouse(window, 'mousemove', { clientX: 0 });
      dispatchMouse(window, 'mouseup');

      expect(sizes).toEqual([['name', '88px']]);
    });

    it('double-clicking the resizer auto-fits the column and cleans up its probe element', async () => {
      const options = baseOptions({ enableColumnResizing: true, enableFiltering: true });
      const { shadow } = await mountGrid(options);
      const api = getApi(options);
      const sizes: Array<[string, string]> = [];
      api.core.on.columnSizeChanged((columnName, width) => {
        sizes.push([columnName, width]);
      });

      const childCountBefore = shadow.childElementCount;
      const resizer = headerIn(shadow, 'name').querySelector<HTMLElement>(
        '.column-resizer[data-column="name"]',
      );
      const event = dispatchDblClick(resizer!);

      // happy-dom reports zero layout width, so auto-fit lands on the minimum.
      expect(sizes).toEqual([['name', '88px']]);
      expect(event.defaultPrevented).toBe(true);
      // The measuring probe must not be left behind in the shadow root.
      expect(shadow.childElementCount).toBe(childCountBefore);
    });

    it('renders no resizer handles when column resizing is disabled', async () => {
      const options = baseOptions({ enableColumnResizing: false });
      const { shadow } = await mountGrid(options);

      expect(shadow.querySelector('.column-resizer')).toBeNull();
    });

    it('mousedown on the resizer does not start a row-selection drag', async () => {
      const options = baseOptions({
        enableColumnResizing: true,
        enableRowSelection: true,
        enableRowHeaderSelection: false,
        enableFullRowSelection: true,
      });
      const { shadow } = await mountGrid(options);
      const api = getApi(options);

      const resizer = headerIn(shadow, 'name').querySelector<HTMLElement>(
        '.column-resizer[data-column="name"]',
      );
      dispatchMouse(resizer!, 'mousedown', { clientX: 100 });
      dispatchMouse(cellIn(shadow, 'r2', 'name'), 'mousemove', { clientX: 140 });
      dispatchMouse(window, 'mouseup');

      expect(api.selection.getSelectedCount()).toBe(0);
    });
  });

  describe('column drag and drop', () => {
    it('drops a dragged header before its target column and reports the new order', async () => {
      const options = baseOptions({
        enableColumnMoving: true,
        columnDefs: [
          { name: 'name', displayName: 'Name' },
          { name: 'status', displayName: 'Status' },
          { name: 'extra', displayName: 'Extra' },
        ],
      });
      const { shadow } = await mountGrid(options);
      const api = getApi(options);
      const orderChanges: string[][] = [];
      api.core.on.columnOrderChanged((order) => {
        orderChanges.push([...order]);
      });

      const source = headerIn(shadow, 'status');
      expect(source.hasAttribute('draggable')).toBe(true);

      const dataTransfer = createDataTransfer();
      const startEvent = dispatchDrag(source, 'dragstart', dataTransfer);
      expect(startEvent.defaultPrevented).toBe(false);
      expect(source.classList.contains('is-dragging')).toBe(true);
      expect(dataTransfer.effectAllowed).toBe('move');
      expect(dataTransfer.getData('text/plain')).toBe('status');

      const target = headerIn(shadow, 'name');
      dispatchDrag(target, 'dragover', dataTransfer);
      expect(target.classList.contains('is-drag-target')).toBe(true);
      expect(dataTransfer.dropEffect).toBe('move');

      // Hovering a different header moves the drop indicator with it.
      const other = headerIn(shadow, 'extra');
      dispatchDrag(other, 'dragover', dataTransfer);
      expect(target.classList.contains('is-drag-target')).toBe(false);
      expect(other.classList.contains('is-drag-target')).toBe(true);

      dispatchDrag(target, 'dragover', dataTransfer);
      expect(other.classList.contains('is-drag-target')).toBe(false);
      dispatchDrag(target, 'drop', dataTransfer);

      await waitFor(() => (headerOrder(shadow).join(',') === 'status,name,extra' ? {} : null));
      expect(orderChanges).toEqual([['status', 'name', 'extra']]);
      expect(shadow.querySelector('.header-cell.is-dragging')).toBeNull();
      expect(shadow.querySelector('.header-cell.is-drag-target')).toBeNull();
    });

    it('dragend cancels the gesture without reordering the columns', async () => {
      const options = baseOptions({ enableColumnMoving: true });
      const { shadow } = await mountGrid(options);

      const source = headerIn(shadow, 'status');
      const dataTransfer = createDataTransfer();
      dispatchDrag(source, 'dragstart', dataTransfer);
      const target = headerIn(shadow, 'name');
      dispatchDrag(target, 'dragover', dataTransfer);
      expect(target.classList.contains('is-drag-target')).toBe(true);

      dispatchDrag(source, 'dragend', null);

      expect(headerOrder(shadow)).toEqual(['name', 'status']);
      expect(shadow.querySelector('.header-cell.is-dragging')).toBeNull();
      expect(shadow.querySelector('.header-cell.is-drag-target')).toBeNull();
    });

    it('ignores a dragover that is not part of a header drag', async () => {
      const options = baseOptions({ enableColumnMoving: true });
      const { shadow } = await mountGrid(options);

      const event = dispatchDrag(headerIn(shadow, 'name'), 'dragover', createDataTransfer());

      expect(event.defaultPrevented).toBe(false);
      expect(shadow.querySelector('.header-cell.is-drag-target')).toBeNull();
    });

    it('cancels dragstart when column moving is disabled', async () => {
      const options = baseOptions({ enableColumnMoving: false });
      const { shadow } = await mountGrid(options);

      const source = headerIn(shadow, 'status');
      expect(source.hasAttribute('draggable')).toBe(false);
      expect(source.dataset['draggable']).toBe('false');
      const dataTransfer = createDataTransfer();
      const event = dispatchDrag(source, 'dragstart', dataTransfer);

      expect(event.defaultPrevented).toBe(true);
      expect(source.classList.contains('is-dragging')).toBe(false);
      expect(dataTransfer.getData('text/plain')).toBe('');
    });

    it('cancels dragstart for a column with enableColumnMoving false', async () => {
      const options = baseOptions({
        enableColumnMoving: true,
        columnDefs: [
          { name: 'name', displayName: 'Name' },
          { name: 'status', displayName: 'Status', enableColumnMoving: false },
        ],
      });
      const { shadow } = await mountGrid(options);

      const source = headerIn(shadow, 'status');
      expect(source.hasAttribute('draggable')).toBe(false);
      expect(source.dataset['draggable']).toBe('false');
      const event = dispatchDrag(source, 'dragstart', createDataTransfer());

      expect(event.defaultPrevented).toBe(true);
      expect(source.classList.contains('is-dragging')).toBe(false);
    });

    it('keeps the drop target while the pointer is over children of the header cell', async () => {
      const options = baseOptions({ enableColumnMoving: true });
      const { shadow } = await mountGrid(options);

      const source = headerIn(shadow, 'status');
      const dataTransfer = createDataTransfer();
      dispatchDrag(source, 'dragstart', dataTransfer);
      const target = headerIn(shadow, 'name');
      dispatchDrag(target, 'dragover', dataTransfer);
      expect(target.classList.contains('is-drag-target')).toBe(true);

      const label = target.querySelector<HTMLElement>('.header-label');
      dispatchDrag(label!, 'dragleave', dataTransfer, label);
      expect(target.classList.contains('is-drag-target')).toBe(true);

      dispatchDrag(label!, 'dragleave', dataTransfer, null);
      expect(target.classList.contains('is-drag-target')).toBe(false);
    });
  });

  describe('cell editing gestures', () => {
    it('double-clicking a body cell opens its editor seeded with the current value', async () => {
      const options = baseOptions({ enableCellEdit: true });
      const { shadow } = await mountGrid(options);

      const cell = cellIn(shadow, 'r2', 'name');
      const event = dispatchDblClick(cell);

      expect(event.defaultPrevented).toBe(false);
      const input = await waitFor(() =>
        shadow.querySelector<HTMLInputElement>(
          'ui-grid-cell-editor[data-row="r2"][data-column="name"] input',
        ),
      );
      expect(input.value).toBe('Name 2');
    });

    it('commits the edit when the editor loses focus', async () => {
      const options = baseOptions({ enableCellEdit: true });
      const { shadow } = await mountGrid(options);
      const api = getApi(options);

      dispatchClick(cellIn(shadow, 'r2', 'name'));
      pressKey(shadow.activeElement as HTMLElement, 'Enter');
      const input = await waitFor(() =>
        shadow.querySelector<HTMLInputElement>(
          'ui-grid-cell-editor[data-row="r2"][data-column="name"] input',
        ),
      );

      input.value = 'Renamed';
      input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      input.blur();

      await waitFor(() => (shadow.querySelector('ui-grid-cell-editor') ? null : {}));
      expect((options.data[1] as Row).name).toBe('Renamed');
      expect(api.edit.getEditingCell()).toBeNull();
    });

    it('leaves printable keys typed inside the editor to the input', async () => {
      const options = baseOptions({ enableCellEdit: true });
      const { shadow } = await mountGrid(options);
      const api = getApi(options);

      dispatchClick(cellIn(shadow, 'r1', 'name'));
      pressKey(shadow.activeElement as HTMLElement, 'Enter');
      const input = await waitFor(() =>
        shadow.querySelector<HTMLInputElement>(
          'ui-grid-cell-editor[data-row="r1"][data-column="name"] input',
        ),
      );

      const event = pressKey(input, 'z');

      // Typing must not be swallowed (that would break the input) and must not
      // start a second edit session or move focus.
      expect(event.defaultPrevented).toBe(false);
      expect(api.edit.getEditingCell()).toEqual({ rowId: 'r1', columnName: 'name' });
      expect(shadow.querySelectorAll('ui-grid-cell-editor').length).toBe(1);
    });
  });

  describe('selection drag and keyboard shortcuts', () => {
    it('drag-painting from a selected row deselects rows and swallows the trailing click', async () => {
      const options = baseOptions({
        enableRowSelection: true,
        enableRowHeaderSelection: false,
        enableFullRowSelection: true,
      });
      const { shadow } = await mountGrid(options);
      const api = getApi(options);

      api.selection.selectRow(options.data[0] as unknown as Record<string, unknown>);
      api.selection.selectRow(options.data[1] as unknown as Record<string, unknown>);
      await waitFor(() => (selectedIds(options).length === 2 ? {} : null));

      const start = cellIn(shadow, 'r1', 'name');
      dispatchMouse(start, 'mousedown');
      // Moving inside the starting row does not promote the gesture to a drag.
      dispatchMouse(start, 'mousemove');
      expect(selectedIds(options)).toEqual(['r1', 'r2']);

      dispatchMouse(cellIn(shadow, 'r2', 'name'), 'mousemove');
      // Re-entering the same row must not toggle it a second time.
      dispatchMouse(cellIn(shadow, 'r2', 'name'), 'mousemove');
      dispatchMouse(cellIn(shadow, 'r3', 'name'), 'mousemove');
      dispatchMouse(window, 'mouseup');

      await waitFor(() => (selectedIds(options).length === 0 ? {} : null));

      // The trailing click of the drag is suppressed, so the row under the
      // pointer is not selected again.
      dispatchClick(cellIn(shadow, 'r3', 'name'));
      expect(selectedIds(options)).toEqual([]);
    });

    it('Space follows single-select rules when modifierKeysToMultiSelect is set', async () => {
      const options = baseOptions({
        enableRowSelection: true,
        enableRowHeaderSelection: false,
        modifierKeysToMultiSelect: true,
      });
      const { shadow } = await mountGrid(options);

      dispatchClick(cellIn(shadow, 'r1', 'name'));
      await waitFor(() => (selectedIds(options).length === 1 ? {} : null));

      const target = cellIn(shadow, 'r3', 'name');
      target.focus();
      const event = pressKey(target, ' ');
      expect(event.defaultPrevented).toBe(true);

      await waitFor(() => (selectedIds(options).length === 1 ? {} : null));
      expect(selectedIds(options)).toEqual(['r3']);
    });
  });

  describe('wheel forwarding', () => {
    it('forwards wheel gestures on the header strip to the body viewport', async () => {
      const options = baseOptions({});
      const { shadow } = await mountGrid(options);
      const viewport = shadow.querySelector<HTMLElement>('.grid-body-viewport');
      const strip = shadow.querySelector<HTMLElement>('.grid-header-strip');
      expect(viewport).not.toBeNull();
      expect(strip).not.toBeNull();

      const event = dispatchWheel(strip!, 15, 40);

      expect(event.defaultPrevented).toBe(true);
      expect(viewport!.scrollLeft).toBe(15);
      expect(viewport!.scrollTop).toBe(40);
    });

    it('leaves wheel gestures inside the body viewport alone', async () => {
      const options = baseOptions({});
      const { shadow } = await mountGrid(options);
      const viewport = shadow.querySelector<HTMLElement>('.grid-body-viewport');

      const event = dispatchWheel(viewport!, 0, 40);

      expect(event.defaultPrevented).toBe(false);
      expect(viewport!.scrollTop).toBe(0);
    });
  });

  describe('scroll and pagination wiring', () => {
    it('raises needLoadMoreData when a non-virtualized grid scrolls to the end', async () => {
      const options = baseOptions({
        data: rows(200),
        rowHeight: 20,
        enableVirtualization: false,
        enableInfiniteScroll: true,
        infiniteScrollDown: true,
      });
      const { shadow } = await mountGrid(options);
      const api = getApi(options);
      const listener = vi.fn();
      api.infiniteScroll.on.needLoadMoreData(listener);

      const viewport = shadow.querySelector<HTMLElement>('.grid-body-viewport');
      // happy-dom has no layout pass; the handler needs a viewport height.
      Object.defineProperty(viewport!, 'clientHeight', { configurable: true, value: 200 });
      viewport!.scrollTop = 200 * 20;
      viewport!.dispatchEvent(new Event('scroll', { bubbles: true }));

      await settleFrames();
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('moves between pages from the pagination controls', async () => {
      const options = baseOptions({
        enablePagination: true,
        enablePaginationControls: true,
        paginationPageSize: 2,
        paginationPageSizes: [2, 4],
      });
      const { shadow } = await mountGrid(options);
      const api = getApi(options);
      const pagination = await waitFor(() =>
        shadow.querySelector<HTMLElement>('ui-grid-pagination'),
      );
      const nextButton = await waitFor(() =>
        pagination.shadowRoot?.querySelector<HTMLElement>('[data-action="page-next"]'),
      );

      expect(api.pagination.getPage()).toBe(1);
      dispatchClick(nextButton);

      await waitFor(() => (api.pagination.getPage() === 2 ? {} : null));
      expect(cellIn(shadow, 'r3', 'name')).toBeTruthy();
      expect(shadow.querySelector('.body-cell[data-row="r1"]')).toBeNull();

      const paginationAfter = shadow.querySelector<HTMLElement>('ui-grid-pagination')!;
      const prevButton = paginationAfter.shadowRoot?.querySelector<HTMLElement>(
        '[data-action="page-prev"]',
      );
      dispatchClick(prevButton!);

      await waitFor(() => (shadow.querySelector('.body-cell[data-row="r1"]') ? {} : null));
      expect(api.pagination.getPage()).toBe(1);
    });

    it('applies a page size chosen in the pagination control', async () => {
      const options = baseOptions({
        enablePagination: true,
        enablePaginationControls: true,
        paginationPageSize: 4,
        paginationPageSizes: [2, 4],
      });
      const { shadow } = await mountGrid(options);
      const api = getApi(options);
      expect(api.pagination.getTotalPages()).toBe(1);

      const pagination = await waitFor(() =>
        shadow.querySelector<HTMLElement>('ui-grid-pagination'),
      );
      const select = await waitFor(() =>
        pagination.shadowRoot?.querySelector<HTMLSelectElement>('select[data-role="page-size"]'),
      );
      select.value = '2';
      select.dispatchEvent(new Event('change', { bubbles: true, composed: true }));

      await waitFor(() => (api.pagination.getTotalPages() === 2 ? {} : null));
      expect(shadow.querySelector('.body-cell[data-row="r2"]')).not.toBeNull();
      expect(shadow.querySelector('.body-cell[data-row="r3"]')).toBeNull();
    });
  });

  describe('grouping and tree actions', () => {
    it('toggles grouping from the header group button', async () => {
      const options = baseOptions({ enableGrouping: true });
      const { shadow } = await mountGrid(options);
      const api = getApi(options);
      const groupingChanges: string[][] = [];
      api.core.on.groupingChanged((groupBy) => {
        groupingChanges.push([...groupBy]);
      });

      const groupButton = headerIn(shadow, 'status').querySelector<HTMLElement>(
        '[data-action="group"]',
      );
      expect(groupButton).not.toBeNull();
      dispatchClick(groupButton!);

      await waitFor(() => (shadow.querySelectorAll('.group-row').length === 2 ? {} : null));
      expect(groupingChanges).toEqual([['status']]);
    });

    it('collapses a tree row from its toggle button', async () => {
      const options = baseOptions({
        enableTreeView: true,
        data: [
          {
            id: 'p1',
            name: 'Parent',
            status: 'Active',
            children: [{ id: 'c1', name: 'Child', status: 'Pilot' }],
          },
        ],
      });
      const { shadow } = await mountGrid(options);
      const api = getApi(options);
      const childRendered = (): boolean =>
        shadow.querySelector('.body-cell[data-row="c1"][data-column="name"]') !== null;

      const toggle = await waitFor(() =>
        shadow.querySelector<HTMLElement>('[data-action="toggle-tree"][data-row="p1"]'),
      );
      const wasRendered = childRendered();
      dispatchClick(toggle);

      await waitFor(() => (childRendered() !== wasRendered ? {} : null));
      expect(api.treeView.getTreeView()['p1']).toBe(!wasRendered);
    });
  });

  describe('select-all edge case', () => {
    it('keeps at least one row selected when select-all is clicked twice with noUnselect', async () => {
      const options = baseOptions({
        enableRowSelection: true,
        enableRowHeaderSelection: true,
        noUnselect: true,
      });
      const { shadow } = await mountGrid(options);
      const api = getApi(options);

      const findSelectAll = (): HTMLElement | null =>
        shadow.querySelector<HTMLElement>(
          '.header-cell[data-column="selectionRowHeaderCol"] [data-action="select-all"]',
        );
      dispatchClick(findSelectAll()!);
      await waitFor(() => (api.selection.getSelectedCount() === 4 ? {} : null));

      dispatchClick(findSelectAll()!);
      await waitFor(() => (api.selection.getSelectedCount() < 4 ? {} : null));
      expect(api.selection.getSelectedCount()).toBeGreaterThanOrEqual(1);
    });
  });
});

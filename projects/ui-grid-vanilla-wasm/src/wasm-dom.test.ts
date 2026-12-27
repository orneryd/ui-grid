import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineWasmGrid, type WasmGridElement } from './wasm-dom';

const set = vi.fn();
const render = vi.fn();
const free = vi.fn();
class Renderer {
  push = vi.fn();
  set = set;
  header = set;
  cell = set;
  editor = set;
  filter = set;
  row = set;
  group = set;
  pager = set;
  template = set;

  render = render;
  free = free;
  exportCsv() {
    return 'Name\\nAlice';
  }
}
const tag = 'test-render-grid';
defineWasmGrid({ DomGrid: Renderer }, tag);

function mount() {
  const grid = document.createElement(tag) as WasmGridElement;
  document.body.append(grid);
  return grid;
}
function markup(value: string) {
  return `<div><div class="viewport" data-key="viewport"><div data-row="r1"><div role="gridcell" data-col="name" tabindex="0" class="cell-focused"><slot data-cell name="cell-name-r1">${value}</slot></div></div><input data-col="name" data-action="filter"></div></div>`;
}

afterEach(() => {
  document.body.replaceChildren();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe('WASM grid host', () => {
  it('decodes declared scalar attributes and schedules one frame for synchronous writes', () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => frames.push(fn));
    const grid = mount();
    grid.setAttribute('data-editable', 'false');
    grid.setAttribute('data-pagesize', '0');
    grid.setAttribute('data-checkboxwidth', '36');
    grid.removeAttribute('data-checkboxwidth');
    grid.setAttribute('data-title', '%22false%22');
    grid.removeAttribute('data-title');
    grid.set('cell', 'r1', 'name', null);
    expect(set.mock.calls).toEqual([
      ['editable', '', '', false],
      ['pageSize', '', '', 0],
      ['checkboxWidth', '', '', 36],
      ['checkboxWidth', '', '', 0],
      ['title', '', '', 'false'],
      ['title', '', '', 'Data grid'],
      ['cell', 'r1', 'name', null],
    ]);
    expect(frames).toHaveLength(1);
    render.mockReturnValueOnce(markup('Alice')).mockReturnValueOnce('');
    frames[0](0);
    const viewport = grid.shadowRoot!.querySelector('.viewport');
    grid.flush();
    expect(grid.shadowRoot!.querySelector('.viewport')).toBe(viewport);
    expect(grid.exportCsv()).toContain('Alice');
    grid.dispose();
    grid.dispose();
    expect(free).toHaveBeenCalledOnce();
    expect(() => grid.exportCsv()).toThrow('disposed');
    expect(() => grid.set('cell', 'r1', 'name', 'late')).toThrow('disposed');
    expect(grid.shadowRoot!.childNodes).toHaveLength(0);
  });

  it('keeps invalid keys and non-primitives away from the engine', () => {
    const grid = mount();
    for (const invalid of [
      undefined,
      NaN,
      Infinity,
      {},
      [],
      document.createElement('span'),
      () => 0,
      1n,
    ]) {
      expect(() => grid.set('cell', 'a', 'name', invalid as never)).toThrow(TypeError);
    }
    expect(() => grid.set('cell', {} as never, 'name', false)).toThrow(TypeError);
    expect(set).not.toHaveBeenCalled();
    grid.push('row');
    expect(() => grid.push({} as never)).toThrow(TypeError);
    expect(set).toHaveBeenLastCalledWith('cancelRow', '', '', null);
    grid.dispose();
    expect(() => grid.push(1)).toThrow('disposed');
  });

  it('forwards only live detail measurements and ignores callbacks after disconnect', () => {
    let resize!: (entries: { target: Element }[]) => void;
    const observe = vi.fn();
    const unobserve = vi.fn();
    const disconnect = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: typeof resize) {
          resize = callback;
        }
        observe = observe;
        unobserve = unobserve;
        disconnect = disconnect;
      },
    );
    const grid = mount();
    render.mockReturnValueOnce(
      '<div><div class="viewport"><div data-detail="d"></div></div></div>',
    );
    grid.flush();
    const detail = grid.shadowRoot!.querySelector('[data-detail]')!;
    Object.defineProperty(detail, 'offsetHeight', { value: 262 });
    expect(observe).toHaveBeenCalledWith(detail);
    resize([
      { target: detail },
      { target: detail.cloneNode() as Element },
      { target: detail.parentElement! },
    ]);
    render.mockReturnValueOnce('<div><div class="viewport"></div></div>');
    grid.flush();
    expect(unobserve).toHaveBeenCalledExactlyOnceWith(detail);
    resize([{ target: detail }]);
    grid.remove();
    resize([{ target: detail }]);
    grid.dispose();
    resize([{ target: detail }]);
    expect(disconnect).toHaveBeenCalled();
    expect(set.mock.calls).toEqual([['measure', 'd', '', 262]]);
  });

  it('projects and updates the same element and forwards events once after reconnect', async () => {
    vi.stubGlobal('requestAnimationFrame', () => 1);
    const grid = mount();
    const template = document.createElement('template');
    template.slot = 'cell-name';
    template.innerHTML =
      '<user-badge name="{{value}}" data-row-id="{{rowId}}">{{value}}</user-badge>';
    grid.append(template);
    await vi.waitFor(() => expect(set).toHaveBeenCalledWith('template', '', 'name', true));
    render.mockReturnValueOnce(markup('Alice')).mockReturnValueOnce(markup('Bob'));
    grid.flush();
    const badge = grid.querySelector('user-badge')!;
    expect(badge.getAttribute('name')).toBe('Alice');
    grid.remove();
    document.body.append(grid);
    grid.flush();
    expect(grid.querySelector('user-badge')).toBe(badge);
    expect(badge.textContent).toBe('Bob');
    expect(badge.getAttribute('data-row-id')).toBe('r1');
    const root = grid.shadowRoot!;
    const input = root.querySelector('input')!;
    input.value = 'Bo';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(set).toHaveBeenLastCalledWith('filter', '', 'name', 'Bo');
    const cell = root.querySelector<HTMLElement>('[role=gridcell]')!;
    cell.click();
    expect(set.mock.calls.filter(([op]) => op === 'select')).toEqual([
      ['select', 'r1', 'name', null],
    ]);
    render.mockReturnValueOnce('');
    cell.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(set).toHaveBeenLastCalledWith('navigate', 'r1', 'name', 'ArrowRight');
    grid.set('clear', '', '', null);
    expect(badge.isConnected).toBe(false);
    grid.dispose();
  });
});

describe('WASM keyboard, resize and scroll bindings', () => {
  function controls() {
    vi.stubGlobal('requestAnimationFrame', () => 1);
    const grid = mount();
    render
      .mockReturnValueOnce(
        `<div data-scroll-target="120">
      <div class="headings"><div data-col="name"><button data-action="sort">Name</button><span class="resizer" tabindex="0" aria-valuenow="184"></span></div></div>
      <div class="viewport"><div data-row="r1"><ui-grid-wasm-cell role="gridcell" tabindex="0" data-col="name"><input data-action="edit" value="original"></ui-grid-wasm-cell></div></div>
    </div>`,
      )
      .mockReturnValue('');
    grid.flush();
    const root = grid.shadowRoot!;
    const handle = root.querySelector<HTMLElement>('.resizer')!;
    handle.setPointerCapture = vi.fn();
    handle.hasPointerCapture = () => true;
    handle.releasePointerCapture = vi.fn();
    const pointer = (type: string, clientX: number, pointerId = 3) =>
      handle.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId, clientX }));
    const key = (el: Element, key: string, init: KeyboardEventInit = {}) =>
      el.dispatchEvent(
        new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key, ...init }),
      );
    return { grid, root, handle, pointer, key };
  }

  it('forwards drag events as scalar row operations and cancels when data clears', () => {
    const { grid, root } = controls();
    const a = root.querySelector('ui-grid-wasm-cell')!;
    const b = a.parentElement!.cloneNode(true) as HTMLElement;
    b.dataset['row'] = 'r2';
    a.parentElement!.after(b);
    const actions: unknown[] = [];
    grid.addEventListener('grid-action', (event) => actions.push((event as CustomEvent).detail));
    const move = (cell: Element, type: string) =>
      cell.dispatchEvent(new MouseEvent(type, { bubbles: true, buttons: 1 }));
    move(a, 'mousedown');
    move(b.firstElementChild!, 'mousemove');
    grid.set('clear', '', '', null);
    move(a, 'mousemove');
    expect(set.mock.calls).toEqual([
      ['paint', 'r1', 'name', true],
      ['paint', 'r2', '', false],
      ['clear', '', '', null],
    ]);
    expect(actions).toEqual([
      { action: 'paint', row: 'r1', column: 'name', value: true },
      { action: 'paint', row: 'r2', column: '', value: false },
    ]);
    grid.dispose();
  });

  it('starts an editor on a printable key, F2 or double click and forwards select all', () => {
    const { grid, root, key } = controls();
    const cell = root.querySelector<HTMLElement>('[role=gridcell]')!;
    const input = cell.querySelector('input')!;
    cell.classList.add('body-cell', 'is-editable');
    expect(key(cell, 'x')).toBe(false);
    expect(input.value).toBe('x');
    expect(root.activeElement).toBe(input);
    expect(key(cell, 'F2')).toBe(false);
    cell.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    expect(key(cell, 'a', { ctrlKey: true })).toBe(false);
    expect(set.mock.calls).toEqual([
      ['beginEdit', 'r1', 'name', null],
      ['beginEdit', 'r1', 'name', null],
      ['beginEdit', 'r1', 'name', null],
      ['selectAll', '', '', true],
    ]);
    grid.dispose();
  });

  it.each([
    ['Enter', false, 'ArrowDown'],
    ['Enter', true, 'ArrowUp'],
    ['Tab', true, 'Shift+Tab'],
    ['Tab', false, 'Tab'],
  ] as const)(
    'commits and forwards %s with shift %s before opening the next editor',
    (press, shiftKey, direction) => {
      const { grid, root, key } = controls();
      const cell = root.querySelector<HTMLElement>('[role=gridcell]')!;
      cell.classList.add('cell-editing');
      const input = cell.querySelector('input')!;
      input.focus();
      input.value = 'new';
      const next = cell.cloneNode(true) as HTMLElement;
      next.className = 'is-editable cell-focused';
      next.dataset.col = 'team';
      cell.after(next);
      expect(key(input, press, { shiftKey })).toBe(false);
      expect(root.activeElement).toBe(next.querySelector('input'));
      expect(set.mock.calls).toEqual([
        ['navigate', 'r1', 'name', direction],
        ['beginEdit', 'r1', 'team', null],
      ]);
      grid.dispose();
    },
  );

  it('forwards pin and shift selection to their renderer methods', () => {
    const { grid, root } = controls();
    const cell = root.querySelector<HTMLElement>('[role=gridcell]')!;
    cell.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
    const header = root.querySelector<HTMLElement>('[data-col=name]')!;
    header.classList.add('header-cell');
    header.innerHTML =
      '<div class="pin-control"><button class="pin-trigger" data-action="unpin"></button><div class="pin-menu"></div></div>';
    header.querySelector('button')!.click();
    expect(set.mock.calls).toEqual([
      ['selectRange', 'r1', 'name', null],
      ['pin', '', 'name', 'none'],
    ]);
    grid.dispose();
  });

  it('ignores secondary buttons, unrelated controls and a second drag', () => {
    const { grid, root, handle, pointer } = controls();
    handle.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    handle.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 2 }));
    root.querySelector('button')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    expect(handle.setPointerCapture).not.toHaveBeenCalled();
    pointer('pointerdown', 20);
    pointer('pointerdown', 50, 9);
    handle.hasPointerCapture = () => false;
    pointer('lostpointercapture', 30);
    expect(handle.setPointerCapture).toHaveBeenCalledExactlyOnceWith(3);
    expect(handle.releasePointerCapture).not.toHaveBeenCalled();
    expect(set.mock.calls).toEqual([
      ['resizeStart', '', 'name', 20],
      ['resizeCancel', '', 'name', null],
    ]);
    grid.dispose();
  });

  it('keeps editor input on Enter and lets Tab leave the final cell', () => {
    const { grid, root, key } = controls();
    const cell = root.querySelector<HTMLElement>('[role=gridcell]')!;
    const input = root.querySelector('input')!;
    key(cell, 'Enter');
    input.value = 'changed';
    expect(key(input, 'Enter')).toBe(false);
    expect(input.value).toBe('changed');
    expect(root.activeElement).toBe(cell);
    key(cell, 'F2');
    expect(key(input, 'Tab')).toBe(true);
    expect(key(cell, 'ArrowRight')).toBe(false);
    expect(key(cell, 'a')).toBe(true);
    expect(set.mock.calls).toEqual([
      ['navigate', 'r1', 'name', 'Tab'],
      ['navigate', 'r1', 'name', 'ArrowRight'],
    ]);
    grid.dispose();
  });

  it('keeps canceled clicks and key events from nested controls local', () => {
    const { grid, root, key } = controls();
    const cell = root.querySelector<HTMLElement>('[role=gridcell]')!;
    const button = document.createElement('button');
    cell.append(button);
    button.addEventListener('click', (e) => e.preventDefault());
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    button.dispatchEvent(new Event('change', { bubbles: true }));
    key(button, 'ArrowLeft');
    key(root.querySelector('button')!, 'ArrowRight');
    expect(set).not.toHaveBeenCalled();
    grid.dispose();
  });

  it('passes pointer coordinates and keyboard actions without calculating widths', () => {
    const { grid, handle, pointer, key } = controls();
    const commits: unknown[] = [];
    grid.addEventListener('grid-action', (e) => commits.push((e as CustomEvent).detail));
    pointer('pointerdown', 65);
    pointer('pointermove', 900, 4);
    pointer('pointermove', 70);
    pointer('pointerup', 73);
    key(handle, 'ArrowRight');
    expect(set.mock.calls).toEqual([
      ['resizeStart', '', 'name', 65],
      ['resizeTo', '', 'name', 70],
      ['resizeStop', '', 'name', 73],
      ['resizeKey', '', 'name', 'ArrowRight'],
    ]);
    expect(commits).toEqual(
      Array(2).fill({ action: 'width', row: '', column: 'name', value: 184 }),
    );
    grid.dispose();
  });

  it('cancels capture once on Escape, pointer loss or detach', () => {
    const { grid, handle, pointer, key } = controls();
    pointer('pointerdown', 10);
    key(handle, 'Escape');
    pointer('lostpointercapture', 10);
    pointer('pointerdown', 22);
    pointer('pointercancel', 22);
    pointer('pointerdown', 31);
    pointer('pointerup', 31);
    pointer('pointerdown', 40);
    grid.remove();
    expect(set.mock.calls.map((call) => call[0])).toEqual([
      'resizeStart',
      'resizeCancel',
      'resizeStart',
      'resizeCancel',
      'resizeStart',
      'resizeCancel',
      'resizeStart',
      'resizeCancel',
    ]);
    expect(handle.releasePointerCapture).toHaveBeenCalledTimes(4);
    grid.dispose();
  });

  it('applies scroll targets and keeps horizontal header scrolling in sync', () => {
    const { grid, root } = controls();
    const view = root.querySelector<HTMLElement>('.viewport')!;
    const header = root.querySelector<HTMLElement>('.headings')!;
    expect(view.scrollTop).toBe(120);
    view.scrollLeft = 42;
    view.dispatchEvent(new Event('scroll'));
    expect(header.scrollLeft).toBe(42);
    header.scrollLeft = 12;
    header.dispatchEvent(new Event('scroll'));
    expect(view.scrollLeft).toBe(12);
    grid.dispose();
  });

  it('respects native editor keys, cancels edits and forwards traversal commands', () => {
    const { grid, root, key } = controls();
    const cell = root.querySelector<HTMLElement>('[role=gridcell]')!;
    const input = root.querySelector('input')!;
    key(cell, 'F2');
    expect(root.activeElement).toBe(input);
    input.value = 'pending';
    expect(key(input, 'ArrowLeft')).toBe(true);
    key(input, 'Escape');
    expect(input.value).toBe('original');
    expect(root.activeElement).toBe(cell);
    key(cell, 'Home', { metaKey: true });
    key(cell, 'Tab', { shiftKey: true });
    key(cell, 'ArrowDown', { altKey: true });
    key(cell, 'ArrowUp', { ctrlKey: true });
    expect(set.mock.calls).toEqual([
      ['cancelEdit', 'r1', 'name', null],
      ['navigate', 'r1', 'name', 'Ctrl+Home'],
      ['navigate', 'r1', 'name', 'Shift+Tab'],
    ]);
    grid.dispose();
  });
});

describe('standalone component isolation', () => {
  it('avoids partial setup on bad modules and dispatches through mounted parts', () => {
    expect(() => defineWasmGrid({} as never, 'broken-wasm')).toThrow(TypeError);
    expect(customElements.get('broken-wasm')).toBeUndefined();
    const grid = mount();
    render.mockReturnValueOnce(
      '<div><div class="viewport"><ui-grid-wasm-row data-row="a"><ui-grid-wasm-cell role="gridcell" data-col="score" tabindex="0">10</ui-grid-wasm-cell><button data-action="detail">more</button></ui-grid-wasm-row></div></div>',
    );
    grid.flush();
    const cell = grid.shadowRoot!.querySelector('ui-grid-wasm-cell') as HTMLElement & {
      set: (action: string) => void;
    };
    cell.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: ' ' }));
    grid.shadowRoot!.querySelector('button')!.click();
    expect(set.mock.calls).toEqual([
      ['select', 'a', 'score', null],
      ['detail', 'a', '', null],
    ]);
    cell.remove();
    expect(() => cell.set('select')).toThrow('Component needs a grid');
    grid.dispose();
  });

  it('routes keyboard activation of a selection cell to its row API', () => {
    const grid = mount();
    render.mockReturnValueOnce(
      '<div><div class="viewport"><ui-grid-wasm-row data-row="a"><ui-grid-wasm-cell role="gridcell" data-checkbox data-col="selectionRowHeaderCol" tabindex="0"></ui-grid-wasm-cell></ui-grid-wasm-row></div></div>',
    );
    grid.flush();
    const cell = grid.shadowRoot!.querySelector('ui-grid-wasm-cell')!;
    for (const key of [' ', 'Enter']) {
      const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key });
      cell.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      expect(set).toHaveBeenLastCalledWith('checkKey', 'a', 'selectionRowHeaderCol', null);
    }
    expect(set).toHaveBeenCalledTimes(2);
    grid.dispose();
  });

  it('fits only the targeted column and forwards measured pixels to Rust', () => {
    const grid = mount();
    render.mockReturnValueOnce(
      '<div><div data-col="name"><button data-action="sort">Name</button><span class="resizer" aria-valuenow="131"></span></div><div class="viewport"><ui-grid-wasm-cell data-col="name">text</ui-grid-wasm-cell><ui-grid-wasm-cell data-col="skip">ignored</ui-grid-wasm-cell></div></div>',
    );
    grid.flush();
    const range = document.createRange();
    const rect = vi
      .spyOn(range, 'getBoundingClientRect')
      .mockReturnValueOnce(new DOMRect(0, 0, 72, 20))
      .mockReturnValueOnce(new DOMRect(0, 0, 99, 20));
    vi.spyOn(document, 'createRange').mockReturnValueOnce(range);
    try {
      grid
        .shadowRoot!.querySelector('button')!
        .dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      grid
        .shadowRoot!.querySelector('.resizer')!
        .dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      expect(rect).toHaveBeenCalledTimes(2);
      expect(set.mock.calls).toEqual([
        ['fit', '', 'name', 72],
        ['fitMore', '', 'name', 99],
      ]);
    } finally {
      vi.restoreAllMocks();
      grid.dispose();
    }
  });
});

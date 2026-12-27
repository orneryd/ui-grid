/// <reference path="./ornery-bindings.d.ts" />
import { ContextBinding } from '@ornery/web-components';
import { CellTemplates } from './wasm-cell-templates';
import { bindHeaders } from './wasm-header';
import { bindSelection } from './wasm-selection';
import { Frame } from './wasm-frame';
import { bindTouchPan, needsTouchPan } from './wasm-touch-pan';

declare const __GRID_CSS__: string;
let sheet: CSSStyleSheet | undefined;

export type Scalar = string | number | boolean | null;
const parts = ['header', 'row', 'cell', 'editor', 'filter', 'group', 'pager', 'template'] as const;
type Part = (typeof parts)[number];
type Sink = (action: string, row: string, column: string, value: Scalar) => void;
export interface DomGrid extends Record<Part, Sink> {
  push(value: Scalar): void;
  set(operation: string, key: string, column: string, value: Scalar): void;
  render(scrollTop: number, clientHeight: number): string;
  exportCsv(): string;
  free(): void;
}

const bindings = {
  'data-locale': ['locale', 'en-US'],
  'data-title': ['title', 'Data grid'],
  'data-pagesize': ['pageSize', 0],
  'data-moving': ['moving', false],
  'data-checkboxwidth': ['checkboxWidth', 0],
  'data-pinning': ['pinning', false],
  'data-editable': ['editable', false],
  'data-grouping': ['grouping', true],
  'data-filtering': ['filtering', true],
  'data-virtual': ['virtual', true],
  'data-detailheight': ['detailHeight', 150],
  'data-details': ['details', false],
  'data-rowheight': ['rowHeight', 40],
} as const;

function scalar(value: unknown): asserts value is Scalar {
  if (
    value === null ||
    typeof value === 'boolean' ||
    typeof value === 'string' ||
    Number.isFinite(value)
  )
    return;
  throw new TypeError('Grid bindings accept only JSON primitives');
}

export interface WasmGridElement extends HTMLElement, Record<Part, Sink> {
  push(value: Scalar): void;
  set(operation: string, row: string, column: string, value: Scalar): void;
  flush(): void;
  exportCsv(): string;
  dispose(): void;
}

/** Register once with the initialized ui-grid-dom web module. */
export function defineWasmGrid(
  module: { DomGrid: new () => DomGrid },
  name = 'ui-grid-wasm',
): void {
  if (typeof module?.DomGrid !== 'function')
    throw new TypeError('Expected an initialized ui-grid-dom module');
  const read = ContextBinding(HTMLElement).prototype.getAttribute;
  for (const part of parts) {
    const tag = 'ui-grid-wasm-' + part;
    if (part === 'template' || customElements.get(tag)) continue;
    customElements.define(
      tag,
      class extends HTMLElement {
        set(action: string, value: Scalar = null) {
          const root = this.getRootNode();
          if (!(root instanceof ShadowRoot)) throw new Error('Component needs a grid');
          const row = this.closest<HTMLElement>('[data-row]')?.dataset['row'] ?? '';
          const column = this.closest<HTMLElement>('[data-col]')?.dataset['col'] ?? '';
          (root.host as WasmGridElement)[part](action, row, column, value);
        }
      },
    );
  }
  class Grid extends HTMLElement implements WasmGridElement {
    static observedAttributes = Object.keys(bindings);
    private readonly root = this.attachShadow({ mode: 'open' });
    private readonly engine = new module.DomGrid();
    private readonly templates = new CellTemplates(this, (field, on) =>
      this.template('template', '', field, on),
    );
    private readonly dom = new Frame();
    private readonly touches = new Map<number, Element>();
    private readonly stopPainting = bindSelection(this.root, (key, column, start) => {
      this.row('paint', key, column, start);
      this.notify('paint', key, column, start);
    });
    private frame: number | undefined;
    private viewport?: HTMLElement;
    private stopTouchPan?: () => void;
    private observer?: ResizeObserver;
    private observedDetails = new Set<Element>();
    private disposed = false;

    private drag?: { handle: HTMLElement; pointer: number; column: string; origin: number };

    constructor() {
      super();
      if (typeof __GRID_CSS__ === 'string') {
        if (!sheet) {
          sheet = new CSSStyleSheet();
          sheet.replaceSync(__GRID_CSS__);
        }
        this.root.adoptedStyleSheets = [sheet];
      }
      bindHeaders(this.root, (op, field, value) => {
        this.header(op, '', field, value);
        this.flush();
        this.notify(op, '', field, value);
      });
      this.root.addEventListener(
        'touchstart',
        (event) => {
          const row = event
            .composedPath()
            .find(
              (node): node is HTMLElement =>
                node instanceof HTMLElement && node.matches('ui-grid-wasm-row'),
            );
          if (!row) return;
          for (const touch of (event as TouchEvent).changedTouches) {
            this.touches.set(touch.identifier, row);
            this.dom.hold(row);
          }
        },
        { passive: true },
      );
      for (const type of ['touchend', 'touchcancel'] as const)
        this.root.addEventListener(
          type,
          (event) => {
            for (const touch of (event as TouchEvent).changedTouches) {
              const row = this.touches.get(touch.identifier);
              if (!row) continue;
              this.touches.delete(touch.identifier);
              queueMicrotask(() => this.dom.release(row));
            }
          },
          { passive: true },
        );
      for (const event of ['input', 'change', 'click'])
        this.root.addEventListener(event, this.forward);
      this.root.addEventListener('keydown', this.keydown);
      this.root.addEventListener('focusout', (event) => {
        const input = event.target;
        if (!(input instanceof HTMLInputElement) || input.dataset['action'] !== 'edit') return;
        // Native change fires before focusout for modified values. An unchanged
        // editor still has to release its slot when the user leaves the cell.
        if (input.value === input.defaultValue && !this.disposed) {
          this.editor(
            'cancelEdit',
            input.closest<HTMLElement>('[data-row]')!.dataset['row']!,
            input.closest<HTMLElement>('[data-col]')!.dataset['col']!,
            null,
          );
        }
      });
      for (const type of [
        'pointerdown',
        'pointermove',
        'pointerup',
        'pointercancel',
        'lostpointercapture',
      ])
        this.root.addEventListener(type, this.resize);
      this.root.addEventListener('dblclick', this.fit);
      this.root.addEventListener(
        'scroll',
        (event) => {
          const view = this.viewport;
          if (!view || !(event.target instanceof HTMLElement)) return;
          if (event.target === view) {
            for (
              let strip = view.previousElementSibling;
              strip;
              strip = strip.previousElementSibling
            ) {
              if (strip.scrollLeft !== view.scrollLeft) strip.scrollLeft = view.scrollLeft;
            }
            this.schedule();
          } else if (
            event.target.matches('.headings, .grid-filter-strip') &&
            view.scrollLeft !== event.target.scrollLeft
          ) {
            view.scrollLeft = event.target.scrollLeft;
          }
        },
        { capture: true, passive: true },
      );
    }

    private resized(handle: HTMLElement, column: string): void {
      this.flush();
      this.notify('width', '', column, Number(handle.getAttribute('aria-valuenow')));
    }

    private cancelResize(): void {
      if (!this.drag) return;
      const { handle, pointer, column } = this.drag;
      this.drag = undefined;
      if (handle.hasPointerCapture(pointer)) handle.releasePointerCapture(pointer);
      this.header('resizeCancel', '', column, null);
    }

    private readonly resize = (event: Event): void => {
      if (!(event instanceof PointerEvent)) return;
      const pointer = event.pointerId;
      if (event.type === 'pointerdown') {
        const handle = event.target;
        if (
          this.drag ||
          event.button !== 0 ||
          !(handle instanceof HTMLElement) ||
          !handle.matches('.resizer')
        )
          return;
        const column = handle.closest<HTMLElement>('[data-col]')!.dataset['col']!;
        handle.setPointerCapture(pointer);
        handle.focus();
        this.drag = { handle, column, pointer, origin: event.clientX };
        this.header('resizeStart', '', column, event.clientX);
        event.preventDefault();
        return;
      }
      if (this.drag?.pointer !== pointer) return;
      const { handle, column } = this.drag;
      if (event.type === 'pointermove') {
        this.header('resizeTo', '', column, event.clientX);
      } else if (event.type === 'pointerup') {
        // A double-click includes two stationary pointer sequences. Only
        // publish the subsequent auto-fit, never two phantom width changes.
        if (event.clientX === this.drag.origin) {
          this.cancelResize();
          return;
        }
        this.drag = undefined;
        this.header('resizeStop', '', column, event.clientX);
        this.resized(handle, column);
      } else this.cancelResize();
    };

    private beginEdit(cell: HTMLElement): HTMLInputElement {
      this.editor(
        'beginEdit',
        cell.closest<HTMLElement>('[data-row]')!.dataset['row']!,
        cell.dataset['col']!,
        null,
      );
      this.flush();
      const input = cell.querySelector<HTMLInputElement>('input[data-action=edit]')!;
      input.focus();
      input.select();
      return input;
    }

    private readonly fit = (event: Event): void => {
      const handle = event.target;
      if (!(handle instanceof HTMLElement) || event.defaultPrevented) return;
      const cell = handle.closest<HTMLElement>('.body-cell.is-editable');
      if (cell && !handle.closest('button')) return void this.beginEdit(cell);
      if (!handle.matches('.resizer')) return;
      const header = handle.closest<HTMLElement>('[data-col]')!;
      const column = header.dataset['col']!;
      const range = document.createRange();
      range.selectNodeContents(
        header.querySelector('.header-label') ?? header.querySelector('[data-action=sort]')!,
      );
      this.header('fit', '', column, range.getBoundingClientRect().width);
      for (const cell of this.root.querySelectorAll<HTMLElement>('ui-grid-wasm-cell')) {
        if (cell.dataset['col'] !== column) continue;
        range.selectNodeContents(cell);
        this.header('fitMore', '', column, range.getBoundingClientRect().width);
      }
      this.resized(handle, column);
    };

    private readonly keydown = (event: Event): void => {
      if (
        !(event instanceof KeyboardEvent) ||
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey
      )
        return;
      const target = event.target;
      if (!(target instanceof HTMLElement) || target.getRootNode() !== this.root) return;
      if (this.drag && event.key === 'Escape') {
        event.preventDefault();
        this.cancelResize();
        return;
      }
      const modified = event.ctrlKey || event.metaKey;
      if (modified && event.key.toLowerCase() === 'a' && target.matches('.body-cell')) {
        event.preventDefault();
        this.row('selectAll', '', '', true);
        this.notify('selectAll', '', '', true);
        return;
      }
      if (modified && !['Home', 'End'].includes(event.key)) return;
      if (
        target.matches('.resizer') &&
        ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)
      ) {
        event.preventDefault();
        const column = target.closest<HTMLElement>('[data-col]')!.dataset['col']!;
        this.header('resizeKey', '', column, event.key);
        this.resized(target, column);
        return;
      }
      const cell = target.closest<HTMLElement>('[role=gridcell]');
      const key = cell?.closest<HTMLElement>('[data-row]')?.dataset['row'];
      const column = cell?.dataset['col'];
      if (!cell || !key || !column) return;
      const editor = cell.querySelector<HTMLInputElement>('input[data-action=edit]');
      if (
        target === editor &&
        cell.matches('.cell-editing') &&
        ['Enter', 'Tab'].includes(event.key)
      ) {
        event.preventDefault();
        cell.focus();
        const direction =
          event.key === 'Enter'
            ? event.shiftKey
              ? 'ArrowUp'
              : 'ArrowDown'
            : event.shiftKey
              ? 'Shift+Tab'
              : 'Tab';
        this.cell('navigate', key, column, direction);
        this.flush();
        const next = this.root.querySelector<HTMLElement>('.cell-focused');
        if (next !== cell && next?.matches('.is-editable')) this.beginEdit(next);
        else next?.focus();
        return;
      }
      if (target === editor) {
        if (event.key === 'Escape' || event.key === 'Enter') {
          event.preventDefault();
          if (event.key === 'Escape') editor.value = editor.defaultValue;
          cell.focus();
          return;
        }
        if (event.key !== 'Tab') return;
        cell.focus();
      } else if (target !== cell) return;
      if (cell.matches('.is-editable') && event.key.length === 1 && event.key !== ' ') {
        event.preventDefault();
        const input = this.beginEdit(cell);
        input.value = event.key;
      } else if (cell.matches('.is-editable') && ['Enter', 'F2'].includes(event.key)) {
        event.preventDefault();
        this.beginEdit(cell);
      } else if (editor && ['Enter', 'F2'].includes(event.key)) {
        event.preventDefault();
        editor.select();
        editor.focus();
      } else if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        if (cell.hasAttribute('data-checkbox')) {
          this.row('checkKey', key, column, null);
          this.notify('checkKey', key, column, null);
        } else cell.click();
      } else if (
        [
          'ArrowLeft',
          'ArrowRight',
          'ArrowUp',
          'ArrowDown',
          'Home',
          'End',
          'PageUp',
          'PageDown',
          'Tab',
        ].includes(event.key)
      ) {
        const command = modified
          ? 'Ctrl+' + event.key
          : event.key === 'Tab' && event.shiftKey
            ? 'Shift+Tab'
            : event.key;
        this.cell('navigate', key, column, command);
        this.flush();
        const next = this.root.querySelector<HTMLElement>('.cell-focused');
        if (event.key === 'Tab' && (!next || next === cell)) return;
        event.preventDefault();
        next?.focus();
      }
    };

    attributeChangedCallback(
      attribute: keyof typeof bindings,
      before: string | null,
      after: string | null,
    ): void {
      if (before === after || this.disposed) return;
      const [operation, fallback] = bindings[attribute];
      const value = after === null ? fallback : read.call(this, attribute);
      this.set(operation, '', '', value);
    }

    connectedCallback(): void {
      if (this.disposed) return;
      this.templates.connect();
      this.observer = new ResizeObserver((entries) => {
        if (this.disposed || !this.isConnected) return;
        for (const { target } of entries) {
          if (!(target instanceof HTMLElement) || !this.root.contains(target)) continue;
          const key = target.dataset['detail'];
          if (key !== undefined) this.row('measure', key, '', target.offsetHeight);
        }
        this.schedule();
      });
      this.observeLayout();
      this.attachTouchPan();
      this.schedule();
    }

    private attachTouchPan(): void {
      if (
        this.viewport &&
        !this.stopTouchPan &&
        needsTouchPan(navigator.userAgent, navigator.platform, navigator.maxTouchPoints)
      )
        this.stopTouchPan = bindTouchPan(this.viewport);
    }

    private observeLayout(): void {
      if (!this.observer || !this.viewport) return;
      this.observer.observe(this.viewport);
      const details = new Set(this.viewport.querySelectorAll('[data-detail]'));
      for (const detail of this.observedDetails)
        if (!details.has(detail)) this.observer.unobserve(detail);
      for (const detail of details)
        if (!this.observedDetails.has(detail)) this.observer.observe(detail);
      this.observedDetails = details;
    }

    disconnectedCallback(): void {
      this.stopTouchPan?.();
      this.stopTouchPan = undefined;
      for (const row of this.touches.values()) this.dom.release(row);
      this.touches.clear();
      this.stopPainting();
      this.cancelResize();
      this.templates.disconnect();
      this.observer?.disconnect();
      this.observedDetails.clear();
      this.observer = undefined;
      this.cancel();
    }

    dispose(): void {
      if (this.disposed) return;
      this.disconnectedCallback();
      this.disposed = true;
      this.templates.clear();
      this.dom.clear();
      this.engine.free();
      this.root.replaceChildren();
      this.viewport = undefined;
    }

    push(value: Scalar): void {
      if (this.disposed) throw new Error('Grid disposed');
      try {
        scalar(value);
      } catch (error) {
        this.engine.set('cancelRow', '', '', null);
        throw error;
      }
      this.engine.push(value);
      this.schedule();
    }

    private bind(part: Part | 'set'): Sink {
      return (operation, row, column, value) => {
        if (this.disposed) throw new Error('Grid disposed');
        if (typeof operation !== 'string' || typeof row !== 'string' || typeof column !== 'string')
          throw new TypeError('Operation, row and column must be strings');
        scalar(value);
        this.engine[part](operation, row, column, value);
        if (operation === 'clear') {
          this.stopPainting();
          this.templates.clear();
        }
        this.schedule();
      };
    }
    readonly set = this.bind('set');
    readonly header = this.bind('header');
    readonly row = this.bind('row');
    readonly cell = this.bind('cell');
    readonly editor = this.bind('editor');
    readonly filter = this.bind('filter');
    readonly group = this.bind('group');
    readonly pager = this.bind('pager');
    readonly template = this.bind('template');

    exportCsv(): string {
      if (this.disposed) throw new Error('Grid disposed');
      return this.engine.exportCsv();
    }

    private readonly forward = (event: Event): void => {
      const target = event
        .composedPath()
        .find(
          (node): node is HTMLElement =>
            node instanceof HTMLElement && node.getRootNode() === this.root,
        );
      if (!target || event.defaultPrevented) return;
      const control = target.closest<HTMLElement>('[data-action]');
      const row = target.closest<HTMLElement>('[data-row]')?.dataset['row'];
      const column = target.closest<HTMLElement>('[data-col]')?.dataset['col'] ?? '';
      const select = event instanceof MouseEvent && event.shiftKey ? 'selectRange' : 'select';
      const action = control?.dataset['action'] ?? (row !== undefined ? select : undefined);
      if (!action || (!control && target.closest('ui-grid-wasm-group'))) return;
      if (control?.getAttribute('aria-disabled') === 'true') return;
      const trigger =
        action === 'filter'
          ? 'input'
          : action === 'edit' || action === 'pageSize'
            ? 'change'
            : 'click';
      if (event.type !== trigger) return;
      const value =
        control instanceof HTMLSelectElement
          ? Number(control.value)
          : control instanceof HTMLInputElement
            ? control.value
            : null;
      const part = target.closest<HTMLElement>(
        'ui-grid-wasm-editor,ui-grid-wasm-filter,ui-grid-wasm-header,ui-grid-wasm-group,ui-grid-wasm-pager,ui-grid-wasm-cell,ui-grid-wasm-row',
      );
      if (action === 'tree' || action === 'detail' || action === 'selectRange')
        this.row(action, row ?? '', column, value);
      else if (part)
        (part as HTMLElement & { set(action: string, value: Scalar): void }).set(action, value);
      else this.set(action, row ?? '', column, value);
      this.notify(action, row ?? '', column, value);
    };

    private readonly notify: Sink = (action, row, column, value) => {
      this.dispatchEvent(
        new CustomEvent('grid-action', {
          detail: { action, row: row ?? '', column, value },
          bubbles: true,
          composed: true,
        }),
      );
    };

    private cancel(): void {
      if (this.frame !== undefined) cancelAnimationFrame(this.frame);
      this.frame = undefined;
    }

    private readonly schedule = (): void => {
      if (this.frame === undefined && !this.disposed && this.isConnected)
        this.frame = requestAnimationFrame(() => this.flush());
    };

    flush(): void {
      this.cancel();
      if (this.disposed) return;
      const html = this.engine.render(
        this.viewport?.scrollTop ?? 0,
        this.viewport?.clientHeight || this.clientHeight || 400,
      );
      if (!html) return;
      this.dom.update(this.root, html);
      this.viewport ??= this.root.querySelector<HTMLElement>('.viewport')!;
      this.attachTouchPan();
      const target = this.root.firstElementChild?.getAttribute('data-scroll-target');
      if (target) this.viewport.scrollTop = Number(target);
      this.templates.project(this.root);
      this.observeLayout();
      const load = this.root.firstElementChild?.getAttribute('data-load');
      this.dispatchEvent(new Event('grid-render'));
      if (load && !this.disposed) this.notify('loadMore', '', '', load);
    }
  }
  customElements.define(name, Grid);
}

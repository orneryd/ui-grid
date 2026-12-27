import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { CodeBlockComponent } from '../../shared/code-block.component';
import type {
  WasmGridElement,
  registerWasmGrid as register,
} from '../../../../../projects/ui-grid-vanilla-wasm/src/index';

@Component({
  selector: 'app-docs-wasm',
  imports: [CodeBlockComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './wasm.component.html',
  styleUrl: './wasm.component.scss',
})
export class DocsWasmComponent {
  private readonly mount = viewChild.required<ElementRef<HTMLElement>>('mount');
  private readonly destroy = inject(DestroyRef);
  private grid?: WasmGridElement;
  private activeLoad = false;
  protected readonly count = signal(0);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly action = signal('Choose a status to change it.');
  protected readonly source = signal('');
  protected readonly sizes = [100, 10000, 1000000];
  protected readonly install = 'npm install @ornery/ui-grid-vanilla-wasm';
  protected readonly usage = `import { registerWasmGrid } from '@ornery/ui-grid-vanilla-wasm';

await registerWasmGrid();
const grid = document.createElement('ui-grid-wasm');
document.body.append(grid);
grid.header('column', '', 'name', 'Name');
grid.cell('cell', 'order-1', 'name', 'Ada');
grid.flush();`;
  protected readonly operations = [
    [
      'set',
      'title, locale, virtual, filtering, grouping, editable, details, rowHeight, detailHeight, reserve, cancelRow, clear, save, restore, importCsv, csvSelected, csvSeparator, csvSuppress',
    ],
    [
      'header',
      'column, type, checkboxWidth, toggleAll, sort, group, move, drop, moving, pinning, pin, width, resizing, resizable, resizeStart, resizeTo, resizeStop, resizeCancel, resizeKey, fit, fitMore',
    ],
    ['row', 'parent, tree, detail, measure, select, paint, selectRange, selectAll, checkKey, rowState'],
    ['cell', 'cell, select, navigate'],
    ['editor', 'beginEdit, cancelEdit, edit, required, minLength, maxLength'],
    ['filter', 'filter'],
    ['group', 'collapse'],
    ['pager', 'page, pageSize, previous, next, externalTotal, infiniteUp, infiniteDown, loadThreshold, dataLoaded'],
    ['template', 'slot, template'],
  ];

  constructor() {
    afterNextRender(() => {
      void this.load(100);
      void this.readExample();
    });
    this.destroy.onDestroy(() => this.grid?.dispose());
  }

  private async readExample() {
    try {
      const response = await fetch('wasm/orders.html');
      if (response.ok) this.source.set(await response.text());
    } catch {
      // The direct link remains available when the source preview is offline.
    }
  }

  protected async load(total: number) {
    if (this.activeLoad || this.destroy.destroyed) return;
    this.activeLoad = true;
    this.loading.set(true);
    this.failed.set(false);
    this.count.set(0);
    this.action.set('Choose a status to change it.');
    this.grid?.dispose();
    this.grid = undefined;
    const mount = this.mount().nativeElement;
    mount.replaceChildren();
    try {
      const url = new URL('wasm/index.js', document.baseURI);
      const { registerWasmGrid } = (await import(/* @vite-ignore */ url.href)) as {
        registerWasmGrid: typeof register;
      };
      await registerWasmGrid();
      if (this.destroy.destroyed) return;
      const grid = document.createElement('ui-grid-wasm');
      this.grid = grid;
      grid.innerHTML = `<template slot="cell-status"><button type="button" class="status"
        data-key="{{rowId}}" data-status="{{value}}" aria-label="Change {{rowId}} status, {{value}}">{{value}}</button></template>`;
      grid.addEventListener('click', (event) => {
        const button = event.target;
        if (!(button instanceof HTMLButtonElement) || !button.dataset['key']) return;
        const key = button.dataset['key'];
        const next = button.dataset['status'] === 'Open' ? 'Closed' : 'Open';
        grid.cell('cell', key, 'status', next);
        this.action.set(key + ' → ' + next);
      });
      grid.addEventListener('grid-action', (event) => {
        const { action, row, column, value } = (event as CustomEvent).detail;
        this.action.set(
          [action, row, column, value].filter((v) => v != null && v !== '').join(' · '),
        );
      });
      grid.set('title', '', '', 'Orders');
      for (const [key, label, width] of [
        ['order', 'Order', 145],
        ['status', 'Status', 150],
        ['city', 'Destination', 190],
        ['item', 'Product', 185],
        ['units', 'Units', 140],
      ] as const) {
        grid.header('column', '', key, label);
        grid.header('width', '', key, width);
      }
      grid.header('type', '', 'order', 'number');
      grid.header('type', '', 'units', 'number');
      grid.set('reserve', '', '', total);
      const cities = ['Phoenix', 'Denver', 'Chicago', 'Seattle', 'Austin'];
      const items = ['Notebook', 'Desk lamp', 'Pencil set', 'Canvas bag'];
      mount.append(grid);
      let deadline = performance.now() + 8;
      for (let i = 1; i <= total; i++) {
        grid.push('order-' + i);
        grid.push(i);
        grid.push(i % 3 ? 'Open' : 'Closed');
        grid.push(cities[(i - 1) % cities.length]);
        grid.push(items[(i - 1) % items.length]);
        grid.push(1 + ((i * 17) % 50));
        if (i % 512 === 0 && performance.now() >= deadline) {
          this.count.set(i);
          await new Promise<void>((resolve) => setTimeout(resolve, 0));
          if (this.destroy.destroyed) return;
          deadline = performance.now() + 8;
        }
      }
      grid.flush();
      this.count.set(total);
    } catch {
      this.grid?.dispose();
      this.grid = undefined;
      mount.replaceChildren();
      this.failed.set(true);
    } finally {
      this.activeLoad = false;
      if (!this.destroy.destroyed) this.loading.set(false);
    }
  }
}

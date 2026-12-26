import { Component, TemplateRef, computed, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import type {
  GridExpandableTemplateContext,
  GridOptions,
  UiGridApi,
} from '@ornery/ui-grid-core';
import { defineStandaloneUiGridElement } from '@ornery/ui-grid-vanilla';
import { UiGridComponent } from './ui-grid.component';

const baseData = [
  { id: 'row-1', name: 'Gamma', status: 'Pilot', revenue: 300 },
  { id: 'row-2', name: 'alpha', status: 'Active', revenue: 100 },
  { id: 'row-3', name: 'Beta', status: 'Active', revenue: 200 },
] as const;

function createOptions(
  overrides: Partial<GridOptions> = {},
  onRegisterApi?: (api: UiGridApi) => void,
): GridOptions {
  return {
    id: 'spec-grid',
    title: 'Spec Grid',
    data: baseData,
    rowIdentity: (row) => String(row['id']),
    enableSorting: true,
    enableFiltering: true,
    columnDefs: [
      { name: 'name', displayName: 'Customer' },
      { name: 'status' },
      { name: 'revenue', align: 'end' },
    ],
    onRegisterApi: (api) => onRegisterApi?.(api as UiGridApi),
    ...overrides,
  };
}

@Component({
  imports: [UiGridComponent],
  template: `<app-ui-grid [options]="options()" />`,
})
class SimpleHostComponent {
  private readonly registeredApi = signal<UiGridApi | null>(null);
  readonly options = signal<GridOptions>(
    createOptions({}, (api) => this.registeredApi.set(api)),
  );
  readonly gridApi = this.registeredApi;
}

@Component({
  imports: [UiGridComponent],
  template: `
    <ng-template #detail let-row>
      <div class="detail-row">{{ row.name }} detail</div>
    </ng-template>
    <ng-template #alternate let-row>
      <div class="alternate-detail">Alternate {{ row.name }}</div>
    </ng-template>
    <app-ui-grid [options]="options()" />
  `,
})
class ExpandableHostComponent {
  private readonly registeredApi = signal<UiGridApi | null>(null);
  readonly rows = signal<readonly Record<string, unknown>[]>(baseData);
  readonly showTemplate = signal(true);
  readonly useAlternate = signal(false);
  private readonly detailTemplate =
    viewChild.required<TemplateRef<GridExpandableTemplateContext>>('detail');
  private readonly alternateTemplate =
    viewChild.required<TemplateRef<GridExpandableTemplateContext>>('alternate');

  readonly options = computed<GridOptions>(() =>
    createOptions(
      {
        enableExpandable: true,
        data: this.rows(),
        expandableRowTemplate: this.showTemplate()
          ? (this.useAlternate() ? this.alternateTemplate() : this.detailTemplate()) : undefined,
      },
      (api) => this.registeredApi.set(api),
    ),
  );

  readonly gridApi = this.registeredApi;
}

@Component({
  imports: [UiGridComponent],
  template: `<ng-template #cell let-value>{{ value }}</ng-template><app-ui-grid [options]="options()" />`,
})
class CellTemplateHostComponent {
  readonly cell = viewChild.required<TemplateRef<unknown>>('cell');
  readonly data = signal([{ key: 'a', name: 'Before' }]);
  readonly useIdentity = signal(true);
  readonly options = computed<GridOptions>(() => ({
    id: 'identity-grid', data: this.data(), rowIdentity: this.useIdentity() ? row => String(row['key']) : undefined,
    columnDefs: [{ name: 'name', cellTemplate: this.cell() }],
  }));
}

describe('UiGridComponent (vanilla wrapper)', () => {
  beforeAll(async () => {
    await defineStandaloneUiGridElement('ui-grid-element');
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UiGridComponent, SimpleHostComponent, ExpandableHostComponent, CellTemplateHostComponent],
    }).compileComponents();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('creates a vanilla ui-grid-element and registers the api', async () => {
    const fixture = TestBed.createComponent(SimpleHostComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    const host = fixture.componentInstance;
    expect(host.gridApi()).toBeTruthy();

    const gridEl = (fixture.nativeElement as HTMLElement).querySelector('ui-grid-element');
    expect(gridEl).not.toBeNull();
  });

  it('passes options to the vanilla element and renders rows', async () => {
    const fixture = TestBed.createComponent(SimpleHostComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    const gridEl = (fixture.nativeElement as HTMLElement).querySelector('ui-grid-element')!;
    const shadow = gridEl.shadowRoot!;
    const headers = [...shadow.querySelectorAll('.header-label')].map((n) => n.textContent?.trim());
    expect(headers).toEqual(['Customer', 'Status', 'Revenue']);

    const bodyCells = [...shadow.querySelectorAll('.body-cell')].map((n) => n.textContent?.trim());
    expect(bodyCells).toContain('Gamma');
    expect(bodyCells).toContain('alpha');
  });

  it('exposes the gridApi from the vanilla controller', async () => {
    const fixture = TestBed.createComponent(SimpleHostComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    const gridApi = fixture.componentInstance.gridApi()!;
    expect(gridApi.core).toBeTruthy();
    expect(gridApi.core.getVisibleRows()).toHaveLength(3);
  });

  it('reacts to options changes', async () => {
    const fixture = TestBed.createComponent(SimpleHostComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    const gridApi = fixture.componentInstance.gridApi()!;
    expect(gridApi.core.getVisibleRows()).toHaveLength(3);

    fixture.componentInstance.options.set(
      createOptions({ data: [baseData[0]] }),
    );
    fixture.detectChanges();
    await fixture.whenStable();

    expect(gridApi.core.getVisibleRows()).toHaveLength(1);
  });

  it('refreshes an existing cell template when a custom row identity is used', async () => {
    const fixture = TestBed.createComponent(CellTemplateHostComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const grid = (fixture.nativeElement as HTMLElement).querySelector('ui-grid-element')!;
    const slot = grid.querySelector('[slot="cell-name-a"]');
    expect(slot).not.toBeNull();
    fixture.componentInstance.data.set([{ key: 'a', name: 'After' }]);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(grid.querySelector('[slot="cell-name-a"]')).toBe(slot);
    expect(slot?.textContent).toContain('After');
  });

  it('renders, refreshes, and disposes expandable Angular templates', async () => {
    const fixture = TestBed.createComponent(ExpandableHostComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const grid = (fixture.nativeElement as HTMLElement).querySelector('ui-grid-element')!;
    const expand = grid.shadowRoot!.querySelector<HTMLButtonElement>('button[aria-label="Expand details"]')!;
    expect(expand).toBeTruthy();
    expand.click();
    await fixture.whenStable();
    fixture.detectChanges();
    const detail = grid.querySelector('.detail-row');
    expect(detail?.textContent).toContain('Gamma detail');

    fixture.componentInstance.rows.set(baseData.map(row => row.id === 'row-1' ? { ...row, name: 'Updated' } : row));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(grid.querySelector('.detail-row')?.textContent).toContain('Updated detail');

    fixture.componentInstance.useAlternate.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(grid.querySelector('.detail-row')).toBeNull();
    expect(grid.querySelector('.alternate-detail')?.textContent).toContain('Alternate Updated');

    fixture.componentInstance.showTemplate.set(false);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(grid.querySelector('.alternate-detail')).toBeNull();
    expect(grid.shadowRoot!.textContent).toContain('Updated');

    fixture.componentInstance.showTemplate.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(grid.querySelector('.alternate-detail')?.textContent).toContain('Alternate Updated');

    grid.shadowRoot!.querySelector<HTMLButtonElement>('button[aria-label="Collapse details"]')!.click();
    await fixture.whenStable();
    expect(grid.querySelector('.alternate-detail')).toBeNull();
    fixture.destroy();
  });

  it('refreshes a cell template with the default index-based identity', async () => {
    const fixture = TestBed.createComponent(CellTemplateHostComponent);
    fixture.componentInstance.useIdentity.set(false);
    fixture.detectChanges();
    await fixture.whenStable();
    const grid = (fixture.nativeElement as HTMLElement).querySelector('ui-grid-element')!;
    const slot = grid.querySelector('[slot="cell-name-identity-grid-0"]');
    expect(slot).not.toBeNull();
    fixture.componentInstance.data.set([{ key: 'a', name: 'After' }]);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(grid.querySelector('[slot="cell-name-identity-grid-0"]')).toBe(slot);
    expect(slot?.textContent).toContain('After');
  });

  it('cleans up the element on destroy', async () => {
    const fixture = TestBed.createComponent(SimpleHostComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    const hostEl = fixture.nativeElement as HTMLElement;
    expect(hostEl.querySelector('ui-grid-element')).not.toBeNull();

    fixture.destroy();
    expect(hostEl.querySelector('ui-grid-element')).toBeNull();
  });
});

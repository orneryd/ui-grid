## Web Component Output (`@ornery/ui-grid-vanilla`)

A framework-free custom element built on `@ornery/ui-grid-core` with pure DOM rendering and Shadow DOM encapsulation. The package entry points are designed for package-aware tools, and the browser bundle is designed for direct static HTML usage.

Looking for `<ui-grid-wasm>`? [Try the live demo](https://orneryd.github.io/ui-grid/#/docs/wasm) or see its [scalar commands and rendering design](wasm.md). This page covers the standard `<ui-grid-element>` API.

### Install

```bash
npm install @ornery/ui-grid-vanilla @ornery/ui-grid-core
```

### Declarative HTML Usage

This is the non-Angular custom element build. Use it in static sites, plain JavaScript apps, or any host that should not carry Angular runtime code.

For a no-bundler static host, use the browser bundle. It includes the core runtime and auto-registers `<ui-grid-element>` when loaded:

```html
<script type="module" src="./ui-grid-element.js"></script>

<ui-grid-element
  grid-id="vanilla-demo"
  title="Team Roster"
  enable-sorting
  enable-filtering
  column-defs='[
    { "name": "name" },
    { "name": "role" },
    { "name": "salary", "type": "number", "align": "end" }
  ]'
  data='[
    { "name": "Alice", "role": "Engineer", "salary": 120000 },
    { "name": "Bob", "role": "Designer", "salary": 95000 }
  ]'
>
</ui-grid-element>
```

After `npm run build:vanilla`, the file is available at `projects/ui-grid-vanilla/dist/browser/ui-grid-element.js`. Copy or serve that file with your static app. The package `dist/index.js` file is CommonJS, and `dist/index.mjs` is package ESM that still expects package resolution; neither is the direct browser drop-in file.

The vanilla element supports the same declarative attribute surface. Small and medium datasets can be configured directly in markup with zero grid setup JavaScript beyond registration:

```html
<ui-grid-element
  grid-id="vanilla-demo"
  title="Team Roster"
  enable-sorting
  enable-filtering
  column-defs='[
    { "name": "name" },
    { "name": "role" },
    { "name": "salary", "type": "number", "align": "end" }
  ]'
  data='[
    { "name": "Alice", "role": "Engineer", "salary": 120000 },
    { "name": "Bob", "role": "Designer", "salary": 95000 }
  ]'
>
</ui-grid-element>

<script type="module">
  import { defineStandaloneUiGridElement } from '@ornery/ui-grid-vanilla';

  await defineStandaloneUiGridElement(); // registers <ui-grid-element>
</script>
```

Supported declarative inputs include:

- Boolean attributes such as `enable-sorting`, `enable-filtering`, `enable-grouping`, `enable-pinning`, `enable-pagination`, and `enable-virtualization`
- JSON attributes such as `column-defs`, `data`, `grouping`, and `pagination-page-sizes`

Use the declarative surface for static pages, docs, CMS-rendered content, and simple embeds. For callbacks like `onRegisterApi` or function-based column logic, use the `options` property.

### Performance Guidance

- **Best use for declarative attributes**: initial mount, static markup-first pages, and infrequent option changes.
- **Cost of declarative updates**: changing JSON attributes such as `data` or `column-defs` forces the element to parse the new payload, merge options again, and may trigger more DOM work than necessary for live feeds.
- **Best use for imperative updates**: callbacks, one-shot bulk configuration, host-framework integration, and any case where application code already owns the current row set.
- **High-frequency updates**: for streaming or trading-style feeds, mount declaratively if you want, but switch live row updates to `grid.setData(rows)` instead of replacing the `data` attribute. `setData(rows)` is the vanilla element's cheapest update path because it patches the existing grid surface instead of re-running the full declarative sync flow.

### JavaScript Property Usage

The vanilla element also exposes individual JS properties that mirror the declarative attributes. This is useful when a framework or host app wants property binding without constructing a full `options` object:

```html
<ui-grid-element id="my-grid"></ui-grid-element>

<script type="module">
  import { defineStandaloneUiGridElement } from '@ornery/ui-grid-vanilla';

  await defineStandaloneUiGridElement();

  const grid = document.querySelector('#my-grid');
  grid.gridId = 'vanilla-props';
  grid.title = 'Team Roster';
  grid.enableSorting = true;
  grid.enableFiltering = true;
  grid.columnDefs = [
    { name: 'name' },
    { name: 'role' },
    { name: 'salary', type: 'number', align: 'end' },
  ];
  grid.data = [
    { name: 'Alice', role: 'Engineer', salary: 120000 },
    { name: 'Bob', role: 'Designer', salary: 95000 },
  ];
  grid.paginationPageSizes = [10, 25, 50];
</script>
```

### Full `options` Usage

```html
<ui-grid-element id="my-grid"></ui-grid-element>

<script type="module">
  import { defineStandaloneUiGridElement } from '@ornery/ui-grid-vanilla';

  await defineStandaloneUiGridElement(); // registers <ui-grid-element>

  document.querySelector('#my-grid').options = {
    id: 'vanilla-demo',
    data: [
      { name: 'Alice', role: 'Engineer', salary: 120000 },
      { name: 'Bob', role: 'Designer', salary: 95000 },
    ],
    columnDefs: [
      { name: 'name' },
      { name: 'role' },
      { name: 'salary', type: 'number', align: 'end' },
    ],
  };
</script>
```

### Mount Helper

The `mountVanillaUiGrid` helper registers the element, creates it, sets options, and appends it to a target element in one call:

```typescript
import { mountVanillaUiGrid } from '@ornery/ui-grid-vanilla';

const grid = await mountVanillaUiGrid(document.getElementById('app'), {
  id: 'mounted-grid',
  data: myData,
  columnDefs: myColumns,
});
```

### Optional engine for the standard grid

To use the optional WASM computation engine with `<ui-grid-element>`, install the compiled module and pass it to the standard mount helper.

```bash
npm install @ornery/ui-grid-wasm
```

```typescript
import { mountVanillaUiGrid } from '@ornery/ui-grid-vanilla';
import * as wasmModule from '@ornery/ui-grid-wasm';

const grid = await mountVanillaUiGrid(
  document.getElementById('app'),
  { id: 'wasm-grid', data: myData, columnDefs: myColumns },
  wasmModule,
);
```

To load it through your bundler instead of passing a module, call `enableUiGridWasmEngine()` from `@ornery/ui-grid-core/wasm` once at startup.

The standard element loads WASM on request. Without a module, an `enableUiGridWasmEngine()` call or a configured WASM asset base, the grid never loads WASM and your bundle doesn't include it. If WASM initialization fails, the grid falls back to the JavaScript engine.

### Slot Templates

The vanilla element supports `<template>` elements with `slot` attributes for custom cell and expandable row content. Templates use `{{ expression }}` interpolation:

```html
<ui-grid-element id="my-grid">
  <template slot="cell-name">
    <strong>{{ value }}</strong>
  </template>
  <template slot="expandable-row">
    <p>Details for {{ row.name }}</p>
  </template>
</ui-grid-element>
```

### Framework-Rendered Slots

Framework wrappers (React, Solid, Angular) render headers, filters, cells, expandable rows and the empty state themselves. They call `grid.setFrameworkRenderedSlots({ cells, headers, filters, expandableRow, emptyState })` with the column names (or `true`) to render, and the grid emits a `<slot>` for each instead of its own markup. You can call it at any time; changing the set re-renders the grid.

After each render the grid fires one event per kind with `{ added, removed, updated }`:

| Event | Slot payload |
|---|---|
| `cellSlotsChanged` | `FrameworkCellSlot` |
| `headerSlotsChanged` | `FrameworkHeaderSlot` |
| `filterSlotsChanged` | `FrameworkFilterSlot` (`value`, `placeholder`, `disabled`) |
| `expandableRowSlotsChanged` | `FrameworkExpandableRowSlot` |
| `groupRowSlotsChanged` | `FrameworkGroupRowSlot` |
| `emptyStateSlotsChanged` | `FrameworkEmptyStateSlot` |

`added` and `removed` list slots that appeared or went away; mount or unmount your content into a light-DOM child with the matching `slot` attribute. `updated` lists existing filter, header and expandable-row slots whose payload changed. Update their content in place to preserve component state. `emptyStateSlotChanged` (singular) is still fired for existing wrappers.

### Replacing Building Components

The grid renders its filter cells, group rows and pager as custom elements: `ui-grid-filter-cell`, `ui-grid-group-row` and `ui-grid-pagination`. To replace one but keep the grid's layout (pinning, sticky positioning, horizontal scroll sync), define your own element under the same tag **before** the grid element is defined. The grid skips tags that already exist. This applies to every grid on the page.

For a single grid, register your own autonomous custom elements and select their tag names with `options.components`:

```ts
grid.options = {
  ...grid.options,
  components: {
    headerCell: 'my-header-cell',
    bodyCell: 'my-body-cell',
    filterCell: 'my-filter-cell',
    groupRow: 'my-group-row',
    pagination: 'my-grid-pagination',
  },
};
```

Unspecified components use the default tags; other grids are unaffected. Define each custom element with `customElements.define` before mounting the grid. Changing these options rebuilds the grid shell. Malformed tag strings fall back to the default tag. Replacement elements must implement the same attributes and events as their built-in counterparts.

`ui-grid-header-cell` and `ui-grid-body-cell` hosts receive the same `role`, `part`, `data-*` attributes, classes, inline positioning, and children as their default counterparts. Keep the header action buttons and the body cell shell in the light DOM so grid event delegation, keyboard navigation, editing, and framework slots continue to work.

`ui-grid-filter-cell` contract:
- **Attributes** (observe them): `data-column`, `data-value`, `data-placeholder`, `data-disabled` (`"true"` when the column can't be filtered), `data-pinned`, `data-pinned-left-last`, `data-pinned-right-first`, and `data-sticky-style` (inline `left`/`right` offset for pinned columns).
- **Host classes and style** (set them from the attributes, as the built-in cell does): `filter-cell`, plus `is-pinned`, `is-pinned-left-last`, `is-pinned-right-first`; apply `data-sticky-style` as the host's `style`.
- **Filtering:** an `<input data-role="filter" data-column="<column>">` anywhere in the cell (its shadow root included) filters the column on `input`. To filter some other way, filter the data yourself (`useExternalFiltering`).

`ui-grid-group-row` contract:
- **Attributes:** `data-field` (column name), `data-column-label` (column header), `data-label` (group value), `data-count`, `data-rows-suffix` (already singular for one row), `data-depth`, `data-collapsed`, `data-disclosure-label`, `data-icon-path`, `data-icon-view-box`.
- **Toggling:** the grid sets `data-action="toggle-group"` and `data-group` on the host; keep them, and clicks collapse and expand the group.

### Filtering tree rows

When a column filter matches a descendant, the grid temporarily reveals its ancestor path. This automatic expansion does not change saved tree expansion. You can collapse or expand a revealed branch; a new filter clears those temporary collapse choices, and clearing filters restores the saved expansion state.

### State API

The vanilla element exposes `getState()` and `setState()` methods for save/restore:

```javascript
const state = grid.getState(); // returns GridSaveState | null
grid.setState(state); // applies a previously saved state
```

---

## Shared: Setting Options

## Shared Grid Configuration Surface

Both outputs accept the same `GridOptions` object as the Angular component, plus the same declarative attributes for common markup-first setup:

For both elements, the `options` property is the advanced escape hatch rather than the only configuration path. Prefer attributes when they are sufficient; use `options` when you need callbacks, function-valued column definitions, or one-shot bulk assignment.

In performance terms, think of the surfaces like this:

- **Declarative attributes** optimize for authoring convenience and HTML-first setup.
- **`options` assignment** optimizes for programmatic control and coarse reconfiguration.
- **Vanilla `setData(rows)`** optimizes for repeated row-data refreshes and is the preferred path for high-frequency updates.

```javascript
const grid = document.querySelector('ui-grid-element');
grid.options = {
  id: 'my-grid',
  data: myData,
  columnDefs: myColumns,
  enableSorting: true,
  enableFiltering: true,
  onRegisterApi: (api) => {
    window.gridApi = api;
  },
};
```

## Shared: Styling

Both variants use Shadow DOM. Style them via CSS custom properties on an ancestor:

```css
.my-container {
  --ui-grid-surface: #1a1a2e;
  --ui-grid-cell-color: #e0e0e0;
  --ui-grid-accent: #00d4aa;
  --ui-grid-border-color: rgba(0, 212, 170, 0.2);
  --ui-grid-header-background: #242440;
}
```

## Shared: Events

Use `onRegisterApi` in the options to receive the grid API, then subscribe to events:

```javascript
grid.options = {
  // ...
  onRegisterApi: (api) => {
    api.core.on.sortChanged((column, direction) => {
      console.log('Sort:', column, direction);
    });

    api.edit.on.afterCellEdit((row, col, newVal, oldVal) => {
      console.log('Edited:', col, oldVal, '->', newVal);
    });
  },
};
```

See [orneryd/ui-grid](https://github.com/orneryd/ui-grid) for Rust implementation and native adapter documentation.

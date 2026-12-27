# Standalone WASM grid

[Try 100, 10,000 or 1,000,000 orders](https://orneryd.github.io/ui-grid/#/docs/wasm) · [Run the complete example](https://orneryd.github.io/ui-grid/wasm/orders.html) · [Read its HTML and JavaScript](../projects/ui-grid-vanilla-wasm/demo/orders.html)

Click an Open status, filter Destination by Phoenix and resize Units. Select a fresh dataset, focus an order number and press Ctrl+End to reach the final row. The page streams generated data into local memory. Larger datasets take more memory and time to load.

![Orders grid with editable status buttons, column filters, row count choices and last action](screenshots/wasm.png)

[Compare the two grids and review browser coverage](wasm-parity.md)

## Choose an API

| Application | Package | Rendering and loading |
| --- | --- | --- |
| Standalone HTML with scalar updates | `@ornery/ui-grid-vanilla-wasm` | `<ui-grid-wasm>` registers after the bundled renderer loads. A failed load rejects and can be retried. |
| Existing GridOptions and framework templates | [Standard vanilla component](web-component.md) or an adapter | `<ui-grid-element>` uses the TypeScript pipeline and renderer by default. [Existing legacy bridge opt-ins](web-component.md#mount-helper-compatibility) remain supported. |

The tags can share a page. Registration of one leaves the other alone. The standalone grid supports native slots and CSV. Use the standard grid for framework portals, callback-based options, asynchronous row saves, managed data sources, file pickers and PDF or Excel export.

## End-to-end example

```sh
npm install @ornery/ui-grid-vanilla-wasm
```

Use the following in an ES module with an npm-aware bundler. The array is application data. Each call into the grid sends only strings, finite numbers, booleans or null.

```js
import { registerWasmGrid } from '@ornery/ui-grid-vanilla-wasm';

await registerWasmGrid();
const grid = document.createElement('ui-grid-wasm');
grid.innerHTML = `<template slot="cell-status">
  <button type="button" data-id="{{rowId}}">{{value}}</button>
</template>`;
document.body.append(grid);

grid.header('column', '', 'order', 'Order');
grid.header('column', '', 'units', 'Units');
grid.header('type', '', 'units', 'number');
grid.header('column', '', 'status', 'Status');
grid.pager('pageSize', '', '', 2);

for (const record of [
  ['a', 'A-101', 12, 'Open'],
  ['b', 'B-102', 24, 'Closed'],
  ['c', 'C-103', 6, 'Open'],
]) {
  for (const scalar of record) grid.push(scalar);
}

grid.addEventListener('grid-action', ({ detail }) => console.log(detail));
grid.addEventListener('grid-render', () => console.log('Frame committed'));
grid.addEventListener('click', ({ target }) => {
  if (!(target instanceof HTMLButtonElement) || !target.dataset.id) return;
  const next = target.textContent === 'Open' ? 'Closed' : 'Open';
  grid.cell('cell', target.dataset.id, 'status', next);
});

grid.header('sort', '', 'units', 'desc');
grid.row('select', 'b', '', true);
grid.set('save', '', '', null);
grid.filter('filter', '', 'status', 'Open');
grid.flush();
console.log(grid.exportCsv()); // A-101 and C-103
grid.set('restore', '', '', null);
grid.flush(); // B-102 and A-101
```

For plain HTML, copy [orders.html](../projects/ui-grid-vanilla-wasm/demo/orders.html) beside `index.js` and `renderer.wasm` from the installed package's `dist/` directory. Serve the directory over HTTP with `application/wasm` for the binary. This example uses a real `<order-status>` element. Change B-102 to Open, save the view, advance a page, restore and click **Show CSV**. The first page includes the edited value. **Download page CSV** saves that text as `orders.csv`. This export contains the visible columns. The import requires an additional unique `id` column.

Save the following text as `new.csv` and choose it under **Import orders**. D-104 moves to the top because the example sorts by units. Change its status using the same custom element as the initial records.

```csv
id,order,units,status
d,D-104,60,Open
```

The file picker and download link belong to the example. The browser reads the file as text, then passes a single string to the renderer for validation, conversion and sorting. Use a different ID for each new order.

The main module is safe to import during server rendering. Call `registerWasmGrid(url?)` in the browser. Concurrent calls share initialization. To supply a custom URL, serve the exported `@ornery/ui-grid-vanilla-wasm/renderer.wasm` and pass a string or URL. For automatic registration, import and await `ready` from `@ornery/ui-grid-vanilla-wasm/browser`. A static site using this entry also needs `browser.js`. TypeScript users can import `Scalar` and `WasmGridElement` as types.

## Component architecture

```mermaid
flowchart TB
  App["Application data and listeners"] -->|scalar calls| Host["ui-grid-wasm host"]
  Host -->|grid-action and grid-render| App
  subgraph Browser["Browser"]
    Host -->|reconcile markup| Shadow["Shadow root"]
    Shadow --> Parts["header · filter · row · group · cell · editor · pager"]
    Parts -->|input and measurements| Host
    Light["Light DOM templates and custom elements"] -->|named slots| Shadow
    Host -->|refresh bindings| Light
  end
  subgraph Runtime["Shared WebAssembly runtime"]
    Grid["DomGrid for this host"] --> View["Values · sorting · filtering · selection"]
    View --> Window["Virtual window · geometry · row cache"]
    Window --> HTML["Escaped HTML and CSS"]
  end
  Host -->|action, row, column, value| Grid
  Host -->|scrollTop and height| Grid
  HTML -->|complete frame or empty string| Host
```

Every mounted grid owns independent Rust state. The seven child element types forward actions to the host. A native template supplies the eighth component API. The Ornery loader compiles trusted renderer templates in [uiGrid](https://github.com/orneryd/uiGrid/tree/main/crates/ui-grid-dom). This npm repository verifies the [generated assets](../projects/ui-grid-vanilla-wasm/vendor/manifest.json) before bundling them. Application elements and listeners stay in the browser.

## One status change

```mermaid
sequenceDiagram
  participant Button as Status button
  participant Host as ui-grid-wasm
  participant Grid as Rust DomGrid
  participant DOM as Shadow root
  Button->>Host: cell("cell", "order-1", "status", "Closed")
  Host->>Grid: Validate and forward scalar arguments
  Grid->>Grid: Update value and invalidate affected view
  Host->>Grid: render(scrollTop, clientHeight) on next frame
  alt Visible change
    Grid-->>Host: Complete HTML string
    Host->>DOM: Reconcile keyed rows and CSS rules
    Host->>Button: Refresh projected value
    Host-->>Host: Dispatch grid-render
  else Unchanged view
    Grid-->>Host: Empty string
  end
```

The browser coalesces synchronous writes. Rust reuses unchanged row markup for overlapping windows and maps very tall datasets into a bounded scroll area. The host retains matching DOM nodes and uses full keyed reconciliation when the frame structure changes. See the [design](../openspec/changes/wasm-dom/design.md) and [measurements](../openspec/changes/wasm-dom/performance.md).

## Component API

Call `grid.method(action, rowId, column, value)`. Use empty strings for unused keys. The first three arguments must be strings. The fourth accepts a JSON primitive. Use `null` for a no-value action. The root `set` method also accepts component actions. Direct method calls preserve strings that resemble JSON. Unknown commands throw.

| Method | Actions and values |
| --- | --- |
| `set` | `title` and `locale` take text. `filtering`, `grouping`, `virtual`, `editable` and `details` take booleans. `rowHeight` and `detailHeight` take pixels. `reserve` hints at capacity up to one million. `cancelRow` discards an incomplete row and `clear` removes data. `save` and `restore` manage one in-memory view snapshot. Save before restoring. |
| `header` | `column` sets a label. `type` accepts string, number, boolean or date. `sort` takes asc, desc, none or null to cycle. `group` toggles grouping. `moving` and `pinning` enable the respective controls. `drop` takes a destination column name and `move` takes a zero-based position. `pin` takes left, right or none and `width` takes pixels. |
| `header` selection | `checkboxWidth` adds a leading checkbox column at 16–4096 pixels. Zero disables it. `toggleAll` with null switches all rows on the current page, including rows outside the viewport. |
| `header` resizing | `resizing` controls all handles and `resizable` controls one column. The host sends client X to `resizeStart`, `resizeTo` and `resizeStop`. `resizeCancel` rolls back. `resizeKey` accepts ArrowLeft, ArrowRight, Home or End. `fit` starts with the measured label width and `fitMore` adds each mounted cell width. |
| `filter` | `filter` takes a search term for a column. An empty string clears that column. Filtering resets the current page. |
| `row` | `select` accepts a boolean or null to toggle. Drag across cells to select or deselect visited rows. In checkbox mode, data clicks focus a cell and Space on a checkbox sends `checkKey` with the row key, `selectionRowHeaderCol` and null. The host sends `paint` with the first row key, column and true, then each visited row key, an empty column and false. Rust chooses the direction. `selectRange` extends to the given row key and `selectAll` takes a boolean for the current page. `rowState` accepts dirty, saving, error or clean. `parent` takes a parent row ID or null to detach. `tree` toggles children. `detail` toggles a detail row when details are enabled. The host sends its measured height in pixels with `measure`. |
| `cell` | `cell` inserts or updates one scalar at a stable row ID and column. `select` also sets focus. `navigate` accepts ArrowLeft, ArrowRight, ArrowUp, ArrowDown, Home, End, Ctrl+Home, Ctrl+End, PageUp, PageDown, Tab and Shift+Tab. |
| `editor` | Enable editing and send `beginEdit` or `cancelEdit` with a row, column and null. Commit using `edit` with input text on an existing row. Rust converts it using the column type. `required` takes a boolean. `minLength` and `maxLength` count UTF-16 code units, like JavaScript string length. Hover an invalid cell for its localized message. |
| `group` | `collapse` toggles the group ID from the group row's `data-row`. Groups follow the first appearance of each label in the sorted page. Remove tree links before grouping. |
| `pager` | `page` is one-based. `pageSize` of zero disables paging. `previous` and `next` change page. `externalTotal` takes a count or null to return to local paging. The application supplies external data. |
| `template` | `slot` enables a directly assigned slot for a column. The host sends `template` when it observes a reusable template. Both values are booleans. |

### Selection, trees and details

Use these calls on the orders grid to show checkboxes and select a row by key. Removing the column preserves the data fields. The reserved name `selectionRowHeaderCol` stays out of exports.

```js
grid.header('checkboxWidth', '', '', 30);
grid.row('select', 'b', '', true);
grid.header('toggleAll', '', '', null);
```

A parent link such as `grid.row('parent', 'c', '', 'b')` places C under B. Filtering for a descendant opens its ancestors until the filter clears. Tree links and grouping are mutually exclusive. To show details, enable `grid.set('details', '', '', true)` and toggle `grid.row('detail', 'b', '', null)`. Provide a child element with `slot="expandable-row-b"` to replace the default name or key.

### Binding JSON records

Decode JSON in the application. With the orders columns declared in order, units, status sequence, bind one row key and three primitive fields at a time. Check the input shape and key uniqueness in the application before starting a batch. A completed row is committed immediately.

```js
const records = JSON.parse('[{"id":"d","order":"D-104","units":60,"status":"Open"}]');
for (const { id, order, units, status } of records) {
  grid.push(id);
  grid.push(order);
  grid.push(units);
  grid.push(status);
}
```

### CSV and infinite scrolling

Use `grid.set('importCsv', '', 'id', source)` to append comma-separated text. The first row must contain the key header, here `id`. Use distinct, nonempty keys. Declare the columns first. Import matches column names and display names, and converts declared numbers and booleans before adding rows. An invalid typed field or duplicate key rejects the batch.

```js
grid.set('importCsv', '', 'id', 'id,name,units\nA12,"Smith, Ann",15');
grid.row('select', 'A12', '', true);
grid.set('csvSelected', '', '', true);
grid.set('csvSeparator', '', '', ',');
grid.set('csvSuppress', '', 'units', true);
console.log(grid.exportCsv());
```

Use `pager` with `infiniteUp` or `infiniteDown` and a boolean to request more data as the viewport reaches either edge. `loadThreshold` sets the distance in rows and defaults to 20. The browser forwards a `loadMore` action with value `up` or `down`. Supply records through scalar writes, then send `grid.pager('dataLoaded', '', '', null)` to allow another request. Disable the direction when the data source is exhausted. The application owns network requests.

### Lifecycle and binding

- `push(value)` streams a unique nonempty string key, then one value per declared column in original definition order. Complete each row before yielding. Moving or pinning a column leaves input order intact. An invalid scalar cancels a partial row.
- `flush()` renders immediately. `exportCsv()` returns the displayed page's data rows as text. Detaching suspends updates. Reattaching resumes the view. Call `dispose()` on permanent removal to free the renderer and projected instances.
- `grid-action` bubbles with `event.detail` containing `action`, `row`, `column` and `value` for forwarded user interactions. A completed resize emits a width action. Application controls own their events. Attach `grid-render` directly to the grid to observe committed frames.
- Declarative attributes are `data-title`, `data-locale`, `data-pagesize`, `data-checkboxwidth`, `data-editable`, `data-moving`, `data-pinning`, `data-filtering`, `data-grouping`, `data-virtual`, `data-rowheight`, `data-details` and `data-detailheight`. The binding layer decodes JSON primitives. Removing an attribute restores its default.
- A direct child `<template slot="cell-status">` can bind `{{value}}`, `{{valueText}}`, `{{$implicit}}`, `{{rowId}}`, `{{rowIndex}}` and `{{columnName}}`. A projected cell takes precedence over its native editor. Keep durable state by key because the cache retains at most 64 offscreen template instances.
- For persistent content call `grid.template('slot', '', 'status', true)` and provide an element with `slot="cell-status-a"` for row a. The [slot naming rules](../openspec/changes/wasm-dom/design.md#custom-cells) cover special characters and other slots.
- Set `--ui-grid-viewport-height` and `--ui-grid-surface` on the host. Style `grid`, `viewport`, `row`, `header`, `cell`, `resizer` and `pagination` via `::part()`.

## Verify the site locally

Install Chrome and run the following from the repository root.

```sh
npm ci --legacy-peer-deps
npm ci --prefix projects/ui-grid-vanilla-wasm
projects/ui-grid-vanilla-wasm/node_modules/.bin/playwright-core install firefox webkit
npm run build:pages
npm run test:pages
```

The test serves the actual production output under `/ui-grid/` on a temporary loopback port. It checks on-demand loading, edits, sorting, filtering, resizing, virtual navigation, teardown, mobile layout, the plain HTML example and retry after a failed request. Run `npm run test:vanilla-wasm` for the separate [package browser matrix](../openspec/changes/wasm-dom/browser-matrix.md). For manual testing run `npm start` and open [the local WASM guide](http://localhost:4200/#/docs/wasm).

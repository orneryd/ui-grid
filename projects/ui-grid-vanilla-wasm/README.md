# @ornery/ui-grid-vanilla-wasm

Use `<ui-grid-wasm>` for a virtualized table with local sorting, filtering, grouping, trees, keyboard navigation, resizable columns, editing, paging and CSV export. The package ships one ES module and one shared Rust WebAssembly binary. It has no runtime npm dependencies. Each grid owns independent state.

[Try the grid in your browser](https://orneryd.github.io/ui-grid/#/docs/wasm) · [Run the complete HTML example](https://orneryd.github.io/ui-grid/wasm/orders.html) · [Architecture and API](https://github.com/orneryd/ui-grid/blob/main/docs/wasm.md)

Enable row checkboxes with `data-checkboxwidth="30"` or `grid.header('checkboxWidth', '', '', 30)`. Click the header to toggle the page, Shift-click for a range or press Space on a focused checkbox. Data clicks move focus. The selection column reserves `selectionRowHeaderCol` and stays out of bulk data and CSV. Set the width to zero to remove it.

## Get started

```sh
npm install @ornery/ui-grid-vanilla-wasm
```

```html
<ui-grid-wasm data-title="Orders" data-pagesize="25">
  <template slot="cell-status">
    <strong data-key="{{rowId}}">{{value}}</strong>
  </template>
</ui-grid-wasm>
```

```js
import { registerWasmGrid } from '@ornery/ui-grid-vanilla-wasm';

await registerWasmGrid();
const grid = document.querySelector('ui-grid-wasm');
grid.header('column', '', 'price', 'Price');
grid.header('type', '', 'price', 'number');
grid.header('column', '', 'status', 'Status');

grid.push('order-1');
grid.push(19.95);
grid.push('Open');

grid.cell('cell', 'order-1', 'status', 'Paid');
grid.header('sort', '', 'price', 'desc');
grid.flush();
console.log(grid.exportCsv());
```

Importing the main entry is safe during server rendering. Call `registerWasmGrid()` in the browser. Concurrent calls share the first download. Await registration before calling grid methods. If loading fails, the promise rejects and you can retry. The first successful registration sets the binary for the page.

## Serve the assets

Vite resolves the adjacent `renderer.wasm` automatically. For a custom asset pipeline, copy the exported `@ornery/ui-grid-vanilla-wasm/renderer.wasm` to your public assets and call `await registerWasmGrid('/assets/renderer.wasm')`. Serve the binary with MIME type `application/wasm`. The [orders example](https://github.com/orneryd/ui-grid/blob/main/projects/ui-grid-vanilla-wasm/demo/orders.html) runs beside these files and includes a custom element, paging, saved views and CSV output.

For a static site, copy `dist/index.js`, `dist/browser.js` and `dist/renderer.wasm` to the same directory on an HTTP server. The browser entry registers the element on import.

```html
<ui-grid-wasm></ui-grid-wasm>
<script type="module">
  import { ready } from './assets/browser.js';
  await ready;
  const grid = document.querySelector('ui-grid-wasm');
  grid.header('column', '', 'name', 'Name');
  grid.cell('cell', '1', 'name', 'Ada');
</script>
```

Bundled applications can also import `ready` from `@ornery/ui-grid-vanilla-wasm/browser`. Use the main entry if you need a custom URL.

## Bind data and handle events

Each command takes an action, row ID, column key and one scalar value. Use empty strings for unused keys. Values can be strings, finite numbers, booleans or null. Use `push` for bulk loads, starting with a unique string ID and then one value per column in definition order. A row appears only when complete. Pass null for missing values. Use `grid.set('cancelRow', '', '', null)` to abandon a partial row.

The host batches changes per animation frame. Call `flush()` to render immediately. The browser owns templates, custom elements and their event handlers. A template can contain any registered custom element. Bind text and ordinary attributes with `{{value}}`, `{{rowId}}`, `{{columnName}}` or `${this.value}`. Keep persistent application state outside the virtual window. The grid keeps up to 64 offscreen template instances.

```js
grid.addEventListener('grid-action', ({ detail }) => {
  const { action, row, column, value } = detail;
  if (action === 'edit') console.log(row, column, value);
});
grid.set('editable', '', '', true);
grid.editor('required', '', 'status', true);
grid.header('width', '', 'price', 140);
grid.header('pin', '', 'price', 'left');
grid.header('resizable', '', 'status', false);
grid.filter('filter', '', 'status', 'Paid');
```

A custom template takes precedence over the native editor. With editing enabled, send the new text with `grid.editor('edit', rowId, column, value)` from a custom input. Use `grid-render` to observe committed frames. Disconnecting suspends updates. Call `grid.dispose()` on permanent removal.

## Navigation and styling

Arrows and Tab navigate cells. Home and End move within a row. Ctrl+Home and Ctrl+End retain the column and jump to page boundaries. F2 focuses an enabled editor. Enter commits and Escape discards. Drag a separator or use its arrow keys to resize. Escape cancels a drag. Double-click fits mounted content.

```css
ui-grid-wasm { --ui-grid-viewport-height: 32rem; }
ui-grid-wasm::part(header) { background: #eef6ff; }
ui-grid-wasm::part(cell) { padding: 0.4rem; }
```

Enable header drag and pin controls with `data-moving="true"` and `data-pinning="true"`. Shift-click extends selection in the displayed order. Ctrl+A or Command+A selects the page. Printable keys, F2, Enter and double-click open an editor. Enter and Tab commit and move to the next editable cell. Changes mark the row dirty. A persistence handler can send `grid.row('rowState', rowId, '', 'clean')` on success or `'error'` on failure.

## Choosing a package

[Review the browser comparison and current differences](https://github.com/orneryd/ui-grid/blob/main/docs/wasm-parity.md).

This component has a scalar API. Existing Angular, React, Solid and vanilla applications can continue using their current packages. Choose the standard grid for GridOptions callbacks, framework portals, import, PDF or Excel export, remote loading and asynchronous row saves.

See the [complete operation table](https://github.com/orneryd/ui-grid/blob/main/openspec/changes/wasm-dom/design.md) and [one-million-order demo](https://github.com/orneryd/ui-grid/blob/main/projects/ui-grid-vanilla-wasm/demo/index.html). From this package directory, run `npm ci`, `npm run build` and serve the directory over HTTP. Open `/demo/`. For full verification, install Chrome, run `node_modules/.bin/playwright-core install firefox webkit` and run `npm run verify`.

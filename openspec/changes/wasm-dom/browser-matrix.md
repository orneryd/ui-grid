# Standalone WASM browser matrix

Run `npm run build && node test/grid-browser-matrix.mjs --write` inside `projects/ui-grid-vanilla-wasm` to regenerate these results.

Chrome 159.0.8154.113, Firefox 162.0.1, WebKit 27.2. Each case mounts a fresh grid using the public package entry. An assertion failure or uncaught page error fails the run.

The separate Chrome integration run tests the progressive million-order demo, direct scalar calls, custom cell identity and eviction. The packed consumer suite tests package discovery, loading paths and bundling.

| Renderer | Browser scenario | Chrome | Firefox | WebKit |
|---|---|---|---|---|
| WASM | Arrows, row wrapping, Tab and Shift+Tab | Pass | Pass | Pass |
| WASM | Page keys and Ctrl+End/Home across virtual windows | Pass | Pass | Pass |
| WASM | Pointer drag changes header and cell width with one commit | Pass | Pass | Pass |
| WASM | Escape rolls back a live drag and minimum width is enforced | Pass | Pass | Pass |
| WASM | Keyboard resize, separator values and per-column/global opt-out | Pass | Pass | Pass |
| WASM | Double-click fits rendered content | Pass | Pass | Pass |
| WASM | ARIA counts, roving tab stop, Space selection and click events | Pass | Pass | Pass |
| WASM | F2 editing, Escape discard and Enter commit | Pass | Pass | Pass |
| WASM | Required, minimum and maximum length alerts clear on correction | Pass | Pass | Pass |
| WASM | Numeric sort cycle, filter input and reset | Pass | Pass | Pass |
| WASM | Group disclosure, row navigation past headings and ungroup | Pass | Pass | Pass |
| WASM | Tree expand, collapse, filtering and cycle rejection | Pass | Pass | Pass |
| WASM | Measured detail slot, navigation past details and collapse | Pass | Pass | Pass |
| WASM | Pagination buttons, external totals, locale and attribute removal | Pass | Pass | Pass |
| WASM | Save and restore order, width, filter and selected row | Pass | Pass | Pass |
| WASM | Pin both edges and unpin under horizontal overflow | Pass | Pass | Pass |
| WASM | Viewport resize, row height, virtual eviction and disabling virtualization | Pass | Pass | Pass |
| WASM | Atomic scalar ingestion, duplicate rejection, cancel, clear and empty slot | Pass | Pass | Pass |
| WASM | CSV quoting, escaped HTML and batched updates | Pass | Pass | Pass |
| WASM | Custom cell element identity, bindings, click, eviction and direct slots | Pass | Pass | Pass |
| WASM | Independent instances, reconnect, disposal and late writes | Pass | Pass | Pass |
| WASM | Horizontal scroll keeps header aligned after width changes | Pass | Pass | Pass |
| WASM | Keyboard edges, editable Tab commit and avoiding shortcuts in inputs | Pass | Pass | Pass |
| WASM | One million rows, compressed scrollbar, last cell and keyboard return | Pass | Pass | Pass |
| WASM | Auto-registration upgrades existing markup without claiming vanilla tags | Pass | Pass | Pass |
| WASM | Failed WASM fetch retries with an explicit URL and shares initialization | Pass | Pass | Pass |

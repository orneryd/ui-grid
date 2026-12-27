# Retained grid and component contracts

See the [component diagrams and end-to-end example](../../../docs/wasm.md) and [interactive guide](https://orneryd.github.io/ui-grid/#/docs/wasm).

## Ownership

Each host constructs one `DomGrid` from the initialized `orneryd/uiGrid` web build. All its components share the same Rust grid. No per-cell WASM instance, object registry or JavaScript view model is needed. The standalone package registers its own element and has no JavaScript grid engine.

1. A binding supplies a primitive delta. The host validates it and calls the matching component method. Rust stores a stable key once, values by column and the flat view as row indices. Trees, groups and details use the shared Rust pipeline. Sort, filters, pagination, validation, selection, focus, accessibility state, layout and virtualization are Rust responsibilities.
2. The host coalesces writes into one animation frame and forwards measured scroll position and viewport height. Rust computes the window and returns the complete, escaped shadow frame, including the stylesheet, classes, slots and spacers. An empty string means the current frame is already valid. No JSON document or patch list is transported.
3. The host reconciles the supplied markup, projects application content and delegates browser events. The browser owns focus, native inputs, resize measurements and event dispatch. Detail measurements reenter through the row API. `grid-render` fires only after committing a frame. `grid-action` contains flat action, row, column and value fields for forwarded clicks, input and changes.
4. Disconnect suspends observation and frame scheduling. Reattachment resumes the same state. Call `dispose()` on permanent removal to release Rust and the projection cache.

## Wire contract

Each component has one public WASM method with the same shape as `set(action, row, column, value)`. The first three arguments are strings. Use empty strings for unused positions. Only strings, finite numbers, booleans and null are valid values. Strings are literal data, including strings that resemble JSON or HTML. Objects, arrays, functions, DOM references, undefined, bigint, symbols and non-finite numbers are invalid. The module loader and its initialization options are outside this data API.

The same methods are available on the grid element. A mounted part such as `ui-grid-wasm-header` also exposes `set(action, value)` and reads its row and column keys from the closest Rust-rendered elements. Each Rust method rejects actions outside its own table. The root `set` path also accepts component actions for direct application bindings.

| Method | Accepted actions and value meaning |
| --- | --- |
| header | column with label creates or renames a field. type accepts string, number, date or boolean. checkboxWidth takes 16–4096 pixels or zero to disable. toggleAll toggles the current page with null. sort uses asc, desc, none or null to cycle. group toggles a grouping field. moving and pinning enable the controls. drop takes the destination column name. move takes a zero-based index. pin uses left, right or none. width takes pixels. resizing enables all handles and resizable controls one column. resizeStart, resizeTo and resizeStop take client X. resizeCancel takes null. resizeKey accepts ArrowLeft, ArrowRight, Home and End. fit starts with a measured label width and fitMore adds a rendered cell measurement. Rust sets the width and ARIA values. A completed resize emits one width action. |
| filter | filter takes a term. Empty clears the field and resets the page. |
| row | parent takes a parent key or null to detach. tree and detail toggle. measure takes pixel height. select sets a boolean or toggles on null. paint starts a drag on true with the initial column, then applies its selection direction to each visited key on false. selectRange extends to a row key. selectAll sets a boolean for the page. checkKey toggles the focused selectionRowHeaderCol checkbox with null. rowState accepts dirty, saving, error or clean. |
| cell | cell upserts a scalar by key and field. select also focuses the indicated cell. navigate accepts arrow keys, Home, End, Ctrl+Home, Ctrl+End, PageUp, PageDown, Tab and Shift+Tab. Rust skips group and detail items and emits a physical scroll target when necessary. |
| editor | beginEdit and cancelEdit take the cell coordinates and null. edit commits input text through Rust type conversion. required takes a boolean. minLength and maxLength take integers. |
| group | collapse toggles the Rust group ID rendered in data-row. |
| pager | page is one-based. pageSize zero disables paging. previous and next take null. externalTotal takes an integer or null to return to local pagination. infiniteUp and infiniteDown take booleans. loadThreshold sets a row count. dataLoaded clears the pending request. |
| template | slot enables direct named projection for a column. template signals that a browser-owned template exists. Both take booleans. |
| set | title and locale take strings. virtual, filtering, grouping, editable and details take booleans. rowHeight and detailHeight take pixels. reserve is an optional row capacity hint up to one million. cancelRow discards a partial push. clear removes rows. save and restore manage one local interaction snapshot. importCsv takes a key field and CSV text. csvSelected and csvSuppress take booleans. csvSeparator takes one character. |

Only the root emits a frame through `render(scrollTop, clientHeight): string`. `exportCsv(): string` returns the displayed page's data rows. The host exposes `flush()` for immediate rendering. The published Ornery ContextBinding mixin decodes declared data attributes. Removing an attribute restores its default. Use direct method calls for literal strings that resemble JSON.

For bulk ingestion, `push(value)` takes a single scalar. Push a new nonempty string key and one value per column in original definition order, including null for missing values. Pinning and moving columns do not change that order. No incomplete record is rendered. Duplicate keys are rejected. An invalid scalar cancels the pending row. Send `set('cancelRow', '', '', null)` to abandon an interrupted record. Keep one producer per grid and yield between complete rows. Use keyed cell writes for updates. See the [package and browser measurements](performance.md).

## Custom cells

Rust emits an escaped fallback and `slot[name="cell-{column}-{key}"]`. The column portion encodes percent as %25 and hyphen as %2D, in that order. The key is the original stable ID. Slot names are data, never selectors built from user input. Header, filter, group, detail and empty slots use `header-{column}`, `filter-{column}`, `group-row-{id}`, `expandable-row-{key}` and `empty`.

Application-owned custom elements and reusable `<template slot="cell-name">` elements stay in light DOM. Clones bind text and ordinary attributes from value, valueText, $implicit, rowId, rowIndex and columnName. rowIndex comes from Rust and is relative to the current page before group headers and details are inserted. Both `{{value}}` and `${this.value}` work. Bindings do not evaluate code supplied by a row. Template authors own the behavior of custom attributes. A custom editor should send a scalar to the grid on change. Data binding does not transfer the event object.

Only the mounted window and up to 64 offscreen template instances are kept. Re-entry after eviction reconstructs the current value and resets component-local state. Use a directly assigned element when state must persist for the full grid lifetime. Replacing a template releases old instances. The [package README](../../../projects/ui-grid-vanilla-wasm/README.md) includes examples.

## Rendering and invalidation

The Ornery loader compiles eight trusted HTML files into Rust format strings at build time. Rust escapes all dynamic text and uses only validated numeric values in dynamic CSS rules. Geometry lives in CSS selectors. Updating spacer rules leaves the main stylesheet unchanged.

Rust reuses row HTML for overlapping windows of at most 256 items. Data changes invalidate the affected row. Pipeline changes and global presentation changes invalidate the cache. The default tab stop participates in the cache key. A hidden plain-cell write can skip rendering only when it cannot affect order or membership. Browser reconciliation indexes the emitted row strings by key for the current frame. It retains matching nodes and only parses new or changed rows. Grouped, detail, empty, large or changed-shell frames use full keyed reconciliation. Every nonempty result remains a self-contained frame.

The virtual area is bounded at 16 million CSS pixels to accommodate Firefox. Rust maps larger logical extents into physical scroll space and offsets only the spacers. Real rows keep their declared height. A prefix index includes measured detail heights. Tree links reject cycles and depth above 128. Grouping permits 16 levels and cannot be combined with tree links.

## Browser verification

The [browser matrix](browser-matrix.md) exercises the public package in three browsers. The packed consumer tests cover nested asset paths, installed declarations and server imports. The Chrome integration test also instruments the primitive boundary and exercises custom elements and the progressive demo. Column fit samples mounted content only.

## Package scope

This package targets direct scalar bindings and native slots. Keep using the standard grid for GridOptions callbacks, Angular embedded views, React portals, Solid adapters, drag reordering, menus, asynchronous row saves, infinite scroll, file import, PDF or Excel export and persisted snapshots. The standalone package never switches engines on a failed load.

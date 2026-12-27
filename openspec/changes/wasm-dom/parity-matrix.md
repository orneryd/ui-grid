# Vanilla and paired browser matrix

Build both browser packages and run `npm run test:parity -- --write` from the repository root.

Chrome 159.0.8154.113, Firefox 162.0.1, WebKit 27.2. Each case mounts a fresh grid using the public package entry. An assertion failure or uncaught page error fails the run.

The separate Chrome integration run tests the progressive million-order demo, direct scalar calls, custom cell identity and eviction. The packed consumer suite tests package discovery, loading paths and bundling.

| Renderer | Browser scenario | Chrome | Firefox | WebKit |
|---|---|---|---|---|
| Vanilla | Arrows, row wrapping, Tab, Shift+Tab and Home/End | Pass | Pass | Pass |
| Vanilla | Programmatic focus and navigation event | Pass | Pass | Pass |
| Vanilla | Printable key, Escape, Enter and Tab editing | Pass | Pass | Pass |
| Vanilla | Drag, minimum width, double-click auto-fit and resize event | Pass | Pass | Pass |
| Vanilla | Disable resizing, moving and pin controls | Pass | Pass | Pass |
| Vanilla | Drag column and commit new order | Pass | Pass | Pass |
| Vanilla | Pin menu keyboard, click and unpin API | Pass | Pass | Pass |
| Vanilla | Sort, filter, hide by reason and refresh | Pass | Pass | Pass |
| Vanilla | Row checkbox, Shift range and modifier toggle | Pass | Pass | Pass |
| Vanilla | Select all, restrictions, batch events, clear and restore | Pass | Pass | Pass |
| Vanilla | Group rows, grouping event and ungroup | Pass | Pass | Pass |
| Vanilla | Filtered tree ancestors, transient expansion and collapse event | Pass | Pass | Pass |
| Vanilla | Virtual detail expansion and collapse update geometry | Pass | Pass | Pass |
| Vanilla | Local pages, range boundaries and page event | Pass | Pass | Pass |
| Vanilla | External page request keeps supplied records | Pass | Pass | Pass |
| Vanilla | Virtual refresh preserves viewport and updates ARIA and spacer | Pass | Pass | Pass |
| Vanilla | Infinite loading down and up with completion | Pass | Pass | Pass |
| Vanilla | CSV selection, separators and suppressed columns | Pass | Pass | Pass |
| Vanilla | PDF table and Excel typed sheet builders | Pass | Pass | Pass |
| Vanilla | CSV and JSON importer callbacks | Pass | Pass | Pass |
| Vanilla | Validation failure, messages and recovery | Pass | Pass | Pass |
| Vanilla | Dirty rows, async save success, failure and retry | Pass | Pass | Pass |
| Vanilla | Locale selection and translation | Pass | Pass | Pass |
| Vanilla | Custom filter and pagination tags with updates | Pass | Pass | Pass |
| Vanilla | Framework filter slot addition and value change | Pass | Pass | Pass |
| Vanilla | Theme parts, stylesheet application and removal | Pass | Pass | Pass |
| Vanilla | Benchmark callback identity and completion | Pass | Pass | Pass |
| Vanilla | Auto sizing and observed host resize preserve header alignment | Pass | Pass | Pass |
| Vanilla | Declarative attributes, row height and data replacement | Pass | Pass | Pass |
| Vanilla | Drag selection across rows and select all shortcut | Pass | Pass | Pass |
| Vanilla | File picker and repeat CSV import | Pass | Pass | Pass |
| Vanilla | CSV download contains the displayed records | Pass | Pass | Pass |
| Vanilla | Custom validator errors, invalid rows and formatted feedback | Pass | Pass | Pass |
| Vanilla | Edit API begin, cancel and end events | Pass | Pass | Pass |
| Vanilla | Selection by key, visible index, filtered rows and single selection | Pass | Pass | Pass |
| Vanilla | Vanilla cell template and data binding refresh | Pass | Pass | Pass |
| Paired | Theme and pixels with filtering false and grouping false | Pass | Pass | Pass |
| Paired | Theme and pixels with filtering false and grouping true | Pass | Pass | Pass |
| Paired | Theme and pixels with filtering true and grouping false | Pass | Pass | Pass |
| Paired | Theme and pixels with filtering true and grouping true | Pass | Pass | Pass |
| Paired | Numeric sort, filter input, clear, descending and reset | Pass | Pass | Pass |
| Paired | Sort, selection, paging, filter reset and restore | Pass | Pass | Pass |
| Paired | Grouped rows, sort, filtering and ungroup | Pass | Pass | Pass |
| Paired | Resize, keyboard focus, Tab and row wrapping | Pass | Pass | Pass |
| Paired | Custom element projection, data refresh and sorted values | Pass | Pass | Pass |
| Paired | Edit commit, numeric ordering and CSV content | Pass | Pass | Pass |
| Paired | Tree filtering, transient expansion, clearing and disclosure | Pass | Pass | Pass |
| Paired | Detail expansion, row geometry, collapse and navigation | Pass | Pass | Pass |
| Paired | Pager controls, page sizes, sorted page and range text | Pass | Pass | Pass |
| Paired | Virtual scrolling, horizontal pinning and position across a data refresh | Pass | Pass | Pass |
| Paired | Empty results, clearing filters and escaped text | Pass | Pass | Pass |
| Paired | Shift range, modifier toggle and select all after sorting | Pass | Pass | Pass |
| Paired | Column drag, pin menu, keyboard action and unpin | Pass | Pass | Pass |
| Paired | Supplied external records, page changes and range | Pass | Pass | Pass |
| Paired | Printable key, cancel, Tab across cells and Escape | Pass | Pass | Pass |
| Paired | Sorted combination 0  | Pass | Pass | Pass |
| Paired | Sorted combination 1 template filter page edit | Pass | Pass | Pass |
| Paired | Sorted combination 2 detail filter group edit | Pass | Pass | Pass |
| Paired | Sorted combination 3 template detail page group | Pass | Pass | Pass |
| Paired | Sorted combination 4 selection page group edit | Pass | Pass | Pass |
| Paired | Sorted combination 5 template selection filter group | Pass | Pass | Pass |
| Paired | Sorted combination 6 detail selection filter page | Pass | Pass | Pass |
| Paired | Sorted combination 7 template detail selection edit | Pass | Pass | Pass |
| Paired | CSV import with quoted values, sort and selected export with a custom separator | Pass | Pass | Pass |
| Paired | Infinite scroll down, completion, upward request and retained rows | Pass | Pass | Pass |
| Paired | Async row save feedback, failure and retry | Pass | Pass | Pass |
| Paired | French locale with filtering, pagination and sorting | Pass | Pass | Pass |

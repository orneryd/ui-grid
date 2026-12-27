# Vanilla and WASM browser comparison

Use the [standard component](web-component.md) when an application needs the full GridOptions API. The [standalone component](wasm.md) has a scalar API and a separate binary. It can share a page with the standard component. Full feature equivalence remains open.

## What the checks establish

The [vanilla and paired matrix](../openspec/changes/wasm-dom/parity-matrix.md) separates reference behavior from comparisons. The [WASM matrix](../openspec/changes/wasm-dom/browser-matrix.md) exercises the standalone package independently. The [method index](../openspec/changes/wasm-dom/parity-matrix.md#direct-vanilla-method-calls) tracks every direct vanilla API method exposed at registration. Each engine must call all 104 methods across the 16 groups. The event test subscribes to 32 channels, checks delivery through 31 public emitters, then verifies unsubscribe. Language changes use the locale service. This tests event wiring. It does not establish that every gesture raises every expected notification or that the WASM package implements the vanilla API.

Each paired case mounts the two built packages in a fresh page with equivalent primitive records and options. Tests check expected row keys, values, column order and selection. Interaction cases check the results of gestures, keyboard commands, data updates or equivalent public calls. The visual checks use 640 × 480 grids, 48 px virtual rows, explicit widths and a common font. They compare cell, header label and button rectangles, padding, colors, font, bottom border and shadow, then repaint each grid and compare all RGBA pixels of both grids at the same screen coordinates. The allowed difference is zero pixels. Native controls and scrollbars are included. The pin transition is disabled for the comparison so it measures the final state. Comparisons are within one browser on one platform. Internal tag names and shadow trees may differ.

The suite checks all four filtering and grouping control configurations in two themes. The sorting matrix covers all 128 on/off configurations for a custom cell, detail controls, selection, filtering, paging, grouping controls and editing. Dedicated action cases cover expansion, grouping, sorting, filtering, editing, paging, pinning and dragging. The 128 cases exercise one sorting sequence, with filtering and selection when enabled. Other action sequences, themes, viewport sizes and combinations with additional features remain outside this sweep.

## Feature audit

| Vanilla surface | Browser evidence shared by both packages | Remaining differences or reference-only coverage |
| --- | --- | --- |
| Core data, sort, filter and refresh | Typed numeric ordering, click cycle, clearing, empty state, escaped text, updated values, accented case folding, CJK wildcards and literal brackets | GridOptions callbacks, hidden-row reasons and custom predicates |
| Columns and pinning | Resize drag, width, reorder, keyboard pin menu, unpin, horizontal scroll and pinned alignment | Per-column policy combinations, user icons and custom header components |
| Cell navigation | Arrows, Tab, wrapping, End and detail skipping | Imperative framework focus API and all modifier combinations |
| Selection | Drag selection and reversal on sorted, filtered records, Shift range in sorted order, modifier toggle, select all, page and filter changes and restore. Checkbox tests cover Space, Shift, header toggles, focus, pinning, paging, custom cells and CSV exclusion. | Selectability callbacks and selection event batches |
| Grouping | Group, filter, sort, ungroup, group counts, two-level grouping in first-seen order and nested disclosure | Custom group renderers. The scalar renderer rejects simultaneous tree and group modes. |
| Tree base and tree view | Filtered child and grandchild, three-level indentation, transient expansion, clearing, manual disclosure and ARIA | Full tree traversal API, arbitrary depth and custom leaf controls |
| Expandable rows | Toggle, default label, expanded styling, rendered height, collapse and keyboard traversal | Framework detail portal lifecycle |
| Pagination | First and next pages, options, custom page size, range text, sorting and external totals | Application must supply external records. Custom pager components are standard-only. |
| Virtualization | Pinned scroll and refreshed records at a retained offset | The standalone million-row tests check compressed scroll and navigation independently. Natural row sizing and automatic height policies differ. |
| Cell editing | Printable key, cancel, Enter, Tab continuation, commit, sort, dirty appearance and CSV value | Custom editor factories and full callback lifecycle |
| Validation and row editing | Paired dirty, error and retry visuals. The standard grid runs the save promise and the WASM application supplies its outcome. Both packages show the same required and length errors, updated tooltip and correction for empty, accented and supplementary characters. | Custom validator registry, timed saves, promises and retries have reference tests only. |
| Saved state | Sort, selected row, page, filter and restore | WASM stores one local snapshot. Vanilla also supports external state objects. |
| Import and export | Quoted CSV import, application-decoded JSON records bound to custom cells, numeric sort after import, edited values, selected export, custom separator and suppressed columns | Pages also tests CSV file selection, rejected input, retry, download and custom cells after import. The host supplies the file controls. JSON callbacks, Excel and PDF builders are reference-only. |
| Infinite scroll | Requests in both directions, suppression during a pending request, completion and retained rows | The host supplies records. Position restoration after pruning rows and the full callback API remain unpaired. |
| Localization | French pager labels and controls combined with filtering and numeric sorting. | Language service, registered translations and language events have reference tests only. |
| Templates and components | Projected custom element, data refresh and sort. Standalone tests check instance identity and eviction. | Framework portals, replacement component tags, slot deltas and dynamic filter components |
| Theme and observability | Default and overridden tokens, visible controls, geometry and selection colors | Custom style injection, benchmark callbacks and framework event payloads |

## Run the checks

From the repository root with Chrome installed, run the following commands.

```sh
npm ci --legacy-peer-deps
npm ci --prefix projects/ui-grid-vanilla-wasm
projects/ui-grid-vanilla-wasm/node_modules/.bin/playwright-core install firefox webkit
npm run test:vanilla
npm run test:vanilla-wasm
npm run test:parity -- --write
npm run build:pages
npm run test:pages
```

The paired runner only writes the matrix after all engines pass. Omit `--write` for CI. The vanilla build check follows browser, ESM and CommonJS dependencies and inspects the declaration entry. Direct consumers of the separate core engine API may still choose its optional bridge.

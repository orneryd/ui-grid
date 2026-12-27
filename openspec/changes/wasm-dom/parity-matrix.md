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
| Vanilla | Refresh aliases preserve column order and clear grouping | Pass | Pass | Pass |
| Vanilla | Expand and collapse all detail rows | Pass | Pass | Pass |
| Vanilla | Selection commands, range and checkbox state | Pass | Pass | Pass |
| Vanilla | Reset and rearm infinite scrolling after data removal | Pass | Pass | Pass |
| Vanilla | File object import and core CSV download | Pass | Pass | Pass |
| Vanilla | Event channels deliver the original payload once and release their subscribers | Pass | Pass | Pass |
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
| Paired | Sorted combination 1 template | Pass | Pass | Pass |
| Paired | Sorted combination 2 detail | Pass | Pass | Pass |
| Paired | Sorted combination 3 template detail | Pass | Pass | Pass |
| Paired | Sorted combination 4 selection | Pass | Pass | Pass |
| Paired | Sorted combination 5 template selection | Pass | Pass | Pass |
| Paired | Sorted combination 6 detail selection | Pass | Pass | Pass |
| Paired | Sorted combination 7 template detail selection | Pass | Pass | Pass |
| Paired | Sorted combination 8 filter | Pass | Pass | Pass |
| Paired | Sorted combination 9 template filter | Pass | Pass | Pass |
| Paired | Sorted combination 10 detail filter | Pass | Pass | Pass |
| Paired | Sorted combination 11 template detail filter | Pass | Pass | Pass |
| Paired | Sorted combination 12 selection filter | Pass | Pass | Pass |
| Paired | Sorted combination 13 template selection filter | Pass | Pass | Pass |
| Paired | Sorted combination 14 detail selection filter | Pass | Pass | Pass |
| Paired | Sorted combination 15 template detail selection filter | Pass | Pass | Pass |
| Paired | Sorted combination 16 page | Pass | Pass | Pass |
| Paired | Sorted combination 17 template page | Pass | Pass | Pass |
| Paired | Sorted combination 18 detail page | Pass | Pass | Pass |
| Paired | Sorted combination 19 template detail page | Pass | Pass | Pass |
| Paired | Sorted combination 20 selection page | Pass | Pass | Pass |
| Paired | Sorted combination 21 template selection page | Pass | Pass | Pass |
| Paired | Sorted combination 22 detail selection page | Pass | Pass | Pass |
| Paired | Sorted combination 23 template detail selection page | Pass | Pass | Pass |
| Paired | Sorted combination 24 filter page | Pass | Pass | Pass |
| Paired | Sorted combination 25 template filter page | Pass | Pass | Pass |
| Paired | Sorted combination 26 detail filter page | Pass | Pass | Pass |
| Paired | Sorted combination 27 template detail filter page | Pass | Pass | Pass |
| Paired | Sorted combination 28 selection filter page | Pass | Pass | Pass |
| Paired | Sorted combination 29 template selection filter page | Pass | Pass | Pass |
| Paired | Sorted combination 30 detail selection filter page | Pass | Pass | Pass |
| Paired | Sorted combination 31 template detail selection filter page | Pass | Pass | Pass |
| Paired | Sorted combination 32 group | Pass | Pass | Pass |
| Paired | Sorted combination 33 template group | Pass | Pass | Pass |
| Paired | Sorted combination 34 detail group | Pass | Pass | Pass |
| Paired | Sorted combination 35 template detail group | Pass | Pass | Pass |
| Paired | Sorted combination 36 selection group | Pass | Pass | Pass |
| Paired | Sorted combination 37 template selection group | Pass | Pass | Pass |
| Paired | Sorted combination 38 detail selection group | Pass | Pass | Pass |
| Paired | Sorted combination 39 template detail selection group | Pass | Pass | Pass |
| Paired | Sorted combination 40 filter group | Pass | Pass | Pass |
| Paired | Sorted combination 41 template filter group | Pass | Pass | Pass |
| Paired | Sorted combination 42 detail filter group | Pass | Pass | Pass |
| Paired | Sorted combination 43 template detail filter group | Pass | Pass | Pass |
| Paired | Sorted combination 44 selection filter group | Pass | Pass | Pass |
| Paired | Sorted combination 45 template selection filter group | Pass | Pass | Pass |
| Paired | Sorted combination 46 detail selection filter group | Pass | Pass | Pass |
| Paired | Sorted combination 47 template detail selection filter group | Pass | Pass | Pass |
| Paired | Sorted combination 48 page group | Pass | Pass | Pass |
| Paired | Sorted combination 49 template page group | Pass | Pass | Pass |
| Paired | Sorted combination 50 detail page group | Pass | Pass | Pass |
| Paired | Sorted combination 51 template detail page group | Pass | Pass | Pass |
| Paired | Sorted combination 52 selection page group | Pass | Pass | Pass |
| Paired | Sorted combination 53 template selection page group | Pass | Pass | Pass |
| Paired | Sorted combination 54 detail selection page group | Pass | Pass | Pass |
| Paired | Sorted combination 55 template detail selection page group | Pass | Pass | Pass |
| Paired | Sorted combination 56 filter page group | Pass | Pass | Pass |
| Paired | Sorted combination 57 template filter page group | Pass | Pass | Pass |
| Paired | Sorted combination 58 detail filter page group | Pass | Pass | Pass |
| Paired | Sorted combination 59 template detail filter page group | Pass | Pass | Pass |
| Paired | Sorted combination 60 selection filter page group | Pass | Pass | Pass |
| Paired | Sorted combination 61 template selection filter page group | Pass | Pass | Pass |
| Paired | Sorted combination 62 detail selection filter page group | Pass | Pass | Pass |
| Paired | Sorted combination 63 template detail selection filter page group | Pass | Pass | Pass |
| Paired | Sorted combination 64 edit | Pass | Pass | Pass |
| Paired | Sorted combination 65 template edit | Pass | Pass | Pass |
| Paired | Sorted combination 66 detail edit | Pass | Pass | Pass |
| Paired | Sorted combination 67 template detail edit | Pass | Pass | Pass |
| Paired | Sorted combination 68 selection edit | Pass | Pass | Pass |
| Paired | Sorted combination 69 template selection edit | Pass | Pass | Pass |
| Paired | Sorted combination 70 detail selection edit | Pass | Pass | Pass |
| Paired | Sorted combination 71 template detail selection edit | Pass | Pass | Pass |
| Paired | Sorted combination 72 filter edit | Pass | Pass | Pass |
| Paired | Sorted combination 73 template filter edit | Pass | Pass | Pass |
| Paired | Sorted combination 74 detail filter edit | Pass | Pass | Pass |
| Paired | Sorted combination 75 template detail filter edit | Pass | Pass | Pass |
| Paired | Sorted combination 76 selection filter edit | Pass | Pass | Pass |
| Paired | Sorted combination 77 template selection filter edit | Pass | Pass | Pass |
| Paired | Sorted combination 78 detail selection filter edit | Pass | Pass | Pass |
| Paired | Sorted combination 79 template detail selection filter edit | Pass | Pass | Pass |
| Paired | Sorted combination 80 page edit | Pass | Pass | Pass |
| Paired | Sorted combination 81 template page edit | Pass | Pass | Pass |
| Paired | Sorted combination 82 detail page edit | Pass | Pass | Pass |
| Paired | Sorted combination 83 template detail page edit | Pass | Pass | Pass |
| Paired | Sorted combination 84 selection page edit | Pass | Pass | Pass |
| Paired | Sorted combination 85 template selection page edit | Pass | Pass | Pass |
| Paired | Sorted combination 86 detail selection page edit | Pass | Pass | Pass |
| Paired | Sorted combination 87 template detail selection page edit | Pass | Pass | Pass |
| Paired | Sorted combination 88 filter page edit | Pass | Pass | Pass |
| Paired | Sorted combination 89 template filter page edit | Pass | Pass | Pass |
| Paired | Sorted combination 90 detail filter page edit | Pass | Pass | Pass |
| Paired | Sorted combination 91 template detail filter page edit | Pass | Pass | Pass |
| Paired | Sorted combination 92 selection filter page edit | Pass | Pass | Pass |
| Paired | Sorted combination 93 template selection filter page edit | Pass | Pass | Pass |
| Paired | Sorted combination 94 detail selection filter page edit | Pass | Pass | Pass |
| Paired | Sorted combination 95 template detail selection filter page edit | Pass | Pass | Pass |
| Paired | Sorted combination 96 group edit | Pass | Pass | Pass |
| Paired | Sorted combination 97 template group edit | Pass | Pass | Pass |
| Paired | Sorted combination 98 detail group edit | Pass | Pass | Pass |
| Paired | Sorted combination 99 template detail group edit | Pass | Pass | Pass |
| Paired | Sorted combination 100 selection group edit | Pass | Pass | Pass |
| Paired | Sorted combination 101 template selection group edit | Pass | Pass | Pass |
| Paired | Sorted combination 102 detail selection group edit | Pass | Pass | Pass |
| Paired | Sorted combination 103 template detail selection group edit | Pass | Pass | Pass |
| Paired | Sorted combination 104 filter group edit | Pass | Pass | Pass |
| Paired | Sorted combination 105 template filter group edit | Pass | Pass | Pass |
| Paired | Sorted combination 106 detail filter group edit | Pass | Pass | Pass |
| Paired | Sorted combination 107 template detail filter group edit | Pass | Pass | Pass |
| Paired | Sorted combination 108 selection filter group edit | Pass | Pass | Pass |
| Paired | Sorted combination 109 template selection filter group edit | Pass | Pass | Pass |
| Paired | Sorted combination 110 detail selection filter group edit | Pass | Pass | Pass |
| Paired | Sorted combination 111 template detail selection filter group edit | Pass | Pass | Pass |
| Paired | Sorted combination 112 page group edit | Pass | Pass | Pass |
| Paired | Sorted combination 113 template page group edit | Pass | Pass | Pass |
| Paired | Sorted combination 114 detail page group edit | Pass | Pass | Pass |
| Paired | Sorted combination 115 template detail page group edit | Pass | Pass | Pass |
| Paired | Sorted combination 116 selection page group edit | Pass | Pass | Pass |
| Paired | Sorted combination 117 template selection page group edit | Pass | Pass | Pass |
| Paired | Sorted combination 118 detail selection page group edit | Pass | Pass | Pass |
| Paired | Sorted combination 119 template detail selection page group edit | Pass | Pass | Pass |
| Paired | Sorted combination 120 filter page group edit | Pass | Pass | Pass |
| Paired | Sorted combination 121 template filter page group edit | Pass | Pass | Pass |
| Paired | Sorted combination 122 detail filter page group edit | Pass | Pass | Pass |
| Paired | Sorted combination 123 template detail filter page group edit | Pass | Pass | Pass |
| Paired | Sorted combination 124 selection filter page group edit | Pass | Pass | Pass |
| Paired | Sorted combination 125 template selection filter page group edit | Pass | Pass | Pass |
| Paired | Sorted combination 126 detail selection filter page group edit | Pass | Pass | Pass |
| Paired | Sorted combination 127 template detail selection filter page group edit | Pass | Pass | Pass |
| Paired | CSV import with quoted values, sort and selected export with a custom separator | Pass | Pass | Pass |
| Paired | Infinite scroll down, completion, upward request and retained rows | Pass | Pass | Pass |
| Paired | Async row save feedback, failure and retry | Pass | Pass | Pass |
| Paired | French locale with filtering, pagination and sorting | Pass | Pass | Pass |
| Paired | Drag selection and reversal on sorted and filtered rows | Pass | Pass | Pass |
| Paired | Checkbox column, focus, Shift range, Space and header toggles | Pass | Pass | Pass |
| Paired | Checkbox width with pagination, sort, filter and custom cells | Pass | Pass | Pass |
| Paired | Checkbox navigation and left pin | Pass | Pass | Pass |
| Paired | Validation feedback on empty, accented, astral and corrected values | Pass | Pass | Pass |
| Paired | Unicode case folding, wildcard and literal filter reset | Pass | Pass | Pass |
| Paired | Checkbox-only gestures keep data clicks out of selection and preserve CSV | Pass | Pass | Pass |
| Paired | JSON records bound to custom cells, sorted and exported | Pass | Pass | Pass |
| Paired | Nested groups with filtered records and disclosure | Pass | Pass | Pass |
| Paired | Deep tree with a matching grandchild, clear and manual expansion | Pass | Pass | Pass |

## Direct vanilla method calls

Each engine must call every registered method. The index lists scenarios that made each call across the run. Event subscriptions and emitters have separate tests. Paired comparisons appear above.

| Public method | Reference scenarios |
|---|---|
| `cellNav.getCurrentSelection` | Programmatic focus and navigation event |
| `cellNav.getFocusedCell` | Programmatic focus and navigation event |
| `cellNav.rowColSelectIndex` | Programmatic focus and navigation event |
| `cellNav.scrollToFocus` | Programmatic focus and navigation event |
| `core.benchmark` | Benchmark callback identity and completion · Event channels deliver the original payload once and release their subscribers |
| `core.clearAllFilters` | Sort, filter, hide by reason and refresh · Filtered tree ancestors, transient expansion and collapse event · Selection by key, visible index, filtered rows and single selection |
| `core.clearGrouping` | Refresh aliases preserve column order and clear grouping |
| `core.clearRowInvisible` | Sort, filter, hide by reason and refresh |
| `core.exportCsv` | File object import and core CSV download |
| `core.getVisibleRows` | Sort, filter, hide by reason and refresh · Filtered tree ancestors, transient expansion and collapse event · External page request keeps supplied records · Event channels deliver the original payload once and release their subscribers |
| `core.groupByColumn` | Group rows, grouping event and ungroup · Refresh aliases preserve column order and clear grouping |
| `core.moveColumn` | Refresh aliases preserve column order and clear grouping |
| `core.queueGridRefresh` | Refresh aliases preserve column order and clear grouping |
| `core.queueRefresh` | Refresh aliases preserve column order and clear grouping |
| `core.refresh` | Sort, filter, hide by reason and refresh |
| `core.refreshRows` | Refresh aliases preserve column order and clear grouping |
| `core.setFilter` | Sort, filter, hide by reason and refresh · Filtered tree ancestors, transient expansion and collapse event · Framework filter slot addition and value change · Selection by key, visible index, filtered rows and single selection |
| `core.setRowInvisible` | Sort, filter, hide by reason and refresh |
| `core.sortColumn` | Sort, filter, hide by reason and refresh |
| `edit.beginCellEdit` | Edit API begin, cancel and end events |
| `edit.cancelCellEdit` | Edit API begin, cancel and end events |
| `edit.endCellEdit` | Edit API begin, cancel and end events |
| `edit.getEditingCell` | Edit API begin, cancel and end events |
| `expandable.collapseAllRows` | Virtual detail expansion and collapse update geometry |
| `expandable.expandAllRows` | Expand and collapse all detail rows |
| `expandable.toggleAllRows` | Expand and collapse all detail rows |
| `expandable.toggleRowExpansion` | Virtual detail expansion and collapse update geometry |
| `exporter.buildCsv` | CSV selection, separators and suppressed columns |
| `exporter.buildExcelSheetData` | PDF table and Excel typed sheet builders |
| `exporter.buildPdfDocDefinition` | PDF table and Excel typed sheet builders |
| `exporter.csvExport` | CSV download contains the displayed records |
| `exporter.excelExport` | PDF table and Excel typed sheet builders |
| `exporter.getMenuItems` | CSV selection, separators and suppressed columns |
| `exporter.getOptions` | CSV selection, separators and suppressed columns |
| `exporter.pdfExport` | PDF table and Excel typed sheet builders |
| `exporter.setOptions` | CSV selection, separators and suppressed columns |
| `i18n.add` | Locale selection and translation |
| `i18n.get` | Locale selection and translation |
| `i18n.getCurrentLang` | Locale selection and translation |
| `i18n.getSupportedLanguages` | Locale selection and translation |
| `i18n.setCurrentLang` | Locale selection and translation · Event channels deliver the original payload once and release their subscribers |
| `importer.getMenuItems` | CSV and JSON importer callbacks |
| `importer.importAFile` | File picker and repeat CSV import |
| `importer.importText` | CSV and JSON importer callbacks |
| `importer.importThisFile` | File object import and core CSV download |
| `infiniteScroll.dataLoaded` | Infinite loading down and up with completion |
| `infiniteScroll.dataRemovedBottom` | Reset and rearm infinite scrolling after data removal |
| `infiniteScroll.dataRemovedTop` | Reset and rearm infinite scrolling after data removal |
| `infiniteScroll.resetScroll` | Reset and rearm infinite scrolling after data removal |
| `infiniteScroll.saveScrollPercentage` | Reset and rearm infinite scrolling after data removal |
| `infiniteScroll.setScrollDirections` | Reset and rearm infinite scrolling after data removal |
| `pagination.getFirstRowIndex` | Local pages, range boundaries and page event |
| `pagination.getLastRowIndex` | Local pages, range boundaries and page event |
| `pagination.getPage` | Local pages, range boundaries and page event · External page request keeps supplied records |
| `pagination.getTotalPages` | Local pages, range boundaries and page event · External page request keeps supplied records |
| `pagination.nextPage` | Local pages, range boundaries and page event |
| `pagination.previousPage` | Local pages, range boundaries and page event |
| `pagination.seek` | Local pages, range boundaries and page event · External page request keeps supplied records |
| `pagination.setPageSize` | Local pages, range boundaries and page event |
| `pinning.pinColumn` | Pin menu keyboard, click and unpin API |
| `rowEdit.flushDirtyRows` | Dirty rows, async save success, failure and retry |
| `rowEdit.getDirtyRows` | Dirty rows, async save success, failure and retry |
| `rowEdit.getErrorRows` | Dirty rows, async save success, failure and retry |
| `rowEdit.getMenuItems` | Dirty rows, async save success, failure and retry |
| `rowEdit.retryErroredRows` | Dirty rows, async save success, failure and retry |
| `rowEdit.setRowsClean` | Dirty rows, async save success, failure and retry |
| `rowEdit.setRowsDirty` | Dirty rows, async save success, failure and retry |
| `rowEdit.setSavePromise` | Dirty rows, async save success, failure and retry |
| `saveState.restore` | Select all, restrictions, batch events, clear and restore |
| `saveState.save` | Select all, restrictions, batch events, clear and restore |
| `selection.clearSelectedRows` | Select all, restrictions, batch events, clear and restore · Drag selection across rows and select all shortcut · Selection by key, visible index, filtered rows and single selection |
| `selection.getSelectAllState` | Selection commands, range and checkbox state |
| `selection.getSelectedCount` | Row checkbox, Shift range and modifier toggle · Select all, restrictions, batch events, clear and restore · Drag selection across rows and select all shortcut · Selection by key, visible index, filtered rows and single selection · Selection commands, range and checkbox state |
| `selection.getSelectedGridRows` | Selection by key, visible index, filtered rows and single selection |
| `selection.getSelectedRows` | Row checkbox, Shift range and modifier toggle · Select all, restrictions, batch events, clear and restore · Selection by key, visible index, filtered rows and single selection |
| `selection.getUnSelectedGridRows` | Selection by key, visible index, filtered rows and single selection |
| `selection.getUnSelectedRows` | Selection commands, range and checkbox state |
| `selection.selectAllRows` | Select all, restrictions, batch events, clear and restore |
| `selection.selectAllVisibleRows` | Selection by key, visible index, filtered rows and single selection |
| `selection.selectRow` | CSV selection, separators and suppressed columns · Selection by key, visible index, filtered rows and single selection |
| `selection.selectRowByKey` | Selection by key, visible index, filtered rows and single selection |
| `selection.selectRowByVisibleIndex` | Selection by key, visible index, filtered rows and single selection |
| `selection.setModifierKeysToMultiSelect` | Selection commands, range and checkbox state |
| `selection.setMultiSelect` | Selection by key, visible index, filtered rows and single selection |
| `selection.shiftSelectRow` | Selection commands, range and checkbox state |
| `selection.toggleRowSelection` | Selection commands, range and checkbox state |
| `selection.unSelectRow` | Selection commands, range and checkbox state |
| `selection.unSelectRowByKey` | Selection by key, visible index, filtered rows and single selection |
| `selection.unSelectRowByVisibleIndex` | Selection by key, visible index, filtered rows and single selection |
| `treeBase.collapseAllRows` | Filtered tree ancestors, transient expansion and collapse event |
| `treeBase.collapseRow` | Filtered tree ancestors, transient expansion and collapse event |
| `treeBase.expandAllRows` | Filtered tree ancestors, transient expansion and collapse event |
| `treeBase.expandRow` | Filtered tree ancestors, transient expansion and collapse event |
| `treeBase.getRowChildren` | Filtered tree ancestors, transient expansion and collapse event |
| `treeBase.toggleRowTreeState` | Filtered tree ancestors, transient expansion and collapse event |
| `treeView.getTreeView` | Filtered tree ancestors, transient expansion and collapse event |
| `treeView.setTreeView` | Filtered tree ancestors, transient expansion and collapse event |
| `validate.getErrorMessages` | Validation failure, messages and recovery |
| `validate.getFormattedErrors` | Custom validator errors, invalid rows and formatted feedback |
| `validate.getInvalidRows` | Custom validator errors, invalid rows and formatted feedback |
| `validate.getTitleFormattedErrors` | Custom validator errors, invalid rows and formatted feedback |
| `validate.isInvalid` | Validation failure, messages and recovery |
| `validate.runValidators` | Validation failure, messages and recovery · Custom validator errors, invalid rows and formatted feedback |
| `validate.setValidator` | Custom validator errors, invalid rows and formatted feedback |

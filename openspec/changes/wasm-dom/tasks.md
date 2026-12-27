## 1. Distribution

- [x] 1.1 Isolate the package, registration and dependencies from existing entry points.
- [x] 1.2 Pin assets built by the Rust repository and verify the checksums on every build.
- [x] 1.3 Include the package and lockfile in version sync and add an independent npm publish job.

## 2. Browser contract

- [x] 2.1 Bind scalar updates to one retained Rust grid per element.
- [x] 2.2 Preserve browser-owned cell templates and keep offscreen instances bounded.
- [x] 2.3 Test startup, load retries, concurrent registration and browser entry points.

## 3. Verification

- [x] 3.1 Install a packed tarball offline and test types, server import, dev and production assets.
- [x] 3.2 Run unit coverage and browser scenarios in Chrome, Firefox and WebKit.
- [x] 3.3 Verify simultaneous use of the existing and standalone grids in both load orders.
- [x] 3.4 Document supported features, physical scroll limits and package size.

## 4. Pages documentation

- [x] 4.1 Load the packaged renderer on demand from the Pages base path.
- [x] 4.2 Document the architecture, edit sequence and complete public API with a runnable example.
- [x] 4.3 Verify the built site, retries, custom cells, navigation, mobile layout and teardown in browsers.

## 5. Vanilla isolation and browser parity

- [x] 5.1 Remove the vanilla engine option and verify the direct TypeScript pipeline.
- [x] 5.2 Inventory the vanilla surface and run its browser scenarios on all three engines.
- [x] 5.3 Compare paired data, layout, styling and interactions including combinations.
- [x] 5.4 Sweep all 128 configurations of seven flags under sorting and compare full grid pixels.
- [x] 5.5 Verify drag selection, reverse traversal and deselection with filtering and sorting.
- [x] 5.6 Exercise CSV file handling and custom cells after import in the production example.
- [x] 5.7 Require direct browser calls for all registered vanilla methods and test event subscriptions separately.
- [x] 5.8 Compare checkbox focus, header toggles, keyboard and range selection with pinned columns, custom cells, filters, paging and CSV.
- [x] 5.9 Compare Unicode filtering, UTF-16 length constraints and changing validation titles across browsers.
- [x] 5.10 Verify first-seen nested groups, three tree levels, expanded detail appearance and application-decoded JSON with custom cells.
- [ ] 5.11 Close remaining feature and rendering gaps against vanilla.

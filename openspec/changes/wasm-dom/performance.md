# Standalone package measurements

## One million records in Chrome

The optional package used about half the renderer CPU time during steady scrolling and retained about 69 MiB less resident memory in this test. The standard grid reached its first populated frame about 142 ms sooner after module registration. Both maintained the same median frame cadence.

| Metric | Vanilla | Standalone WASM |
| --- | ---: | ---: |
| Browser assets, raw bytes | 445,778 | 1,126,830 |
| Browser assets, gzip bytes | 89,368 | 448,747 |
| Module ready, local assets | 10.2 ms | 16.3 ms |
| Bind and wait two animation frames | 371 ms | 513 ms |
| Renderer CPU during module load and binding | 940 ms | 742 ms |
| Additional renderer RSS after forced GC | 283 MiB | 214 MiB |
| Additional JS heap after forced GC | 228 MiB | 0.33 MiB |
| Renderer threads at rest across three processes, range | 63–66 | 64–65 |
| Initially mounted data rows | 18 | 20 |
| Renderer CPU over 90 scroll steps | 493 ms | 244 ms |
| Animation frame interval, median / p95 | 16.7 / 18.3 ms | 16.7 / 18.3 ms |
| Intervals over 25 ms in four runs | 0 / 360 | 0 / 360 |

These are medians of four runs per package in fresh headless Chrome 159.0.8154.113 instances on macOS with CPU profiling enabled. Run order alternated. The test retains the same million input records in JS for each package, measures a baseline after GC, then imports the local production assets from an in-memory route. Input generation and internet transfer are excluded. The WASM host sends four million scalar values. The browser loads one 80,196-byte module and one 1,046,634-byte binary.

Both grids have three 176 px columns, a 420 px viewport and 30 px rows. The script advances one logical row per animation frame, accounting for the WASM scrollbar's 16 million pixel cap. Both grids reached row 91 and then row 1,000,000. Frame intervals measure requestAnimationFrame cadence. They cannot establish that every frame reached the display. This workload has no custom cells. The separate integration test checks that an edited custom cell survives scrolling to the last order and back.

CPU is cumulative renderer process time summed across threads and can exceed wall time. RSS includes native allocations, WASM linear memory and shared pages. The JS heap measurement excludes linear memory. These process samples include other browser activity. They do not capture peak allocations or isolate threads created by the grid. macOS supplies RSS and thread samples through ps.

### Reproduce

From the repository root with development dependencies and Chrome installed, run the following. Omit GRID_PROFILE to skip writing the CPU profiles. Use WASM_FIRST=1 to reverse order.

```sh
npm run build:vanilla
npm run build:vanilla-wasm
cd projects/ui-grid-vanilla-wasm
GRID_PROFILE=/tmp/grid-a node test/compare-million.mjs
WASM_FIRST=1 GRID_PROFILE=/tmp/grid-b node test/compare-million.mjs
```

### Changes measured

The first four profiled runs showed vanilla traversing all records in detail measurement even on flat grids. Reusing the cached layout's expanded indices reduced median scroll CPU from 576 to 493 ms. Existing tests cover growth, collapse and remeasurement.

The WASM load profiles showed repeated frame scheduling checks during scalar binding. Checking for an existing scheduled frame before reading DOM connectivity reduced median binding time from 588 to 513 ms. The two sets of scroll CPU samples for WASM overlapped at 205–226 and 212–250 ms. Its median rose from 222 to 244 ms. No scroll speedup is attributed to this change. The largest remaining load samples were in WebAssembly and its call boundary. Memoizing the unique row keys and labels would retain a second copy of high-cardinality data.

## Package size and shorter interaction probe

The standalone Rust target enables the regex features its filters use. Default core consumers keep the full feature set. Compared with the prior package commit `e4ba7ad5`, the binary shrank from 1,266,434 to 1,046,634 bytes. Gzip sizes are 430,746 bytes for the renderer and 18,001 for the host. The package test packs the output, installs offline and rejects archives of 520,000 bytes or larger. The 453,838-byte npm archive contains one binary and installs no additional runtime dependencies.

Run `npm run test:vanilla-wasm` at the root. The instrumented integration probe used 10,000 rows, a 400 px viewport and forced layout with the same host and each binary. These are individual local observations, without CI timing assertions.

| Operation | Previous median / p95 | Updated median / p95 |
| --- | ---: | ---: |
| Update a visible cell | 0.1 / 0.1 ms | 0.1 / 0.2 ms |
| Scroll one row | 0.1 / 0.2 ms | 0.1 / 0.2 ms |
| Sort | 0.5 / 0.6 ms | 0.5 / 0.6 ms |
| Filter | 0.8 / 0.9 ms | 0.9 / 1.0 ms |

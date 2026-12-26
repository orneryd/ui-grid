# Standalone package measurements

The package test packs the built output, checks the contents and installs it in an empty directory offline. It rejects a compressed tarball of 520,000 bytes or larger. Run `npm run test:vanilla-wasm` from the root after installing the package's development dependencies and browsers.

## Distribution size

| Asset | Local size (Node 26.12.1, macOS) |
| --- | ---: |
| Original release build of the renderer, before size tuning | 1,511,949 bytes |
| Size-optimized renderer | 1,235,101 bytes |
| Renderer with gzip | 465,917 bytes |
| JavaScript host and bindings with gzip | 9,085 bytes |
| npm tarball, including declarations and notices | 478,737 bytes |

The Ubuntu CI job on Node 26.4.0 packed the same 1,273,621 unpacked bytes into 498,673 bytes. Compressed sizes depend on the compression implementation.

The binary is about 18% smaller than the initial build. The npm archive contains one binary and installs no additional runtime packages. HTTP transfer sizes depend on server compression. Vite development and production both requested one binary under a nested base path.

## Local Chrome probe

The instrumented host in `test/integration.mjs` used 10,000 rows, a 400-pixel viewport and forced layout. One headless Chrome run recorded the following times. These are observations from one machine, with no timing assertions in CI.

| Operation | Median | p95 |
| --- | ---: | ---: |
| Update a visible cell | 0.1 ms | 0.1 ms |
| Scroll one row | 0.1 ms | 0.2 ms |
| Sort | 0.4 ms | 0.5 ms |
| Filter | 0.7 ms | 0.8 ms |

Set `GRID_PROFILE` to a file path to save the Chrome CPU profile. The [browser matrix](browser-matrix.md) separately checks navigation at one million rows. The progressive demo checks the final order and preservation of a custom cell on return. Those are reachability and identity checks. The timings above do not measure million-row paint, network latency or memory pressure.

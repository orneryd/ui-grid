# Standalone WASM grid

## Why

Applications that only need the scalar web component should be able to install one package. Adding a renderer switch to the existing vanilla package would couple every wrapper to a second engine and its asset lifecycle.

## What changes

- Ship `@ornery/ui-grid-vanilla-wasm` and register `<ui-grid-wasm>` independently. Remove the experimental vanilla mount option. Route the standard element to the TypeScript entry of core.
- Bundle the browser host with the generated bindings and serve one adjacent binary. Pin the renderer from `orneryd/uiGrid` by revision and checksum. Keep Rust builds and crate publishing in that repository.
- Document scalar updates, projection and behavior differences. Test the published shape, asset loading, browser interactions and virtualized navigation.
- Include this package in release metadata and publish it with its own npm job.

## Impact

Only applications that install the new package load its code. Consumers must serve the binary with the host or provide a URL. There is no automatic conversion of GridOptions or framework templates.

## Documentation

Publish the real standalone build under the documentation site's base path. The WASM guide loads it only when opened and pairs a live grid with a runnable, framework-free example and component diagrams.

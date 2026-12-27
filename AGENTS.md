# UI Grid — Agent Instructions

Web data grid with a framework-neutral TypeScript core, Angular, React, SolidJS, and a vanilla web component. The standard grid uses the TypeScript entry of core. The standalone grid includes its own compiled renderer.

## Architecture

```
projects/ui-grid-core/     Pure TypeScript engine (pipeline, sorting, filtering, grouping, etc.)
projects/ui-grid-vanilla/  <ui-grid-element> custom element — the rendering engine
projects/ui-grid-vanilla-wasm/  <ui-grid-wasm> standalone browser host and pinned renderer
projects/ui-grid-react/    React wrapper (mounts vanilla element, projects via portals)
projects/ui-grid-solid/    SolidJS wrapper (mounts vanilla element, projects via Solid roots)
projects/ui-grid/          Angular wrapper (mounts vanilla element, projects via ng-template)
src/app/                   Angular demo/docs application
```

The standard wrappers share the vanilla renderer. The independent `<ui-grid-wasm>` element renders through Rust. Angular and React wrappers mount `<ui-grid-element>` and project framework templates into it via `setFrameworkRenderedSlots()` + `cellSlotsChanged` events.

## Build Commands

```bash
npm start                    # Dev server (Angular demo app) at localhost:4200
npm run build                # Full production build (wasm + react + vanilla + angular app)
npm run build:core           # Build @ornery/ui-grid-core (tsup)
npm run build:library        # Build core + vanilla + Angular library (ng-packagr)
npm run build:pages          # GitHub Pages production build, including standalone WASM
npm run test:parity         # After building both grids, compare their browser output
npm run test:pages           # Exercise built docs after installing package test dependencies and browsers
npm run test:vanilla-wasm    # Independent package, coverage and browser verification
npm test                     # Angular, core, React and vanilla tests
npm run test:release         # Smoke test all six packed packages after build, build:library and build:solid
npm run test:coverage        # Combined coverage including Solid and the standalone WASM host
npm run test:angular         # Angular tests (vitest via ng)
npm run test:react           # React tests (vitest)
npm run build:solid          # Build core + vanilla + SolidJS adapter
npm run test:solid           # SolidJS, SSR, hydration, package, and example tests
npm run test:vanilla         # Vanilla tests (vitest)
npm run prepare:wasm         # Materialize the pinned WASM npm package into dist/
```

## Package Dependencies (build order)

1. `@ornery/ui-grid-core` — no internal deps
2. `@ornery/ui-grid-vanilla` — depends on core
3. `@ornery/ui-grid-react` — depends on core + vanilla
4. `@ornery/ui-grid-solid` — depends on core + vanilla
5. `@ornery/ui-grid` (Angular) — depends on core + vanilla

The standalone `projects/ui-grid-vanilla-wasm` package builds independently. The Pages app loads its browser assets only on the WASM guide. Keep the existing five packages independent of it.

Always build in this order. The `build:library` script handles this automatically.

## Coding Conventions

- TypeScript strict mode everywhere
- No comments unless explaining a non-obvious "why"
- No default exports — use named exports
- Grid options use the `GridOptions` interface; columns use `GridColumnDef`
- Row identity: `rowIdentity: (row) => String(row['id'])`
- Feature flags: `enable*` boolean options (e.g., `enableSorting`, `enableFiltering`)
- All user-facing strings go through the i18n label system (`resolveGridLabels`)
- CSS custom properties prefixed `--ui-grid-*`
- Shadow DOM encapsulation — never pierce from outside

## State Management in the Controller

The `VanillaGridController` owns all mutable grid state. Key rule: `setOptions()` must NOT clobber interactive state. It tracks `lastOptions*` values and only applies declarative state (grouping, pinning, scroll directions) when the consumer's value structurally changed from the previous pass.

Interactive state that survives `setOptions`: sort, filters, expanded rows, selection, pagination, cell navigation, column widths, column order.

## Testing

- Unit tests: vitest for all JS/TS packages
- Test files: `*.test.ts` / `*.test.tsx` colocated with source
- Shadow DOM testing: query via `el.shadowRoot.querySelector()`
- jsdom lacks `adoptedStyleSheets` — polyfilled in test-setup files
- The standard element uses `@ornery/ui-grid-core/typescript` by default. Its legacy registration helper explicitly opts it into the separate core bridge; unrelated core registrations do not switch it. The standalone package verifies its own compiled assets against `vendor/manifest.json`. See `docs/wasm.md` for the two contracts.

## Do NOT

- Add Angular Elements references — that build target was removed
- Import from `dist/` paths within the monorepo during development (use tsconfig path mappings)
- Use `zone.runOutsideAngular` for event handlers that create Angular views (they need zone for CD)
- Call `setFrameworkRenderedSlots` on every options update — only when template columns structurally change
- Skip `frameworkSlots.flush()` after rendering new DOM that contains slot placeholders
- Add `node_modules/`, `dist/`, or `.angular/cache/` to commits
- Add Rust source, Cargo manifests, or Rust toolchain steps; those belong in `orneryd/uiGrid`

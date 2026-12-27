## ADDED Requirements

### Requirement: Scalar update boundary

The host and engine SHALL reject non-scalar cell data. The renderer SHALL retain independent state for each grid.

#### Scenario: Invalid update

- **WHEN** an array, object, non-finite number, undefined, function or element is supplied as a cell value
- **THEN** the update fails before changing stored data

#### Scenario: Batched edits

- **WHEN** the host writes several bindings synchronously
- **THEN** the next frame reflects all writes and a subsequent unchanged render returns an empty string

### Requirement: Rust-owned presentation state

Rust SHALL compute the displayed items, virtual range, accessible state, CSS rules and complete shadow frame.

#### Scenario: Scroll a variable-height grid

- **WHEN** an expanded row with a measured height scrolls out of view
- **THEN** the calculated spacer retains its contribution to the total height

### Requirement: Browser-owned custom cells

The host SHALL keep templates, their instances and listeners in the browser.

#### Scenario: Retained element

- **WHEN** a cell is edited, sorted away and returned within the retention limit
- **THEN** the same element receives the new value with its local state intact and no template source crosses the boundary

#### Scenario: Eviction

- **WHEN** more than 64 template instances are offscreen
- **THEN** the host bounds the cache and recreates an evicted cell from the current value when visible
- **AND** caller-supplied directly slotted elements remain connected

### Requirement: Independent browser package

The standalone npm package SHALL ship a complete host and one renderer with no runtime package dependencies. Installing or registering the package SHALL leave the existing vanilla grid intact.

#### Scenario: Upgrade on demand

- **WHEN** two consumers register the grid concurrently on a page with declarative markup
- **THEN** one binary download upgrades the existing markup and each grid receives independent state
- **AND** the existing vanilla component keeps its registration

#### Scenario: Retry after a failed download

- **WHEN** the renderer cannot be loaded
- **THEN** registration rejects without claiming the grid element
- **AND** a later registration with a working URL succeeds

### Requirement: Interactive Pages guide

The documentation SHALL demonstrate the standalone renderer and explain the component boundary, available actions and lifecycle.

#### Scenario: Visit the deployed example

- **WHEN** a visitor opens the WASM guide under the project base path
- **THEN** the guide loads the bundled module and binary on demand and shows an interactive grid
- **AND** the visitor can change a custom cell, load a million rows, follow the architecture diagrams and run the complete example independently

#### Scenario: Leave the demo during a load

- **WHEN** the visitor navigates away before the last batch
- **THEN** the demo stops ingesting rows and releases its grid

### Requirement: Independent vanilla renderer

The standard web component SHALL depend on the TypeScript pipeline and operate independently of WebAssembly.

#### Scenario: Load the vanilla package alone

- **WHEN** the standard grid is installed, built and mounted
- **THEN** its declarations and browser, CommonJS and ESM dependency graphs exclude the WASM engine
- **AND** a separate direct core consumer selecting a different engine cannot change the standard grid pipeline

### Requirement: Observable browser parity

The two browser packages SHALL show the same values, layout, styling and interaction results in the paired scenarios. Internal markup may differ.

#### Scenario: Compare a combination of enabled features

- **WHEN** both grids use the same dataset, dimensions, options and actions
- **THEN** the expected records and visible selection match
- **AND** visual cases compare the complete unmasked grid at the same browser coordinates with zero differing pixels

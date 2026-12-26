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

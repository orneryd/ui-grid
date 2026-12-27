import { registerLegacyCore, type UiGridRustWebModule } from './compat-core';
import type { GridOptions } from '@ornery/ui-grid-core/typescript';

import {
  defineStandaloneUiGridElement,
  type VanillaUiGridElement,
} from './ui-grid-standalone.element';
export {
  createVanillaGridController,
  type GridControllerSnapshot,
  type GridSaveState,
  type VanillaGridController,
} from './grid-controller';
export {
  defineStandaloneUiGridElement,
  UiGridStandaloneElement,
  type VanillaUiGridElement,
  type UiGridControlIconKey,
  type UiGridIconDefinition,
  type UiGridIconOverrides,
  type FrameworkRenderedSlotsConfig,
  type FrameworkCellSlot,
  type FrameworkHeaderSlot,
  type FrameworkFilterSlot,
  type FrameworkGroupRowSlot,
  type FrameworkExpandableRowSlot,
  type FrameworkEmptyStateSlot,
  type FrameworkSlotDelta,
} from './ui-grid-standalone.element';

export { UIGridTemplate } from './components/grid-template';
export type { GridOptions, UiGridApi } from '@ornery/ui-grid-core/typescript';

export type { UiGridRustWebModule } from './compat-core';

/** Initialize and register the optional legacy core bridge. */
export async function registerVanillaUiGridRustModule(
  module: UiGridRustWebModule,
  input?: unknown,
): Promise<void> {
  await registerLegacyCore(module, input);
}

export { defineStandaloneUiGridElement as defineUiGridElement };

export async function mountVanillaUiGrid(
  target: Element,
  options: GridOptions,
  moduleOrTag?: UiGridRustWebModule | string,
  legacyTagName?: string,
): Promise<VanillaUiGridElement> {
  if (moduleOrTag && typeof moduleOrTag !== 'string') {
    try {
      await registerVanillaUiGridRustModule(moduleOrTag);
    } catch {
      // The existing mount API falls back to TypeScript when initialization fails.
    }
  }
  const tagName = typeof moduleOrTag === 'string' ? moduleOrTag : legacyTagName ?? 'ui-grid-element';
  await defineStandaloneUiGridElement(tagName);

  const grid = document.createElement(tagName) as VanillaUiGridElement;
  grid.options = options;
  target.replaceChildren(grid);
  return grid;
}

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

export { defineStandaloneUiGridElement as defineUiGridElement };

export async function mountVanillaUiGrid(
  target: Element,
  options: GridOptions,
  ...tag: [tagName?: string] | [unused: undefined, tagName: string]
): Promise<VanillaUiGridElement> {
  // Older callers passed an empty third argument to customize the tag.
  const tagName = tag[0] ?? tag[1] ?? 'ui-grid-element';
  await defineStandaloneUiGridElement(tagName);

  const grid = document.createElement(tagName) as VanillaUiGridElement;
  grid.options = options;
  target.replaceChildren(grid);
  return grid;
}

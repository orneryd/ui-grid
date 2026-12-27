import * as typescript from '@ornery/ui-grid-core/typescript';
import * as core from '@ornery/ui-grid-core';

export * from '@ornery/ui-grid-core/typescript';

// The npm and standalone browser entries may be loaded together on one page.
// Share only the explicit opt-in, not unrelated core registrations.
const stateKey = Symbol.for('@ornery/ui-grid-vanilla/legacy-core/v1');
const globalRegistry = globalThis as typeof globalThis & { [key: symbol]: unknown };
const state = (globalRegistry[stateKey] ??= {}) as { core?: typeof core };

export interface UiGridRustWebModule {
  default(input?: unknown): Promise<unknown>;
}

export async function registerLegacyCore(module: UiGridRustWebModule, input?: unknown): Promise<void> {
  await module.default(input);
  core.registerUiGridWasmEngineFromModule(module);
  state.core = core;
}

export const buildGridPipeline: typeof typescript.buildGridPipeline = (context) =>
  state.core ? state.core.defaultGridEngine.buildPipeline(context) : typescript.buildGridPipeline(context);

export const buildInitialPinnedState: typeof typescript.buildInitialPinnedState = (...args) =>
  (state.core ?? typescript).buildInitialPinnedState(...args);

export const completeInfiniteScrollDataLoad: typeof typescript.completeInfiniteScrollDataLoad = (...args) =>
  (state.core ?? typescript).completeInfiniteScrollDataLoad(...args);

export const computePinnedOffset: typeof typescript.computePinnedOffset = (...args) =>
  (state.core ?? typescript).computePinnedOffset(...args);

export const findNextGridCell: typeof typescript.findNextGridCell = (...args) =>
  (state.core ?? typescript).findNextGridCell(...args);

export const gridColumnWidth: typeof typescript.gridColumnWidth = (...args) =>
  (state.core ?? typescript).gridColumnWidth(...args);

export const gridEditorInputType: typeof typescript.gridEditorInputType = (...args) =>
  (state.core ?? typescript).gridEditorInputType(...args);

export const gridTreeToggleLabel: typeof typescript.gridTreeToggleLabel = (...args) =>
  (state.core ?? typescript).gridTreeToggleLabel(...args);

export const headerLabel: typeof typescript.headerLabel = (...args) =>
  (state.core ?? typescript).headerLabel(...args);

export const maybeRequestInfiniteScrollData: typeof typescript.maybeRequestInfiniteScrollData = (...args) =>
  (state.core ?? typescript).maybeRequestInfiniteScrollData(...args);

export const parseGridEditedValue: typeof typescript.parseGridEditedValue = (...args) =>
  (state.core ?? typescript).parseGridEditedValue(...args);

export const resetInfiniteScrollState: typeof typescript.resetInfiniteScrollState = (...args) =>
  (state.core ?? typescript).resetInfiniteScrollState(...args);

export const resolveGridLabels: typeof typescript.resolveGridLabels = (...args) =>
  (state.core ?? typescript).resolveGridLabels(...args);

export const sanitizeDownloadFilename: typeof typescript.sanitizeDownloadFilename = (...args) =>
  (state.core ?? typescript).sanitizeDownloadFilename(...args);

export const saveInfiniteScrollPercentage: typeof typescript.saveInfiniteScrollPercentage = (...args) =>
  (state.core ?? typescript).saveInfiniteScrollPercentage(...args);

export const setInfiniteScrollDirectionsState: typeof typescript.setInfiniteScrollDirectionsState = (...args) =>
  (state.core ?? typescript).setInfiniteScrollDirectionsState(...args);

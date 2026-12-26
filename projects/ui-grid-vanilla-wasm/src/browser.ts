import { registerWasmGrid } from './index.js';
export type { Scalar, WasmGridElement } from './index.js';

/** Resolves after the browser has upgraded declarative grid elements. */
export const ready = registerWasmGrid();

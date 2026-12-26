/* tslint:disable */
/* eslint-disable */
export type Scalar = string | number | boolean | null;


export class DomGrid {
    free(): void;
    [Symbol.dispose](): void;
    cell(action: string, row: string, column: string, value: Scalar): void;
    editor(action: string, row: string, column: string, value: Scalar): void;
    exportCsv(): string;
    filter(action: string, row: string, column: string, value: Scalar): void;
    group(action: string, row: string, column: string, value: Scalar): void;
    header(action: string, row: string, column: string, value: Scalar): void;
    constructor();
    pager(action: string, row: string, column: string, value: Scalar): void;
    /**
     * Stream a row as its key followed by one scalar per column in definition order.
     * No partial row is visible to render. Send clear to discard all rows.
     */
    push(value: Scalar): void;
    render(top: number, height: number): string;
    row(action: string, row: string, column: string, value: Scalar): void;
    /**
     * Apply one binding or interaction. Coalesce writes before render().
     */
    set(op: string, key: string, field: string, value: Scalar): void;
    template(action: string, row: string, column: string, value: Scalar): void;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_domgrid_free: (a: number, b: number) => void;
    readonly domgrid_cell: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: any) => [number, number];
    readonly domgrid_editor: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: any) => [number, number];
    readonly domgrid_exportCsv: (a: number) => [number, number];
    readonly domgrid_filter: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: any) => [number, number];
    readonly domgrid_group: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: any) => [number, number];
    readonly domgrid_header: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: any) => [number, number];
    readonly domgrid_new: () => number;
    readonly domgrid_pager: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: any) => [number, number];
    readonly domgrid_push: (a: number, b: any) => [number, number];
    readonly domgrid_render: (a: number, b: number, c: number) => [number, number, number, number];
    readonly domgrid_row: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: any) => [number, number];
    readonly domgrid_set: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: any) => [number, number];
    readonly domgrid_template: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: any) => [number, number];
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;

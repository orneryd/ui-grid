import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountVanillaUiGrid, type UiGridApi } from './index';

describe('standalone file picker integration', () => {
  afterEach(() => { document.body.replaceChildren(); vi.restoreAllMocks(); });

  it('opens one reusable picker and imports the selected CSV file', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const receive = vi.fn();
    let api: UiGridApi | undefined;
    const grid = await mountVanillaUiGrid(host, {
      id: 'import-picker-grid', data: [], columnDefs: [{ name: 'id' }, { name: 'name' }],
      importerDataAddCallback: receive,
      onRegisterApi: value => { api = value as UiGridApi; },
    }, undefined, 'coverage-import-picker');
    const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
    expect(api).toBeDefined();
    api!.importer.importAFile();
    const picker = grid.querySelector<HTMLInputElement>('input[type=file]')!;
    expect(picker).not.toBeNull();
    expect(picker.accept).toContain('.csv');
    expect(click).toHaveBeenCalledTimes(1);
    const file = new File(['id,name\n1,Alpha'], 'rows.csv', { type: 'text/csv' });
    Object.defineProperty(picker, 'files', { configurable: true, value: [file] });
    picker.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(receive).toHaveBeenCalledWith([{ id: '1', name: 'Alpha' }]));
    api!.importer.importAFile();
    expect(grid.querySelectorAll('input[type=file]')).toHaveLength(1);
    expect(click).toHaveBeenCalledTimes(2);
  });
});

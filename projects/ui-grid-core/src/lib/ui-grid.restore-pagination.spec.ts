import { describe, expect, it, vi } from 'vitest';
import type { UiGridApi } from './grid.api';
import { restoreGridStateCommand, type GridRestoreCommandAccess } from './ui-grid.commands';

describe('restore pagination events', () => {
  it('reports a page-size-only restore with the current page and new size', () => {
    const changed = vi.fn();
    const api = { pagination: { getPage: () => 3, raise: { paginationChanged: changed } } } as unknown as UiGridApi;
    const access = {
      setPageSize: vi.fn(), getEffectivePageSize: () => 10,
    } as unknown as GridRestoreCommandAccess;
    restoreGridStateCommand(api, { pageSize: 25 }, access);
    expect(access.setPageSize).toHaveBeenCalledWith(25);
    expect(changed).toHaveBeenCalledWith(3, 25);
  });
});

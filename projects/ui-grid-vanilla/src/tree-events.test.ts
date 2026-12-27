import { describe, expect, it } from 'vitest';
import type { UiGridApi } from '@ornery/ui-grid-core/typescript';
import { createVanillaGridController } from './grid-controller';

describe('tree API events', () => {
  it('notifies listeners when a row is expanded and collapsed explicitly', () => {
    let api!: UiGridApi;
    const controller = createVanillaGridController({
      id: 'tree-events', data: [{ id: 'parent', children: [{ id: 'child' }] }],
      columnDefs: [{ name: 'id' }], enableTreeView: true,
      rowIdentity: row => String(row['id']), onRegisterApi: registered => { api = registered as UiGridApi; },
    });
    const events: string[] = [];
    api.treeBase.on.rowExpanded(row => events.push(`expanded:${row.id}`));
    api.treeBase.on.rowCollapsed(row => events.push(`collapsed:${row.id}`));
    api.treeBase.expandRow('parent');
    api.treeBase.collapseRow('parent');
    expect(events).toEqual(['expanded:parent', 'collapsed:parent']);
    expect(controller.getState().expandedTreeRows).toEqual({});
  });
});

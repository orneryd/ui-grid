import { describe, expect, it, vi } from 'vitest';
import { Window } from 'happy-dom';
import { DEFAULT_GRID_LABELS } from '@ornery/ui-grid-core/typescript';
import { FrameworkSlotBridge } from './framework-slots';

describe('framework slot events across document realms', () => {
  it('constructs slot events in the host document realm', () => {
    const other = new Window();
    const host = other.document.createElement('div');
    const bridge = new FrameworkSlotBridge(host as unknown as EventTarget);
    const received: Event[] = [];
    host.addEventListener('headerSlotsChanged', event => received.push(event as unknown as Event));
    host.addEventListener('emptyStateSlotsChanged', event => received.push(event as unknown as Event));
    bridge.stageHeader({ name: 'name' });
    bridge.stageEmptyState('Empty', 'No rows', DEFAULT_GRID_LABELS);
    vi.stubGlobal('CustomEvent', class ForeignCustomEvent {});
    try {
      expect(() => bridge.flush()).not.toThrow();
    } finally {
      vi.unstubAllGlobals();
    }
    expect(received).toHaveLength(2);
    expect((received[0] as CustomEvent).detail.added[0].columnName).toBe('name');
    expect((received[1] as CustomEvent).detail.added[0].heading).toBe('Empty');
  });
});

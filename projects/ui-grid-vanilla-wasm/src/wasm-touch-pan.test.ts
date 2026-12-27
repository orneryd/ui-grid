import { afterEach, describe, expect, it, vi } from 'vitest';
import { bindTouchPan, needsTouchPan } from './wasm-touch-pan';

type Point = { identifier: number; clientX: number; clientY: number };
const point = (identifier: number, clientX: number, clientY: number): Point => ({
  identifier,
  clientX,
  clientY,
});
function send(
  view: HTMLElement,
  type: string,
  touches: Point[],
  changedTouches: Point[] = touches,
): Event {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperties(event, {
    touches: { value: touches },
    changedTouches: { value: changedTouches },
  });
  view.dispatchEvent(event);
  return event;
}
afterEach(() => vi.restoreAllMocks());

describe('iOS touch scrolling', () => {
  it('limits the workaround to iOS and desktop-mode iPad', () => {
    expect(needsTouchPan('iPhone Safari', 'iPhone', 5)).toBe(true);
    expect(needsTouchPan('iPad Safari', 'iPad', 5)).toBe(true);
    expect(needsTouchPan('Mac Safari', 'MacIntel', 5)).toBe(true);
    expect(needsTouchPan('Mac Safari', 'MacIntel', 0)).toBe(false);
    expect(needsTouchPan('Android Chrome', 'Linux', 5)).toBe(false);
  });

  it('pans in both axes and applies bounded momentum without cancelling taps', () => {
    const view = document.createElement('div');
    view.style.touchAction = 'auto';
    view.scrollTop = 100;
    view.scrollLeft = 100;
    let callback: FrameRequestCallback | undefined;
    const request = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((fn) => {
      callback = fn;
      return 17;
    });
    const cancel = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
    let time = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => {
      time += 20;
      return time;
    });
    const release = bindTouchPan(view);
    expect(view.style.touchAction).toBe('pinch-zoom');
    send(view, 'touchstart', [point(1, 100, 100)]);
    const small = send(view, 'touchmove', [point(1, 98, 99)]);
    expect(small.defaultPrevented).toBe(false);
    const drag = send(view, 'touchmove', [point(1, 70, 60)]);
    expect(drag.defaultPrevented).toBe(true);
    expect([view.scrollLeft, view.scrollTop]).toEqual([130, 140]);
    send(view, 'touchend', [], [point(1, 70, 60)]);
    expect(request).toHaveBeenCalledOnce();
    expect(callback).toBeDefined();
    callback!(time + 16);
    expect(view.scrollLeft).toBeGreaterThan(130);
    expect(view.scrollTop).toBeGreaterThan(140);
    release();
    expect(cancel).toHaveBeenCalled();
    expect(view.style.touchAction).toBe('auto');
    const before = view.scrollTop;
    send(view, 'touchstart', [point(2, 0, 100)]);
    send(view, 'touchmove', [point(2, 0, 0)]);
    expect(view.scrollTop).toBe(before);
  });

  it('leaves multi-touch available for zoom and does not fling cancelled gestures', () => {
    const view = document.createElement('div');
    const request = vi.spyOn(window, 'requestAnimationFrame');
    const release = bindTouchPan(view);
    send(view, 'touchstart', [point(1, 100, 100)]);
    send(view, 'touchstart', [point(1, 100, 100), point(2, 120, 100)], [point(2, 120, 100)]);
    const pinch = send(view, 'touchmove', [point(1, 80, 80), point(2, 140, 120)]);
    expect(pinch.defaultPrevented).toBe(false);
    expect([view.scrollLeft, view.scrollTop]).toEqual([0, 0]);
    send(view, 'touchstart', [point(3, 0, 100)]);
    send(view, 'touchmove', [point(3, 0, 70)]);
    send(view, 'touchcancel', [], [point(3, 0, 70)]);
    expect(request).not.toHaveBeenCalled();
    release();
  });
});

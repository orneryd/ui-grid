import { expect, it, vi } from 'vitest';
import { bindSelection } from './wasm-selection';

it('starts on a row crossing, suppresses the drag click and releases on disconnect', () => {
  const root = document.createElement('div').attachShadow({ mode: 'open' });
  root.innerHTML = ['a', 'b', 'c']
    .map(
      (id) =>
        `<div data-row="${id}"><ui-grid-wasm-cell data-col="name"><input></ui-grid-wasm-cell></div>`,
    )
    .join('');
  const cells = root.querySelectorAll('ui-grid-wasm-cell');
  const paint = vi.fn();
  const reset = bindSelection(root, paint);
  const send = (n: number, type: string, init: MouseEventInit = {}) =>
    cells[n].dispatchEvent(
      new MouseEvent(type, { bubbles: true, cancelable: true, buttons: 1, detail: 1, ...init }),
    );
  for (const init of [{ button: 2 }, { shiftKey: true }, { ctrlKey: true }, { metaKey: true }]) {
    send(0, 'mousedown', init);
    send(1, 'mousemove');
  }
  root.querySelector('input')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  send(2, 'mousemove');
  send(0, 'mousedown');
  send(0, 'mousemove');
  send(1, 'mousemove', { buttons: 0 });
  send(2, 'mousemove');
  expect(paint).not.toHaveBeenCalled();

  send(0, 'mousedown');
  send(1, 'mousemove');
  send(1, 'mousemove');
  send(2, 'mousemove');
  send(0, 'mousemove');
  send(0, 'mouseup');
  expect(send(0, 'click')).toBe(false);
  expect(send(0, 'click')).toBe(true);
  send(2, 'mousedown');
  reset();
  send(0, 'mousemove');
  expect(paint.mock.calls).toEqual([
    ['a', 'name', true],
    ['b', '', false],
    ['c', '', false],
    ['a', '', false],
  ]);
});

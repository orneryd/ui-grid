import { describe, expect, it, vi } from 'vitest';
import { bindHeaders } from './wasm-header';

function setup() {
  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = ['name', 'score']
    .map(
      (col) => `<div class="header-cell" data-col="${col}" draggable="true">
 <div class="pin-control"><button class="pin-trigger" data-action="pin-trigger"></button>
 <div class="pin-menu" inert><button class="pin-menu-action" data-action="pin-left"></button><button class="pin-menu-action" data-action="pin-right"></button></div></div></div>`,
    )
    .join('');
  const commit = vi.fn();
  bindHeaders(root, commit);
  document.body.append(host);
  return { root, host, commit };
}
describe('header controls', () => {
  it('moves focus within the menu and closes on Escape, blur, pin and unpin', () => {
    const { host, root, commit } = setup();
    try {
      const [trigger, left, right, next] = root.querySelectorAll('button');
      const key = (key: string) =>
        root.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      trigger.click();
      expect(root.activeElement).toBe(left);
      expect(
        left.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })),
      ).toBe(false);
      for (const [k, expected] of [
        ['End', right],
        ['Home', left],
        ['ArrowDown', right],
        ['ArrowRight', left],
        ['ArrowUp', right],
        ['ArrowLeft', left],
        ['a', left],
        ['Escape', trigger],
      ] as const) {
        key(k);
        expect(root.activeElement).toBe(expected);
      }
      expect(trigger.getAttribute('aria-expanded')).toBe('false');
      trigger.click();
      next.focus();
      expect(trigger.getAttribute('aria-expanded')).toBe('false');
      trigger.click();
      right.click();
      trigger.click();
      left.click();
      trigger.dataset.action = 'unpin';
      trigger.click();
      expect(commit.mock.calls).toEqual([
        ['pin', 'name', 'right'],
        ['pin', 'name', 'left'],
        ['pin', 'name', 'none'],
      ]);
    } finally {
      host.remove();
    }
  });
  it('ignores unrelated drags, clears feedback and forwards the two column keys', () => {
    const { host, root, commit } = setup();
    try {
      const [a, b] = root.querySelectorAll<HTMLElement>('.header-cell');
      const dataTransfer = new DataTransfer();
      const drag = (target: HTMLElement, type: string, relatedTarget?: Node) => {
        const event = new DragEvent(type, { bubbles: true, cancelable: true });
        // happy-dom does not apply DragEventInit to these fields.
        Object.defineProperties(event, {
          dataTransfer: { value: dataTransfer },
          relatedTarget: { value: relatedTarget },
        });
        return target.dispatchEvent(event);
      };
      drag(b, 'drop');
      drag(a, 'dragstart');
      drag(a, 'dragover');
      expect(drag(b, 'dragover')).toBe(false);
      expect(dataTransfer.getData('text/plain')).toBe('name');
      drag(b, 'dragleave', b.firstChild!);
      expect(b.classList.contains('is-drag-target')).toBe(true);
      drag(b, 'dragleave');
      expect(b.classList.contains('is-drag-target')).toBe(false);
      drag(b, 'dragover');
      drag(b, 'drop');
      drag(a, 'dragend');
      expect(commit.mock.calls).toEqual([['drop', 'name', 'score']]);
      expect(root.querySelector('.is-dragging,.is-drag-target')).toBeNull();
    } finally {
      host.remove();
    }
  });
});

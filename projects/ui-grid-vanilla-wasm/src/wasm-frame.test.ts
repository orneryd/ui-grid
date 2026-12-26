import { describe, expect, it } from 'vitest';
import { Frame } from './wasm-frame';

function row(key: string, value = key) {
  return `<ui-grid-wasm-row data-key="row-${key}" data-row="${key}"><ui-grid-wasm-cell><input value="${value}"></ui-grid-wasm-cell></ui-grid-wasm-row>`;
}
function frame(rows: string, offset = 0, title = 'Grid') {
  return `<div><style data-window="">.before{height:${offset}px}</style><header>${title}</header><div class="viewport"><div class="before" aria-hidden="true"></div>${rows}<div class="after" aria-hidden="true"></div></div></div>`;
}

describe('WASM frame reconciliation', () => {
  it('retains unchanged controls across edits, window changes and a new header', () => {
    const root = document.createElement('div').attachShadow({ mode: 'open' });
    const dom = new Frame();
    dom.update(root, frame(row('a') + row('b') + row('c')));
    const input = root.querySelector<HTMLInputElement>('[data-row=b] input')!;
    input.value = 'in progress';
    dom.update(root, frame(row('b') + row('c', 'new') + row('d'), 40));
    expect(root.querySelector('input')).toBe(input);
    expect(input.value).toBe('in progress');
    expect(root.querySelector('style')!.textContent).toBe('.before{height:40px}');
    expect(root.querySelector<HTMLInputElement>('[data-row=c] input')!.value).toBe('new');
    expect(root.querySelector('[data-row=a]')).toBeNull();
    dom.update(root, frame(row('c', 'new') + row('b') + row('d'), 40));
    expect(root.querySelector('[data-row=b] input')).toBe(input);
    expect(root.querySelector('input')!.value).toBe('new');
    dom.update(root, frame(row('c', 'new') + row('b') + row('d'), 40, 'Changed'));
    expect(root.querySelector('header')!.textContent).toBe('Changed');
    dom.clear();
    dom.update(root, frame('<div data-detail="c">detail</div>'));
    expect(root.querySelector('[data-detail]')!.textContent).toBe('detail');
  });
  it('renders complete frames with escaped data, empty and non-row bodies', () => {
    const root = document.createElement('div').attachShadow({ mode: 'open' });
    const dom = new Frame();
    for (const body of [
      '',
      row('a&amp;b', '&lt;/ui-grid-wasm-row&gt;'),
      '<div>group</div>',
      row('end'),
    ]) {
      const html = frame(body);
      dom.update(root, html);
      const reference = document.createElement('div');
      reference.innerHTML = html;
      expect(root.firstElementChild!.isEqualNode(reference.firstElementChild)).toBe(true);
    }
  });
});

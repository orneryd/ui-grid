import { expect, it, vi } from 'vitest';
import { CellTemplates } from './wasm-cell-templates';

it('bounds detached cells, keeps recent state, and releases replaced templates', () => {
  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'open' });
  const toggle = vi.fn();
  const templates = new CellTemplates(host, toggle);
  host.innerHTML =
    '<template slot="header-name"></template><template slot="cell-"></template><template slot="cell-name"><b title="${props.rowId}" style="color:red">{{value}}</b></template>';
  templates.connect();
  try {
    expect(toggle.mock.calls).toEqual([['name', true]]);
    const show = (i: number) => {
      root.innerHTML = `<div data-row="r${i}" data-row-index="${i}"><div data-col="name"><slot data-cell name="cell-name-r${i}">${i}</slot></div></div>`;
      templates.project(root);
      return host.querySelector(`[slot="cell-name-r${i}"] b`)!;
    };
    const first = show(0),
      second = show(1);
    for (let i = 2; i <= 65; i++) show(i);
    expect(host.querySelectorAll('b')).toHaveLength(65);
    expect(host.contains(first)).toBe(false);
    expect(show(1)).toBe(second);
    expect(second.getAttribute('title')).toBe('r1');
    expect(show(0)).not.toBe(first);
    expect(host.querySelectorAll('b')).toHaveLength(65);
    templates.clear();
    expect(host.querySelectorAll('b')).toHaveLength(0);
  } finally {
    templates.disconnect();
  }
});

it('moves a template between columns and leaves direct slots untouched', async () => {
  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'open' });
  const toggle = vi.fn();
  const templates = new CellTemplates(host, toggle);
  host.innerHTML =
    '<template slot="cell-name"><b class="fixed">{{value}}</b></template><i slot="cell-other-r">direct</i>';
  root.innerHTML =
    '<div data-row="r"><div data-col="name"><slot data-cell name="cell-name-r">Ada</slot></div><div data-col="score"><slot data-cell name="cell-score-r">42</slot></div></div>';
  const direct = host.querySelector('i');
  templates.connect();
  try {
    templates.project(root);
    expect(host.querySelector('b.fixed')?.textContent).toBe('Ada');
    host.querySelector('template')!.slot = 'cell-score';
    await vi.waitFor(() =>
      expect(toggle.mock.calls).toEqual([
        ['name', true],
        ['score', true],
        ['name', false],
      ]),
    );
    templates.project(root);
    expect(host.querySelector('[slot="cell-name-r"]')).toBeNull();
    expect(host.querySelector('[slot="cell-score-r"] b')?.textContent).toBe('42');
    expect(host.querySelector('i')).toBe(direct);
  } finally {
    templates.disconnect();
    templates.clear();
  }
});

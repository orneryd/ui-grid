// Runs inside Chromium. Instrument the real public renderer API, including the setup calls.
export async function customCells() {
  const { defineWasmGrid } = await import('/host.mjs');
  const wasm = await import('/ui_grid_dom.js');
  const check = (ok, message) => {
    if (!ok) throw Error(message);
  };
  let calls = 0;
  const seen = [];
  class ObservedGrid extends wasm.DomGrid {
    record(...args) {
      calls++;
      check(
        args.every(
          (x) =>
            x === null || typeof x === 'string' || typeof x === 'boolean' || Number.isFinite(x),
        ),
        'complex input',
      );
      seen.push(args);
    }
    render(...args) {
      check(args.every(Number.isFinite), 'invalid measurements');
      const html = super.render(...args);
      check(
        !html.includes('<test-badge') && !html.includes('<template'),
        'custom content in grid output',
      );
      return html;
    }
  }
  for (const part of [
    'set',
    'cell',
    'header',
    'editor',
    'filter',
    'group',
    'row',
    'pager',
    'template',
  ]) {
    ObservedGrid.prototype[part] = function (...args) {
      this.record(...args);
      return wasm.DomGrid.prototype[part].apply(this, args);
    };
  }
  defineWasmGrid({ DomGrid: ObservedGrid }, 'projected-grid');
  class Badge extends HTMLElement {
    clicks = 0;
    constructor() {
      super();
      const button = document.createElement('button');
      button.textContent = 'Press';
      button.onclick = () => this.clicks++;
      this.attachShadow({ mode: 'open' }).append(button);
    }
  }
  customElements.define('test-badge', Badge);
  const grid = document.createElement('projected-grid');
  const template = document.createElement('template');
  template.slot = 'cell-status';
  template.innerHTML =
    '<test-badge status="{{value}}" data-id="{{rowId}}" data-index="${props.rowIndex}"><strong>${this.value}</strong></test-badge>';
  const direct = document.createElement('test-badge');
  direct.slot = 'cell-name-r0';
  grid.append(template, direct);
  grid.set('column', '', 'status', 'Status');
  grid.set('column', '', 'name', 'Name');
  grid.set('slot', '', 'name', true);
  for (let i = 0; i < 200; i++) {
    grid.set('cell', 'r' + i, 'status', i === 0 ? 'Active' : 'Inactive');
    grid.set('cell', 'r' + i, 'name', 'User ' + i);
  }
  document.body.append(grid);
  grid.flush();
  const root = grid.shadowRoot;
  const get = (selector) => root.querySelector(selector);
  const badge = () =>
    get('slot[name=cell-status-r0]')?.assignedElements()[0]?.querySelector('test-badge');
  const first = badge();
  check(
    first instanceof Badge &&
      first.getAttribute('status') === 'Active' &&
      first.dataset.id === 'r0',
    'declarative custom element',
  );
  check(get('slot[name=cell-name-r0]').assignedElements()[0] === direct, 'direct projection');
  check(first.dataset.index === '0', 'WASM page position');
  first.addEventListener('badge-edit', (event) => {
    grid.set('cell', first.dataset.id, 'status', event.detail);
  });
  first.dispatchEvent(new CustomEvent('badge-edit', { detail: 'Changed' }));
  grid.flush();
  check(badge() === first && first.getAttribute('status') === 'Changed', 'custom editor binding');
  const before = calls;
  for (const value of [first, template, first.shadowRoot, () => {}, { nested: 1 }]) {
    let rejected = false;
    try {
      grid.set('cell', 'r0', 'status', value);
    } catch {
      rejected = true;
    }
    check(rejected && calls === before, 'non-primitive crossed renderer');
  }
  first.shadowRoot.querySelector('button').click();
  grid.flush();
  check(
    first.clicks === 1 && get('[data-row=r0]').ariaSelected === 'true',
    'projected click routed once',
  );
  const focus = get('.cell-focused');
  check(focus.dataset.col === 'status', 'projected click focuses correct column');
  focus.focus();
  focus.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  check(
    root.activeElement === get('.cell-focused') && root.activeElement.dataset.col === 'name',
    'keyboard navigation over projection',
  );
  const text = '" ><img src=x onerror="oops"> ${this.status} {{value}}';
  grid.set('cell', 'r0', 'status', text);
  grid.flush();
  check(
    badge() === first &&
      first.getAttribute('status') === text &&
      first.textContent === text &&
      !first.querySelector('img'),
    'safe live update',
  );
  grid.set('cell', 'r0', 'status', 'Ready');
  grid.set('sort', '', 'status', 'asc');
  grid.flush();
  check(!badge(), 'sorted offscreen');
  grid.set('sort', '', 'status', 'desc');
  grid.flush();
  check(badge() === first, 'stable instance after sort');
  const view = get('.viewport');
  view.scrollTop = 4000;
  grid.flush();
  check(!badge() && !direct.assignedSlot, 'virtual removal');
  view.scrollTop = 0;
  grid.flush();
  check(
    badge() === first && direct.assignedSlot && first.getAttribute('status') === 'Ready',
    'virtual return',
  );
  first.shadowRoot.querySelector('button').click();
  grid.flush();
  check(
    first.clicks === 2 && get('[data-row=r0]').ariaSelected === 'false',
    'retained local state and listener',
  );
  for (let i = 0; i < 200; i += 10) {
    view.scrollTop = i * 40;
    grid.flush();
  }
  check(grid.querySelectorAll('test-badge').length <= 85, 'bounded template retention');
  check(!first.isConnected && direct.isConnected, 'only template clones are evicted');
  view.scrollTop = 0;
  grid.flush();
  const recreated = badge();
  check(
    recreated instanceof Badge &&
      recreated !== first &&
      recreated.getAttribute('status') === 'Ready' &&
      recreated.clicks === 0 &&
      direct.assignedSlot,
    'eviction restores the bound value and resets local state',
  );
  const replacement = document.createElement('template');
  replacement.slot = template.slot;
  replacement.innerHTML =
    '<test-badge status="{{$implicit}}" data-col="{{columnName}}"></test-badge>';
  template.replaceWith(replacement);
  await Promise.resolve();
  grid.flush();
  check(
    !recreated.isConnected &&
      badge()?.dataset.col === 'status' &&
      badge().getAttribute('status') === 'Ready',
    'template replacement releases old instances',
  );
  check(
    !seen.some((args) => args.some((x) => typeof x === 'string' && x.includes('test-badge'))),
    'template source crossed boundary',
  );
  replacement.remove();
  await Promise.resolve();
  grid.flush();
  check(
    !get('slot[data-cell][name^="cell-status-"]') &&
      grid.querySelectorAll('test-badge').length === 1,
    'template teardown',
  );
  grid.dispose();
  grid.remove();
  customElements.define(
    'ui-status-badge',
    class extends HTMLElement {
      static observedAttributes = ['status'];
      constructor() {
        super();
        this.attachShadow({ mode: 'open' });
      }
      attributeChangedCallback(_, before, after) {
        this.shadowRoot.textContent = after;
      }
    },
  );
  const example = document.createElement('projected-grid');
  example.innerHTML =
    '<template slot="cell-status"><ui-status-badge status="{{value}}"></ui-status-badge></template>';
  example.set('column', '', 'status', 'Status');
  example.set('cell', 'a', 'status', 'Active');
  document.body.append(example);
  example.flush();
  const component = example.querySelector('ui-status-badge');
  check(component.shadowRoot.textContent === 'Active', 'reusable custom element');
  example.set('cell', 'a', 'status', 'Changed');
  example.flush();
  await Promise.resolve();
  check(
    component === example.querySelector('ui-status-badge') &&
      component.shadowRoot.textContent === 'Changed',
    'reusable component refresh',
  );
  example.dispose();
  example.remove();

  return calls;
}

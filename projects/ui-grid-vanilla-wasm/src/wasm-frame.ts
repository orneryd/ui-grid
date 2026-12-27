import morphdom from 'morphdom';

const options = {
  getNodeKey: (node: Node) => node instanceof HTMLElement && node.dataset['key'],
  onBeforeElUpdated: (current: HTMLElement, next: HTMLElement) => !current.isEqualNode(next),
};

// Only trusted renderer tags delimit fragments. All application data is escaped
// before Rust inserts it. Fall back to keyed reconciliation for other frames.
const rowEnd = '</ui-grid-wasm-row>';
const before = '<div class="before" aria-hidden="true"></div>';
const after = '<div class="after" aria-hidden="true"></div>';
const style = '<style data-window="">';

function split(html: string) {
  const rules = html.indexOf(style);
  const stop = html.indexOf('</style>', rules);
  const start = html.indexOf(before, stop);
  const end = html.indexOf(after, start);
  if (rules < 0 || stop < 0 || start < 0 || end < 0) return;
  const rows = new Map<string, string>();
  let cursor = start + before.length;
  while (cursor < end) {
    if (!html.startsWith('<ui-grid-wasm-row ', cursor) || rows.size >= 256) return;
    const close = html.indexOf(rowEnd, cursor);
    if (close < 0 || close >= end) return;
    const source = html.slice(cursor, close + rowEnd.length);
    const key = / data-key="([^"]+)"/.exec(source)?.[1];
    if (!key || rows.has(key)) return;
    rows.set(key, source);
    cursor = close + rowEnd.length;
  }
  if (!rows.size || cursor !== end) return;
  return {
    prefix: html.slice(0, rules),
    header: html.slice(stop, start),
    footer: html.slice(end),
    css: html.slice(rules + style.length, stop),
    rows,
  };
}

export class Frame {
  private last?: ReturnType<typeof split>;
  private mounted = new Map<string, Element>();
  private held = new Map<Element, number>();

  hold(row: Element) {
    this.held.set(row, (this.held.get(row) ?? 0) + 1);
  }

  release(row: Element) {
    const count = this.held.get(row);
    if (!count) return;
    if (count > 1) return void this.held.set(row, count - 1);
    this.held.delete(row);
    if (row.classList.contains('touch-retained')) {
      row.remove();
      for (const [key, node] of this.mounted) if (node === row) this.mounted.delete(key);
    }
  }

  clear() {
    this.held.clear();
    this.mounted.clear();
    this.last = undefined;
  }

  update(root: ShadowRoot, html: string) {
    const frame = root.firstElementChild;
    const next = split(html);
    const last = this.last;
    const view = frame?.querySelector<HTMLElement>('.before')?.parentElement;
    if (
      next &&
      last &&
      view &&
      next.prefix === last.prefix &&
      next.header === last.header &&
      next.footer === last.footer
    ) {
      if (next.css !== last.css) root.querySelector('style[data-window]')!.textContent = next.css;
      for (const [key, node] of this.mounted) {
        if (!next.rows.has(key)) {
          if (this.held.has(node)) {
            node.classList.add('touch-retained');
            node.setAttribute('aria-hidden', 'true');
            continue;
          }
          node.remove();
          this.mounted.delete(key);
        }
      }
      let cursor = view.firstElementChild!.nextElementSibling!;
      for (const [key, source] of next.rows) {
        let row = this.mounted.get(key);
        if (row?.classList.contains('touch-retained')) {
          row.classList.remove('touch-retained');
          row.removeAttribute('aria-hidden');
        }
        if (!row) {
          const parsed = document.createElement('template');
          parsed.innerHTML = source;
          row = parsed.content.firstElementChild!;
          this.mounted.set(key, row);
        } else if (last.rows.get(key) !== source) {
          morphdom(row, source, options);
        }
        if (row !== cursor) view.insertBefore(row, cursor);
        cursor = row.nextElementSibling!;
      }
    } else {
      if (frame) morphdom(frame, html, options);
      else root.innerHTML = html;
      this.mounted.clear();
      if (next) {
        const rows = root.querySelectorAll('ui-grid-wasm-row');
        let i = 0;
        for (const key of next.rows.keys()) this.mounted.set(key, rows[i++]);
      }
    }
    this.last = next;
  }
}

// Browser-owned light DOM only. Never send the template, its markup or its instances to Rust.
const binding =
  /\{\{\s*(\$implicit|value|valueText|rowId|rowIndex|columnName)\s*\}\}|\$\{\s*(?:this\.|props\.)?(\$implicit|value|valueText|rowId|rowIndex|columnName)\s*\}/g;
type Values = Record<
  '$implicit' | 'value' | 'valueText' | 'rowId' | 'rowIndex' | 'columnName',
  string
>;

function instantiate(template: HTMLTemplateElement, name: string) {
  const host = document.createElement('span');
  host.slot = name;
  const fragment = template.content.cloneNode(true) as DocumentFragment;
  const updates: Array<(values: Values) => void> = [];
  function bind(pattern: string, write: (value: string) => void) {
    if (!pattern.match(binding)) return;
    let previous: string | undefined;
    updates.push((values) => {
      const next = pattern.replace(binding, (_, a, b) => values[(a ?? b) as keyof Values]);
      if (next !== previous) write(next);
      previous = next;
    });
  }
  const nodes = document.createTreeWalker(fragment, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  while (nodes.nextNode()) {
    const node = nodes.currentNode;
    if (node instanceof Text && !node.parentElement?.closest('style,script')) {
      bind(node.data, (text) => {
        node.data = text;
      });
    } else if (node instanceof Element) {
      for (const { name, value } of Array.from(node.attributes)) {
        if (/^(?:on|style$|src|href$|action$|formaction$|xlink:|slot$)/i.test(name)) continue;
        bind(value, (text) => node.setAttribute(name, text));
      }
    }
  }
  return {
    template,
    field: template.slot.slice(5),
    host,
    fragment,
    update(values: Values) {
      for (const fn of updates) fn(values);
    },
  };
}

export class CellTemplates {
  private templates = new Map<string, HTMLTemplateElement>();
  private instances = new Map<string, ReturnType<typeof instantiate>>();
  private observer?: MutationObserver;

  constructor(
    private readonly grid: HTMLElement,
    private readonly toggle: (field: string, on: boolean) => void,
  ) {}

  connect(): void {
    this.observer = new MutationObserver((records) => {
      if (
        records.some(
          (record) =>
            record.type === 'attributes' ||
            [...record.addedNodes, ...record.removedNodes].some(
              (node) => node instanceof HTMLTemplateElement,
            ),
        )
      )
        this.scan();
    });
    this.scan();
  }

  private scan(): void {
    this.observer?.disconnect();
    this.observer?.observe(this.grid, { childList: true });
    const next = new Map<string, HTMLTemplateElement>();
    for (const t of this.grid.querySelectorAll<HTMLTemplateElement>(':scope > template')) {
      this.observer?.observe(t, { attributes: true, attributeFilter: ['slot'] });
      if (!t.slot.startsWith('cell-')) continue;
      const field = t.slot.slice(5);
      if (!field) continue;
      next.set(field, t);
      if (this.templates.get(field) !== t) this.toggle(field, true);
    }
    for (const field of this.templates.keys()) if (!next.has(field)) this.toggle(field, false);
    this.templates = next;
  }

  project(root: ShadowRoot): void {
    if (!this.templates.size && !this.instances.size) return;
    const visible = new Set<string>();
    for (const slot of root.querySelectorAll<HTMLSlotElement>('slot[data-cell]')) {
      const columnName = slot.closest<HTMLElement>('[data-col]')!.dataset['col']!;
      const template = this.templates.get(columnName);
      if (!template) continue;
      const row = slot.closest<HTMLElement>('[data-row]')!.dataset;
      const rowId = row['row']!;
      const rowIndex = row['rowIndex'] ?? '';
      const name = slot.name;
      visible.add(name);
      let instance = this.instances.get(name);
      if (instance?.template !== template) {
        instance?.host.remove();
        instance = instantiate(template, name);
        this.instances.set(name, instance);
      }
      const value = slot.textContent ?? '';
      instance.update({ $implicit: value, value, valueText: value, rowId, rowIndex, columnName });
      if (instance.host.parentNode !== this.grid) {
        instance.host.append(instance.fragment);
        this.grid.append(instance.host);
      }
    }
    // Bound offscreen state. Callers needing permanent state can provide their own named nodes.
    for (const [name, instance] of this.instances) {
      if (visible.has(name)) continue;
      if (
        this.templates.get(instance.field) !== instance.template ||
        this.instances.size > visible.size + 64
      ) {
        instance.host.remove();
        this.instances.delete(name);
      }
    }
  }

  disconnect(): void {
    this.observer?.disconnect();
    this.observer = undefined;
  }
  clear(): void {
    for (const instance of this.instances.values()) instance.host.remove();
    this.instances.clear();
  }
}

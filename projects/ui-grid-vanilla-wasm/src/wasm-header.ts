// These controls manage native focus, drag feedback and the menu's open state.
// The renderer owns column order, pinning and all layout decisions.
export function bindHeaders(
  root: ShadowRoot,
  commit: (op: string, field: string, value: string) => void,
) {
  let source: HTMLElement | undefined;
  const header = (e: Event) =>
    e.target instanceof Element
      ? e.target.closest<HTMLElement>('.header-cell[draggable=true]')
      : null;
  function clearDrag() {
    source = undefined;
    root
      .querySelectorAll('.is-dragging,.is-drag-target')
      .forEach((node) => node.classList.remove('is-dragging', 'is-drag-target'));
  }
  root.addEventListener('dragstart', (e) => {
    const cell = header(e);
    if (!cell || !(e instanceof DragEvent) || !e.dataTransfer) return;
    source = cell;
    e.dataTransfer.setData('text/plain', cell.dataset['col']!);
    e.dataTransfer.effectAllowed = 'move';
    cell.classList.add('is-dragging');
  });
  root.addEventListener('dragover', (e) => {
    const cell = header(e);
    if (!source || !cell || cell === source) return;
    e.preventDefault();
    cell.classList.add('is-drag-target');
  });
  root.addEventListener('dragleave', (e) => {
    const cell = header(e);
    if (
      e instanceof DragEvent &&
      e.relatedTarget instanceof Node &&
      cell?.contains(e.relatedTarget)
    )
      return;
    cell?.classList.remove('is-drag-target');
  });
  root.addEventListener('dragend', clearDrag);
  root.addEventListener('drop', (e) => {
    const from = source?.dataset['col'];
    const to = header(e)?.dataset['col'];
    clearDrag();
    if (!from || !to || from === to) return;
    e.preventDefault();
    commit('drop', from, to);
  });

  function toggle(control: HTMLElement, open: boolean) {
    control.classList.toggle('pin-control-open', open);
    control.closest('.header-cell')!.classList.toggle('is-pin-menu-open', open);
    control.querySelector<HTMLElement>('.pin-menu')!.inert = !open;
    const trigger = control.querySelector<HTMLElement>('.pin-trigger')!;
    trigger.setAttribute('aria-expanded', String(open));
    trigger.tabIndex = open ? -1 : 0;
    return trigger;
  }
  root.addEventListener('mousedown', (e) => {
    if (e.target instanceof Element && e.target.closest('.pin-menu-action')) e.preventDefault();
  });
  root.addEventListener('focusout', (e) => {
    if (!(e instanceof FocusEvent) || !(e.target instanceof Element)) return;
    const control = e.target.closest<HTMLElement>('.pin-control-open');
    if (control && !(e.relatedTarget instanceof Node && control.contains(e.relatedTarget)))
      toggle(control, false);
  });
  root.addEventListener('keydown', (e) => {
    if (!(e instanceof KeyboardEvent) || !(e.target instanceof HTMLElement)) return;
    const control = e.target.closest<HTMLElement>('.pin-control-open');
    if (!control) return;
    const items = control.querySelectorAll<HTMLElement>('.pin-menu-action');
    if (e.key === 'Escape') toggle(control, false).focus();
    else if (e.key === 'Home') items[0].focus();
    else if (e.key === 'End') items[1].focus();
    else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key))
      (e.target === items[0] ? items[1] : items[0]).focus();
    else return;
    e.preventDefault();
  });
  root.addEventListener('click', (e) => {
    if (!(e.target instanceof Element) || e.defaultPrevented) return;
    const button = e.target.closest<HTMLElement>('button');
    const control = button?.closest<HTMLElement>('.pin-control');
    if (!control || !button) return;
    e.preventDefault();
    const action = button.dataset['action'];
    if (action === 'pin-trigger') {
      toggle(control, true);
      control.querySelector<HTMLElement>('.pin-menu-action')!.focus();
      return;
    }
    const field = control.closest<HTMLElement>('.header-cell')!.dataset['col']!;
    toggle(control, false);
    commit('pin', field, action === 'unpin' ? 'none' : action === 'pin-left' ? 'left' : 'right');
    for (const cell of root.querySelectorAll<HTMLElement>('.header-cell')) {
      if (cell.dataset['col'] === field) cell.querySelector<HTMLElement>('.pin-trigger')!.focus();
    }
  });
}

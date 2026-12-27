// Defer painting until the pointer enters a second row. Rust chooses whether
// to select or deselect and owns the selection throughout the gesture.
export function bindSelection(
  root: ShadowRoot,
  paint: (key: string, column: string, start: boolean) => void,
) {
  let first: string | undefined;
  let previous: string | undefined;
  let moved = false;
  let column = '';
  function reset() {
    first = previous = undefined;
    moved = false;
  }
  function row(e: Event) {
    const target = e.target;
    if (
      !(target instanceof Element) ||
      target.closest(
        'button,input,select,textarea,a,.checkbox-mode .body-cell:not([data-checkbox])',
      )
    )
      return;
    return target.closest('ui-grid-wasm-cell')?.closest<HTMLElement>('[data-row]')?.dataset['row'];
  }
  root.addEventListener('mousedown', (event) => {
    reset();
    if (
      !(event instanceof MouseEvent) ||
      event.button ||
      event.shiftKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.defaultPrevented
    )
      return;
    first = previous = row(event);
    if (first !== undefined)
      column = (event.target as Element).closest<HTMLElement>('ui-grid-wasm-cell')!.dataset['col']!;
  });
  root.addEventListener('mousemove', (event) => {
    if (first === undefined || !(event instanceof MouseEvent)) return;
    if (!(event.buttons & 1)) return reset();
    const key = row(event);
    if (key === undefined || previous === key) return;
    if (!moved) paint(first, column, true);
    previous = key;
    moved = true;
    paint(key, '', false);
  });
  root.addEventListener('mouseup', () => {
    first = undefined;
  });
  root.addEventListener(
    'click',
    (event) => {
      if (moved && event instanceof MouseEvent && event.detail) event.preventDefault();
      reset();
    },
    true,
  );
  return reset;
}

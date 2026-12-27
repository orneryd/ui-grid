import { afterEach, describe, expect, it, vi } from 'vitest';
import { UIGridPagination } from './components/grid-pagination/grid-pagination';

describe('pagination component updates', () => {
  afterEach(() => { document.body.replaceChildren(); });

  it('updates labels, icons, navigation and page sizes without replacing focused controls', () => {
    UIGridPagination.define('coverage-pager');
    const pager = document.createElement('coverage-pager') as UIGridPagination;
    document.body.append(pager);
    const root = pager.shadowRoot!;
    const previous = root.querySelector<HTMLButtonElement>('[data-action="page-prev"]')!;
    const next = root.querySelector<HTMLButtonElement>('[data-action="page-next"]')!;
    const select = root.querySelector<HTMLSelectElement>('select')!;
    const attrs: Record<string, string> = {
      'data-range-label': '11-20 of 23', 'data-current-page': '2', 'data-total-pages': '3',
      'data-page-label': 'Page', 'data-of-label': 'of', 'data-prev-label': 'Back',
      'data-next-label': 'Forward', 'data-rows-label': 'Rows', 'data-page-sizes': '[10,20]',
      'data-page-size': '20', 'data-prev-disabled': 'true', 'data-next-disabled': 'false',
      'data-prev-icon-path': 'M1 2', 'data-next-icon-path': 'M3 4',
      'data-prev-icon-view-box': '0 0 10 10', 'data-next-icon-view-box': '0 0 12 12',
    };
    for (const [name, value] of Object.entries(attrs)) pager.setAttribute(name, value);
    expect(root.querySelector('p')?.textContent).toBe('11-20 of 23');
    expect(root.textContent).toContain('Page 2 of 3');
    expect(previous.disabled).toBe(true);
    expect(previous.getAttribute('aria-label')).toBe('Back');
    expect(next.disabled).toBe(false);
    expect(next.getAttribute('aria-label')).toBe('Forward');
    expect(previous.querySelector('path')?.getAttribute('d')).toBe('M1 2');
    expect(next.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 12 12');
    expect([...select.options].map(option => option.value)).toEqual(['10', '20']);
    expect(select.value).toBe('20');
    expect(root.querySelector('select')).toBe(select);

    pager.setAttribute('data-page-size', '3');
    expect([...select.options].map(option => option.value)).toEqual(['3', '10', '20']);
    expect(select.value).toBe('3');
    pager.setAttribute('data-page-size', '20');
    expect([...select.options].map(option => option.value)).toEqual(['10', '20']);

    const changed = vi.fn();
    pager.addEventListener('grid-page-size', changed);
    select.value = '10';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    expect(changed).toHaveBeenCalledOnce();
    expect((changed.mock.calls[0][0] as CustomEvent).detail).toEqual({ pageSize: 10 });
    pager.setAttribute('data-next-disabled', 'true');
    pager.setAttribute('data-prev-disabled', 'false');
    expect(next.disabled).toBe(true);
    expect(previous.disabled).toBe(false);
    pager.remove();
    document.body.append(pager);
    expect(root.querySelector('select')).toBe(select);
  });
});

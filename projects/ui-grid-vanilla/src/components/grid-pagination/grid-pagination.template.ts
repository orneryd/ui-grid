import css from './grid-pagination.scss';
import { adoptStyles } from '../../adopt-styles';
import { escapeHtml } from '../../utils/dom';

const STYLE_KEY = {};

interface PaginationContext {
  rangeLabel: string;
  prevLabel: string;
  prevIconViewBox: string;
  prevIconPath: string;
  pageLabel: string;
  currentPage: string;
  ofLabel: string;
  totalPages: string;
  nextLabel: string;
  nextIconViewBox: string;
  nextIconPath: string;
  rowsLabel: string;
}

export function renderPagination(ctx: PaginationContext, shadowRoot: ShadowRoot): void {
  adoptStyles(shadowRoot, css, STYLE_KEY);
  shadowRoot.innerHTML =
    `<p>${escapeHtml(ctx.rangeLabel)}</p>` +
    `<div class="pagination-controls">` +
      `<button type="button" class="pagination-button" data-action="page-prev" aria-label="${escapeHtml(ctx.prevLabel)}">` +
        `<svg class="pagination-icon" viewBox="${escapeHtml(ctx.prevIconViewBox)}" aria-hidden="true" focusable="false"><path d="${escapeHtml(ctx.prevIconPath)}"></path></svg>` +
        `<span class="sr-only">${escapeHtml(ctx.prevLabel)}</span>` +
      `</button>` +
      `<span>${escapeHtml(ctx.pageLabel)} ${escapeHtml(ctx.currentPage)} ${escapeHtml(ctx.ofLabel)} ${escapeHtml(ctx.totalPages)}</span>` +
      `<button type="button" class="pagination-button" data-action="page-next" aria-label="${escapeHtml(ctx.nextLabel)}">` +
        `<svg class="pagination-icon" viewBox="${escapeHtml(ctx.nextIconViewBox)}" aria-hidden="true" focusable="false"><path d="${escapeHtml(ctx.nextIconPath)}"></path></svg>` +
        `<span class="sr-only">${escapeHtml(ctx.nextLabel)}</span>` +
      `</button>` +
      `<label class="pagination-size">` +
        `<span class="sr-only">${escapeHtml(ctx.rowsLabel)}</span>` +
        `<select class="page-size" data-role="page-size"></select>` +
      `</label>` +
    `</div>`;
}

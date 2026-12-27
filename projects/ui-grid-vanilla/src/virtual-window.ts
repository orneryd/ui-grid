import type { DisplayItem } from '@ornery/ui-grid-core/typescript';

/**
 * Virtual-window math for the body region.
 *
 * `displayItems` is a mixed-height sequence: data / group rows render at
 * `rowSize`, while an expanded detail item (`kind: 'expandable'`) renders at
 * `max(detailRowHeight, measured height)`. Every virtual offset, window start
 * and spacer height therefore comes from a cumulative layout instead of
 * `index * rowSize`, otherwise each expanded detail row shifts everything
 * below it and the spacer is too short to scroll to the last row.
 *
 * `detailRowHeight` is a *minimum*: CSS mirrors it onto the spacer as
 * `--ui-grid-expandable-row-height` and the detail row grows past it when the
 * rendered content is taller. Callers pass the heights measured from the
 * rendered detail rows so the layout follows that growth.
 */

export const DEFAULT_EXPANDABLE_ROW_HEIGHT = 150;
export const DEFAULT_WINDOW_OVERSCAN = 4;

/** Rendered detail-row heights keyed by row id. */
export type MeasuredDetailHeights = ReadonlyMap<string, number>;

/** Resolve the detail-row height used by the layout math. */
export function resolveDetailRowHeight(configured: number | undefined): number {
  const resolved = configured ?? DEFAULT_EXPANDABLE_ROW_HEIGHT;
  return Number.isFinite(resolved) && resolved > 0 ? resolved : 0;
}

export interface DisplayLayout {
  readonly itemCount: number;
  readonly rowSize: number;
  readonly detailRowHeight: number;
  /** Ascending indices of `kind === 'expandable'` items. */
  readonly expandedIndices: readonly number[];
  readonly totalHeight: number;
  /** Cumulative top of every item, with the total height at `itemCount`. */
  readonly itemTops: readonly number[];
}

export interface DisplayWindowRequest {
  scrollTop: number;
  viewportHeight: number;
  overscan?: number;
}

export interface DisplayWindow {
  /** First rendered display-item index (overscanned). */
  startIndex: number;
  /** Exclusive end of the rendered display-item range (overscanned). */
  endIndex: number;
  /** Content-space top of `startIndex`; the virtual body's `top`. */
  offsetY: number;
  totalHeight: number;
  visibleRange: { start: number; end: number };
}

function toNonNegative(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

/** Row id carried by an expandable display item, or null for other kinds. */
export function displayItemRowId(item: DisplayItem): string | null {
  if (item.kind !== 'expandable') return null;
  const row = (item as DisplayItem & { row?: { id?: unknown } }).row;
  return typeof row?.id === 'string' ? row.id : null;
}

/**
 * Height of one display item. A detail row never drops below the configured
 * minimum, and a measured height only wins when it is larger — the configured
 * value stays authoritative for rows that have not been rendered/measured yet.
 */
function resolveItemHeight(
  item: DisplayItem,
  rowSize: number,
  detailRowHeight: number,
  measuredDetailHeights: MeasuredDetailHeights | undefined,
): number {
  if (item.kind !== 'expandable') return rowSize;

  const rowId = displayItemRowId(item);
  if (rowId === null) return detailRowHeight;

  const measured = measuredDetailHeights?.get(rowId);
  return Math.max(detailRowHeight, toNonNegative(measured ?? 0));
}

export function buildDisplayLayout(
  items: readonly DisplayItem[],
  rowSize: number,
  detailRowHeight: number,
  measuredDetailHeights?: MeasuredDetailHeights,
): DisplayLayout {
  const resolvedRowSize = toNonNegative(rowSize);
  const resolvedDetailHeight = toNonNegative(detailRowHeight);
  const expandedIndices: number[] = [];
  const itemTops = new Array<number>(items.length + 1);
  itemTops[0] = 0;

  for (let index = 0; index < items.length; index += 1) {
    const item = items[index]!;
    if (item.kind === 'expandable') {
      expandedIndices.push(index);
    }

    const height = resolveItemHeight(
      item,
      resolvedRowSize,
      resolvedDetailHeight,
      measuredDetailHeights,
    );
    itemTops[index + 1] = (itemTops[index] ?? 0) + height;
  }

  return {
    itemCount: items.length,
    rowSize: resolvedRowSize,
    detailRowHeight: resolvedDetailHeight,
    expandedIndices,
    totalHeight: itemTops[items.length] ?? 0,
    itemTops,
  };
}

interface DisplayLayoutCacheEntry {
  readonly layout: DisplayLayout;
  readonly rowSize: number;
  readonly detailRowHeight: number;
  readonly measuredDetailHeights: MeasuredDetailHeights | undefined;
}

const layoutCache = new WeakMap<readonly DisplayItem[], DisplayLayoutCacheEntry>();

/**
 * Memoized {@link buildDisplayLayout}. The pipeline hands out a fresh
 * `displayItems` array whenever rows, sorting, filtering, grouping or
 * expansion state change, so identity is a safe cache key and scroll frames
 * stay O(log n) instead of rescanning every item. Measured heights change
 * without a new item array, so their map identity is part of the cache key;
 * callers must replace the map instead of mutating it in place.
 */
export function getDisplayLayout(
  items: readonly DisplayItem[],
  rowSize: number,
  detailRowHeight: number,
  measuredDetailHeights?: MeasuredDetailHeights,
): DisplayLayout {
  const resolvedRowSize = toNonNegative(rowSize);
  const resolvedDetailHeight = toNonNegative(detailRowHeight);
  const cached = layoutCache.get(items);
  if (
    cached &&
    cached.rowSize === resolvedRowSize &&
    cached.detailRowHeight === resolvedDetailHeight &&
    cached.measuredDetailHeights === measuredDetailHeights
  ) {
    return cached.layout;
  }

  const layout = buildDisplayLayout(
    items,
    resolvedRowSize,
    resolvedDetailHeight,
    measuredDetailHeights,
  );
  layoutCache.set(items, {
    layout,
    rowSize: resolvedRowSize,
    detailRowHeight: resolvedDetailHeight,
    measuredDetailHeights,
  });
  return layout;
}

/** Content-space top of display item `index`. `index === itemCount` is the end. */
export function displayItemTop(layout: DisplayLayout, index: number): number {
  const clamped = Math.min(Math.max(index, 0), layout.itemCount);
  return layout.itemTops[clamped] ?? layout.totalHeight;
}

/** Rendered height of display item `index`. */
export function displayItemHeight(layout: DisplayLayout, index: number): number {
  if (index < 0 || index >= layout.itemCount) {
    return 0;
  }
  return (layout.itemTops[index + 1] ?? 0) - (layout.itemTops[index] ?? 0);
}

/**
 * Last display item whose top is at or above `top` (monotonic binary search).
 * An empty layout, or a top above every item, resolves to the last item.
 */
export function findDisplayItemIndexAt(layout: DisplayLayout, top: number): number {
  const itemCount = layout.itemCount;
  if (itemCount === 0) return 0;

  const normalized = Number.isFinite(top) ? top : 0;
  let low = 0;
  let high = itemCount - 1;
  let found = 0;
  while (low <= high) {
    const mid = (low + high) >>> 1;
    if ((layout.itemTops[mid] ?? 0) <= normalized) {
      found = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return found;
}

export function calculateDisplayWindow(
  layout: DisplayLayout,
  request: DisplayWindowRequest,
): DisplayWindow {
  const overscanInput = request.overscan ?? DEFAULT_WINDOW_OVERSCAN;
  const overscan = Number.isFinite(overscanInput)
    ? Math.max(0, Math.floor(overscanInput))
    : DEFAULT_WINDOW_OVERSCAN;
  const viewportHeight = toNonNegative(request.viewportHeight);

  if (layout.itemCount === 0 || layout.rowSize <= 0) {
    return {
      startIndex: 0,
      endIndex: 0,
      offsetY: 0,
      totalHeight: layout.totalHeight,
      visibleRange: { start: 0, end: 0 },
    };
  }

  // Collapsing detail rows shrinks the spacer; the browser clamps the real
  // scrollTop to the new maximum, so clamp here too or the window would
  // render past the end and leave a blank band.
  const maxScroll = Math.max(0, layout.totalHeight - viewportHeight);
  const scrollTop = Math.min(
    Number.isFinite(request.scrollTop) ? Math.max(0, request.scrollTop) : 0,
    maxScroll,
  );

  const startIndex = Math.max(
    0,
    findDisplayItemIndexAt(layout, scrollTop) - overscan,
  );
  const offsetY = displayItemTop(layout, startIndex);
  const windowEnd = scrollTop + viewportHeight;

  let endIndex = startIndex;
  let covered = offsetY;
  while (endIndex < layout.itemCount && covered < windowEnd) {
    covered += displayItemHeight(layout, endIndex);
    endIndex += 1;
  }

  endIndex = Math.min(layout.itemCount, Math.max(startIndex + 1, endIndex + overscan));

  return {
    startIndex,
    endIndex,
    offsetY,
    totalHeight: layout.totalHeight,
    visibleRange: { start: startIndex, end: endIndex },
  };
}

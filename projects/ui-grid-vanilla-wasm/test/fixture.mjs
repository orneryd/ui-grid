import assert from 'node:assert/strict';
export const cases = [];
export const suite =
  (renderer) =>
  (test, run, count = 3, options = {}) => {
    assert(!cases.some((item) => item.renderer === renderer && item.test === test));
    cases.push({ renderer, test, run, count, options, fresh: count === null, results: [] });
  };
export const settle = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  );
export async function drag(page, selector, delta, cancel = false) {
  const handle = page.locator(selector);
  await handle.scrollIntoViewIfNeeded();
  const { x, y, width, height } = await handle.boundingBox();
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  try {
    await page.mouse.move(x + width / 2 + delta, y + height / 2, { steps: 4 });
    await settle(page);
    if (cancel) await page.keyboard.press('Escape');
  } finally {
    await page.mouse.up();
  }
  await settle(page);
}
export async function keys(page, selector, steps) {
  await page.locator(selector).focus();
  for (const [key, expected] of steps) {
    await page.keyboard.press(key);
    await settle(page);
    const active = await page.evaluate(
      () =>
        root.activeElement?.closest('[data-row]')?.dataset.row +
        '/' +
        (root.activeElement?.dataset.col ?? root.activeElement?.dataset.column),
    );
    assert.equal(active, expected, key);
  }
}

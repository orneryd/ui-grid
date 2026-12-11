import { afterEach, expect, it } from 'vitest';
import { mountVanillaUiGrid, type UiGridApi } from './index';

afterEach(() => { document.body.innerHTML = ''; });

it('raises benchmarkComplete once for a mounted grid benchmark', async () => {
  const container = document.createElement('div');
  document.body.append(container);
  let api: UiGridApi | undefined;
  await mountVanillaUiGrid(container, {
    id: 'benchmark-events', data: [{ name: 'Alpha' }], columnDefs: [{ name: 'name' }],
    onRegisterApi: value => { api = value; },
  });
  expect(api).toBeDefined();
  const events: unknown[] = [];
  api!.core.on.benchmarkComplete(result => events.push(result));
  const result = await api!.core.benchmark(1);
  expect(events).toEqual([result]);
});

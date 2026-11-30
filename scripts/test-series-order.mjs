import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';

const stub = source => ({ url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true });
registerHooks({ resolve(specifier, context, next) {
  if (specifier === 'next/navigation') return stub('export function redirect(){throw Error("Redirect")}');
  if (specifier === 'next/cache') return stub(`
    export function updateTag(tag){globalThis.orderInvalidations.push(['tag',tag])}
    export function revalidatePath(path){globalThis.orderInvalidations.push(['path',path])}
  `);
  if (specifier === '@/features/photo-portfolio/data/admin') return stub(`
    export const portfolioUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    export async function requirePortfolioAdmin(){
      if(!globalThis.orderAdmin)throw Error('Redirect');
      return globalThis.orderClient;
    }
    export function createPortfolioSessionClient(){}
    export function publishedPortfolioHref(){}
  `);
  return next(specifier, context);
} });
const { saveSeriesOrder } = await import('../app/photo/admin/actions.ts');
const ids = [1, 2, 3].map(id => `00000000-0000-4000-8000-${String(id).padStart(12, '0')}`);
const original = ids.map((id, index) => ({ id, sort_order: index * 2 }));

function fixture(error = null) {
  const calls = [];
  globalThis.orderAdmin = true;
  globalThis.orderInvalidations = [];
  globalThis.orderClient = { async rpc(name, args) { calls.push({ name, args }); return { data: null, error }; } };
  return calls;
}

test('order action sends complete original ranks and expires both public listings only after success', async () => {
  const calls = fixture();
  const ordered = [...ids].reverse();
  assert.deepEqual(await saveSeriesOrder(ordered, original), { ok: true });
  assert.deepEqual(calls, [{ name: 'photo_v3_reorder_series', args: {
    p_series_ids: ordered, p_original_ids: ids, p_original_ranks: [0, 2, 4],
  } }]);
  assert.deepEqual(globalThis.orderInvalidations, [['tag', 'photo-series-cards'],
    ['path', '/photo/admin/series'], ['path', '/photo/series'], ['path', '/photo/archive']]);
  assert.deepEqual(original.map(row => row.sort_order), [0, 2, 4]);
});

test('order action rejects invalid IDs, snapshots, ranks and mismatched sets before calling the RPC', async () => {
  for (const [ordered, snapshot] of [
    [null, original], [ids, null], [[ids[0], ids[0], ids[2]], original],
    [[...ids, ids[0]], original], [['bad-id', ...ids.slice(1)], original],
    [[...ids.slice(0, 2), '00000000-0000-4000-8000-000000000009'], original],
    [ids, [original[0], original[0], original[2]]], [ids, [null, ...original.slice(1)]],
    [ids, [{ id: 'bad-id', sort_order: 0 }, ...original.slice(1)]],
    ...[-1, 0.5, NaN, Infinity, 2147483648, '1', null].map(sort_order => [ids, [{ ...original[0], sort_order }, ...original.slice(1)]]),
  ]) {
    const calls = fixture();
    assert.equal((await saveSeriesOrder(ordered, snapshot)).ok, false);
    assert.deepEqual(calls, []);
    assert.deepEqual(globalThis.orderInvalidations, []);
  }
});

test('order action keeps conflicts and save failures actionable without invalidating public caches', async () => {
  fixture({ code: 'PT409' });
  const conflict = await saveSeriesOrder([...ids].reverse(), original);
  assert.equal(conflict.ok, false);
  assert.match(conflict.message, /another window.*Reload/);
  assert.deepEqual(globalThis.orderInvalidations, []);
  fixture({ code: '503' });
  const failure = await saveSeriesOrder(ids, original);
  assert.equal(failure.ok, false);
  assert.match(failure.message, /changes are still here/);
  assert.deepEqual(globalThis.orderInvalidations, []);
});

test('order action requires administrator authentication before reads or writes', async () => {
  const calls = fixture();
  globalThis.orderAdmin = false;
  await assert.rejects(saveSeriesOrder(ids, original), /Redirect/);
  assert.deepEqual(calls, []);
  assert.deepEqual(globalThis.orderInvalidations, []);
});

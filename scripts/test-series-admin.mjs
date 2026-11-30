import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';

const stub = source => ({ url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true });
registerHooks({ resolve(specifier, context, next) {
  if (specifier === 'server-only') return stub('export {}');
  if (specifier === 'next/headers') return stub('export async function cookies(){return {getAll(){return []}}}');
  if (specifier === 'next/navigation') return stub('export function redirect(){throw Error("Redirect")} export function notFound(){throw Error("Not found")}');
  if (specifier === '@supabase/ssr') return stub('export function createServerClient(){return globalThis.seriesAdminClient}');
  try { return next(specifier, context); } catch (error) {
    if (error.code === 'ERR_MODULE_NOT_FOUND' && specifier.startsWith('.')) return next(`${specifier}.ts`, context);
    throw error;
  }
} });
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test';
process.env.ADMIN_USER_ID = 'test-admin';
const { getAdminPhotoLibrary, getSeriesDrafts, isSeriesPublishingReady } = await import('../features/photo-portfolio/data/admin.ts');
const { filterSeriesDrafts } = await import('../features/photo-portfolio/lib/series-list.ts');
const series = ['City', 'Still', 'WC'].map((title, index) => ({ id: `series-${index}`, title }));
const photos = series.map((owner, index) => {
  const id = `00000000-0000-4000-8000-00000000000${index}`;
  return { id, slug: `photo-${index}`, title: `Photo ${index}`, object_key: `uploads/${id}/display.webp`,
    owner_series_id: owner.id, published: false, categories: [], image_width: 1600, image_height: 1200 };
});

function fixture(t, rows = photos, error = null) {
  globalThis.seriesAdminClient = {
    auth: { async getClaims() { return { data: { claims: { sub: 'test-admin' } } }; } },
    from(table) {
      let projection;
      const query = {
        select(value) { projection = value; return query; }, eq() { return query; }, order() { return query; },
        async range() {
          if (table === 'photo_v3_collections') return { data: series, error: null };
          assert.equal(projection, '*,owner_series_id');
          return { data: rows, error };
        },
        async limit(size) { assert.equal(size, 0); assert.equal(projection, table === 'photo_v3_photos' ? 'owner_series_id' : 'public_view'); return { error }; },
      };
      return query;
    },
  };
  t.mock.method(globalThis, 'fetch', async () => Response.json([{ id: photos[0].id }]));
}

test('library resolves distinct canonical series names and derives public eligibility independently', async t => {
  fixture(t);
  const result = await getAdminPhotoLibrary();
  assert.deepEqual(result.map(photo => photo.ownerSeriesTitle), ['City', 'Still', 'WC']);
  assert.deepEqual(result.map(photo => photo.ownerSeriesId), series.map(owner => owner.id));
  assert.deepEqual(result.map(photo => photo.published), [true, false, false]);
  assert.equal(await isSeriesPublishingReady(), true);
});

test('pre-migration schema is reported as pending instead of producing a generic Series filter', async t => {
  fixture(t, null, { code: '42703', message: 'column owner_series_id does not exist' });
  assert.equal(await isSeriesPublishingReady(), false);
  await assert.rejects(getAdminPhotoLibrary(), /Could not load the photo library/);
});

test('missing ownership and unresolved owners cannot silently collapse into one filter option', async t => {
  for (const owner_series_id of [undefined, null, 'missing-series']) {
    fixture(t, [{ ...photos[0], owner_series_id }]);
    await assert.rejects(getAdminPhotoLibrary(), /no valid owning series/);
  }
});

test('connection failures are not mistaken for an unapplied migration', async t => {
  fixture(t, null, { code: '503', message: 'Unavailable' });
  await assert.rejects(isSeriesPublishingReady(), /Could not check series publishing setup/);
});

function draftListFixture({ drafts = [], members = [], subject = 'test-admin', fail } = {}) {
  const calls = [];
  globalThis.seriesAdminClient = {
    auth: { async getClaims() { return { data: { claims: { sub: subject } } }; } },
    from(table) {
      const call = { table, filters: [], orders: [] };
      const query = {
        select(value) { call.projection = value; return query; },
        eq(...args) { call.filters.push(args); return query; },
        in(field, ids) { assert.equal(field, 'collection_id'); call.ids = ids; return query; },
        order(field) { call.orders.push(field); return query; },
        async range(start, end) {
          calls.push({ ...call, start, end });
          assert.equal(end - start + 1, 1000);
          if (fail?.(table, start)) return { data: null, error: { message: 'Unavailable' } };
          if (table === 'photo_v3_collections') {
            assert.deepEqual(call.filters, [['kind', 'series'], ['published', false], ['is_public_copy', false]]);
            assert.deepEqual(call.orders, ['sort_order', 'id']);
            assert.ok(!call.projection.includes('*'));
            return { data: drafts.slice(start, end + 1), error: null };
          }
          assert.equal(table, 'photo_v3_collection_photos');
          assert.deepEqual(call.orders, ['collection_id', 'photo_id']);
          assert.ok(call.ids.length <= 100);
          assert.ok(call.projection.includes('photo_v3_photos!photo_v3_collection_photos_photo_id_fkey(title)'));
          return { data: members.filter(member => call.ids.includes(member.collection_id)).slice(start, end + 1), error: null };
        },
      };
      return query;
    },
  };
  return calls;
}

const draftRow = (id, publication = null) => ({ id, title: `Series ${id}`, sort_order: 0,
  legacy_bundle_id: null, updated_at: '2026-11-27T00:00:00Z', publication });

test('series list loads all draft and membership batches with only contained photo titles', async () => {
  const drafts = Array.from({ length: 1005 }, (_, index) => ({ ...draftRow(`draft-${index}`), sort_order: index }));
  const members = Array.from({ length: 1005 }, (_, index) => ({ collection_id: drafts[0].id, photo: { title: `Contained ${index}` } }));
  members.push({ collection_id: drafts[1004].id, photo: { title: 'Last batch photo' } },
    { collection_id: 'live-copy', photo: { title: 'Live only' } },
    { collection_id: 'selected-work', photo: { title: 'Selected only' } });
  const calls = draftListFixture({ drafts, members });
  const result = await getSeriesDrafts();
  assert.equal(result.length, 1005);
  assert.deepEqual(result.map(row => row.id), drafts.map(row => row.id));
  assert.equal(new Set(result.map(row => row.id)).size, 1005);
  assert.equal(result[0].photoCount, 1005);
  assert.deepEqual(result[0].photoTitles, members.slice(0, 1005).map(member => member.photo.title));
  assert.equal(result[1].photoCount, 0);
  assert.deepEqual(result[1].photoTitles, []);
  assert.deepEqual(result[1004].photoTitles, ['Last batch photo']);
  assert.deepEqual(calls.filter(call => call.table === 'photo_v3_collections').map(call => call.start), [0, 1000]);
  assert.equal(calls.filter(call => call.table === 'photo_v3_collection_photos').length, 12);
});

test('series list derives publication status and keeps draft edits separate', async () => {
  const publication = (published, public_view, draft_revision = '2026-11-27T00:00:00Z') => ({
    draft_revision, live: { published, public_view },
  });
  draftListFixture({ drafts: [draftRow('never'), draftRow('inactive', publication(false, 'archive', 'older')),
    draftRow('public', publication(true, 'series')), draftRow('archive', publication(true, 'archive')),
    draftRow('edited-public', publication(true, 'series', 'older')), draftRow('edited-archive', publication(true, 'archive', 'older')),
    draftRow('missing-live', { draft_revision: 'older', live: null })] });
  const result = await getSeriesDrafts();
  assert.deepEqual(result.map(row => row.status), ['draft', 'draft', 'published', 'archived', 'published', 'archived', 'draft']);
  assert.deepEqual(result.map(row => row.hasDraftEdits), [false, false, false, false, true, true, false]);
});

test('series list handles empty catalogs and blocks unauthenticated or non-admin reads', async () => {
  const emptyCalls = draftListFixture();
  assert.deepEqual(await getSeriesDrafts(), []);
  assert.equal(emptyCalls.length, 1);
  for (const subject of [null, 'other-user']) {
    const calls = draftListFixture({ subject });
    await assert.rejects(getSeriesDrafts(), /Redirect/);
    assert.equal(calls.length, 0);
  }
});

test('series list fails rather than returning partial drafts or photo-title batches', async () => {
  const drafts = Array.from({ length: 1001 }, (_, index) => draftRow(`draft-${index}`));
  draftListFixture({ drafts, fail: (table, start) => table === 'photo_v3_collections' && start === 1000 });
  await assert.rejects(getSeriesDrafts(), /Could not load the Series drafts/);
  const members = Array.from({ length: 1001 }, () => ({ collection_id: drafts[0].id, photo: { title: 'Contained' } }));
  draftListFixture({ drafts: drafts.slice(0, 1), members,
    fail: (table, start) => table === 'photo_v3_collection_photos' && start === 1000 });
  await assert.rejects(getSeriesDrafts(), /Could not load the Series photograph titles/);
});

const discoverableSeries = [
  { ...draftRow('c'), title: 'City', sort_order: 2, status: 'published', photoTitles: ['Night walk'], hasDraftEdits: true },
  { ...draftRow('a'), title: 'Flowers', sort_order: 1, status: 'archived', photoTitles: ['CITY garden'] },
  { ...draftRow('b'), title: 'Still life', sort_order: 0, status: 'draft', photoTitles: ['Flowers in a vase'], updated_at: '2026-11-28T00:00:00Z' },
];
const visibleIds = (search = '', status = 'all', sort = 'custom', drafts = discoverableSeries) =>
  filterSeriesDrafts(drafts, search, status, sort).map(row => row.id);

test('series discovery matches trimmed case-insensitive names and saved photo titles with combined statuses', () => {
  assert.deepEqual(visibleIds('  cItY  '), ['a', 'c']);
  assert.deepEqual(visibleIds('flowers'), ['b', 'a']);
  assert.deepEqual(visibleIds('city', 'archived'), ['a']);
  assert.deepEqual(visibleIds('city', 'published'), ['c']);
  assert.deepEqual(visibleIds('city', 'draft'), []);
  assert.deepEqual(visibleIds('no matching title'), []);
  assert.deepEqual(visibleIds('   '), ['b', 'a', 'c']);
  for (const status of ['published', 'archived', 'draft']) {
    assert.equal(filterSeriesDrafts(discoverableSeries, '', status, 'custom')[0].status, status);
  }
});

test('series discovery sorts without changing saved order and uses rank then ID to break ties', () => {
  assert.deepEqual(visibleIds('', 'all', 'name-asc'), ['c', 'a', 'b']);
  assert.deepEqual(visibleIds('', 'all', 'name-desc'), ['b', 'a', 'c']);
  assert.deepEqual(visibleIds('', 'all', 'updated'), ['b', 'a', 'c']);
  assert.deepEqual(visibleIds('', 'all', 'status'), ['c', 'a', 'b']);
  const tied = ['z', 'b', 'a'].map((id, index) => ({ ...discoverableSeries[0], id,
    title: index === 0 ? 'SAME' : 'same', sort_order: index === 0 ? 1 : 0 }));
  for (const sort of ['custom', 'name-asc', 'name-desc', 'updated', 'status']) {
    assert.deepEqual(visibleIds('', 'all', sort, tied), ['a', 'b', 'z']);
  }
  assert.deepEqual(discoverableSeries.map(row => row.id), ['c', 'a', 'b']);
  assert.deepEqual(discoverableSeries.map(row => row.sort_order), [2, 1, 0]);
  assert.deepEqual(visibleIds('', 'all', 'custom', []), []);
});

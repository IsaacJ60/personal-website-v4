# Series controls

Status: milestones 1–4 implemented; milestone 5 automated and supported browser checks passed. Manual native-confirmation, touch, and actual browser-zoom checks remain. Both migrations are applied to the hosted database. Requested November 27, 2026.

## Scope and working assumptions

- The management page is `/photo/admin/series`. Replace its pagination with one
  complete list that scrolls inside the available viewport. Keep the heading,
  navigation, search, filters, and save controls outside that scrolling region.
- Saved custom order controls the public `/photo/series` cards. Use the same
  order for `/photo/archive`, with each public page showing only its own series.
  Search, status controls, and contained scrolling apply to the admin list.
- Search matches a series name or the titles of photographs currently contained
  in its saved draft. Match case-insensitive substrings after trimming input;
  do not include photos merely owned by the series but removed from its sequence.
- Derive one status per series from its linked live publication:
  Published = public in Series; Archived = public in Archive; Draft = no active
  public version. A published/archived series with newer edits keeps its status
  and its separate "Draft edits" indicator. Archive remains publicly visible.
- Provide a status filter (All, Published, Archived, Draft) and sorting by Custom
  order, Name A–Z/Z–A, Recently updated, or Status (Published, Archived, Draft).
  Search/filter/sort affect the admin view; only saving custom order changes
  the public order.
- Start with numbered rows and accessible Move earlier/Move later buttons,
  following the existing photo-sequence controls. No drag-and-drop dependency
  is needed. Reordering is available only in Custom order with an empty search
  and All statuses, so hidden rows cannot make a move ambiguous.
- Reordering uses an explicit Save order / Cancel flow. Order-only saves take
  effect publicly without publishing unsaved title, photo, or cover edits.

## Existing implementation

- `app/photo/admin/(protected)/series/page.tsx` renders ten rows per page through
  `getSeriesDrafts(page)` in `features/photo-portfolio/data/admin.ts`, ordered by
  `updated_at`. It already reads publication state and membership counts.
- `photo_v3_collections.sort_order` already exists. Public reads in
  `features/photo-portfolio/data/catalog.ts` order by `sort_order`, then `id`.
  `getSeriesCards()` caches the resulting cards under `photo-series-cards`.
- Drafts and live snapshots are separate rows linked by
  `photo_v3_publications`; publishing copies the draft's `sort_order` to live.
- Collection updates currently advance `updated_at` through a trigger. Reordering
  needs to avoid false "Draft edits" badges and unnecessary editor conflicts.
- `features/photo-portfolio/portfolio.module.css` already constrains viewport
  scrolling for photo editors. Extend that pattern narrowly for the series list.

## Milestone 1: Persist a stable series order

- [x] Reuse `sort_order` on canonical series drafts and their linked live copies;
  do not introduce a second ordering model or change photo positions.
- [x] Add an additive migration using `supabase migration new`. Initialize draft
  ranks from the current public order, append never-published drafts
  deterministically, and synchronize linked copies without changing visibility.
- [x] Add an admin-only, invoker-rights transactional reorder RPC. Validate a
  complete, unique set of canonical series IDs; reject missing, unknown,
  Selected Work, and live-copy IDs. Assign contiguous nonnegative ranks.
- [x] Reuse the catalog's existing serialization lock before checking the
  submitted original ID/rank snapshot. Reject stale order or list membership
  rather than overwriting another window's changes; write all ranks atomically.
- [x] Update only ordering on draft/live pairs, including inactive linked copies.
  Make a narrowly scoped trigger adjustment so sort-order-only updates preserve
  content revisions; genuine content edits must still advance `updated_at`.
- [x] Append newly created series to the end under the same locking convention.
  Publishing, archiving, making private, and republishing retain a series's rank.
- [x] Refresh `utils/supabase/database.types.ts` for the new RPC.

Done when: an authorized atomic reorder persists through reload and republishing,
cannot expose drafts or publish draft edits, and leaves content revisions intact.

## Milestone 2: Load all series and searchable photo titles

- [x] Replace the page-number loader with an authenticated list loader returning
  stable IDs, names, ranks, revision/status metadata, counts, and contained photo
  titles. Keep the payload limited to what this list needs.
- [x] Fetch all results in bounded database batches with deterministic ordering;
  removing UI pagination must not silently stop at Supabase's response limit.
  Handle membership/photo-title response limits too, without per-series queries.
- [x] Search saved draft memberships, not just owning-series relationships or
  live snapshots. Keep private search data behind `requirePortfolioAdmin()`.
- [x] Remove only the series page's page-number parsing, redirects, and
  `AdminPagination` usage. Retain pagination used elsewhere in the admin.

Done when: every canonical series is loaded exactly once, including lists beyond
one database response, with accurate status, counts, and photo search matches.

## Milestone 3: Build the contained list and discovery controls

- [x] Keep the route as a server loader and add a focused client list component
  for search, status filtering, sorting, and ordering state.
- [x] Add the search field, status filter, sort selector, result count, and clear
  controls. Combine search and status filtering; use custom rank then ID as
  deterministic tie-breakers for other sorts.
- [x] Preserve series editor links, photograph counts, publication badges,
  imported markers, and "Draft edits" details.
- [x] Use a viewport-bounded flex layout with `min-height: 0` and a list region
  using `overflow-y: auto` and `overscroll-behavior: contain`. Scope the outer
  page scroll lock to this route; keep toolbar wrapping usable on small screens.
- [x] Provide a labelled, keyboard-focusable scrolling region, visible focus,
  an empty-catalog state, and a distinct no-matches state with a reset action.

Done when: all matches are reachable by scrolling only the list, while controls
remain visible on desktop, mobile, short viewports, and browser zoom.

Milestone 3 verification: 12 targeted tests, changed-file lint, and typecheck passed. Browser checks used a temporary synthetic 60-series preview (removed afterward) because the local admin session requires sign-in. Search, combined filters, all sorts, reset, empty states, visible keyboard focus, and wheel/keyboard contained scrolling passed at desktop, mobile, and short viewport sizes, including 640×400 as a zoom-equivalent layout check. Authenticated browser checks and actual browser zoom/touch checks remain for milestone 5.

## Milestone 4: Connect reorder controls to the public display

- [x] Add row positions and Move earlier/Move later buttons with series-specific
  accessible labels. Disable moves at the list boundaries and during saves.
- [x] Track the original and pending order; show Save order / Cancel only when
  changed. Keep sort/search/filter changes from hiding pending edits by disabling
  those controls until the order is saved or cancelled.
- [x] Add a validated server action in `app/photo/admin/actions.ts`, using the
  authenticated RPC. Preserve pending order on failure; show a reload message
  for conflicts and an announced success/error status.
- [x] Guard navigation away while order changes are unsaved, using the existing
  editor navigation-guard pattern.
- [x] On success expire `photo-series-cards` and revalidate the admin list and
  affected public listings. Preserve public card projection and visibility rules.

Done when: saving a reorder changes public Series/Archive card order after
refresh, cancelling restores the original, and failures never leave partial ranks.

Milestone 4 verification: 16 targeted tests, all 91 database tests, changed-file lint, and typecheck passed. Authenticated browser checks verified move/cancel, locked discovery controls, saving, reload persistence, public Series/Archive order, and second-window conflict handling with pending changes retained. Original catalog order was restored after testing; hashes confirmed unchanged content revisions, publication mappings, and photo memberships. Live verification exposed PostgREST retrying custom 40001 exceptions; the additive conflict-response migration now returns PT409 and is applied remotely. Native navigation-confirmation dismissal, touch, and actual browser zoom still need final browser coverage.

## Milestone 5: Verify the complete flow

- [x] Extend the existing series-admin/card tests for full-list batching,
  membership-title search, all three status definitions, combined controls,
  stable sorting, and preserved public ordering.
- [x] Add database coverage for admin/non-admin/anonymous access, invalid and
  duplicate IDs, stale submissions, atomic rollback, appended series,
  draft/live synchronization, unchanged content revisions, and republishing.
- [x] Run targeted tests with `node --test scripts/test-series-admin.mjs
  scripts/test-series-cards.mjs` (plus any focused new test file), then
  `npm run test:db` for the migration/RPC changes.
- [x] Run `npm run lint -- --quiet <changed TS/TSX files>` and
  `npx --no-install tsc --noEmit --pretty false` once changes are ready.
- [x] Browser-check search by series/photo title, each filter and sort, reorder
  save/cancel/error handling, reload persistence, and public Series/Archive order.
  Include published series with draft edits and a stale second-window save.
- [ ] Confirm with enough rows that wheel/touch/keyboard scrolling changes the
  list's scroll position while the document stays fixed. Check mobile, short
  viewports, zoom, focus visibility, and unsaved-navigation protection.

Done when: targeted checks pass and the admin-to-public flow matches the scope
above. Milestone 1 adds a migration, RPC types, and local database coverage; the migration was applied to the hosted photos project on November 27, 2026.

Milestone 5 results: all 20 targeted tests pass, including added public-placement order and navigation-guard behavior coverage. All 91 database tests passed after the conflict-response migration; no database changes followed that successful run. Final changed-file lint and typecheck pass. Authenticated discovery controls passed against all 20 real series (7 Published, 12 Archived, 1 Draft). Keyboard/wheel scrolling and visible focus passed at 1280×800, 390×680, 640×400, and 320×480; document scrolling stayed at zero. A compact-layout fix preserves list space on short screens with pending Save/Cancel controls. Public order and stale saves were verified in milestone 4 and the original order restored. No content or order was saved during milestone 5.

Remaining manual checks: native confirmation dismissal cannot be inspected through the browser API; automatic approval review rejected a surrounding ChatGPT-window screenshot because it could include private chats. Touch input is not exposed by the available browser tools, and the browser zoom shortcut had no effect; responsive zoom-equivalent layout checks passed, but actual zoom and touch are not claimed as verified.

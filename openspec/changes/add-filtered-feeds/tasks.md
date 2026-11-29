# Tasks

## 1. Filters in the shared package

- [x] 1.1 Move `Filters`, `NO_FILTERS`, `organisationKey`, `applyFilters`, `hasFilters`, the list grouping and `lastConfirmed`/`yearsSince` into `shared/src/filters.ts`. Add `parseFilters(params)` and `appendFilters(params, filters)`, and export the module as `@openmrs-atlas/shared/filters`. Re-export from `web/src/lib/` so components keep their imports, and make `urlState.ts` use the new parse and append functions. The existing unit tests pass unchanged. Add shared tests for the parse and append round trip, and check that the web build's chunk sizes stay within a few kB.

## 2. Events and the feed

- [x] 2.1 In `shared/src/feed.ts`, add `feedEvents(changes, rows = 5000)` and change `toRss(snapshot, events, siteUrl, filter?)`. Unit tests:
  - the unfiltered output is the same as before for the existing fixtures;
  - filtered by organisation in another spelling, by country plus type, and with `closed=hide`;
  - the channel title, description, link and `atom:link` for a filter;
  - nothing matches gives a valid feed with no items;
  - an event older than 500 rows reaches a filtered feed.
- [x] 2.2 In `service/src/publish.ts`, write `feed-events.json` with the other files. Publish test: the file holds only `at`, `id` and `kind`, and no user or fields.
- [x] 2.3 In `service/src/site.ts`, serve `/rss` by query: the file when there are no filters, otherwise built from the cached `atlas.json` and events, and 503 before the first publish. Site tests:
  - `/rss` and `/rss?map=…` give the file;
  - `/rss?org=…` gives a filtered feed with `CACHE.published`;
  - `/data/feed-events.json` gives 404;
  - a missing events file gives 503.
- [x] 2.4 Update the service README's feed notes.

## 3. Links

- [x] 3.1 Add the `<link rel="alternate">` for `/rss` to `web/index.html`.
- [x] 3.2 In `ShareViewDialog`, add "Follow this view" with `viewFeed(filters, origin)` and "Copy feed link", recording `share` with `feed_copy`. Component test for the address (no `map=` or `colour=`) and the event. E2E: the dialog shows the feed address for an organisation filter.

## 4. Checks and staging

- [x] 4.1 Run the format check, typecheck, lint, unit tests, the e2e suite and the build.
- [x] 4.2a Date arrivals missing from the log by `created_at` in filtered feeds, and name organisations in their usual spelling. Unit tests for both, and that the plain feed is unaffected.
- [ ] 4.2 Push to `main`, update `gode`, and wait for a publish. Then fetch `/rss?org=…` on staging and check the result with an RSS validator.
- [ ] 4.3 (manual) On staging, copy "Follow this view" for an organisation and add it to a feed reader. Optionally, check that adding `https://atlas-stg.openmrs.org/` to a reader finds the feed.

## Workflow follow-up

- Archive with its specs synced once 4.3 passes, and release it in 4.2. Then update the backlog's feed item to say only Atom is left.

# Design

## Context

- **Where the feed comes from.** `toRss` (in `shared/src/feed.ts`) runs during each publish. It reads the newest 500 change-log rows from the sheet, turns them into events (kind, marker and time), keeps events for published markers, and writes `rss.xml`. The service serves that file at `/rss`.
- **Why the service needs a copy.** The change log lives only in the sheet, and the service doesn't read the sheet on a visitor's request. A filtered feed therefore needs the events saved somewhere the service can read.
- **Where filtering lives today.** It's in the web app: `web/src/lib/filters.ts`, with `groups.ts` and `freshness.ts`. Reading filters from an address is `parseUrlState`, also in the web app. The web app imports `@openmrs-atlas/shared` as types only, plus small runtime subpaths such as `/lookups`, so the shared package's country data stays out of the bundle.

## Goals / Non-Goals

**Goals:**

- One implementation of filter matching, used by the map, the embed and the feed.
- A filtered request does no sheet reads and stays cheap: about 450 markers and at most 5,000 events.

**Non-Goals:**

- Caching per query. Building a feed takes milliseconds, and `Cache-Control` lets readers and proxies cache it.

## Decisions

### Move filters into the shared package

`shared/src/filters.ts` holds:
- the `Filters` type and `NO_FILTERS`;
- `organisationKey`, `applyFilters` and `hasFilters`;
- `parseFilters(params)` and `appendFilters(params, filters)`.

It also needs the distribution and version grouping (`listsOf`, `groupOf`) and `lastConfirmed`/`yearsSince`, so those move with it or are imported from shared modules with no country data. It's exported as the subpath `@openmrs-atlas/shared/filters`.

In the web app, `filters.ts`, `groups.ts` and the `Filters` type re-export from shared, so components don't change. `parseUrlState` and `formatUrlState` call `parseFilters` and `appendFilters`. The existing unit tests move with the code, or stay in the web app and test the re-exports.

*Alternative:* copy the matching into the service. Rejected, because two copies would drift, and the spec says the feed matches as the map does.

### Save the events at publish

`feed.ts` gets a step of its own: `feedEvents(changes, rows = 5000): FeedEvent[]`. It returns events for all markers, newest first, so a marker that is published later still has its history.

The publish writes these to `feed-events.json` as `{ generated_at, events: [{ at, id, kind }] }`. It goes through the same `snapshots.write` as the published files. It isn't added to `PUBLISHED`, so `/data/` never serves it, and it isn't kept in `history/`.

`toRss(snapshot, events, siteUrl, filter?)` then builds either feed:
- with no filter, the same items as today, so `rss.xml` doesn't change, except that it now reaches back past 500 rows when the newest changes are for unpublished markers;
- with a filter, the channel title becomes "OpenMRS Atlas: Partners In Health · Kenya" and the description lists the filters. The `<link>` is the Atlas view with those filters, and `atom:link` is the filtered feed's own address.

A marker with no logged "add" event (the log starts at the 3.0 cutover) gets one dated by its `created_at`, in filtered feeds only, so a quiet organisation's feed lists its sites from the start. The plain feed keeps to logged events.

Organisations are named in their usual spelling (`organisationSpellings`, shared with the filter panel). Other labels use the values as given, country codes as English names, `confirmed=2` as "confirmed in the last 2 years", and `closed=hide` as "open sites only".

### Serve `/rss` by query

In `site.ts`, `/rss`:
1. Parses the query with `parseFilters`.
2. If `hasFilters` is false, sends `rss.xml` as today.
3. Otherwise reads `atlas.json` and `feed-events.json`. They're cached in memory until the files' modification time changes, so most requests do no file reads.
4. Answers with `toRss(…, filter)`, `application/rss+xml` and `CACHE.published`.

If either file is missing, as before the first publish after deploying, it answers 503 with a short message rather than an empty feed that readers would accept as real.

`confirmed=` is judged at request time, as the map judges it when loaded.

### Links

- **Home page:** `index.html` gets `<link rel="alternate" type="application/rss+xml" title="OpenMRS Atlas" href="/rss">`.
- **Share this map dialog:** a third part, "Follow this view", shows `viewFeed(filters, origin)` as `/rss` plus `appendFilters`, without `map=` or `colour=`, with a "Copy feed link" button. The hint says the feed lists the newest changes to the sites shown. With no filters, it's the full feed.

## Risks / Trade-offs

- **[The events file goes stale if a publish fails partway]** → It's written in the same `snapshots.write` call as `atlas.json`. Each file is written whole and renamed into place, so a request sees either the old or the new copy.
- **[Moving the filters breaks the web bundle split]** → `shared/src/filters.ts` imports no country data, and the build check confirms the `embed` and main chunks don't grow by more than a few kB.
- **[Feed readers polling many filtered addresses]** → Each response is cached for 5 minutes, and the work per request is small. The service's existing rate limits cover `/api` only, which is fine at this load.

## Migration Plan

Deploying adds the code. Until the next publish, which is the next edit, the nightly run or a publish from the sheet, filtered requests answer 503. The unfiltered `/rss` is unaffected. Rolling back drops the filtered answers, and `/rss?org=…` falls back to the full feed.

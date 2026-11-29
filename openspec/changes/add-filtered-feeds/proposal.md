# Proposal

## Why

Atlas 4.2 lets people filter the map by organisation, share that view and embed it on their own sites. A feed for the same view is the natural partner: Partners In Health, or anyone following OpenMRS in Kenya, could follow just their sites in a feed reader, Slack or a website widget. Today there's one feed, of everything, at `/rss` (design spec X3). Nothing on the site links to it, so few people know it exists.

The backlog lists "an Atom feed, or feeds filtered by country or type". This change takes the filtered half.

## What Changes

- **Filtered feeds at `/rss`.** `/rss` takes the same filter parameters as a shared view: `type=`, `dist=`, `version=`, `country=`, `org=`, `confirmed=` and `closed=hide`. Each filter is matched exactly as the map matches it, so a feed and the map show the same sites.
  - **Items:** a filtered feed has the newest 50 events for the markers that match.
  - **Channel:** its title and description name the filters, and its link opens the Atlas at that view.
  - **Unchanged:** `/rss` with no filters is the same feed as today. Other parameters, such as `map=` or `marker=`, are ignored.
- **Deeper history for small feeds.** Each publish also saves the recent feed events: the time, marker and kind of each change, from the newest 5,000 rows of the change log. A small organisation's feed still has items even when the newest 500 changes, which today's feed reads, are all elsewhere. The file is kept beside the published files and never served.
- **Feed links on the site.**
  - The Share this map dialog gets "Follow this view": the filtered feed's address with a copy button.
  - The home page names `/rss` in a `<link rel="alternate">`, so browsers and feed readers can find it.
- **One filter code path.** The filter matching moves from the web app to the shared package, so the map and the service can't drift apart.

### Out of scope

- **Atom.** Feed readers handle RSS 2.0 well, and it can be added later on the same events.
- **Feeds by map area.** `map=` describes a view, not a set of sites.
- **New event kinds or item content.** The items stay as they are, with public fields only.
- **Email alerts for a filtered view.**

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `change-feed`: adds filtered feeds, links to the feed on the site, and a deeper event history.

## Impact

- **Shared:**
  - `shared/src/filters.ts`, with `Filters`, `parseFilters`, `formatFilters`, `applyFilters` and `organisationKey`, moved from `web/src/lib/` and exported as `@openmrs-atlas/shared/filters`;
  - in `feed.ts`, the feed events become their own step, and `toRss` takes events and an optional filter.
- **Service:**
  - `publish.ts` writes `feed-events.json`;
  - `site.ts` builds a filtered `/rss` on request, from `atlas.json` and the events, cached for 5 minutes like the published files.
- **Web:**
  - imports switch to the shared filters;
  - the Share this map dialog gets "Follow this view";
  - `index.html` gets the feed link.
- **Docs:** the service README's feed notes.

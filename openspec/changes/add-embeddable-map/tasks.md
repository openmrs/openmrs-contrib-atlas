# Tasks

## 1. Framing and the page

- [x] 1.1 In `service/src/site.ts`, let `contentSecurityPolicy` take the frame ancestors, add `"embed.html"` to `pageHeaders` with `frame-ancestors *`, and add it to the `pages` map. Unit tests:
  - `/embed` is served with `frame-ancestors *` and otherwise the map page's policy;
  - `/`, `/reminder` and `/world` keep `frame-ancestors 'self'`.
- [x] 1.2 Add `web/embed.html` (noindex) and the `embed` Vite entry. Add `web/src/embed/main.tsx` with no analytics, and an `EmbedPage` that loads the data, applies `parseUrlState` filters and colouring, and shows `AtlasMap`. Unit test: features from a parsed `org=` address match `applyFilters`.
- [x] 1.3 Starting view: use `map=` when given; otherwise fit the filtered markers (padding, maximum zoom 8), or `worldView` with no filters or no match. Add an optional `cooperativeGestures` prop to `AtlasMap` and set it on the embed. Unit test for the bounds helper.
- [x] 1.4 Update `infra/README.md`, "Security headers": the one page any site may frame, and why it's safe.

## 2. Strip and card

- [x] 2.1 The strip:
  - the logo and "OpenMRS Atlas", linking in a new tab to the Atlas at the embed's state on the page's own origin;
  - the implementation and country counts for the sites shown;
  - a read-only "Key" disclosure, open at 600 px or wider;
  - the messages for "couldn't load" and "no sites match".

  Component tests for the counts, the link address and both messages.
- [x] 2.2 The marker card: name, organisation, type and country, and "Open in the Atlas" (`permalink`, new tab, `rel="noopener"`). It closes with its button, Escape or a click on the map. Component test.

## 3. Share this view

- [x] 3.1 Add `viewLink(state, origin)` and `embedSnippet(state, origin, { width, height, fit })` to `urlState.ts` and `share.ts`, and `view_link`, `embed_copy` and source `view` to the share types. Unit tests:
  - no `marker`, `panel`, `sort` or `share`;
  - `fit` drops `map=`;
  - full width × 500 by default;
  - sizes clamped to 200–4000;
  - attribute values escaped.
- [x] 3.2 Add `ShareViewDialog`, opened by a Share tool button (share icon) between List and Download in `App.tsx`. It has the link with Copy, and the snippet with Copy, a size choice (full width × 500, or width × height) and a starting-view choice (fit by default when a filter is on). It handles focus, Escape and copy feedback like `ShareDialog`, and records the share event on copy. Component tests for the snippet updating with each choice and for the events.

## 4. End to end, checks and staging

- [x] 4.1 E2E:
  - "Share this view": filter by an organisation, open Share, and check the link and snippet (`org=`, size, fit). Open the link and check the view returns.
  - "Embed page": open `/embed?org=…` at 1024 × 600 and at 320 × 300, and check the pins, counts and strip link. Click a marker for the card, press Escape, and check scrolling over the map doesn't zoom it.
  - "Framed": a test page on another origin frames `/embed` and it shows; framing `/` is refused.
- [x] 4.2 Run the format check, typecheck, lint, unit tests, the e2e suite and the build.
- [x] 4.3 Push to `main` and update `gode`.
- [x] 4.4 (manual) On staging:
  - share a filtered view and open the link;
  - paste the embed snippet into a page on another site (a local HTML file served from any host works) and check the map, strip, card and links, on a desktop and a phone.

## 5. Visits from embeds

- [x] 5.1 Tag the strip's and the card's links with `utm_source=embed` (the card links to `/?marker=<id>`, since the permalink page's redirect drops the tag), and give Google Analytics the address as opened, before the app rewrites it. Unit tests for the links and for `initAnalytics`; the e2e embed test checks both links.
- [x] 5.2 Run the checks, push to `main` and update `gode`.

## Workflow follow-up

- Archive with its specs synced once 4.4 passes. Remove M10 from `openspec/backlog.md`. Then release 4.2 with the other four changes.

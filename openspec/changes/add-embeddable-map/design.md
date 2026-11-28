# Design

## Context

- The map page (`web/index.html`, `App.tsx`) already keeps the view, colouring and filters in the address (`urlState.ts`). It also loads search, sign-in, panels and Google Analytics.
- `world.html` set the pattern for a second map page: its own Vite entry and a small React root around the shared `AtlasMap`, `toFeatures` and `palette`. The service serves it with `pageHeaders`.
- Every page gets the same policy from `contentSecurityPolicy()`, with `frame-ancestors 'self'`.
- `AtlasMap` takes features, a starting view and an `onSelect`. Clusters, fading and pins are already in it.

## Goals / Non-Goals

**Goals:**

- The embed loads only what it needs: the map, the data and a strip, with no auth, search, analytics or lazy panels.
- One parser for view addresses, so the embed and the Atlas read the same parameters the same way.

**Non-Goals:**

- A dark theme for the embed. The site has no dark theme today, although the world images draw one.
- Embedding a single marker. The badge in the marker's Share dialog covers that.

## Decisions

### A fourth Vite entry, `embed.html`

`web/embed.html` and `web/src/embed/` (`main.tsx`, `EmbedPage.tsx`, `embed.css`). They reuse `parseUrlState`, `applyFilters`, `listsOf`, `palette`, `legendEntries`, `toFeatures`, `computeStats` and `AtlasMap`. The service already maps clean paths to `.html`, so `/embed` needs only an entry in the `pages` map.

*Alternative:* an `?embed=1` mode in `App.tsx`. Rejected because the embed would load the whole app, and a mode in `App.tsx` would need guards on every panel and on sign-in. A page of its own also gets its own framing policy without special cases.

### The framing policy is per page

`contentSecurityPolicy(keycloakIssuer, { framedBy })` gets an option, and `pageHeaders("embed.html")` passes `*` for `frame-ancestors`. Every other page keeps `'self'`. Nothing else in the policy changes: the embed never uses Keycloak or Analytics, but sharing one policy keeps the code simple and is no less strict for the other pages.

*Alternative:* list allowed partner origins. Rejected: the content is public, and a list would need a deploy for every new partner (see proposal, Out of scope).

### Starting view

`map=` is honoured as on the Atlas. Without it, the embed fits the bounds of the filtered markers once the data loads: `fitBounds` with padding and a maximum zoom of 8, so one site doesn't fill the frame with streets. If no filters are set, or nothing matches, it uses `worldView(frame width)`. An embed of an organisation then stays right however big the frame is, and as that organisation adds sites.

The Share dialog's "Starting view" choice controls `map=`. "Fit to the sites shown" is the default when any filter is on, and "This map area" otherwise.

### Scroll and touch: cooperative gestures

`AtlasMap` gets an optional `cooperativeGestures` prop, passed through to MapLibre. With it, the map zooms only with Ctrl/⌘ and scroll, and pans only with two fingers on touch, and MapLibre shows its own hint. Without it, a page scrolled with the pointer over an embed would get stuck on the map. The Atlas itself doesn't set the prop.

### The strip and the card

- **The strip** sits on top of the map in the frame's top-left corner, with:
  - the logo and "OpenMRS Atlas", linked in a new tab with `rel="noopener"` to `viewLink` of the embed's filters and colouring, at the map area it shows now;
  - the counts from `computeStats`;
  - a "Key" disclosure listing `legendEntries` read-only. It starts open in frames 600 px wide or wider.
- **The card** opens from `onSelect`. It is anchored at the bottom, above the attribution, and shows `name`, `organisation`, type and country (`countryName`). "Open in the Atlas" links to `permalink(id, siteUrl)`. It closes with its close button, Escape, or a click on empty map.

Links are built on the embed page's own origin, which is always the Atlas's (it's the frame's address, not the partner's), so staging embeds point at staging.

### Share this view dialog

A `ShareViewDialog` component follows `ShareDialog` for focus handling, Escape and copy feedback. It is opened by a new tool button in the top bar between List and Download, using a share icon. Two new pure helpers go in `urlState.ts` and `share.ts`:

- `viewLink(state, origin)` builds the address without the marker, panel, sort or share;
- `embedSnippet(state, origin, { width, height, fit })`, where `fit` drops `map=`, returns:

  ```html
  <iframe src="…/embed?…" title="OpenMRS Atlas map" width="100%" height="500" style="border:0" loading="lazy" allowfullscreen></iframe>
  ```

  Widths and heights are whole numbers, clamped to 200–4000.

On phone-width screens (480 px or less) the button is hidden. Six buttons left the search box too narrow to use there, embedding is done from a computer, and a phone's browser can share the address itself.

Copying records `track("share", { method: "view_link" | "embed_copy", source: "view" })`, which extends `ShareMethod` and `ShareSource`.

## Risks / Trade-offs

- **[Clickjacking on `/embed`]** → The embed has no actions: no sign-in, no forms and no state-changing requests. Everything it links to opens in a new tab, where the Atlas's own framing rule applies.
- **[A partner frames the page at an awkward size]** → The strip and the card work from a 300 × 250 frame upwards. The key collapses in small frames. An e2e test checks a 320 × 300 viewport.
- **[A filter value later renamed]** → An embed of `org=` for a spelling that no longer exists shows "No sites match" with a link to the Atlas, rather than an empty map with no explanation.
- **[Load on the service]** → Each embed view fetches `atlas.json` and the tiles, as a visitor to the map does, and the tiles come from OpenFreeMap. The embed skips the app's scripts, so it costs less than a visit.

## Migration Plan

Nothing to migrate. Rolling back removes `/embed`, and partner frames then show the Atlas's 404. Ships in 4.2 with `add-organisation-filter`.

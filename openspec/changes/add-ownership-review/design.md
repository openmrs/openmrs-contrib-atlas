# Design

## Context

- **What the service already loads.** `MarkerEditor.me()` and `read()` in `service/src/edits/markers.ts` already load every tab on each request through `this.tabs()`. That includes `private` (owner and editors), `pending` (transfers, through `openOffer`) and `claims` (through `pendingClaims()`). So one more read over the same tabs costs no extra calls to the sheet.
- **What admins can already see.** An admin's `read()` returns `owner`, `editors` and `offer_to`. An admin's `me()` returns every pending claim (`review`), including its message.
- **My markers.** `MyMarkers.tsx` lists a person's markers. Choosing an entry calls `openMine` in `App.tsx`. A marker on the map opens its details, with a back control set through `cameFrom`. A hidden or invalid marker opens straight in the form.
- **Name lookups.** `GET /api/accounts/:username` returns `{ username, name }` for one account. It shares the 30-a-minute `searches` limit with search.
- **Fresh sign-in.** The rule requiring a sign-in within the last 10 minutes covers admin-only actions, not reads.

## Goals / Non-Goals

**Goals:**
- One request serves both the Ownership panel and the admin details card.
- The panel and card don't call Keycloak unless an admin asks for a name.
- Reuse the existing patterns: opening from My markers, back controls, `useEscape`, lazy-loaded panels, and the URL panel state.

**Non-Goals:**
- No paging or server-side search. About 450 rows is small enough to send and filter in the browser.
- No caching on the server beyond what `tabs()` already does.

## Decisions

### `GET /api/ownership`, admin-only, built from the tabs already loaded
- **What:** add `MarkerEditor.ownership(person)` beside `me()`. It throws `forbidden()` unless `person.admin`, and skips rows whose status is `deleted`.
- **Response:**
  ```
  { markers: [{ id, name, country, status, owner, editors,
                transfer?: { to, expires_at },
                claims: [{ username, created_at }] }] }
  ```
- **Route:** it is mounted under `/api`, so the existing bearer check gives a visitor 401. It doesn't use the recent-sign-in check.
- **Alternatives considered:**
  - Adding the same data to `/me` for admins. That would make every admin's `/me` heavier, and `/me` is fetched on every refresh.
  - Fetching `read()` for each marker. That means hundreds of requests.
  - Leaving out claim messages keeps the response small, and they're already shown in each marker's details.

### One cached ownership list in the web, shared by the panel and the card
- **Where it lives:** a small hook, `useOwnership(me)`, in `App.tsx`. It fetches lazily the first time an admin opens the panel or a marker's details.
- **When it refetches:** it drops its data after any `applyResult` or `refresh()` in the same tab, and fetches again when it's next needed.
- **The card's lines:** the card looks its marker up in this list.
  - While the list is loading, or if it failed, the card shows no ownership lines. It never shows a spinner in the card.
  - The panel shows the error with "Try again".
- **Alternative considered:** fetching `read()` when an admin selects a marker. That is simpler for the card alone, but it means a request for every marker opened and duplicates the data the panel needs anyway.

### The panel mirrors My markers and the site list
- **Component:** `OwnershipPanel.tsx`, lazy-loaded inside the existing `Suspense`.
- **Controls:** a search box, three checkboxes and a sort `<select>`. The search, filters and sort are held in `App.tsx`, so "Back to Ownership" can restore them. The same applies to focus, through `backFocus`.
- **Opening a marker:** opening works as `openMine` does, with `cameFrom: { panel: "ownership", id }`. `openMine` is generalised to take the panel to return to.
- **Back control:** labelled "Back to Ownership", like "Back to the list".
- **URL:** add `ownership` to `SIGNED_IN_PANELS` in `urlState.ts`. For someone who isn't an admin, App drops the panel once `me` is loaded.
- **Entry point:** an "Ownership" button in My markers, shown only when `me.admin`. The account button stays as it is, so the top bar is unchanged.

### Names on demand through the existing account lookup
- **Component:** an `<AccountName username>` element.
- **Showing the name:**
  - On pointer enter or focus, after a 300 ms pause, it calls `/accounts/:username`.
  - It shows the name in a `data-tip`-style tooltip, plus `aria-describedby` text.
- **Remembering names:** names go in a module-level `Map` for the visit.
- **Failures:** a 404, a 429 or a Keycloak error shows "Name unavailable". Failures aren't remembered, so the next point or focus tries again.
- **Alternative considered:** looking up every name in the endpoint. That is around 200 calls to Keycloak per request, and it would break the limit on lookups.

### CSV built in the browser
- **How:** reuse the CSV quoting helper from the download panel if it can be shared from `web/src/lib/`. Otherwise add a small `toCsv` with tests.
- **File name:** `openmrs-atlas-ownership-YYYY-MM-DD.csv`, named like the public CSV download.
- **Why not the service:** a server CSV route would need its own auth and tests. The browser already has exactly the rows the admin is looking at.

## Risks / Trade-offs

- **[The list goes stale when another admin, or the sheet, changes ownership]** → It's refetched after this tab's own changes, and whenever the panel is reopened after a change. Reopening the page gets the latest. That's good enough for reviewing.
- **[The response holds every username]** → The endpoint is admin-only, and admins can already see all of this one marker at a time. Tests cover the 403 and 401 answers, and check that no emails or messages are returned.
- **[Hovering over many names uses up the search limit]** → The 300 ms pause, the cache for the visit, and the "Name unavailable" message with a retry keep it within the limit.

## Migration Plan

- No data migration. The release cycle is as usual: staging, then a review, archive, a tag, and the production update with the user's OK.
- Rollback is reverting the image, since nothing persistent changes.

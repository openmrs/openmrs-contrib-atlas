# Tasks

## 1. Service: the ownership list

- [x] 1.1 Add `MarkerEditor.ownership(person)` in `service/src/edits/markers.ts`:
  - It throws 403 unless `person.admin`.
  - It skips `deleted` markers.
  - It returns id, name, country, status, owner, editors, a pending transfer (`to`, `expires_at`) from `openOffer`, and pending claims (`username`, `created_at`) from `pendingClaims()`.
  - Verify with a unit test against the `testing.ts` sheet.
- [x] 1.2 Mount `GET /api/ownership` in `service/src/api.ts`, with no recent-sign-in check. Verify with tests in `api.test.ts`:
  - an admin gets every marker that isn't deleted, with its transfer and claims;
  - an owner who isn't an admin gets 403;
  - no token gives 401;
  - the response has no contact email, claim message or `email`;
  - an admin whose sign-in is older than 10 minutes still gets 200.
- [x] 1.3 Document `GET /api/ownership` in `service/README.md`, beside the other signed-in endpoints, and check that it matches the response shape in the tests.

## 2. Web: data, names and CSV

- [x] 2.1 Add the `Ownership` and `OwnershipEntry` types and `fetchOwnership()` to `web/src/lib/api.ts`, and verify with `npm run typecheck`.
- [x] 2.2 Add a `useOwnership(me)` hook, in `web/src/lib/` or `App.tsx`. It fetches lazily, only for admins, and is dropped after `applyResult` and `refresh()`. Verify with a unit test:
  - it fetches once for two consumers;
  - it fetches again after it has been dropped;
  - it never fetches for someone who isn't an admin.
- [x] 2.3 Add the `AccountName` component. It looks a name up after a 300 ms pause on pointer enter or focus, through `/accounts/:username`. Names are kept in a cache for the visit, and a failure shows "Name unavailable" and isn't cached. Verify with unit tests:
  - nothing is looked up until it's pointed at or focused;
  - the cache is hit on a second hover;
  - a 429 shows "Name unavailable", and the next attempt retries.
- [x] 2.4 Add a CSV helper for the browser, with the same quoting as `csvCell` in `shared/src/snapshot.ts`. Either move the quoting to a light shared subpath, or add `web/src/lib/csv.ts`; don't import `snapshot.ts` into the web. Verify with a unit test that commas, quotes and line breaks are quoted, and that the column order is: id, name, country, status, owner, editors, transfer_to, transfer_expires, claims, claimants.

## 3. Web: the Ownership panel

- [x] 3.1 Add `ownership` to `SIGNED_IN_PANELS` in `web/src/lib/urlState.ts`, and drop it once `me` is loaded for someone who isn't an admin. Verify with `lib.test.ts` cases for parsing and writing `panel=ownership`.
- [x] 3.2 Build `web/src/components/OwnershipPanel.tsx`, lazy-loaded in `App.tsx`. It has:
  - entries, as in the spec's "Ownership entries" requirement, with `AccountName` for each OpenMRS ID;
  - the "<shown> of <total>" count;
  - a search box;
  - the "No owner", "Transfer pending" and "Has claims" checkboxes;
  - sort by site or owner;
  - "Download CSV";
  - an error with "Try again";
  - Escape and a close button, through `useEscape`.

  Verify with component tests for search across owner, editor, recipient and claimant, combined filters, sorting by owner with no-owner markers last, the count, and the CSV rows matching what's shown.
- [x] 3.3 Add an "Ownership" button to `MyMarkers.tsx` for `me.admin` only, and verify with a component test that it is absent for someone who isn't an admin.
- [x] 3.4 Generalise `openMine` and `cameFrom` in `App.tsx` so an Ownership entry opens a marker:
  - a marker on the map opens its details, and any other marker opens in the form;
  - the details show "Back to Ownership", which restores the search, filters and sort, and focuses the entry.

  Verify with a component or e2e test.
- [x] 3.5 Add styles in `web/src/styles.css`, reusing the panel and list styles from My markers and the site list. Verify the panel at desktop and phone widths in the e2e screenshots, or by running the app.

## 4. Web: ownership in the details card

- [x] 4.1 Pass the marker's ownership entry to `MarkerDetails` for admins only. It shows "Owner: <id>" or "Owner: none", then "· Editors: …", and "Transfer offered to <id>", each ID through `AccountName`. Nothing is shown while the list is loading or after it fails. Verify with component tests for an admin, someone who isn't an admin, a visitor, and a marker with no owner.
- [x] 4.2 Check that the card updates after an admin approves a claim or changes the owner in the same tab, with a component or e2e test, and that the ownership list is fetched once for several markers opened.

## 5. End-to-end and checks

- [x] 5.1 Add `web/e2e/ownership.spec.ts`, which stubs `/api/me`, `/api/ownership` and `/api/accounts/*` as `claims.spec.ts` does, and covers:
  - opening the panel from My markers as an admin;
  - no button for someone who isn't an admin;
  - opening the Atlas at `panel=ownership`;
  - searching and filtering;
  - opening an entry and going back;
  - downloading the CSV;
  - showing a name on hover;
  - the ownership line in the card.

  Verify by running `npm run test:e2e`.
- [x] 5.2 Run `npm test`, `npm run lint`, `npm run typecheck` and `openspec validate add-ownership-review --strict`, and fix anything they report.

## Workflow follow-up

- Push to `main`, update staging on `gode`, and have the user review the panel and card as an admin on staging.
- Archive the change with its specs synced, which creates `openspec/specs/ownership-review/spec.md`. Then mark the item in `openspec/backlog.md` if it is listed, and add a line to `README.md`'s feature list.
- Tag the next minor release, update `goba` with the user's OK, and rewrite the release notes.

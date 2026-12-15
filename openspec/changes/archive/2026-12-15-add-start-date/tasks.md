# Tasks

## 1. Data model and validation (shared)

- [x] 1.1 Add `started_at` to `COLUMNS.markers` just before `created_at`, to `OPTIONAL_COLUMNS` and to `TEXT_COLUMNS`. Add `started_at?: string` to the `Marker` type. Verify with `npm run typecheck`.
- [x] 1.2 Add `parseStartDate(cell, now)` and `formatStartDate(value, style)` in `shared/` (design decision 1).
  - Verify with unit tests covering:
    - `2019` and `2019-03` as text;
    - the number 2019;
    - a date serial for 1 March 2019;
    - `1998`;
    - `2019-13`;
    - next month;
    - a blank value;
    - stray spaces.
- [x] 1.3 Validate `started_at` in `validateMarkers`, with the reason "started_at must be a year from 2004, or a year and month, not in the future". Verify with validation tests for each marker-data "Start date field" scenario, including a sheet with no `started_at` column.
- [x] 1.4 Add `started_at` to `PUBLIC_FIELDS` before `created_at`. This puts it in `atlas.json`, the GeoJSON and the CSV.
  - Add start dates to some markers in the seed data and fixtures.
  - Verify with snapshot tests for the "Start date published" and "No start date" scenarios.

## 2. Sheet setup inserts columns in place (service)

- [x] 2.1 Change `headerPlan` to return insertions (name and index) when the existing headers are an in-order subsequence of the wanted ones, and `"mismatch"` otherwise (design decision 3).
  - Verify with `header-plan.test.ts`, covering:
    - a missing middle column;
    - a missing trailing column;
    - an empty tab;
    - a reordered tab;
    - an unknown extra column;
    - a complete tab.
- [x] 2.2 Make `setup-sheet.ts` apply insertions with `insertDimension` from left to right, then write the full header row and the text formatting. Add a `--dry-run` flag that prints each tab's plan and writes nothing.
  - Update the script's usage comment and `service/README.md`.
  - Verify with a test of the request batch built for a `markers` tab that lacks `started_at`.
- [x] 2.3 Confirm the Apps Script needs no change: add a `planMarkerEdit` case in `apps-script/src/code.test.ts` whose header includes `started_at`, and check it sets only `id` and `updated_at`. Mention `started_at` in `apps-script/README.md` only if it lists the columns.

## 3. Editing (service and form)

- [x] 3.1 Accept `started_at` in add and edit requests:
  - validate it with `parseStartDate`;
  - write `""`, `YYYY` or `YYYY-MM` as RAW text;
  - log it in `changes` like other fields;
  - refuse a non-blank value with a clear error when the sheet has no `started_at` column.

  Verify with `api.test.ts` cases for a valid save, a future date, clearing the date, and a missing column.
- [x] 3.2 Add the Start date field to `MarkerForm` after Notes: a year box, then a month menu that is disabled until a valid year is entered, with the help text (design decision 7). Verify with component tests for each "Start date on the form" scenario.

## 4. Display (web)

- [x] 4.1 Add `siteDate(marker)` and `siteSortKey(marker)` to a web lib. Both format `created_at` in UTC. Verify with unit tests for "Since March 2019", "Since 2019", "Added to Atlas November 2012", and the sort keys.
- [x] 4.2 In `MarkerDetails`:
  - show "Since …" or "Added to Atlas …" in place of the "Last confirmed" row;
  - render "Last confirmed <month year>" as the last line, after `.ownership-lines`, in smaller, muted text (add the CSS).

  Verify with component tests for the "Dates in the marker details" scenarios.
- [x] 4.3 In the list:
  - show the unlabelled site date in each entry's second line in place of the confirmed date;
  - add the "Date" sort (`"date"` in `ListSort` and `LIST_SORTS`), oldest first with ties broken by name;
  - accept `sort=date` in `urlState`.

  Verify with list and URL-state tests for the site-list scenarios.
- [x] 4.4 In `MyMarkers`:
  - show the site date in place of "Last confirmed …" / "Never confirmed.";
  - show "Needs confirming" beside the Update link when it applies.

  Verify with component tests for "Dates in My markers", "Update an old marker" and "Recent marker".
- [x] 4.5 Update the e2e specs that assert "Last confirmed" in list entries, the details or My markers, and add e2e checks for:
  - a "Since" date in the details;
  - the Date sort;
  - the form's month menu enabling once a year is entered.

  Verify with `npm run e2e`.
- [x] 4.6 Update the README's feature description where it mentions last confirmed dates in the details or the list. Verify by reading the diff.

## 5. Integration

- [x] 5.1 Run `npm test`, `npm run typecheck`, `npx eslint web service shared` and `openspec validate add-start-date --strict`, and verify they all pass.
- [x] 5.2 Push to `main`. When CI has passed, update staging on `gode` and check that `/health` reports the new commit.
- [x] 5.3 Run `setup:sheet --dry-run` against the staging sheet (service key from `.env`). Then run it for real and check that:
  - `started_at` sits just before `created_at`, formatted as plain text;
  - a few existing rows keep their values under the right headers;
  - a publish succeeds.
- [x] 5.4 On staging:
  - add a start date to a marker through the website;
  - check it appears in `atlas.json`, the CSV and the details;
  - check the Date sort and My markers.

## Workflow follow-up

- The user reviews on staging. Then archive the change with its specs synced.
- Tag the release (`<maj>.<min>`). Once CI has deployed it, update `goba` with the user's OK.
- With the user's OK, run `setup:sheet --dry-run` and then `setup:sheet` against the production sheet (service key from `.env.production`). Then publish and verify `atlas.json` on production.
- Rewrite the GitHub release notes.

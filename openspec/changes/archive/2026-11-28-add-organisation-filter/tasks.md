# Tasks

## 1. The filter

- [x] 1.1 Add `organisations: string[]` to `Filters` and `NO_FILTERS`. Add `organisationKey(name)` in `web/src/lib/filters.ts`, and match by key in `applyFilters` and count it in `hasFilters`. Unit tests:
  - case and extra spaces match;
  - "Partners In Health Lesotho" stays separate;
  - markers without an organisation are left out when the filter is on;
  - an empty filter matches all.
- [x] 1.2 In `web/src/lib/urlState.ts`, read and write `org=`, once per value, and add it to the header comment. Unit tests: a round trip, and a lowercase `org=` value selecting the stored spelling.
- [x] 1.3 In `FilterPanel.tsx`, add an "Organisation" group after Country. Its options are grouped by key and labelled with the most common spelling (ties alphabetical), sorted, with no "Unknown". Component test with mixed spellings.
- [x] 1.4 E2E "Filter by organisation", with e2e data given a few organisations: choosing one shows only its markers, the stats follow, the URL has `org=`, and reloading keeps it.

## 2. The nudges

- [x] 2.1 In `MarkerForm.tsx`, move Organisation to right after Name, and give `textField` an optional `hint` shown under the field and linked with `aria-describedby`. E2E: the hint shows, and a marker saves without an organisation.
- [x] 2.2 In `service/src/reminders.ts`, add the "No organisation yet" line, in text and HTML, for markers without one. Unit tests: the line is there for a marker without an organisation and absent for one with it, in a reminder covering both.

## 3. Checks and staging

- [x] 3.1 Run the format check, typecheck, lint, unit tests, the e2e suite and the build.
- [x] 3.2 Push to `main` and update `gode`.
- [x] 3.3 (manual) On staging:
  - filter by an organisation, copy the link, and open it in a new tab;
  - check the form's hint;
  - if convenient, check a reminder to an allowlisted address for a marker without an organisation.

## 4. Clear filters within reach

- [x] 4.1 Add a second "Clear filters" button under the Filters heading, enabled only while a filter is on, as the bottom one is. Component test for both buttons' state and placement; the e2e "Hide old markers on request, then Clear filters" uses the top one without scrolling.
- [x] 4.2 Run the checks, push to `main` and update `gode`.
- [x] 4.3 (manual) On staging, choose an organisation and clear it from the top.

## 5. Close stays in reach

- [x] 5.1 Keep each panel's and Share dialog's heading and close button in view while its content scrolls (a sticky `.panel-header`). E2E "Close stays in reach" on a 360 px phone.
- [x] 5.2 Run the checks, push to `main` and update `gode`.
- [x] 5.3 (manual) On a phone, scroll to the bottom of the filters and close them.

## Workflow follow-up

- Archive with its specs synced once 3.3 passes. Then propose `add-embeddable-map`, which builds on this filter.

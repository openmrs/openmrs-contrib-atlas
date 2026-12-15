# Proposal: add-start-date

## Why

The date people associate with a site is how long it has been running. Today the Atlas shows only "Last confirmed", a maintenance detail, in the marker details, the list and My markers. It has no way to record when a site actually started. `created_at` can't stand in for it: it is when the marker was added to the Atlas, and for 124 of 446 markers it is the 2012-11-12 bulk import into Atlas 2.0.

Confirmation still matters. It drives the fading, the "Confirmed within" filter, the stats bar and the reminder emails that keep the Atlas current. All of those stay. This change moves only the *displayed* date from confirmation to the site's age.

## What Changes

- **A new optional `started_at` marker field.** It holds a partial date: a year (`2019`) or a year and month (`2019-03`). The year runs from 2004, when OpenMRS began, to the current year. The date can't be in the future.
- **The displayed date is "Since" when known, otherwise "Added to Atlas".** With `started_at`, a marker shows "Since March 2019" or "Since 2019". Without it, the marker shows "Added to Atlas November 2012" from `created_at`, so it never implies a start date that isn't known. This date shows in three places:
  - the marker details;
  - the list entries, as an unlabelled date;
  - My markers.
- **"Last confirmed" moves to a small, lighter line at the end of the marker details**, after the owner and editors. It no longer appears in list entries or in My markers.
- **My markers keeps owners prompted.** An `active` marker due for confirmation shows "Needs confirming" beside its existing "Update" link.
- **The list gets a new "Date" sort**, oldest first. It uses `started_at` and falls back to `created_at`, and its URL value is `sort=date`. The "Last confirmed" sort stays.
- **The form gets a Start date field.**
  - It has a year box, then a month menu. The menu starts blank ("—") and is enabled only once a valid year has been entered.
  - The service enforces the same rules as the form.
  - Saving follows the usual edit rules, so it also restarts `confirmed_at`, as any website edit does.
- **The sheet gets a `started_at` column just before `created_at`, formatted as plain text.**
  - The service tolerates the date and number values Sheets makes when someone types `2019-03` or `2019` into a cell without text formatting.
  - The column is optional for reading, so the service works before and after the sheet gains it.
- **`setup:sheet` learns to insert a missing column at its proper place.** Today it only appends columns at the end and leaves a tab alone when its columns are in a different order. Staging's sheet is updated first. Production's is updated with the user's OK.
- **`started_at` is published** in `atlas.json`, the GeoJSON and the CSV, as a public field.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `marker-data`: the `started_at` column and its rules, and `setup:sheet` adding missing columns in place.
- `marker-editing`: the Start date field on the form, and its validation.
- `map-view`: the marker details show "Since" or "Added to Atlas", with "Last confirmed" de-emphasised at the end.
- `site-list`: entries show the start date instead of the last confirmed date, and the new "Date" sort.
- `marker-ownership`: My markers shows the start date and "Needs confirming".
- `snapshot-publishing`: `started_at` is published.

Requirement IDs served:
- marker details and the list (M8);
- the add/edit form (C3);
- My markers (C6);
- "still current" confirmation (C4), which is unchanged.

## Impact

- **shared:**
  - the schema (`COLUMNS.markers`, `OPTIONAL_COLUMNS`, `TEXT_COLUMNS`);
  - validation, with a partial-date parser;
  - the snapshot's public and CSV fields;
  - seed data and fixtures.
- **service:**
  - the edit validation and writing;
  - `setup:sheet` and `header-plan`, which insert columns in place.
- **web:**
  - `MarkerDetails`, `MyMarkers`, `MarkerForm`;
  - `lib/list.ts` (the sort and entry meta);
  - `urlState`, plus a small date-formatting helper.
- **Apps Script:** no code change expected. It finds columns by header name and never touches the date columns it doesn't own. Its tests confirm this.
- **Sheets:**
  - staging's sheet gains the column via `setup:sheet`;
  - production's sheet gains it via `setup:sheet` with the user's OK.

  No existing data changes.

## Out of scope

- Back-filling start dates. Owners add them over time.
- Any change to confirmation behaviour:
  - fading;
  - the "Confirmed within" filter;
  - the stats bar;
  - reminder emails and pages;
  - "Still current";
  - the "Last confirmed" list sort.
- A start-date filter, or a start-date colour-by.
- Showing the start date in the embed card, RSS or social cards.
- Full dates (day precision) for `started_at`.

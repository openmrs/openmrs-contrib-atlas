# Design: add-start-date

## Context

- **Cells are read and written by header name.** The service reads the sheet with `UNFORMATTED_VALUE` and `SERIAL_NUMBER`, so a date cell arrives as a serial number. It writes with `RAW`, so a string it writes stays a string. Every read and write goes by header name (`tabs.header.markers`), so a column's position matters only to people looking at the sheet and to `setup:sheet`.
- **`setup:sheet` can only append columns.** Its `headerPlan(existing, wanted)` adds missing columns at the end, and returns `"mismatch"` for any tab whose existing columns aren't a prefix of the Atlas's order. Putting `started_at` before `created_at` in `COLUMNS.markers` would therefore make today's `setup:sheet` refuse every existing sheet.
- **The Apps Script also finds columns by header name.** It writes only `id` and `updated_at`, and logs edits by header name.
- **Dates are displayed in three places**, each with its own `Intl.DateTimeFormat("en", { month, year })`: `MarkerDetails.tsx`, `MyMarkers.tsx` and `lib/list.ts`.
- **The confirmation fallback stays.** `lastConfirmed()` falls back from `confirmed_at` to `updated_at` to `created_at`. Fading, the filter, stats and the "Last confirmed" sort keep using it unchanged.

## Goals / Non-Goals

**Goals:**
- A partial-date type with a single parser and formatter, shared by the service, the snapshot and the web.
- A `setup:sheet` that safely inserts a missing column in place, reusable for future columns.
- A deployment in which the code and the sheet can change in either order.

**Non-Goals:**
- Migrating or back-filling existing data.
- Changing how `confirmed_at` is set or used.

## Decisions

### 1. `started_at` is text, `YYYY` or `YYYY-MM`

The value is stored and published as text, not as a timestamp.

- **Why text:** a partial date has no honest timestamp. Writing `2019-01-01T00:00:00Z` for "2019" would claim a precision we don't have, and downstream users of the CSV would read it as a full date.
- **Parsing:** one shared `parseStartDate(cell, now)` in `shared/` accepts:
  - text `YYYY` or `YYYY-MM`, trimmed;
  - a whole number from 2004 to 9999, read as a year. Sheets turns a typed `2019` into the number 2019;
  - any other number, read as a date serial, which becomes `YYYY-MM` in UTC. Sheets turns a typed `2019-03` into 1 March 2019.

  The parser returns the normalised string or a reason. The rules: years from 2004, months 01 to 12, and nothing after the current UTC month.
- **Formatting:** a shared `formatStartDate()` gives "March 2019" or "2019". The list uses a short form, "Mar 2019".
- **Alternatives considered:**
  - Separate year and month columns: this is clumsier for admins editing the sheet and in the CSV.
  - Full ISO dates with a precision flag: over-engineered.

### 2. The column is optional for reading, required for writing it

`started_at` joins `OPTIONAL_COLUMNS`, as `contact` did.

- If the sheet has no column yet, the marker has no start date. The publish isn't refused, and the code can ship before the sheet changes.
- Saving a marker *with* a start date to a sheet without the column fails with a clear error, as `contact` does today.
- `started_at` also joins `TEXT_COLUMNS`, so `setup:sheet` formats it as plain text and new typing stays text.

### 3. `headerPlan` returns insert positions, not an append list

The new rule is **in-order subsequence**.

- **When it inserts:** if the existing headers appear in the Atlas's order with only some columns missing, `headerPlan` returns one insertion per missing column. Each gives the column's name and its target index.
- **How `setup:sheet` applies them:** it sends one `insertDimension` (COLUMNS, `inheritFromBefore: false`) per insertion, from left to right, in one `batchUpdate`. It then writes the full header row. Inserting a whole column shifts the existing data together with its header, so no value can end up under a different header.
- **When it refuses:** a tab with an unknown extra column, or with columns out of order, still returns `"mismatch"` and is left alone, as today.
- **Formatting:** the `TEXT_COLUMNS` formatting runs after the inserts. It uses each column's index in the Atlas's order, which now matches the sheet.
- **Effect on other tabs:** appending at the end is the special case "insert at index = length". Tabs that only lacked trailing columns behave as before.
- **Alternatives considered:**
  - Append `started_at` at the end: simpler, but the user wants it next to `created_at`.
  - A one-off script for this column: throwaway code. The general version is barely bigger.

### 4. The displayed date is decided in one helper

A shared web helper, `siteDate(marker)`, returns `{ kind: "since" | "added", label }`.

- **"since"** comes from `started_at`.
- **"added"** comes from the `created_at` month and year, formatted in UTC so that a marker created at midnight doesn't shift month by time zone.

The three places use it as follows:
- **Marker details:** shows "Since …" or "Added to Atlas …".
- **List:** shows only the label.
- **My markers:** shows the same as the details.

`siteSortKey(marker)` gives the "Date" sort a comparable `YYYY-MM` string. A year alone counts as `YYYY-01`, and `created_at` becomes its `YYYY-MM`. Ties are broken by name. The `ListSort` union gains `"date"`, and `urlState` accepts `sort=date`.

### 5. "Last confirmed" in the details

The "Last confirmed" row leaves the `<dl>` and becomes a `<p className="last-confirmed">`, rendered after `.ownership-lines`, or at the end when those lines aren't shown.

- It uses a smaller font size and `var(--muted)` colour, with no new colour variables.
- It still uses `lastConfirmed()`, so markers without `confirmed_at` keep their fallback.

### 6. My markers

The "Last confirmed …" / "Never confirmed." line is replaced by the site date. When `needsConfirming()` is true for an `active` marker, the entry adds "Needs confirming" before the existing Update link. After an update, both are removed, because `needsConfirming()` turns false.

### 7. The form

A Start date field sits after Notes.

- **Year:** an `<input inputMode="numeric" maxLength=4>`.
- **Month:** a `<select>` with "—" and the twelve months. It is `disabled` until the year is four digits from 2004 to the current year. Clearing the year clears the month.
- **Saving:** the form sends `started_at` as `""`, `YYYY` or `YYYY-MM`. The service runs `parseStartDate` and returns the reason by field, as for other fields.
- **The help text:** "When this site began using OpenMRS. Leave blank if unknown."

## Risks / Trade-offs

- **[Risk] Someone types `2019-03` into the sheet before the column is formatted as text, and Sheets stores a date.**
  → The parser accepts date serials and number years, as the marker-data scenarios require.
- **[Risk] An `insertDimension` against a stale header could shift data under the wrong header.**
  → `setup:sheet` reads the headers, plans and inserts in a single run. It inserts only when the existing headers form an in-order subsequence. It writes the whole header row after the inserts. Tests cover the planning.
- **[Risk] Production's sheet has been hand-edited and is out of order.**
  → `setup:sheet` refuses and reports, as today. Before writing, we run it against the production sheet's headers and read the plan; any write needs the user's OK.
- **[Trade-off] The Date sort mixes known start dates with "added" dates.** The user accepted this. It's the same date the entry shows.
- **[Trade-off] Many markers show "Added to Atlas November 2012".** This is accurate. Owners can add real start dates over time.

## Migration Plan

1. Ship the code. The column is optional, so production and staging keep working before the sheets change.
2. Staging:
   - Run `setup:sheet` against the staging sheet, using the service key from `.env`.
   - Confirm that `started_at` sits before `created_at` and that existing values are unchanged. Spot-check a few rows, and check that `/health` and a publish still work.
   - Add a start date through the website and check that it appears in `atlas.json`.
3. Production, after review on staging and the release:
   - Do a dry run first: `setup:sheet` gains a `--dry-run` flag that prints each tab's plan and writes nothing.
   - With the user's OK, run `setup:sheet` against the production sheet, using `.env.production`.
   - Then publish and verify.
4. **Rollback:** roll the code back and leave the column. `toRawRows` reads by header name and ignores headers it doesn't know, so 4.5 reads a sheet with `started_at` fine. An edit made by older code might not keep a start date, which is the reason production's sheet changes only after the release is deployed. Deleting the column by hand restores the old layout.

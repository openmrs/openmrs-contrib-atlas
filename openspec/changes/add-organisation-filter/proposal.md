# Proposal

## Why

An organisation running several OpenMRS sites, such as Partners In Health, has no way to show just its own sites on the Atlas. That's the first thing it would want before sharing a link or, soon, embedding the map on its website (the next change, `add-embeddable-map`). Markers do have an organisation field, but nothing filters by it.

Most markers leave the field empty. In production, 20 of 446 markers have it, with 3 different values. So a filter alone would help few organisations at first. The form and the reminder emails should nudge owners to fill it in.

## What Changes

- **An Organisation filter** joins Type, Distribution, Version and Country in the filter panel:
  - it lists the organisations of the published markers, alphabetically, with no "Unknown" choice;
  - choosing one or more shows only their markers, in the stats, legend, list and clusters too;
  - it's in the address as `org=`, once per organisation, so a copied link, and later an embed, keeps it.
- **Matching ignores case and extra spaces.** "Partners In Health" and "partners in health " are the same organisation in the filter, shown under the form most markers use. Different names stay different: "Partners In Health Lesotho" is its own choice.
- **The marker form encourages the field.** Organisation moves up next to the site's name, with a hint: "Lets your organisation filter the Atlas to its sites, and share or embed that map."
- **Reminder emails mention a missing organisation.** When a reminded marker has none, the email suggests adding it, in a line beside the update link.

### Out of scope

- Cleaning up or merging organisation names. Admins can edit them in the sheet.
- A list of known organisations to choose from in the form. It stays a free text field.
- Filtering by owner or editor, which are never published.
- The embeddable map itself (`add-embeddable-map`).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `map-view`: "Filters" gains organisation, with a new scenario.
- `marker-editing`: a new requirement, "Organisation is encouraged".
- `reminder-emails`: a new requirement, "Reminders suggest a missing organisation".

## Impact

- **Web:**
  - `Filters` gains `organisations`;
  - `applyFilters` and `hasFilters`, the URL state (`org=`) and `FilterPanel`;
  - `MarkerForm`: the field's place and its hint.
- **Service:** `reminders.ts`, a line for markers with no organisation.
- **No data or sheet changes.** `organisation` is already a public marker field.

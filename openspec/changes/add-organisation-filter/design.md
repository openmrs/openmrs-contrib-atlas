# Design

## Context

See proposal.md, "Why".

**Filters today** (`web/src/lib/filters.ts`, `FilterPanel.tsx`, `urlState.ts`):
- `Filters` holds arrays of types, distributions, versions and countries, plus `confirmedWithinYears` and `hideClosed`;
- `applyFilters` matches each array exactly, with an empty array matching everything;
- `FilterPanel` builds each group's options from the markers present;
- the URL repeats one parameter per value (`type=`, `dist=`, `version=`, `country=`);
- country is the closest model: no "Unknown" option, sorted by display name.

**`organisation`** is a free-text public field, up to 200 characters, left out of the snapshot when blank. The form shows it as a plain text field between Type and Distribution. `renderReminder` already prints it among a marker's details.

## Goals / Non-Goals

**Goals:**

- Filter by organisation, with variants differing only in case or spacing treated as one.
- Links keep the choice, and keep working if the most common spelling changes.
- A gentle push to fill the field in.

**Non-Goals:**

- Fuzzy matching of different names, or managing a list of organisations.

## Decisions

### 1. One key per organisation, one label to show

`organisationKey(name)` returns `name.trim().replace(/\s+/g, " ").toLowerCase()`.

- **The options:** `FilterPanel` groups the markers present by key. It labels each option with the spelling most markers use (ties go to the alphabetically first), and sorts the options by label.
- **Matching:** `applyFilters` matches when the marker's key is among the keys of the chosen values. Markers with no organisation never match an organisation filter.
- **The URL:** `org=` carries the label. On reading, the value is compared by key, so `org=partners%20in%20health` still selects "Partners In Health", and a link keeps working when the most common spelling changes.

### 2. The form

Organisation moves to right after Name, in the same fieldset. It gets a hint under it, linked with `aria-describedby`: "Lets your organisation filter the Atlas to its sites, and share or embed that map."

`textField` gains an optional `hint`. Nothing else in the form moves.

### 3. Reminders

In `renderReminder`, each marker block without an organisation gets one more line, in both text and HTML:
- text: "No organisation yet: adding one lets your organisation filter the Atlas to its sites."
- HTML: the same sentence, placed just before that marker's "Update details" link.

No new link is needed: "Update details" is how to add it.

## Risks / Trade-offs

- **A long list.** If many owners fill in the field, the Organisation group could grow long. Today there are three values. If it passes about 15, the group can switch to a type-ahead box. This change doesn't do that.
- **Near-duplicates stay separate.** "PIH" and "Partners In Health" won't be merged. Admins can fix names in the sheet, and the filter shows the variants side by side, which helps them spot it.

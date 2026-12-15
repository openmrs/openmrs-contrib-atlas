## MODIFIED Requirements

### Requirement: List entries
Each entry SHALL show the marker's name, then on a second line its country, type, number of sites when more than 1, and its date without a label: the month and year or the year of `started_at` when set, otherwise the month and year of `created_at`, leaving out blank values. Closed markers SHALL be listed with "Closed". No contact or ownership details SHALL be shown, nor when the marker was last confirmed.

#### Scenario: Entry content
- **WHEN** a marker named "Kampala Rollout" in Uganda, type "Clinical", with 12 sites, started in March 2019 is in view
- **THEN** its entry shows "Kampala Rollout" and "Uganda · Clinical · 12 sites · Mar 2019"

#### Scenario: Entry with a start year only
- **WHEN** a marker in Kenya, type "Research", started in 2016 with no month, is in view
- **THEN** its entry's second line is "Kenya · Research · 2016"

#### Scenario: Entry without a start date
- **WHEN** a marker in Haiti, type "Clinical", with no `started_at` and created in November 2012 is in view
- **THEN** its entry's second line is "Haiti · Clinical · Nov 2012"

#### Scenario: Closed site in the list
- **WHEN** a closed marker is in view and closed sites are not hidden
- **THEN** its entry shows "Closed"

### Requirement: Sorting the list
The list SHALL be sortable by name (A to Z, the default), country (A to Z, then name), number of sites (most first, blank counting as 1), date (oldest first, by `started_at` when set and otherwise `created_at`, a year alone counting as its January) or last confirmed (most recent first, never confirmed last). Ties SHALL be broken by name.

#### Scenario: Sort by sites
- **WHEN** the visitor sorts by number of sites
- **THEN** the marker with the most sites is listed first

#### Scenario: Sort by last confirmed
- **WHEN** the visitor sorts by last confirmed
- **THEN** the most recently confirmed marker is first and markers never confirmed are last

#### Scenario: Sort by date
- **WHEN** the visitor sorts by date and the markers in view started in 2016, March 2019 and (with no start date) were added in November 2012
- **THEN** the order is the November 2012 marker, then 2016, then March 2019

#### Scenario: Year alone before a month in that year
- **WHEN** the visitor sorts by date and one marker started in 2019 and another in March 2019
- **THEN** the 2019 marker comes first

#### Scenario: Date sort in a copied link
- **WHEN** a visitor sorts the list by date, copies the URL and opens it in another browser
- **THEN** the list is open and sorted by date

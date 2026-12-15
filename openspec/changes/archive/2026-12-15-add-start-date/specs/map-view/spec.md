## MODIFIED Requirements

### Requirement: Marker details
Selecting a marker SHALL show its name, logo, organisation, type, distribution, OpenMRS version, site count, website link, notes and its dates, as set out in "Dates in the marker details", and SHALL say so if the site is closed. Fields that are blank SHALL be omitted. Notes SHALL be shown as plain text, with web addresses made into links. An Other distribution or version SHALL be shown as its value.

#### Scenario: Popup content
- **WHEN** a visitor selects a marker with a name, website and notes but no logo
- **THEN** the details show the name, a working website link and the notes, with no empty logo space

#### Scenario: Other value in the details
- **WHEN** a visitor selects a marker whose distribution is "AMPATH", which is not on the list
- **THEN** the details show the distribution "AMPATH"

#### Scenario: Markup in notes
- **WHEN** a marker's notes contain `<script>` or HTML tags
- **THEN** they are shown as literal text and nothing is executed

#### Scenario: Closed site details
- **WHEN** a visitor selects a closed marker
- **THEN** the details show "Closed" as its status

## ADDED Requirements

### Requirement: Dates in the marker details
The details SHALL show "Since" with the month and year, or the year, of `started_at` when it is set, and otherwise "Added to Atlas" with the month and year of `created_at`. The month and year the marker was last confirmed SHALL be the last line of the details, after any owner and editors, in smaller, lighter text than the fields above it.

#### Scenario: Known start date
- **WHEN** a visitor selects a marker whose `started_at` is `2019-03`
- **THEN** the details show "Since March 2019"

#### Scenario: Start year only
- **WHEN** a visitor selects a marker whose `started_at` is `2019`
- **THEN** the details show "Since 2019"

#### Scenario: No start date
- **WHEN** a visitor selects a marker with no `started_at`, created on 12 November 2012
- **THEN** the details show "Added to Atlas November 2012" and no "Since" line

#### Scenario: Last confirmed is de-emphasised
- **WHEN** a signed-in owner selects their marker, last confirmed in June 2025
- **THEN** "Last confirmed June 2025" is the last line of the details, below the owner and editors, in smaller, lighter text than the fields above it

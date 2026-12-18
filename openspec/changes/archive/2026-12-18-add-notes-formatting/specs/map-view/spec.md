## MODIFIED Requirements

### Requirement: Marker details
Selecting a marker SHALL show its name, logo, organisation, type, distribution, OpenMRS version, site count, website link, notes and its dates, as set out in "Dates in the marker details", and SHALL say so if the site is closed. Fields that are blank SHALL be omitted. Notes SHALL be formatted as set out in notes-formatting. An Other distribution or version SHALL be shown as its value.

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

#### Scenario: Formatted notes in the details
- **WHEN** a visitor selects a marker whose notes are "Serves **12 clinics**:" followed by two lines starting "* "
- **THEN** the details show "12 clinics" in bold, followed by a bulleted list of two items

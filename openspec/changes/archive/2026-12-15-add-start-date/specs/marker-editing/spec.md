## MODIFIED Requirements

### Requirement: Optional marker fields
The form SHALL offer organisation, website, logo, notes, start date, distribution, OpenMRS version, site count, contact name, contact email and whether to accept messages, and SHALL explain that contact details are not published. Distribution and version SHALL each be a list value or "Other" with free text of at most 30 characters for a distribution or 12 for a version, which the service enforces. Text matching a list entry ignoring case SHALL be saved as that entry, and blank text as `Other`.

#### Scenario: Pick lists
- **WHEN** a person opens the form
- **THEN** type is chosen from the current `types` list, and distribution and version from the current `distributions` and `versions` lists, each followed by "Other"

#### Scenario: Choosing Other
- **WHEN** a person chooses "Other" as the distribution
- **THEN** a text field appears for the distribution's name, limited to 30 characters

#### Scenario: Saving an Other value
- **WHEN** a person chooses "Other" as the version, types "2.4.2" and saves
- **THEN** the marker's `openmrs_version` is "2.4.2"

#### Scenario: Other value typed like a list entry
- **WHEN** a person chooses "Other" as the distribution, types "bahmni" and saves
- **THEN** the marker's `distribution` is "Bahmni", the entry on the list

#### Scenario: Other left blank
- **WHEN** a person chooses "Other" as the version, leaves the text blank and saves
- **THEN** the marker's `openmrs_version` is "Other"

#### Scenario: Editing a marker with an Other value
- **WHEN** a person edits a marker whose distribution is "AMPATH", which is not on the list
- **THEN** the form shows "Other" chosen, with "AMPATH" in the text field

#### Scenario: Too long
- **WHEN** a request saves a distribution of 31 characters that is not on the list
- **THEN** nothing is written and the form says the distribution must be 30 characters or fewer

#### Scenario: Turning messages on
- **WHEN** an owner ticks "Accept messages through the Atlas", enters a contact email and saves
- **THEN** the marker's `contact` is `yes`, and its details show a Contact button once published

#### Scenario: Use my email address
- **WHEN** an editor presses "Use my email address"
- **THEN** the contact email is filled in with the email on their OpenMRS ID, and they can still change it

#### Scenario: Messages on without an address
- **WHEN** a person ticks "Accept messages through the Atlas" with no contact email and saves
- **THEN** nothing is written and the form says a contact email is needed to receive messages

#### Scenario: Turning messages off
- **WHEN** an owner unticks "Accept messages through the Atlas" and saves
- **THEN** the marker's `contact` is blank, its contact email is kept, and the Contact button goes once published


## ADDED Requirements

### Requirement: Start date on the form
The form SHALL offer a Start date as a year box followed by a month menu, which starts blank ("—") and is enabled only once a valid year is entered. Clearing the year SHALL clear the month. The form and the service SHALL apply the `started_at` rules from marker-data, and the form SHALL say the start date is when the site began using OpenMRS, which may differ from when it was added to the Atlas.

#### Scenario: Year only
- **WHEN** a person enters 2019, leaves the month blank and saves
- **THEN** the marker's `started_at` is `2019`

#### Scenario: Year and month
- **WHEN** a person enters 2019, chooses March and saves
- **THEN** the marker's `started_at` is `2019-03`

#### Scenario: Month waits for a year
- **WHEN** the year box is empty or holds 1998
- **THEN** the month menu is disabled

#### Scenario: Clearing the start date
- **WHEN** a person clears the year of a marker started in March 2019 and saves
- **THEN** the marker's `started_at` is blank

#### Scenario: Future date refused
- **WHEN** a request saves a `started_at` later than the current month
- **THEN** nothing is written and the form says the start date can't be in the future

#### Scenario: Editing a marker with a start date
- **WHEN** a person edits a marker whose `started_at` is `2019-03`
- **THEN** the form shows 2019 with March chosen

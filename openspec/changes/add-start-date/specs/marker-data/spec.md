## MODIFIED Requirements

### Requirement: Sheet structure
The Atlas sheet SHALL contain the tabs `markers`, `private`, `changes`, `pending`, `claims`, `reminders`, `unsubscribed`, `messages`, `types`, `distributions`, `versions` and `problems`. Each marker is one row in `markers`; its private fields are one row in `private` with the same `id`.

#### Scenario: Marker columns
- **WHEN** the `markers` tab is read
- **THEN** its header row contains `id`, `name`, `organisation`, `latitude`, `longitude`, `type`, `distribution`, `openmrs_version`, `site_count`, `url`, `logo_url`, `notes`, `started_at`, `created_at`, `updated_at`, `confirmed_at`, `status` and `contact`, where `contact` is `yes` or blank

#### Scenario: Private columns
- **WHEN** the `private` tab is read
- **THEN** its header row contains `id`, `owner`, `editors`, `contact_name` and `contact_email`

#### Scenario: Lookup columns
- **WHEN** the lookup tabs are read
- **THEN** `types` has `name`, `colour` and `sort`; `distributions` has `name` and `url`; `versions` has `version` and `release_date`

#### Scenario: Leftover is_standard column
- **WHEN** the `distributions` tab still has an `is_standard` column
- **THEN** the column is ignored, and every row on the tab is a distribution

#### Scenario: Pending columns
- **WHEN** the `pending` tab is read
- **THEN** its header row contains `marker_id`, `from`, `to`, `created_at` and `expires_at`

#### Scenario: Claim columns
- **WHEN** the `claims` tab is read
- **THEN** its header row contains `id`, `marker_id`, `username`, `message`, `created_at`, `status`, `decided_by`, `decided_at` and `reason`, where `status` is `pending`, `approved`, `declined` or `withdrawn`

#### Scenario: Reminder columns
- **WHEN** the `reminders` tab is read
- **THEN** its header row contains `marker_id`, `stage`, `confirmed_at`, `username`, `sent_at` and `result`, where `result` is `sent`, `withheld` or a reason it was skipped

#### Scenario: Unsubscribed columns
- **WHEN** the `unsubscribed` tab is read
- **THEN** its header row contains `username` and `unsubscribed_at`

#### Scenario: Message columns
- **WHEN** the `messages` tab is read
- **THEN** its header row contains `marker_id`, `sent_at`, `username` and `result`

#### Scenario: Sheet without the contact column
- **WHEN** the `markers` tab has no `contact` column
- **THEN** it is read as before, with contact off for every marker


#### Scenario: Sheet without the started_at column
- **WHEN** the `markers` tab has no `started_at` column
- **THEN** it is read as before, with no start date for any marker

## ADDED Requirements

### Requirement: Start date field
`started_at`, when present, SHALL be a partial date: a year (`2019`) or a year and month (`2019-03`), from 2004 to the current year and month, never in the future. A year or date value made by the spreadsheet SHALL be read as the year or the year and month it holds. Valid values SHALL be published as `YYYY` or `YYYY-MM` text.

#### Scenario: Year and month
- **WHEN** a marker's `started_at` is `2019-03`
- **THEN** the marker is valid and its `started_at` is published as `2019-03`

#### Scenario: Year typed into the sheet
- **WHEN** an admin types 2019 into `started_at` and the sheet stores it as the number 2019
- **THEN** the marker is valid and its `started_at` is published as `2019`

#### Scenario: Month typed into the sheet
- **WHEN** an admin types 2019-03 into `started_at` and the sheet stores it as the date 1 March 2019
- **THEN** the marker is valid and its `started_at` is published as `2019-03`

#### Scenario: Before OpenMRS
- **WHEN** a marker's `started_at` is `1998`
- **THEN** the row is invalid with the reason "started_at must be a year from 2004, or a year and month, not in the future"

#### Scenario: In the future
- **WHEN** a marker's `started_at` is a month after the current one
- **THEN** the row is invalid with the same reason

#### Scenario: Blank
- **WHEN** a marker's `started_at` is blank
- **THEN** the marker is valid and has no start date

### Requirement: Sheet setup adds missing columns in place
Setting up a sheet SHALL add each missing column at its place in the Atlas's column order, inserting a new column rather than relabelling one, so no existing value moves to another header. A tab whose existing columns are out of the Atlas's order, or that has columns the Atlas does not know, SHALL be left as it is and reported. Text columns, including `started_at`, SHALL be formatted as plain text.

#### Scenario: Adding started_at to an existing sheet
- **WHEN** sheet setup runs on a `markers` tab that has every column but `started_at`
- **THEN** a `started_at` column is inserted just before `created_at`, every existing value stays under its own header, and the new column is formatted as plain text

#### Scenario: Missing column at the end
- **WHEN** sheet setup runs on a `markers` tab that lacks only `contact`
- **THEN** `contact` is added after `status`

#### Scenario: Columns out of order
- **WHEN** a tab's columns are in a different order from the Atlas's
- **THEN** the tab is left as it is and setup reports which columns are missing

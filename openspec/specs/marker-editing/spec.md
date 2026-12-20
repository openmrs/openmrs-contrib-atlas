# marker-editing Specification

## Purpose
Lets signed-in people add, change, confirm and delete markers from the map, keeping the sheet valid and the public map up to date.

## Requirements

### Requirement: Add a marker
Any signed-in person SHALL be able to add a marker by choosing a location and completing a form in which only name, location and type are required. The new marker SHALL be `active`, with `created_at`, `updated_at` and `confirmed_at` set to the current time.

#### Scenario: Choosing a place by search
- **WHEN** a person searches for "Eldoret" and picks a result
- **THEN** the map moves there and the marker's location is set, and they can adjust it before saving

#### Scenario: Choosing a place on the map
- **WHEN** a person clicks the map while adding a marker
- **THEN** the marker's location is set to that point

#### Scenario: Only required fields
- **WHEN** a person saves a marker with a name, location and type and nothing else
- **THEN** the marker is created and they become its owner

#### Scenario: Not signed in
- **WHEN** a visitor wants to add a marker without being signed in
- **THEN** signing in takes them to My markers, where "Add a site" is the first action

#### Scenario: Latitude and longitude labels
- **WHEN** a person opens the form on any screen
- **THEN** the latitude and longitude labels each fit on one line and their fields line up, under a "Location (required)" heading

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

### Requirement: Edit a marker
A person allowed to edit a marker SHALL be able to change its fields from the marker's details. Saving SHALL set `updated_at` and `confirmed_at` to the current time, and SHALL NOT change `created_at` or `id`.

#### Scenario: Owner fixes a website
- **WHEN** an owner changes a marker's website and saves
- **THEN** the sheet holds the new website, and `updated_at` and `confirmed_at` are the time of the save

#### Scenario: Saving with nothing changed
- **WHEN** an owner opens the form and saves without changing anything
- **THEN** `updated_at` and `confirmed_at` become the time of the save

#### Scenario: No edit control without permission
- **WHEN** a signed-in person views a marker they may not edit
- **THEN** the details show no edit controls

### Requirement: Input is validated before writing
The service SHALL apply the marker-data validation rules to every add or edit and SHALL write nothing if any fail, returning each reason by field. The form SHALL show those reasons and keep what was typed.

#### Scenario: Invalid website
- **WHEN** a person saves a marker whose website is `ftp://example.org`
- **THEN** nothing is written and the form says the website must be an http or https URL

#### Scenario: Forged request
- **WHEN** a request sets a field the person may not change, such as `status` or `confirmed_at`, or supplies a new `id`
- **THEN** it is rejected and nothing is written

### Requirement: User text stays literal
Text from the form SHALL be stored exactly as typed and never interpreted by the sheet.

#### Scenario: Formula in a name
- **WHEN** a person saves a marker named `=IMPORTXML("http://example.org","//a")`
- **THEN** the sheet cell holds that literal text and no formula runs

### Requirement: Conflicting edits are not overwritten
A save SHALL fail if the marker changed after the form was opened, whether through the Atlas or the sheet. The person SHALL be told and SHALL keep what they typed.

#### Scenario: Two people edit one marker
- **WHEN** two people open the same marker and both save
- **THEN** the first save succeeds, and the second is refused with a message that the marker has changed, with its typed values kept

### Requirement: Still current
A person allowed to edit a marker SHALL be able to mark it "still current" in one action from its details when it is `active` and its `confirmed_at` is 12 or more months ago or empty. That action SHALL set `confirmed_at` to the current time and change no other marker field except `updated_at`. Marker details SHALL NOT offer "Still current" on a marker confirmed less than 12 months ago. The service SHALL still accept a confirmation of any active marker the person may edit.

#### Scenario: Confirming a faded marker
- **WHEN** an editor chooses "Still current" on a marker last confirmed 4 years ago
- **THEN** its `confirmed_at` becomes the current time and it is drawn at full opacity

#### Scenario: Recently confirmed marker
- **WHEN** an owner opens the details of a marker confirmed 3 months ago
- **THEN** "Still current" is not offered, and Edit is

#### Scenario: Never confirmed
- **WHEN** an owner opens the details of an active marker with no `confirmed_at`
- **THEN** "Still current" is offered

#### Scenario: Closed site
- **WHEN** a person views a closed marker they may edit
- **THEN** "Still current" is not offered, and a request to confirm it is refused with 409

### Requirement: Activity restarts the freshness clock
Saving the add or edit form, "Still current" on the map, from My markers or from an emailed link, starting a signed-in session (as set out in "Signing in keeps recent markers current"), changing editors, offering or accepting a transfer, an admin setting the owner, reopening a site, and setting `status` to `active` on the website SHALL set `confirmed_at` to the current time. Requests SHALL NOT be able to choose the value.

#### Scenario: Owner adds an editor
- **WHEN** an owner adds an editor to a marker last confirmed 4 years ago
- **THEN** its `confirmed_at` becomes the current time

#### Scenario: Admin reactivates a marker
- **WHEN** an admin sets a hidden marker's status to `active` on the website
- **THEN** its `confirmed_at` becomes the current time

#### Scenario: Confirmed from a reminder
- **WHEN** an owner presses "Still current" on the page opened from a reminder
- **THEN** its `confirmed_at` becomes the current time

#### Scenario: Actions that do not restart the clock
- **WHEN** a marker is deleted, a site is closed, its status is set to `closed` or `hidden`, a transfer offer is declined, cancelled or expires, or a reminder is sent
- **THEN** its `confirmed_at` is unchanged

### Requirement: Close and reopen a site
The owner or an admin SHALL be able to close an `active` marker, meaning the implementation has ended, and to reopen a `closed` one. Closing SHALL keep the marker on the public map, and SHALL NOT change `confirmed_at`. Reopening SHALL set `status` to `active` and restart the clock. Each SHALL be logged and published.

#### Scenario: Owner closes a site
- **WHEN** an owner chooses "Close site"
- **THEN** its status is `closed`, it stays on the map as a closed site, and its `confirmed_at` is unchanged

#### Scenario: Owner reopens a site
- **WHEN** an owner chooses "Reopen site" on a closed marker
- **THEN** its status is `active` and its `confirmed_at` is the current time

#### Scenario: Marker in another status
- **WHEN** a request closes a `hidden` marker or reopens an `active` one
- **THEN** it is refused with 409 and nothing changes

### Requirement: Less common actions are set apart
"Edit" and "Still current" SHALL be shown directly in a marker's details. "Close site" or "Reopen site" and "Delete" SHALL be in a separate actions menu, which SHALL work by keyboard and which people without those rights SHALL NOT see.

#### Scenario: Owner's menu
- **WHEN** an owner opens the actions menu on an active marker
- **THEN** it offers "Close site" and "Delete"

#### Scenario: Editor has no menu
- **WHEN** an editor views a marker
- **THEN** no actions menu is shown

### Requirement: Delete a marker
The owner or an admin SHALL be able to delete a marker after confirming. Deleting SHALL set its `status` to `deleted` so that it leaves the public map, and SHALL keep its row so an admin can restore it by changing `status`.

#### Scenario: Owner deletes
- **WHEN** an owner deletes a marker and confirms
- **THEN** its status is `deleted`, it is removed from the next publish, its `confirmed_at` is unchanged, and its row remains in the sheet

#### Scenario: Confirmation declined
- **WHEN** an owner chooses delete and then cancels
- **THEN** nothing changes

### Requirement: Logo upload
A person editing a marker SHALL be able to upload a PNG, JPEG or WebP logo of at most 2 MB. The service SHALL decide the format from the file's contents, re-encode it to fit 300 × 300 pixels, and store only the result publicly.

#### Scenario: Oversized photo
- **WHEN** a person uploads a 1 MB JPEG of 2000 × 1000 pixels
- **THEN** the stored logo fits within 300 × 300 pixels at the same proportions

#### Scenario: Unsupported file
- **WHEN** a person uploads an SVG, a file over 2 MB, or a file misnamed as a PNG
- **THEN** it is rejected with a reason and the marker's logo is unchanged

### Requirement: The editor sees their change
After a successful save, the person who made it SHALL immediately see the result on their map and be told that others will see it within 10 minutes.

#### Scenario: After saving
- **WHEN** a person renames a marker and saves
- **THEN** their map and details show the new name at once, with a notice about when others will see it

### Requirement: Forms work on phones and by keyboard
The add and edit forms SHALL be usable on a 360 pixel wide touch screen and by keyboard alone. Escape SHALL ask before discarding unsaved changes.

#### Scenario: Escape with unsaved changes
- **WHEN** a person who has changed a field presses Escape
- **THEN** the form asks whether to discard the changes and stays open unless they agree

### Requirement: Signing in keeps recent markers current
When a signed-in session starts (signing in, or opening the site already signed in), the service SHALL set `confirmed_at` to now on each `active` marker the person owns or edits that was confirmed less than 12 months and more than one day ago, and log each as their confirmation. Admin rights alone SHALL NOT make a marker eligible. A failure SHALL NOT stop the session. Written confirmations SHALL always be logged, with the same number of sheet reads however many markers there are.

#### Scenario: Owner signs in
- **WHEN** an owner whose marker was confirmed 5 months ago signs in
- **THEN** that marker's `confirmed_at` becomes the current time, and the change log records a confirmation by the owner

#### Scenario: Editor signs in
- **WHEN** an editor of a marker confirmed 11 months ago opens the site while already signed in
- **THEN** that marker's `confirmed_at` becomes the current time

#### Scenario: Old marker
- **WHEN** an owner signs in and one of their markers was confirmed 14 months ago
- **THEN** that marker is not confirmed, and still offers "Still current"

#### Scenario: Confirmed today
- **WHEN** an owner signs in twice on the same day
- **THEN** the second sign-in writes nothing to the sheet

#### Scenario: Admin
- **WHEN** an admin who neither owns nor edits a marker confirmed 3 months ago signs in
- **THEN** that marker is not confirmed

#### Scenario: Closed marker
- **WHEN** an owner signs in and one of their markers is closed
- **THEN** that marker is not confirmed

#### Scenario: Service unavailable
- **WHEN** the confirmation fails as a session starts
- **THEN** the person is still signed in and My markers still works

#### Scenario: Many markers
- **WHEN** an owner of 40 eligible markers signs in
- **THEN** all 40 are confirmed and logged, with the same number of sheet reads as for one marker

#### Scenario: Check after writing fails
- **WHEN** the check that rows didn't move fails after the confirmations were written
- **THEN** the confirmations are still in the change log, and the failure is logged

### Requirement: An added marker always has its owner
Adding a marker SHALL write its private row (owner, editors and contact) before its public row. A failure between the two writes SHALL leave at most an unpublished private row, and never a published marker without an owner.

#### Scenario: Second write fails
- **WHEN** a person adds a marker and the write of its public row fails after its private row was written
- **THEN** the add fails, nothing is published, and no marker without an owner can be claimed

### Requirement: Logo addresses come from uploads
A `logo_url` set through the Atlas SHALL be blank or an address in the Atlas's public `logos/` folder, `<site>/data/logos/`. Any other address SHALL be refused, with the reason given for the logo field, and nothing SHALL be written. Values already in the sheet, and values admins type into the sheet, SHALL NOT be checked.

#### Scenario: Address from an upload
- **WHEN** a person saves a marker with the address the logo upload returned
- **THEN** it is saved

#### Scenario: Address elsewhere
- **WHEN** a request sets `logo_url` to `https://tracker.example/pixel.png`
- **THEN** nothing is written and the logo field says the logo must be uploaded to the Atlas

#### Scenario: Old bucket address
- **WHEN** a request sets `logo_url` to an address in the retired Cloud Storage bucket
- **THEN** nothing is written and the logo field says the logo must be uploaded to the Atlas

### Requirement: Daily limits on adding and uploading
A person who isn't an admin SHALL be able to add at most 5 markers and upload at most 20 logos per day (UTC). This SHALL hold when requests are sent at the same time. A request past a limit SHALL be refused with 429 and a message to try again tomorrow, and SHALL write nothing. A request that fails SHALL NOT count. Admins SHALL have no limit. The counts MAY reset when the service restarts.

#### Scenario: Sixth add
- **WHEN** a person who isn't an admin adds a sixth marker on the same day
- **THEN** it is refused with a message to try again tomorrow, and nothing is written or emailed

#### Scenario: Admin bulk add
- **WHEN** an admin adds a sixth marker on the same day
- **THEN** it is added

#### Scenario: Burst of adds
- **WHEN** a person who isn't an admin sends 50 add requests at the same moment
- **THEN** 5 markers are added, and the other 45 requests are refused with 429

#### Scenario: Failed add
- **WHEN** a person's add is refused because the name is missing, and they fix it and add five markers that day
- **THEN** all five are added

### Requirement: Unused logos are removed
The nightly publish SHALL delete each file in the Atlas's `logos/` folder that no row of the `markers` tab uses, whatever its status, and that is more than one day old. It SHALL delete nothing when that would be more than 20 files, or more than 5 files and more than half of the folder, or when the tab has no `logo_url` column. Then it SHALL record why in `problems`, and every publish SHALL keep that note there while the cause remains. The sweep SHALL try again the next night.

#### Scenario: Abandoned upload
- **WHEN** a logo was uploaded two days ago and its form was never saved
- **THEN** the next nightly publish deletes it

#### Scenario: Upload being edited
- **WHEN** a logo was uploaded an hour ago and its form is still open
- **THEN** the nightly publish keeps it

#### Scenario: Deleted marker
- **WHEN** a marker with a logo has status `deleted`
- **THEN** its logo is kept, so an admin can restore the marker

#### Scenario: Column cleared by mistake
- **WHEN** someone clears the `logo_url` column of 39 markers with logos, and the nightly publish runs
- **THEN** no logo is deleted, the publish otherwise goes ahead, and `problems` says the sweep held back 39 logos

#### Scenario: Column renamed
- **WHEN** the `logo_url` header is renamed and the nightly publish runs
- **THEN** the publish is refused, no logo is deleted, and `problems` says the markers tab is missing the `logo_url` column

#### Scenario: Edit while held back
- **WHEN** the sweep is held back and someone edits a marker the next morning
- **THEN** the publish after the edit deletes nothing, and the note stays in `problems`

#### Scenario: Sheet fixed
- **WHEN** the column is restored from version history the next day
- **THEN** the next publish removes the note, and that night's sweep deletes only the logos no row uses

#### Scenario: Addresses not yet moved
- **WHEN** the sheet's `logo_url` values still name the old bucket after the logos were copied to the folder, and the nightly publish runs
- **THEN** the sweep holds back, no logo is deleted, and `problems` says why

### Requirement: Edit timings are logged
Each write request to the Atlas service SHALL write one log line giving its route pattern, its response status, its total time, and for each kind of sheet, file and account call the time taken and the number of calls, including the publish that follows. The line SHALL name the route pattern, never the requested path, and SHALL NOT contain emails, usernames or private sheet data.

#### Scenario: Editor added
- **WHEN** an owner adds an editor
- **THEN** the logs hold one line for `POST /markers/:id/editors` with the total time, the account lookup, the sheet reads and writes, and the publish

#### Scenario: Username in the path
- **WHEN** an owner removes the editor `jdoe`
- **THEN** the timing line names `DELETE /markers/:id/editors/:username` and does not contain `jdoe`

#### Scenario: Refused request
- **WHEN** a request is refused, for example with 403 or 429
- **THEN** its timing line is still logged with that status

### Requirement: Saving shows its progress
While a marker is being saved, its form SHALL say so and SHALL NOT accept changes to its fields or location. The form SHALL close only after the save succeeds. If the save fails, the form SHALL unlock with everything as entered.

#### Scenario: Save in progress
- **WHEN** an owner saves a marker and the service takes a second to answer
- **THEN** the Save button says "Saving…", a status line says the change is being saved, and the fields and map pin can't be changed until the answer arrives

#### Scenario: Save refused
- **WHEN** a save is refused because the website is not a valid address
- **THEN** the form stays open and unlocked, with everything as entered and the website field marked

### Requirement: The edit form opens at once
When a person opens the edit form for a marker shown on the map, the form SHALL appear at once with the marker's public details, locked and saying the rest is loading. When the service answers, the form SHALL show the service's values, add the details only the service has, and unlock.

#### Scenario: Opening
- **WHEN** an owner opens the edit form for their marker and the service takes a second to answer
- **THEN** the form shows the marker's name and other public details at once, locked, and unlocks with its contact details once the service answers

#### Scenario: The map is behind
- **WHEN** the map shows an older name than the sheet holds
- **THEN** the form shows the sheet's name once the service answers, before anything can be typed

#### Scenario: Marker not on the map
- **WHEN** an owner opens the edit form for a hidden marker from My markers
- **THEN** the form says "Loading…" until the service answers, as before

### Requirement: Logo addresses can be moved in bulk
A maintainer SHALL be able to rewrite every `logo_url` in an environment's sheet that starts with one address to start with another, so logos keep working when they move. The rewrite SHALL show what it would change and write nothing unless told to apply, and SHALL leave every other value untouched. Like an admin's direct sheet edit, it SHALL NOT restart any marker's freshness clock or add items to the change feed.

#### Scenario: Preview
- **WHEN** a maintainer runs the rewrite from the bucket address to `https://atlas-stg.openmrs.org/data/logos/` without applying
- **THEN** it reports how many values it would change and writes nothing

#### Scenario: Apply
- **WHEN** the maintainer runs it again and applies
- **THEN** those values start with the new address, no other cell is changed, and the feed and every `confirmed_at` are as before

#### Scenario: Moving back
- **WHEN** the move is rolled back and the maintainer rewrites from the new address to the bucket address
- **THEN** the values name the bucket again

### Requirement: Organisation is encouraged
The marker form SHALL show the organisation field next to the site's name, with a hint that it lets the organisation filter the Atlas to its sites and share or embed that map. It SHALL stay optional.

#### Scenario: Adding a marker
- **WHEN** a person opens the form to add a marker
- **THEN** the organisation field follows the name, with its hint, and the marker can be saved without it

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

### Requirement: The map shows the site as it will be saved
While the add or edit form is open, the map SHALL show the site as one pin in the selected marker's style, drawn from the form's values: its location, its colour under the current colour-by (neutral grey when that field is empty, closed grey when closed), and its site count when more than 1. The site's saved pin SHALL be hidden, and the pin SHALL stay out of clusters until the form closes.

#### Scenario: One pin while editing
- **WHEN** an owner opens the form for a selected marker
- **THEN** the map shows a single pin for the site, in the selected style, and no other pin for it

#### Scenario: Colour follows the form
- **WHEN** the map is coloured by type and an editor changes the type from "Clinical" to "Research"
- **THEN** the pin turns the colour of "Research" without saving

#### Scenario: Field not used for colour
- **WHEN** the map is coloured by distribution and an editor changes the type
- **THEN** the pin's colour does not change

#### Scenario: Site count follows the form
- **WHEN** an editor changes the number of sites from 1 to 12
- **THEN** the pin shows "12" and is drawn at the size of a multi-site pin

#### Scenario: Closing a site
- **WHEN** an admin sets the status to closed in the form
- **THEN** the pin turns the grey of a closed site

#### Scenario: Adding a site
- **WHEN** a person adding a site clicks the map before choosing a type, while the map is coloured by type
- **THEN** a pin in the selected style appears there, in the neutral grey for a value not set

#### Scenario: Moving the pin
- **WHEN** an editor drags the pin with a mouse or a finger, clicks elsewhere on the map, chooses a place from search, or types new coordinates
- **THEN** the pin moves there and the latitude and longitude follow

#### Scenario: Not while saving
- **WHEN** a save is in progress
- **THEN** the pin can't be dragged

#### Scenario: Out of clusters
- **WHEN** an editor drags the pin out of a cluster of 3 sites
- **THEN** the cluster shows 2 sites while the form is open, and the pin is drawn on its own

#### Scenario: Cancel
- **WHEN** an editor moves the pin and changes the type, then cancels
- **THEN** the map shows the site as it was saved, at its saved location and colour

#### Scenario: Save
- **WHEN** an editor moves the pin and saves
- **THEN** the map shows the saved site at its new location as the selected marker, and the list and stats include it

# ownership-review Specification

## Purpose

Lets admins review who owns and edits every marker from within the Atlas, find sites with no owner or with transfers or claims waiting, and see a marker's ownership without opening its editor.

## Requirements

### Requirement: Ownership of every marker for admins
The service SHALL give a signed-in admin one list of every marker that isn't deleted. For each marker the list SHALL give its id, name, country, status, owner, editors, any pending transfer with its recipient and expiry, and the OpenMRS ID and date of each pending claim. It SHALL answer 403 to anyone else. It SHALL NOT include contact details, claim messages or emails, and SHALL NOT need a sign-in within the last 10 minutes.

#### Scenario: An admin gets every marker's ownership
- **GIVEN** markers that are active, hidden, closed and deleted, one with a pending transfer and one with two pending claims
- **WHEN** a signed-in admin asks for the ownership list
- **THEN** every marker except the deleted one is listed with its name, country, status, owner and editors, the transfer shows its recipient and expiry, and the claims show each claimant's OpenMRS ID and date

#### Scenario: Someone who isn't an admin is refused
- **WHEN** a signed-in owner who isn't an admin asks for the ownership list
- **THEN** the service answers 403 and lists nothing

#### Scenario: A visitor is refused
- **WHEN** a request without a valid sign-in asks for the ownership list
- **THEN** the service answers 401

#### Scenario: No private details beyond ownership
- **GIVEN** a marker with a contact email and a pending claim with a message
- **WHEN** an admin gets the ownership list
- **THEN** neither the contact email nor the claim message appears in the response

#### Scenario: An older sign-in is enough
- **GIVEN** an admin who signed in more than 10 minutes ago
- **WHEN** they ask for the ownership list
- **THEN** the list is returned, with no request to sign in again

### Requirement: Ownership panel
My markers SHALL show an "Ownership" button to admins only. It SHALL open an Ownership panel beside the map, listing every marker from the ownership list, and recording `panel=ownership` in the address. Escape or the panel's close button SHALL close it. Opening the address with `panel=ownership` SHALL open the panel for a signed-in admin, and SHALL be ignored for anyone else.

#### Scenario: An admin opens the panel
- **WHEN** an admin opens My markers and chooses "Ownership"
- **THEN** the Ownership panel opens listing every marker that isn't deleted, and the address includes `panel=ownership`

#### Scenario: People who aren't admins don't see it
- **WHEN** a signed-in owner who isn't an admin opens My markers
- **THEN** there is no "Ownership" button

#### Scenario: The address is ignored for someone who isn't an admin
- **WHEN** a signed-in person who isn't an admin opens the Atlas at an address with `panel=ownership`
- **THEN** no Ownership panel opens and the map shows as usual

### Requirement: Ownership entries
Each entry SHALL show the marker's name, then its owner, or "No owner", and its editors. A further line SHALL show its country, its status when it isn't active, and "Transfer to <OpenMRS ID>" or "<n> claims" when they apply. Above the list, the panel SHALL say how many markers are shown out of how many in all.

#### Scenario: An owned marker with editors
- **GIVEN** an active marker owned by `jdoe` with editors `asmith` and `bkim`
- **WHEN** an admin views it in the Ownership panel
- **THEN** its entry shows its name, `jdoe` as owner, `asmith` and `bkim` as editors, and its country, with no status shown

#### Scenario: A marker with no owner and two claims
- **GIVEN** a hidden marker with no owner and two pending claims
- **WHEN** an admin views it in the Ownership panel
- **THEN** its entry shows "No owner", "Hidden" and "2 claims"

### Requirement: Searching and filtering ownership
The panel SHALL have a search box that matches, ignoring case, part of a marker's name or the OpenMRS ID of its owner, an editor, a transfer's recipient or a claimant. It SHALL have filters for "No owner", "Transfer pending" and "Has claims". The filters SHALL combine with each other and with the search, so an entry SHALL be shown only if it matches all of them. The count SHALL update as they change.

#### Scenario: Finding what a person owns or edits
- **GIVEN** `jdoe` owns two markers and edits a third
- **WHEN** an admin types `JDO` in the search box
- **THEN** exactly those three markers are listed, along with any whose name contains "jdo"

#### Scenario: Sites with no owner
- **WHEN** an admin ticks "No owner"
- **THEN** only markers with no owner are listed, and the count shows how many

#### Scenario: Filters combine
- **WHEN** an admin ticks "No owner" and "Has claims"
- **THEN** only markers with no owner and at least one pending claim are listed

### Requirement: Sorting ownership
The panel SHALL sort entries by site name, A to Z, by default, or by owner when the admin chooses it. Sorting by owner SHALL order by OpenMRS ID, A to Z, put markers with no owner last, and break ties by site name.

#### Scenario: Sorting by owner
- **GIVEN** markers owned by `bkim` and `asmith`, and one with no owner
- **WHEN** an admin sorts the panel by owner
- **THEN** `asmith`'s markers come first, then `bkim`'s, then the one with no owner

### Requirement: Opening a marker from Ownership
Choosing an entry SHALL open the marker as choosing it in My markers does: a marker on the map SHALL open its details and move the map to it, and any other marker SHALL open in the form. Its details SHALL show a back control, labelled "Back to Ownership", that reopens the panel with the same search, filters and sort, with focus on that marker's entry. Entries SHALL be reachable and operable by keyboard alone.

#### Scenario: Opening an active marker and coming back
- **GIVEN** an admin who has searched for `jdoe` and ticked "Has claims"
- **WHEN** they choose an active marker's entry, then "Back to Ownership"
- **THEN** the map moved to that marker and showed its details, and the panel reopens with the same search and filter and with focus on that entry

#### Scenario: Opening a hidden marker
- **WHEN** an admin chooses a hidden marker's entry
- **THEN** the marker opens in the form

### Requirement: Downloading ownership
The panel SHALL offer "Download CSV", which saves the entries currently shown, in their current order, as a CSV file. Its columns SHALL be: id, name, country, status, owner, editors, transfer_to, transfer_expires, claims, and claimants. Editors and claimants SHALL each be listed in a single column, separated by spaces. The file SHALL be built in the browser from the ownership list, and SHALL hold nothing else.

#### Scenario: Downloading a filtered list
- **GIVEN** an admin who has ticked "No owner", leaving 40 entries shown
- **WHEN** they choose "Download CSV"
- **THEN** a CSV file is saved with a header row and those 40 markers, in the order shown

### Requirement: Account names on demand
Wherever this capability shows an OpenMRS ID, an admin SHALL be able to see that account's name by pointing at the ID or focusing it. The name SHALL be looked up only when asked for, one account at a time, within the existing limit on account searches. It SHALL be remembered for the rest of the visit. A failed lookup SHALL say the name is unavailable, and SHALL be tried again the next time the admin asks.

#### Scenario: Seeing an owner's name
- **WHEN** an admin points at or focuses `jdoe` in the Ownership panel
- **THEN** the account's name is shown beside it, and pointing at `jdoe` again shows the name without another lookup

#### Scenario: Opening the panel looks up nobody
- **WHEN** an admin opens the Ownership panel
- **THEN** no account is looked up until they point at or focus an OpenMRS ID

#### Scenario: Too many lookups
- **GIVEN** an admin who has reached the account-search limit
- **WHEN** they point at another OpenMRS ID
- **THEN** it says the name is unavailable, and a later attempt tries again

### Requirement: Ownership in the details card for admins
When a signed-in admin opens a marker's details, the card SHALL show "Owner: <OpenMRS ID>", or "Owner: none", and "Editors: …" when there are any. It SHALL also show "Transfer offered to <OpenMRS ID>" when a transfer is pending. Nobody else's card SHALL show these lines. The admin SHALL NOT need to open the editor, and opening a marker SHALL NOT fetch anything more than the ownership list once for the visit.

#### Scenario: An admin opens a marker
- **GIVEN** a marker owned by `jdoe` with editor `asmith`
- **WHEN** a signed-in admin opens its details
- **THEN** the card shows "Owner: jdoe · Editors: asmith"

#### Scenario: A marker with no owner
- **WHEN** a signed-in admin opens the details of a marker with no owner
- **THEN** the card shows "Owner: none"

#### Scenario: Others see no ownership
- **WHEN** a visitor, or a signed-in person who isn't an admin, opens the same marker
- **THEN** the card shows no owner or editors

### Requirement: Ownership stays current
After an admin changes a marker's owner, editors or status, or makes or answers a transfer or claim, in this tab, the Ownership panel and the details card SHALL show the change without the page being reloaded. A failed fetch of the ownership list SHALL show a message with "Try again" in the panel, and SHALL leave the details card without ownership lines.

#### Scenario: Approving a claim updates the panel
- **GIVEN** a marker listed under "Has claims" with no owner
- **WHEN** an admin approves its claim and then reopens the Ownership panel
- **THEN** the marker shows the claimant as owner and no longer appears under "No owner" or "Has claims"

#### Scenario: The list can't be fetched
- **GIVEN** the service is not answering
- **WHEN** an admin opens the Ownership panel
- **THEN** the panel says the ownership list could not be loaded and offers "Try again"

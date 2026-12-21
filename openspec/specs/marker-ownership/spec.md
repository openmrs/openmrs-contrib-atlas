# marker-ownership Specification

## Purpose
Defines who may do what to a marker, and lets owners share and hand over their markers without needing an admin.

## Requirements

### Requirement: Marker roles
Each marker SHALL have at most one owner and any number of editors, identified by OpenMRS ID. A marker with no owner SHALL be editable only by admins.

#### Scenario: Orphaned marker
- **WHEN** a signed-in non-admin views a marker with a blank owner, on which they are not an editor
- **THEN** no edit controls are shown, and requests to change it are rejected with 403

### Requirement: Role permissions
Editors SHALL be able to edit public fields, upload a logo, confirm a marker, see and change its contact details, and turn messages on or off. Only the owner and admins SHALL be able to close, reopen or delete it, manage editors or transfer ownership.

#### Scenario: Editor tries to delete
- **WHEN** an editor sends a request to delete a marker
- **THEN** it is rejected with 403 and nothing changes

#### Scenario: Editor opens the form
- **WHEN** an editor opens the edit form
- **THEN** it shows the marker's contact name, contact email and whether it accepts messages, but not its owner or other editors

#### Scenario: Editor tries to close
- **WHEN** an editor sends a request to close or reopen a marker
- **THEN** it is rejected with 403 and nothing changes

### Requirement: Admin permissions
Admins SHALL be able to do everything an owner can on any marker, set `owner` and `editors` directly without acceptance, set `status`, and add a marker on behalf of a named owner. An owner or editor set on the website SHALL be an existing, enabled OpenMRS ID.

#### Scenario: Admin assigns an orphan
- **WHEN** an admin sets the owner of an orphaned marker to `jdoe`
- **THEN** `jdoe` is the owner at once

#### Scenario: Admin adds on behalf of someone
- **WHEN** an admin adds a marker and names `asmith` as owner
- **THEN** `asmith` is the owner and the change log names the admin

#### Scenario: Admin names an unknown owner
- **WHEN** an admin sets the owner to `nosuchuser`, which is not an OpenMRS ID
- **THEN** the change is refused with a message that the OpenMRS ID was not found

### Requirement: Manage editors
An owner SHALL be able to add and remove editors by OpenMRS ID, finding them by username or name. An editor SHALL be added only if the OpenMRS ID exists and is enabled. Adding the marker's owner SHALL be refused with a reason; adding an editor already listed SHALL change nothing, without an error.

#### Scenario: Add an editor
- **WHEN** an owner adds `asmith` as an editor
- **THEN** `asmith` can edit the marker the next time they sign in or reload

#### Scenario: Unknown OpenMRS ID
- **WHEN** an owner adds `asmiht`, which is not an OpenMRS ID
- **THEN** nothing changes and the owner is told the OpenMRS ID was not found

#### Scenario: Remove an editor
- **WHEN** an owner removes `asmith`
- **THEN** further edits from `asmith` are rejected with 403

#### Scenario: Owner listed as editor
- **WHEN** an owner adds their own OpenMRS ID as an editor
- **THEN** nothing changes, and they are told "That person already owns this marker."

#### Scenario: Editor already listed
- **WHEN** an owner adds `asmith`, who is already an editor
- **THEN** the list does not change and no error is shown

### Requirement: Transfer ownership
An owner SHALL be able to offer ownership to one existing, enabled OpenMRS ID at a time, finding it by username or name. Nothing SHALL change until the recipient accepts. An offer SHALL expire after 30 days, and the owner SHALL be able to cancel it earlier.

#### Scenario: Offer made
- **WHEN** an owner offers a marker to `asmith`
- **THEN** the owner is still the owner, `confirmed_at` becomes the current time, the offer appears in `asmith`'s My markers, `asmith` is emailed about it, and the owner sees that it is pending and that `asmith` will be emailed

#### Scenario: Offer to an unknown OpenMRS ID
- **WHEN** an owner offers a marker to an OpenMRS ID that does not exist
- **THEN** no offer is made and the owner is told the OpenMRS ID was not found

#### Scenario: Offer accepted
- **WHEN** `asmith` accepts an offer
- **THEN** `asmith` is the owner and leaves the editor list, the previous owner becomes an editor, and `confirmed_at` becomes the current time

#### Scenario: Offer declined
- **WHEN** `asmith` declines an offer
- **THEN** the owner is unchanged and the offer is gone

#### Scenario: Offer expired or cancelled
- **WHEN** `asmith` tries to accept an offer that has expired or been cancelled
- **THEN** the request is refused and the owner is unchanged

#### Scenario: Someone else accepts
- **WHEN** anyone other than the named recipient tries to accept an offer
- **THEN** it is rejected with 403

#### Scenario: Ownership changes while an offer is pending
- **WHEN** an admin sets a new owner on a marker with a pending offer
- **THEN** the offer is cancelled

### Requirement: My markers
A signed-in person SHALL be able to list every marker they own or edit, with their role, its status and its date ("Since" or "Added to Atlas", as in the marker details), along with offers awaiting their answer and their own pending claims. Admins SHALL also see every pending claim. Each entry SHALL open that marker's details, and hidden or invalid markers SHALL still be listed. It SHALL show the email reminders go to and let the person turn reminders off and on.

#### Scenario: Owner and editor
- **WHEN** a person who owns two markers and edits one opens My markers
- **THEN** all three are listed with their roles

#### Scenario: Pending offer
- **WHEN** a person has an offer waiting
- **THEN** My markers shows it with accept and decline actions, and the page shows that an offer is waiting

#### Scenario: Pending claim
- **WHEN** a person has a claim waiting for an admin
- **THEN** My markers shows it as waiting, with a way to withdraw it

#### Scenario: Admin with claims to review
- **WHEN** an admin opens My markers while three claims are pending
- **THEN** all three are listed, and each opens its marker's details, where it can be approved or declined

#### Scenario: Marker failing validation
- **WHEN** a person's marker has a row that fails validation
- **THEN** it is listed with the reasons, and they can open it, correct it and save

#### Scenario: Closed marker
- **WHEN** a person's marker has status `closed`
- **THEN** it is listed with that status, and choosing it opens its details on the map

#### Scenario: Adding from My markers
- **WHEN** a person opens My markers
- **THEN** "Add a site" is the first action in the panel

#### Scenario: Deleted marker
- **WHEN** a person's marker has status `deleted`
- **THEN** it is not listed for that person

#### Scenario: Reminder setting
- **WHEN** a person who unsubscribed opens My markers and turns reminders on
- **THEN** they are removed from `unsubscribed` and get reminders when their markers are next due

#### Scenario: Dates in My markers
- **WHEN** a person owns one marker started in 2016 and one with no start date, added in November 2012
- **THEN** the entries show "Since 2016" and "Added to Atlas November 2012", and neither shows when it was last confirmed

### Requirement: Update from My markers
Each `active` marker confirmed 12 or more months ago, or never, SHALL show "Needs confirming" with an "Update" link that confirms it in one click, exactly as "Still current" does. Once confirmed, the note and the link SHALL disappear. Markers confirmed less than 12 months ago, and closed or hidden markers, SHALL show neither.

#### Scenario: Update an old marker
- **WHEN** an owner presses "Update" beside a marker last confirmed 20 months ago
- **THEN** its `confirmed_at` becomes the current time, and "Needs confirming" and the link disappear from its entry

#### Scenario: Recent marker
- **WHEN** an owner's marker was confirmed 2 months ago
- **THEN** its entry in My markers shows neither "Needs confirming" nor an "Update" link

### Requirement: Back to My markers
A marker opened from My markers SHALL show a back control before its name that returns to My markers, scrolled to where the person left it and with focus on that marker's entry.

#### Scenario: Back to the list
- **WHEN** a person opens a marker from My markers and chooses the back control
- **THEN** My markers is shown again where they left it, with focus on that marker's entry

#### Scenario: Opened from the map
- **WHEN** a person opens a marker by choosing it on the map
- **THEN** its details show no back control

### Requirement: Sharing errors show beside their box
An error from adding or removing an editor SHALL be shown between the editor box and its Add button, and an error from offering or cancelling a transfer between the new owner's box and its button, so that it is in view where the person is working.

#### Scenario: Error in view
- **WHEN** an owner adds `asmiht` at the bottom of a long form
- **THEN** the reason appears directly under the box, above the Add editor button

### Requirement: Editor changes show at once
When an owner adds or removes an editor, the editors list SHALL show the change before the service answers, with an added OpenMRS ID marked as being added. Once the service answers, the list SHALL show what it returned. If the change fails, the list SHALL return to how it was and the reason SHALL be shown.

#### Scenario: Adding
- **WHEN** an owner adds `asmith` as an editor
- **THEN** `asmith` appears in the list at once, marked "Adding…", and stays without the mark once the service confirms it

#### Scenario: Removing
- **WHEN** an owner removes `asmith`
- **THEN** `asmith` disappears from the list at once

#### Scenario: Unknown OpenMRS ID
- **WHEN** an owner adds `asmiht`, which is not an OpenMRS ID
- **THEN** `asmiht` appears marked "Adding…", then disappears; the owner is told the OpenMRS ID was not found, and `asmiht` is back in the box to correct

#### Scenario: Removal fails
- **WHEN** removing `asmith` fails because the service can't be reached
- **THEN** `asmith` is back in the list and the owner is told the change didn't work

### Requirement: Transfer emails
When an offer of ownership is made, accepted or declined, the person who didn't act SHALL be emailed: the recipient when it is offered, and the owner who offered it when it is accepted or declined. Each email SHALL name the marker and the other person. Cancelled and expired offers SHALL send no email. Transfer emails SHALL be sent even to people who turned reminders off.

#### Scenario: Offer made
- **WHEN** `jdoe` offers "Kampala Clinic" to `asmith`
- **THEN** `asmith` is emailed that `jdoe` offered them ownership of "Kampala Clinic", that they can accept or decline in My markers (with a link), and the date the offer expires

#### Scenario: Offer accepted
- **WHEN** `asmith` accepts the offer
- **THEN** `jdoe` is emailed that `asmith` now owns "Kampala Clinic" and that `jdoe` stays on as an editor, and `asmith` is not emailed

#### Scenario: Offer declined
- **WHEN** `asmith` declines the offer
- **THEN** `jdoe` is emailed that `asmith` declined and that `jdoe` is still the owner

#### Scenario: Offer cancelled
- **WHEN** `jdoe` cancels the offer before `asmith` answers
- **THEN** nobody is emailed, and the offer is gone from `asmith`'s My markers

#### Scenario: Offer made by an admin
- **WHEN** an admin offers `jdoe`'s marker to `asmith`
- **THEN** `asmith`'s email says the offer is from the marker's owner, `jdoe`, and `jdoe` is told when `asmith` accepts or declines

#### Scenario: No email address
- **WHEN** the account the email is for has no email address in Keycloak
- **THEN** the transfer goes ahead, no email is sent, and the missing address is logged without it

### Requirement: Answering an offer shows progress
While an answer to an offer of ownership is being sent, its Accept and Decline buttons SHALL be disabled, and the button pressed SHALL say what is happening.

#### Scenario: Accepting
- **WHEN** a person presses Accept on an offer in My markers
- **THEN** both buttons are disabled at once, Accept reads "Accepting…" until the service answers, and a second tap does nothing

#### Scenario: Declining
- **WHEN** a person presses Decline
- **THEN** both buttons are disabled at once and Decline reads "Declining…" until the service answers

### Requirement: Claims on your sites
My markers SHALL list, under "Claims on your sites", each pending claim on a marker the person owns, with the marker's name, the claimant's OpenMRS ID and the date. Each entry SHALL open the marker's details, where the claim can be approved or declined. The section SHALL be left out when there are none.

#### Scenario: A claim on my site
- **WHEN** `john` opens My markers while `sue` has a pending claim on his "Foobar"
- **THEN** "Claims on your sites" lists "Foobar" with `sue` and the date, and choosing it opens "Foobar" with the claim's Approve and Decline

#### Scenario: No claims
- **WHEN** an owner has no pending claims on their sites
- **THEN** My markers shows no "Claims on your sites" section

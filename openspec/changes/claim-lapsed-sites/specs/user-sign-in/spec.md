## MODIFIED Requirements

### Requirement: Weighty actions need a recent sign-in
Offering a marker to a new owner, an owner approving a claim, and any action only an admin may take, SHALL need a sign-in within the last 10 minutes. Without one the service SHALL change nothing and answer 401 with the code `sign-in-again`. The site SHALL then send the person straight to sign in again with their password and, once they are back, SHALL finish the action by itself, in the same tab, for the same marker and input, within 10 minutes. Otherwise it SHALL ask, keeping what they typed.

#### Scenario: Offering a transfer on a long sign-in
- **WHEN** an owner who signed in three days ago offers their marker to a new owner
- **THEN** nothing is offered and they go straight to the password page; after signing in, the offer is made by itself and the form shows it waiting for the new owner, in view

#### Scenario: Offering a transfer just after signing in
- **WHEN** an owner who signed in five minutes ago offers their marker to a new owner
- **THEN** the offer is made without asking them to sign in again

#### Scenario: Admin edits someone else's marker
- **WHEN** an admin who signed in an hour ago saves a change to a marker they neither own nor edit
- **THEN** nothing is saved and they go straight to the password page; after signing in, their changes are saved by itself, unless the marker changed meanwhile, when they are told so with their changes kept

#### Scenario: Admin reviews a claim
- **WHEN** an admin who signed in an hour ago approves or declines a claim
- **THEN** nothing changes until they have signed in again, and then the approval or decline, with any reason, is made by itself

#### Scenario: Ordinary edit on a long sign-in
- **WHEN** an owner who signed in three days ago edits or confirms their own marker, or adds an editor
- **THEN** the change is saved without asking them to sign in again

#### Scenario: Admin edits their own marker
- **WHEN** an admin who signed in an hour ago edits a marker they own, without changing its owner, editors or status
- **THEN** the change is saved without asking them to sign in again

#### Scenario: Sign-in again is not a lapsed session
- **WHEN** the service answers `sign-in-again`
- **THEN** the person stays signed in, and the page doesn't say their session has ended

#### Scenario: Back too late, or something changed
- **WHEN** a person returns from signing in more than 10 minutes after pressing the button, or in another tab, or the form no longer matches what they pressed
- **THEN** nothing is done by itself; they are asked to finish, with what they typed still filled in

#### Scenario: Asked again after signing in
- **WHEN** the service still answers `sign-in-again` for the finished action
- **THEN** the person is shown the "please sign in again" prompt, with what they typed kept, and is not sent to sign in again by itself

#### Scenario: Owner approves a claim on a long sign-in
- **WHEN** an owner who signed in three days ago approves a claim on their marker
- **THEN** nothing changes until they have signed in again, and then the approval is made by itself

#### Scenario: Owner declines a claim
- **WHEN** an owner who signed in three days ago declines a claim on their marker
- **THEN** the claim is declined without asking them to sign in again

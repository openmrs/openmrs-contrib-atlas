# marker-claims Specification

## Purpose
Lets the people who run a site on the Atlas ask to become its owner when it has no owner, or
when its owner hasn't kept it current, with the owner or an admin deciding each claim in the Atlas.

## Requirements

### Requirement: Claim a site
The details of an active or closed marker SHALL offer "Claim this site" to a signed-in person who doesn't own it, editors included, when the marker has no owner or was last confirmed 12 or more months ago (or never), by the same measure as "Needs confirming". The claim SHALL require a message of 1 to 1,000 characters on how they are connected to the site. Other markers, and hidden or deleted ones, SHALL NOT accept claims.

#### Scenario: Claiming an orphan
- **WHEN** a signed-in person opens a marker with no owner, writes "I lead the EMR team at this clinic" and sends the claim
- **THEN** the claim is saved as pending and the details say the claim is waiting for a decision

#### Scenario: Claiming a lapsed site
- **WHEN** `sue` opens "Foobar", owned by `john` and last confirmed 14 months ago, writes a message and sends the claim
- **THEN** the claim is saved as pending, and the details say it is waiting for the owner or an admin

#### Scenario: Marker with an owner
- **WHEN** a signed-in person opens a marker with an owner that was confirmed 3 months ago
- **THEN** "Claim this site" is not offered, and a claim sent for it is refused

#### Scenario: Own site
- **WHEN** the owner of a lapsed marker opens its details
- **THEN** "Claim this site" is not offered to them

#### Scenario: Empty message
- **WHEN** a person sends a claim without a message
- **THEN** the claim is refused and they are asked to say how they are connected to the site

#### Scenario: Editor of an orphan
- **WHEN** an editor of a marker with no owner opens its details
- **THEN** "Claim this site" is offered, since editors can't become owners any other way

#### Scenario: Editor of a lapsed site
- **WHEN** an editor of a marker whose owner last confirmed it 2 years ago opens its details
- **THEN** "Claim this site" is offered to them as to anyone else

### Requirement: Sign-in hint
The details of every public marker SHALL end with "Is this your site? Sign in to update or claim it." for visitors who aren't signed in, with a link that starts sign-in. The hint SHALL be the same on every marker, so it doesn't reveal which markers have no owner.

#### Scenario: Visitor opens a marker
- **WHEN** a visitor who isn't signed in opens any marker's details
- **THEN** the sign-in hint is shown

### Requirement: Claim limits
A person SHALL have at most one pending claim per marker and at most 10 pending claims in all. A person whose claim on a marker was declined SHALL NOT claim that marker again until 30 days after the decline. A further claim SHALL be refused with a message saying why.

#### Scenario: Second claim on the same marker
- **WHEN** a person with a pending claim on a marker opens its details
- **THEN** the details say their claim is waiting and offer no second claim

#### Scenario: Too many claims
- **WHEN** a person with 10 pending claims sends another
- **THEN** it is refused with a message that they have too many claims waiting

#### Scenario: Claiming again after a decline
- **WHEN** a person whose claim on a marker was declined 10 days ago opens it, and the marker can still be claimed
- **THEN** "Claim this site" is not offered, the details say when they can claim it again, and a claim sent for it is refused

#### Scenario: After 30 days
- **WHEN** a person whose claim on a marker was declined 31 days ago opens it, and the marker can still be claimed
- **THEN** "Claim this site" is offered

### Requirement: Admins are told about claims
Each new claim SHALL send one email to the notice address, naming the marker, the claimant's OpenMRS ID and their message, with a link to the marker, and saying whether the marker has an owner. With no notice address configured, none SHALL be sent. A failed email SHALL be logged and SHALL NOT fail the claim.

#### Scenario: Claim sent
- **WHEN** `asmith` claims "Eldoret Clinic" and a notice address is set
- **THEN** that address gets one email naming "Eldoret Clinic", `asmith` and the message, with a link to the marker

#### Scenario: Claim on an owned site
- **WHEN** `sue` claims "Foobar", owned by `john`
- **THEN** the notice email says "Foobar" is owned by `john` and that `john` can also decide the claim

#### Scenario: Mandrill down
- **WHEN** a person claims a marker while Mandrill is unreachable
- **THEN** the claim is saved and the failed email is logged

### Requirement: Reviewing claims
Admins SHALL see every pending claim on a marker in its details, and the owner SHALL see the pending claims on their own marker, each with the claimant's OpenMRS ID, the date and the message, and SHALL be able to approve or decline it. A decline MAY carry a reason of up to 500 characters. Only admins and the marker's owner SHALL be able to approve or decline, and the first decision SHALL stand.

#### Scenario: Admin opens a claimed marker
- **WHEN** an admin opens a marker with two pending claims
- **THEN** both are shown with Approve and Decline

#### Scenario: Owner opens their claimed site
- **WHEN** `john` opens "Foobar", which `sue` has claimed
- **THEN** `sue`'s claim is shown with her message, Approve and Decline

#### Scenario: Non-admin tries to approve
- **WHEN** anyone other than an admin or the marker's owner, including an editor, sends a request to approve a claim
- **THEN** it is rejected with 403 and nothing changes

#### Scenario: Decided already
- **WHEN** an admin declines `sue`'s claim, and `john` then tries to approve it
- **THEN** `john` is told the claim has already been decided, and nothing changes

#### Scenario: Owner returns while a claim is pending
- **WHEN** `john` confirms "Foobar" while `sue`'s claim on it is pending
- **THEN** `sue`'s claim stays pending for a decision, and no one else can claim "Foobar" until it lapses again

### Requirement: Approving a claim
Approving a claim SHALL make the claimant the owner and remove them from the editors, keep the other editors, make any previous owner an editor, and restart `confirmed_at`. Every other pending claim on the marker SHALL be declined with the reason "Another claim for this site was approved.", and any open transfer offer SHALL be cancelled. Each decision SHALL be recorded in the change log, naming who made it.

#### Scenario: Claim approved
- **WHEN** an admin approves `asmith`'s claim on a marker with no owner and one editor, `bjones`
- **THEN** `asmith` is the owner, `bjones` is still an editor, `confirmed_at` is the current time, and the marker appears in `asmith`'s My markers as owner

#### Scenario: Owner approves a claim on their site
- **WHEN** `john` approves `sue`'s claim on "Foobar"
- **THEN** `sue` is the owner, `john` is an editor, and the change log records that `john` approved it

#### Scenario: Editor's claim approved
- **WHEN** an admin approves a claim from `bjones`, an editor of "Foobar", owned by `john`
- **THEN** `bjones` is the owner and is no longer an editor, and `john` is an editor

#### Scenario: Competing claims
- **WHEN** an admin approves one of two pending claims on a marker
- **THEN** the other is declined with the reason "Another claim for this site was approved."

#### Scenario: Owner set in the sheet meanwhile
- **WHEN** an admin approves a claim on a marker whose owner was set in the sheet after the claim was made
- **THEN** the claimant becomes the owner and the owner set in the sheet becomes an editor, as for any owned marker

#### Scenario: Transfer offer pending
- **WHEN** a claim is approved on a marker whose owner has offered it to `cdoe`
- **THEN** the offer is cancelled, and `cdoe` can no longer accept it

### Requirement: Ownership changes while claims are pending
When an admin sets the owner of a marker in the Atlas, or a transfer offer is accepted, its pending claims SHALL be declined with the reason "This site now has an owner." and each claimant SHALL be told as for any decline.

#### Scenario: Admin assigns an owner
- **WHEN** an admin sets the owner of a marker with a pending claim from `asmith` to `jdoe`
- **THEN** `asmith`'s claim is declined with the reason "This site now has an owner."

#### Scenario: Transfer accepted
- **WHEN** `cdoe` accepts `john`'s offer of "Foobar" while `sue`'s claim on it is pending
- **THEN** `sue`'s claim is declined with the reason "This site now has an owner." and `sue` is told

### Requirement: The claimant is told the decision
When a claim is approved or declined, the claimant SHALL get one email saying so, with the reason for a decline and a link to the marker. The email address SHALL come from Keycloak during the signed-in request of the person deciding, and SHALL NOT be stored or logged. A failed email SHALL be logged and SHALL NOT undo the decision.

#### Scenario: Approved
- **WHEN** an admin or the owner approves `asmith`'s claim
- **THEN** `asmith` gets one email saying they now own the marker, with a link to it

#### Scenario: Declined with a reason
- **WHEN** the owner declines a claim with the reason "We still run this site; please contact me"
- **THEN** the claimant gets one email saying the claim was declined, with that reason

#### Scenario: No email on file
- **WHEN** the claimant's OpenMRS ID has no email address
- **THEN** the decision is saved and no email is sent

### Requirement: Withdrawing a claim
A claimant SHALL be able to withdraw their own pending claim from My markers or the marker's details. A withdrawn claim SHALL no longer be shown to admins or the owner. Nobody else SHALL be able to withdraw it.

#### Scenario: Claimant withdraws
- **WHEN** `asmith` withdraws their pending claim
- **THEN** it is marked withdrawn, admins and the owner no longer see it, and `asmith` can claim the marker again

### Requirement: Claims stay private
Claims, including the claimant's OpenMRS ID and message, SHALL never be published. A person SHALL see their own claims and the claims on markers they own, and admins SHALL see all. Editors SHALL NOT see claims on markers they edit. Which markers have no owner SHALL be shown only to signed-in people.

#### Scenario: Snapshot
- **WHEN** a marker has a pending claim and the snapshot is published
- **THEN** `atlas.json` contains nothing about the claim or whether the marker has an owner

#### Scenario: Another person's claim
- **WHEN** a signed-in person who isn't an admin or the owner opens a marker another person has claimed
- **THEN** the other person's claim is not shown to them

### Requirement: The owner is told about a claim
Each new claim on a marker with an owner SHALL send the owner one email naming the marker, the claimant's OpenMRS ID and their message, with a link to the marker where they can approve or decline it. The owner's address SHALL be looked up from Keycloak during the claimant's request, and SHALL NOT be stored or logged. If the owner's account is disabled or has no email, no email SHALL be sent to them. A failed email SHALL be logged and SHALL NOT fail the claim.

#### Scenario: Owner emailed
- **WHEN** `sue` claims "Foobar", owned by `john`
- **THEN** `john` gets one email naming "Foobar", `sue` and her message, with a link to the marker

#### Scenario: Owner gone
- **WHEN** `sue` claims a site whose owner's OpenMRS ID is disabled
- **THEN** the claim is saved, the admins are told, and no email is sent to the owner

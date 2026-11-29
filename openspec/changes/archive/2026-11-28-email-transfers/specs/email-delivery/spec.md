## MODIFIED Requirements

### Requirement: A way around links in email
Email to site owners, editors and claimants (reminders, claim decisions and transfer emails) SHALL end with a postscript saying that people who want to avoid clicking on links in email can go to the OpenMRS Atlas in their browser at the site's address and sign in with their OpenMRS ID. The address SHALL be plain text, never a link, though email clients may make it one. Notices to the notice address SHALL NOT include it.

#### Scenario: Avoiding links in email
- **WHEN** a person reads a reminder or a claim decision from production
- **THEN** it ends with "P.S. If you want to avoid clicking on links in email, you can go to the OpenMRS Atlas in your browser at atlas.openmrs.org and sign in with your OpenMRS ID.", with `atlas.openmrs.org` as plain text

### Requirement: Email is sent before the response
An email that follows a person's action (the new-marker notice, the claim notice, claim decisions and transfer emails) SHALL be sent, or SHALL fail, before the service answers that action's request, so an idle service never leaves it unsent. The wait SHALL be bounded by the email and account lookup timeouts. A failure SHALL be logged and SHALL NOT fail the action.

#### Scenario: Notice for a new marker
- **WHEN** a person adds a marker and a notice address is set
- **THEN** the notice has been handed to Mandrill, or its failure logged, by the time the person sees the marker saved

#### Scenario: Mandrill slow
- **WHEN** an admin declines a claim while Mandrill takes longer than its timeout
- **THEN** the decline is saved, the admin gets an answer once the timeout passes, and the failed email is logged

#### Scenario: Transfer accepted while Mandrill is slow
- **WHEN** a person accepts an offer while Mandrill takes longer than its timeout
- **THEN** they are the owner, they get an answer once the timeout passes, and the failed email to the previous owner is logged

# email-delivery Specification

## Purpose
Rules shared by every email the Atlas sends, so staging never mails real implementers and production mail is trustworthy.

## Requirements

### Requirement: One sender
All Atlas email SHALL be sent through Mandrill from one no-reply address on a domain verified with SPF and DKIM, `atlas-noreply@openmrs.org` in production. Every email SHALL say that replies are not read and say where to get help instead, except a relayed message, whose replies go to its sender.

#### Scenario: Where to get help
- **WHEN** a person reads any Atlas email other than a relayed message
- **THEN** it says not to reply, and links to OpenMRS Talk (https://talk.openmrs.org/) and OpenMRS on Slack (https://openmrs.slack.com/) for help with the Atlas

#### Scenario: Relayed message
- **WHEN** a person reads a message relayed to them through the Atlas
- **THEN** it comes from the Atlas's no-reply address with Reply-To set to the sender, and doesn't say that replies are unread

### Requirement: A way around links in email
Email to site owners, editors and claimants (reminders, claim decisions and transfer emails) SHALL end with a postscript saying that people who want to avoid clicking on links in email can go to the OpenMRS Atlas in their browser at the site's address and sign in with their OpenMRS ID. The address SHALL be plain text, never a link, though email clients may make it one. Notices to the notice address SHALL NOT include it.

#### Scenario: Avoiding links in email
- **WHEN** a person reads a reminder or a claim decision from production
- **THEN** it ends with "P.S. If you want to avoid clicking on links in email, you can go to the OpenMRS Atlas in your browser at atlas.openmrs.org and sign in with your OpenMRS ID.", with `atlas.openmrs.org` as plain text

### Requirement: Staging delivers only to an allowlist
When an allowlist is configured, email SHALL be delivered only to addresses on it. Email to any other address SHALL NOT be sent, and SHALL be logged with its kind and marker, but without the address or the body. This applies in every environment. Staging with no allowlist configured SHALL deliver to no one. Production with no allowlist configured SHALL deliver to everyone, so production can start with an allowlist and have it removed once its first reminders have been reviewed.

#### Scenario: Reminder on staging
- **WHEN** a staging reminder is due for a person whose email is not on the allowlist
- **THEN** nothing is sent, the log shows a reminder was withheld for that marker, and the `reminders` tab records it as withheld

#### Scenario: Allowlisted address
- **WHEN** a staging reminder is due for a person whose OpenMRS ID email is `burke@openmrs.org`, which is on the allowlist
- **THEN** it is delivered

#### Scenario: Staging without an allowlist
- **WHEN** staging is deployed with no allowlist set
- **THEN** no email is delivered to anyone

#### Scenario: Production during its first days
- **WHEN** production is deployed with an allowlist of `burke@openmrs.org`
- **THEN** reminders to everyone else are withheld and recorded, exactly as on staging

#### Scenario: Production after review
- **WHEN** production's allowlist is removed
- **THEN** reminders and notices are delivered to their real recipients

### Requirement: Email is never sent without configuration
With no Mandrill key configured, the service SHALL send no email and SHALL log that email is off. Everything else SHALL work as before.

#### Scenario: Local development
- **WHEN** the service runs with no Mandrill key
- **THEN** reminders and notices are logged as not sent, and editing works

### Requirement: Failed sends are retried by the next run
A reminder that Mandrill rejects or fails to accept SHALL NOT be recorded as sent, so the next daily run tries again. An address Mandrill reports as rejected SHALL be recorded as skipped.

#### Scenario: Mandrill unreachable
- **WHEN** Mandrill is unreachable during the daily run
- **THEN** no reminder is recorded as sent and the next run sends them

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

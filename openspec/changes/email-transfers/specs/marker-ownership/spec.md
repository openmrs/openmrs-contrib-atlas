## MODIFIED Requirements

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

## ADDED Requirements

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

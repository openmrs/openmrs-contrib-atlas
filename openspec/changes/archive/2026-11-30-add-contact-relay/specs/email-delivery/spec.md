## MODIFIED Requirements

### Requirement: One sender
All Atlas email SHALL be sent through Mandrill from one no-reply address on a domain verified with SPF and DKIM, `atlas-noreply@openmrs.org` in production. Every email SHALL say that replies are not read and say where to get help instead, except a relayed message, whose replies go to its sender.

#### Scenario: Where to get help
- **WHEN** a person reads any Atlas email other than a relayed message
- **THEN** it says not to reply, and links to OpenMRS Talk (https://talk.openmrs.org/) and OpenMRS on Slack (https://openmrs.slack.com/) for help with the Atlas

#### Scenario: Relayed message
- **WHEN** a person reads a message relayed to them through the Atlas
- **THEN** it comes from the Atlas's no-reply address with Reply-To set to the sender, and doesn't say that replies are unread

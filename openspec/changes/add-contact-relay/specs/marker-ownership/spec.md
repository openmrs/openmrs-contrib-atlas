## MODIFIED Requirements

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


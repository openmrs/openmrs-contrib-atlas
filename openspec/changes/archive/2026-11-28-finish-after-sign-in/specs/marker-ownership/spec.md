## ADDED Requirements

### Requirement: Answering an offer shows progress
While an answer to an offer of ownership is being sent, its Accept and Decline buttons SHALL be disabled, and the button pressed SHALL say what is happening.

#### Scenario: Accepting
- **WHEN** a person presses Accept on an offer in My markers
- **THEN** both buttons are disabled at once, Accept reads "Accepting…" until the service answers, and a second tap does nothing

#### Scenario: Declining
- **WHEN** a person presses Decline
- **THEN** both buttons are disabled at once and Decline reads "Declining…" until the service answers

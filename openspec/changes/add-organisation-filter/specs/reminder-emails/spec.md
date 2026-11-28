## ADDED Requirements

### Requirement: Reminders suggest a missing organisation
For each reminded marker with no organisation, the reminder SHALL suggest adding it, saying it lets the organisation filter the Atlas to its sites, next to that marker's update link. Markers with an organisation SHALL get no such line.

#### Scenario: Marker without an organisation
- **WHEN** a reminder is sent for a marker with no organisation
- **THEN** beside its "Update details" link, the email suggests adding the organisation

#### Scenario: Marker with an organisation
- **WHEN** a reminder is sent for a marker whose organisation is "Partners In Health"
- **THEN** the email doesn't mention adding one

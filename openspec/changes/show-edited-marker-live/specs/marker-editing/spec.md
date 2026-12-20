## ADDED Requirements

### Requirement: The map shows the site as it will be saved
While the add or edit form is open, the map SHALL show the site as one pin in the selected marker's style, drawn from the form's values: its location, its colour under the current colour-by (neutral grey when that field is empty, closed grey when closed), and its site count when more than 1. The site's saved pin SHALL be hidden, and the pin SHALL stay out of clusters until the form closes.

#### Scenario: One pin while editing
- **WHEN** an owner opens the form for a selected marker
- **THEN** the map shows a single pin for the site, in the selected style, and no other pin for it

#### Scenario: Colour follows the form
- **WHEN** the map is coloured by type and an editor changes the type from "Clinical" to "Research"
- **THEN** the pin turns the colour of "Research" without saving

#### Scenario: Field not used for colour
- **WHEN** the map is coloured by distribution and an editor changes the type
- **THEN** the pin's colour does not change

#### Scenario: Site count follows the form
- **WHEN** an editor changes the number of sites from 1 to 12
- **THEN** the pin shows "12" and is drawn at the size of a multi-site pin

#### Scenario: Closing a site
- **WHEN** an admin sets the status to closed in the form
- **THEN** the pin turns the grey of a closed site

#### Scenario: Adding a site
- **WHEN** a person adding a site clicks the map before choosing a type, while the map is coloured by type
- **THEN** a pin in the selected style appears there, in the neutral grey for a value not set

#### Scenario: Moving the pin
- **WHEN** an editor drags the pin with a mouse or a finger, clicks elsewhere on the map, chooses a place from search, or types new coordinates
- **THEN** the pin moves there and the latitude and longitude follow

#### Scenario: Not while saving
- **WHEN** a save is in progress
- **THEN** the pin can't be dragged

#### Scenario: Out of clusters
- **WHEN** an editor drags the pin out of a cluster of 3 sites
- **THEN** the cluster shows 2 sites while the form is open, and the pin is drawn on its own

#### Scenario: Cancel
- **WHEN** an editor moves the pin and changes the type, then cancels
- **THEN** the map shows the site as it was saved, at its saved location and colour

#### Scenario: Save
- **WHEN** an editor moves the pin and saves
- **THEN** the map shows the saved site at its new location as the selected marker, and the list and stats include it

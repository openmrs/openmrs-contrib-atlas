## MODIFIED Requirements

### Requirement: Filters
Visitors SHALL be able to filter by type, distribution, OpenMRS version, country, organisation and "confirmed within the last N years", and to hide closed sites, which are otherwise shown. Filters SHALL apply to markers, clusters, legend and stats together, and clear in one action. Their control SHALL sit inside the search box and show when any filter is on. Distribution and version filters SHALL offer the list values present, then one "Other" matching every Other value, then "Unknown".

#### Scenario: Hide old markers on request
- **WHEN** a visitor selects "confirmed within the last 2 years"
- **THEN** only markers confirmed in the last 2 years are shown, and the stats reflect only those markers

#### Scenario: Filter by Other
- **WHEN** a visitor filters by the distribution "Other"
- **THEN** every marker whose distribution is an Other value is shown, and no other marker

#### Scenario: Clear filters
- **WHEN** a visitor chooses "Clear filters"
- **THEN** every published marker is shown again

#### Scenario: Clear filters within reach
- **WHEN** a visitor opens the filter panel, which has a long list of organisations
- **THEN** "Clear filters" is right under the heading as well as at the bottom, and both are available only while a filter is on

#### Scenario: Close stays in reach
- **WHEN** a visitor on a phone scrolls to the bottom of a long filter panel
- **THEN** the panel's heading and close button stay in view

#### Scenario: Hide closed sites
- **WHEN** a visitor turns off "Show closed sites"
- **THEN** closed markers leave the map and the legend's "Closed" entry goes, and a copied URL keeps that choice

#### Scenario: Filter by organisation
- **WHEN** a visitor chooses the organisation "Partners In Health", which 17 markers give as "Partners In Health" and one as "partners in health "
- **THEN** those 18 markers are shown, the filter lists "Partners In Health" once, "Partners In Health Lesotho" stays a separate choice, and a copied URL keeps the choice

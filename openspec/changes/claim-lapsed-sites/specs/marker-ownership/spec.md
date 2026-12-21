## ADDED Requirements

### Requirement: Claims on your sites
My markers SHALL list, under "Claims on your sites", each pending claim on a marker the person owns, with the marker's name, the claimant's OpenMRS ID and the date. Each entry SHALL open the marker's details, where the claim can be approved or declined. The section SHALL be left out when there are none.

#### Scenario: A claim on my site
- **WHEN** `john` opens My markers while `sue` has a pending claim on his "Foobar"
- **THEN** "Claims on your sites" lists "Foobar" with `sue` and the date, and choosing it opens "Foobar" with the claim's Approve and Decline

#### Scenario: No claims
- **WHEN** an owner has no pending claims on their sites
- **THEN** My markers shows no "Claims on your sites" section

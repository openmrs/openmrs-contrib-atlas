# change-feed Specification

## Purpose
Lets anyone follow additions and changes to the Atlas in a feed reader, at the `/rss` address kept from Atlas 2.0.

## Requirements

### Requirement: RSS feed at /rss
`/rss` SHALL return a valid RSS 2.0 feed of the 50 most recent marker events, newest first. Events are a marker being added, updated, confirmed still current, closed or reopened. Each item SHALL have a title such as "Eldoret Clinic joins the Atlas" or "Eldoret Clinic entry updated", the date of the event, and a link to the marker on the map.

#### Scenario: New marker in the feed
- **WHEN** a marker named "Eldoret Clinic" is added and published
- **THEN** the feed's first item is "Eldoret Clinic joins the Atlas", dated when it was added, linking to `/?marker=<id>`

#### Scenario: Kept address
- **WHEN** a feed reader subscribed to 2.0's `https://atlas.openmrs.org/rss` fetches it after cutover
- **THEN** it receives the 3.0 feed

### Requirement: The feed holds public data only
Feed items SHALL be built from public marker fields and the kind and time of each event. They SHALL NOT include who made a change, contact details, owners, editors, or which fields changed. Events for markers that are not published SHALL be left out.

#### Scenario: Who made a change
- **WHEN** an editor updates a marker
- **THEN** the feed item does not name the editor

#### Scenario: Private change only
- **WHEN** an owner adds an editor or changes the contact email, and nothing public changes
- **THEN** no feed item is added

#### Scenario: Deleted marker
- **WHEN** a marker that was added last week is deleted
- **THEN** its items leave the feed at the next publish

### Requirement: The feed is current
The feed SHALL be rewritten by every publish, so it is never more than 10 minutes behind the sheet.

#### Scenario: After an edit
- **WHEN** a marker is updated in the Atlas
- **THEN** the feed shows the update within 10 minutes

### Requirement: Filtered feeds
`/rss` SHALL accept the filter parameters of a shared view (`type`, `dist`, `version`, `country`, `org`, `confirmed`, `closed`) and return the 50 most recent events for markers matching them, matched exactly as the map matches them. A filtered feed's title and description SHALL name its filters, and its link SHALL open the Atlas with them. With no filter parameters, `/rss` SHALL be the full feed; other parameters SHALL be ignored.

#### Scenario: An organisation's feed
- **WHEN** a feed reader fetches `/rss?org=partners+in+health`
- **THEN** every item is for a marker whose organisation is Partners In Health, in any spelling the map would match, and the title names Partners In Health in its usual spelling

#### Scenario: Several filters
- **WHEN** a feed reader fetches `/rss?country=KE&type=Clinical`
- **THEN** every item is for a clinical site in Kenya

#### Scenario: Closed sites hidden
- **WHEN** a feed reader fetches `/rss?closed=hide`
- **THEN** no item is for a marker that is closed now

#### Scenario: Unfiltered feed unchanged
- **WHEN** a feed reader fetches `/rss` or `/rss?map=5/0/0`
- **THEN** it receives the full feed

#### Scenario: Nothing matches
- **WHEN** a feed reader fetches `/rss?org=Nobody`
- **THEN** it receives a valid feed with no items

### Requirement: Filtered feeds reach back
Each publish SHALL keep the events of the newest 5,000 change-log rows for filtered feeds, holding only each event's time, marker and kind. These SHALL not be served as a file. In a filtered feed, a marker with no logged arrival SHALL join the Atlas on its creation date. Filtered feeds SHALL be built from the latest publish.

#### Scenario: A quiet organisation
- **WHEN** an organisation's only change is older than the newest 500 changes in the log, but among the newest 5,000
- **THEN** its filtered feed still lists that change

#### Scenario: Sites from before the log
- **WHEN** a feed reader fetches `/rss?country=KE` and a Kenyan site has no logged changes
- **THEN** the feed has "<site> joins the Atlas", dated by the site's creation date, and the full feed has no such item

#### Scenario: After an edit
- **WHEN** a marker of the organisation is updated in the Atlas
- **THEN** the organisation's filtered feed shows the update within 10 minutes

#### Scenario: Events file not served
- **WHEN** anyone requests `/data/feed-events.json`
- **THEN** the service answers 404

### Requirement: Feed links on the site
The home page SHALL name `/rss` as its RSS feed in a `<link rel="alternate">`. The Share this map dialog SHALL offer "Follow this view": the feed address for the current filters, with a copy button. Copying it SHALL record a share event with the method `feed_copy`.

#### Scenario: Feed reader finds the feed
- **WHEN** someone adds `https://atlas.openmrs.org/` to a feed reader
- **THEN** the reader finds the feed at `/rss`

#### Scenario: Follow a filtered view
- **WHEN** a visitor filters to Partners In Health, opens Share this map and copies "Follow this view"
- **THEN** the copied address is `/rss?org=Partners+In+Health` on the Atlas's address, with no `map=`

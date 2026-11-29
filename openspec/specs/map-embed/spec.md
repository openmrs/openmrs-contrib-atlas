# map-embed Specification

## Purpose
Lets people share a view of the Atlas as a link, and show it on their own websites as an embedded map that stays current.

## Requirements

### Requirement: Share this view
The top bar SHALL have a Share button, except on phone-width screens, that opens a dialog for the current view, with "Link to this view" and "Embed this map". The link SHALL carry the map area, colouring and filters, but no selected marker or open panel. Each part SHALL have a copy button. The dialog SHALL be keyboard usable and close with Escape. Copying SHALL record a share event with the method `view_link` or `embed_copy`.

#### Scenario: Copy a filtered view
- **WHEN** a visitor filters to Partners In Health, opens Share and copies the link
- **THEN** the copied address has `org=` for that organisation and the current `map=`, and opening it shows the same view

#### Scenario: Selected marker left out
- **WHEN** a visitor with a marker's details open copies the view link
- **THEN** the address has no `marker=` and no `panel=`

#### Scenario: Phone top bar
- **WHEN** a visitor opens the Atlas on a 360 px wide phone
- **THEN** the top bar has no Share button and the search box keeps its room

#### Scenario: Marker sharing unchanged
- **WHEN** a visitor presses Share in a marker's details
- **THEN** the marker's own Share dialog opens, as before

### Requirement: Embed snippet
"Embed this map" SHALL show a ready-to-paste `<iframe>` for `/embed` on the site's own address, with the same parameters as the view link, a title, no border and lazy loading. The visitor SHALL choose its size (full width × 500 px, or a width and height they set) and its starting view (this map area, or fitted to the sites shown, which leaves out `map=`). The snippet SHALL update as they choose.

#### Scenario: Default snippet
- **WHEN** a visitor opens "Embed this map" without changing anything
- **THEN** the snippet is an `<iframe>` with `src` at `/embed` with the view's parameters, `width="100%"` and `height="500"`

#### Scenario: Fixed size
- **WHEN** the visitor sets 800 × 600
- **THEN** the snippet has `width="800"` and `height="600"`

#### Scenario: Fit to the sites shown
- **WHEN** the visitor chooses to fit the sites shown
- **THEN** the snippet's address has no `map=`

### Requirement: Embed page
`/embed` SHALL show the map from the live published data with the parameters of a view link: the same pins, colours, clusters, fading and filters, with pan and zoom. With `map=` it SHALL start there; without it, it SHALL fit the sites shown, or the world if none are filtered. Scrolling the host page SHALL not zoom the map unless a modifier key is held. It SHALL have no search, filter panel, sign-in or editing, and send no analytics.

#### Scenario: Organisation embed
- **WHEN** a partner page frames `/embed?org=partners+in+health`
- **THEN** only that organisation's markers are shown, fitted in the frame

#### Scenario: Always current
- **WHEN** a marker in the embedded view is added or edited on the Atlas and the data is republished
- **THEN** the embed shows the change the next time it loads, without a new snippet

#### Scenario: Page scrolls past the map
- **WHEN** a visitor scrolls the partner's page with the mouse over the embed
- **THEN** the page scrolls and the map keeps its zoom

#### Scenario: No analytics
- **WHEN** the embed is loaded with analytics configured for the site
- **THEN** no requests are sent to Google Analytics

### Requirement: Embed strip
The embed page SHALL show a slim strip with "OpenMRS Atlas", linking to the full Atlas at the embed's view in a new tab; the implementation and country counts for the sites shown; and a key to the colours. The map attribution SHALL stay visible. If the data can't be loaded, or no sites match, the strip SHALL say so and still link to the Atlas.

#### Scenario: Counts follow the filters
- **WHEN** the embed shows an organisation with 12 implementations in 3 countries
- **THEN** the strip says 12 implementations in 3 countries

#### Scenario: Open the full Atlas
- **WHEN** a visitor presses "OpenMRS Atlas" in the strip
- **THEN** the Atlas opens in a new tab at the same view, filters and colouring

#### Scenario: Nothing matches
- **WHEN** the embed's organisation has no published markers
- **THEN** the map shows the world and the strip says no sites match, with the link to the Atlas

### Requirement: Embed marker card
Choosing a marker in the embed SHALL show a small card with its name, organisation, type and country, and "Open in the Atlas", which opens the marker's page in a new tab. The card SHALL close with its close button, Escape, or a press on the map.

#### Scenario: Marker chosen
- **WHEN** a visitor clicks a marker in the embed
- **THEN** a card shows its name, organisation, type and country, and "Open in the Atlas" links to `/?marker=<id>` in a new tab

#### Scenario: Visits from an embed
- **WHEN** a visitor follows "OpenMRS Atlas" or "Open in the Atlas" from an embed
- **THEN** the address carries `utm_source=embed`, and Google Analytics, where configured, records the visit as coming from an embed

#### Scenario: Card closed
- **WHEN** the card is open and the visitor presses Escape
- **THEN** the card closes and the map stays where it was

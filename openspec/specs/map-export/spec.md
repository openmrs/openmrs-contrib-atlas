# map-export Specification

## Purpose
Lets people take Atlas data and images out of the site: open data downloads for reuse, and slide-ready images of the map as they see it.

## Requirements
### Requirement: Public data downloads
The site SHALL offer the current published markers as CSV and GeoJSON downloads from stable URLs, without sign-in. Downloads SHALL contain only public marker fields.

#### Scenario: Download CSV
- **WHEN** a visitor chooses "Download data (CSV)"
- **THEN** they receive a CSV file with one row per published marker and no contact or owner fields

#### Scenario: Stable URL
- **WHEN** a script fetches the GeoJSON download URL on two different days
- **THEN** both requests succeed at the same URL and return the snapshot current at that time

### Requirement: Image download of the current view
Visitors SHALL be able to download the current map view, with its markers, clusters, colouring and filters, as a PNG at 1x, 2x or 4x the on-screen pixel size.

#### Scenario: 4x download
- **WHEN** a visitor viewing a 1280 × 720 map chooses PNG at 4x
- **THEN** they receive a 5120 × 2880 PNG of the same area, markers and colours

#### Scenario: Filters respected
- **WHEN** a visitor has filtered to Clinical markers and downloads an image
- **THEN** the image shows only Clinical markers

### Requirement: Image options
Before downloading an image, visitors SHALL be able to include or leave out a title (default "OpenMRS Atlas"), the legend, and the date. Map attribution SHALL always be included.

#### Scenario: Image for a slide
- **WHEN** a visitor turns on the legend and date and leaves the title as default
- **THEN** the PNG shows "OpenMRS Atlas", the legend, today's date and the map attribution

#### Scenario: Attribution cannot be removed
- **WHEN** a visitor turns off title, legend and date
- **THEN** the PNG still includes the map attribution

### Requirement: Image file naming
Downloaded images SHALL be named `openmrs-atlas-<YYYY-MM-DD>.png` and data files `openmrs-atlas-<YYYY-MM-DD>.csv` or `.geojson`, using the visitor's local date.

#### Scenario: File name
- **WHEN** a visitor downloads an image on 2026-11-03
- **THEN** the file is named `openmrs-atlas-2026-11-03.png`

### Requirement: World images
The Atlas SHALL publish four PNG images of the whole world, without sign-in: 1920 × 1080 and 3840 × 2160, each in a light and a dark theme. Each SHALL show the map as the site draws it with no filters, fitted to one copy of the world, with a caption giving the Atlas's name, its implementation and country counts and the site's address, and with the map attribution. The 4K image SHALL show the same view as the 1080p one at twice the pixel density.

#### Scenario: What a world image shows
- **WHEN** someone opens the 1080p light world image
- **THEN** it is a 1920 × 1080 PNG of the site's map fitted to the world, with every published marker as it appears on the map, including clusters, fading and faint closed sites, and none of the site's top bar or panels

#### Scenario: Caption and attribution
- **WHEN** the Atlas has 446 implementations in 90 countries
- **THEN** each world image's caption reads "OpenMRS Atlas · 446 implementations in 90 countries · atlas.openmrs.org", and the map attribution appears in a corner

#### Scenario: Dark theme
- **WHEN** someone opens a dark world image
- **THEN** the map uses a dark map style, with the same pins, clusters and caption, and the caption and attribution are drawn to suit the dark map

#### Scenario: 4K matches 1080p
- **WHEN** someone compares the 4K and 1080p light images
- **THEN** they show the same area and markers, and the 4K image is 3840 × 2160

### Requirement: World images have stable addresses
The world images SHALL be served at fixed addresses under `/data/world/`, named `openmrs-atlas-world-<size>-<theme>.png` with size `1080p` or `4k` and theme `light` or `dark`, so a slide or page can link to them and always get the latest. They SHALL be cached for no more than an hour.

#### Scenario: Linking from a slide deck
- **WHEN** a slide links to `https://atlas.openmrs.org/data/world/openmrs-atlas-world-4k-dark.png` and is opened on two different days
- **THEN** both times the image loads, showing the markers published the night before

### Requirement: World images are redrawn nightly
The world images SHALL be redrawn after each nightly publish, from what that publish published. If drawing fails, the previous images SHALL stay in place and the failure SHALL be logged. When the images are missing, such as on a new data folder, they SHALL be drawn soon after the service starts.

#### Scenario: Next morning
- **WHEN** a marker was added yesterday and the nightly publish has run
- **THEN** the world images show it

#### Scenario: Drawing fails
- **WHEN** the browser that draws the images can't start one night
- **THEN** yesterday's images are still served, and the logs say the world images weren't drawn

#### Scenario: New data folder
- **WHEN** the service starts with no world images in its data folder
- **THEN** the four images exist within a few minutes

### Requirement: World images in the Download panel
The Download panel SHALL list the four world images with links, saying when they were last drawn. Until they have been drawn, it SHALL say they aren't ready yet.

#### Scenario: Choosing a world image
- **WHEN** a visitor opens the Download panel
- **THEN** it shows "World images" with light and dark links at 1080p and 4K, and the date and time they were drawn

#### Scenario: Not drawn yet
- **WHEN** the world images haven't been drawn yet
- **THEN** the panel says they aren't ready yet, and shows no links

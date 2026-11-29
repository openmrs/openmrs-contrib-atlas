# Proposal

## Why

People who present OpenMRS want a current picture of the Atlas for their slides. Today they open the site, zoom out to the whole world, and download the current view, if they think of it. The design spec's X2 (Should) asks for world images the Atlas makes by itself every night, at fixed addresses, so a slide deck or wiki page can link to an image that is always current. The 1200 × 630 world card, made for link previews, isn't it: it is a simplified drawing with a box over the map, not the map people know.

## What Changes

- **Four world images, redrawn every night:**
  - **sizes:** 1920 × 1080 (1080p) and 3840 × 2160 (4K);
  - **themes:** light (OpenFreeMap "liberty", the site's map) and dark (OpenFreeMap "dark").
- **What they show:** the Atlas map as the site draws it, fitted to the whole world. That is every published marker as a teardrop pin coloured by type, overlapping pins in clusters with their site counts, pins fading with age, and closed sites faint, as on the map. No filters, and none of the site's top bar or panels. In a corner, a small caption ("OpenMRS Atlas · 446 implementations in 90 countries · atlas.openmrs.org") and the map attribution OpenStreetMap's licence requires. The 4K image is the 1080p view at twice the pixel density: the same picture, sharper.
- **Stable addresses** under `/data/world/`, such as `/data/world/openmrs-atlas-world-1080p-light.png`.
- **The Download panel** gains a "World images" section with links to the four images and when they were last drawn. The existing "Image of this view" is unchanged.
- **Drawn in the Atlas container:**
  - after the nightly publish, the service opens its own world page in headless Chromium and saves the four images through the same code the "Image of this view" download uses;
  - it draws one image at a time, so memory stays modest on `gode`;
  - if drawing fails, yesterday's images stay and the failure is logged;
  - when the images are missing, for example on a new volume, the service draws them shortly after it starts.
- **The image grows.** `openmrsinfra/atlas` gains headless Chromium and its fonts, roughly 400–500 MB more.

### Out of scope

- Other sizes, other views (a region, a single country), or filtered images. The existing "Image of this view" download covers those.
- A dark theme for the site itself.
- Changing the 1200 × 630 world card used for link previews (specs/social-cards).
- Running the drawing anywhere but the Atlas container.
- Keeping past world images. Each night replaces the last.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `map-export`:
  - adds nightly world images: what they show, their sizes, themes and addresses;
  - adds when they're drawn and what happens when drawing fails;
  - adds the Download panel's "World images" section.

## Impact

- **Web:**
  - a `world.html` entry and `web/src/world/`: the map without the site's interface, fitted to the world, in either theme;
  - `AtlasMap` takes an optional style URL;
  - `web/src/export/png.ts` gains a caption overlay and a dark look for its overlays;
  - the Download panel gains its new section.
- **Service:**
  - a world-image job using `playwright-core` with Chromium, started after the nightly publish and at startup when images are missing;
  - writes `world/*.png` and `world/manifest.json` into the data folder, each file whole;
  - `/data/world/<name>` is served, cached for an hour, and `/world` serves the world page.
- **Image:** `service/Dockerfile` installs Chromium and its fonts and libraries.
- **Docs:** `service/README.md` (the daily jobs and the files in the data folder) and `infra/README.md` (image size, memory).
- **Hosts:** nothing to change. Memory use rises for about a minute each night; `gode` has about 1.7 GB free, and `goba` 11 GB.

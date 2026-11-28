# Tasks

## 1. Web: the world page

- [x] 1.1 Give `AtlasMap` an optional `styleUrl` prop, defaulting to `config.mapStyleUrl`. The main map doesn't change.
- [x] 1.2 In `web/src/export/png.ts`, add `caption?: string`, drawn in a small panel bottom-left, and `theme?: "light" | "dark"` for the overlays' colours. Leave the "Image of this view" download unchanged. Unit tests: with a caption, the overlay draws its text; the dark theme uses dark panels; the attribution is still drawn in both.
- [x] 1.3 Add `web/world.html` and `web/src/world/` as a third Vite entry, importing none of the site's interface. It:
  - fetches `atlas.json`;
  - draws `AtlasMap` full-window with every marker, coloured by type, unfiltered;
  - fits the view with `worldView(innerWidth)`, choosing the style from `?theme=light|dark` (OpenFreeMap `liberty` or `dark`);
  - once the map is idle and pins are installed, exposes `window.atlasWorld.render(scale)`, which returns a base64 PNG made with `renderPng` with the caption from design Decision 2.

  The counts are worked out as the headline stats do.
- [x] 1.4 E2E, with the e2e data:
  - `/world.html` at 1920 × 1080 shows the map and no top bar;
  - `render(1)` returns a 1920 × 1080 PNG and `render(2)` a 3840 × 2160 one;
  - `?theme=dark` loads OpenFreeMap's dark style;
  - the caption has the e2e data's counts.

## 2. Service: serving

- [x] 2.1 In `service/src/site.ts`:
  - `dataFile()` allows `world/<name>`;
  - `world/*.png` gets `CACHE.world` (an hour) and `world/manifest.json` `CACHE.published`;
  - `/world` serves `world.html` with `pageHeaders("world.html", …)`: the map page's policy and `no-cache`.

  Tests: the four names and the manifest are served with their types and caching; `/data/world/../x` and unknown names answer 404; `/world` has the content security policy.

## 3. Service: drawing

- [x] 3.1 Add `playwright-core` to the service, pinned to the web's `@playwright/test` version.
- [x] 3.2 Add `service/src/world.ts`, with `drawWorldImages`, as design Decision 3 describes:
  - one browser, one page at a time;
  - checks each PNG's size and writes it whole;
  - writes the manifest last;
  - logs `world-images`, `world-images-failed` or `world-images-skipped`.

  The browser launch is injectable. Unit tests with a fake browser:
  - four files and a manifest are written;
  - a page that never becomes ready logs `world-images-failed`, and leaves the earlier files in place;
  - the wrong image size is refused;
  - with no `atlas.json`, nothing is drawn.
- [x] 3.3 Run it after the nightly publish, in `app.jobs.nightlyPublish`, whatever the publish's result, and once 60 s after startup when `world/manifest.json` is missing, unless `SCHEDULED_JOBS=off`. Tests:
  - the nightly job calls it after publishing;
  - other publishes don't;
  - the startup draw happens only when the manifest is missing.
- [x] 3.4 A local integration check, not run in CI: build the web app, start the service with a temporary data folder and real Chromium, run `drawWorldImages`, and look at the four PNGs.

## 4. Web: the Download panel

- [x] 4.1 In `DownloadPanel.tsx`, add a "World images" section that fetches `/data/world/manifest.json` when the panel opens:
  - **when drawn:** Light and Dark, each with 1080p and 4K links, and "Drawn nightly · last drawn <date, time>";
  - **otherwise:** "The world images aren't ready yet."

  Track downloads as `format: "world"`. Component tests for both states. E2E: the links point at the four stable addresses.

## 5. Image and docs

- [x] 5.1 In `service/Dockerfile`'s runtime stage, install Chromium with `npx playwright install --with-deps chromium` and `PLAYWRIGHT_BROWSERS_PATH=/ms-playwright`, readable by `node`. Launch with `chromiumSandbox: false`. Build the image locally, run it with a temporary volume and `.env`, publish, start a draw, and check:
  - the four PNGs;
  - peak memory, with `docker stats`;
  - the image size compared with today's.
- [x] 5.2 Docs:
  - `service/README.md`: the daily jobs, the files in the data folder (`world/`), and the served addresses;
  - `infra/README.md`: the image's size, memory during the nightly draw, and the `/data/world/` addresses.
- [x] 5.3 Run the format check, typecheck, lint, unit tests, the e2e suite and the build.

## 6. Staging

- [ ] 6.1 Push to `main` and update `gode`. Within a few minutes of starting, the four images and the manifest exist, because the volume has none yet. Watch `docker stats` during the draw.
- [ ] 6.2 (manual) Look at the four images on staging:
  - the right sizes;
  - light and dark;
  - pins, clusters, fading and faint closed sites as on the map;
  - the caption and attribution readable at both sizes.

  Check the Download panel's World images section.
- [ ] 6.3 (manual) The next morning, the manifest's `drawn_at` is from about 03:00 UTC, and the logs show `world-images`.

## Workflow follow-up

- Archive with its specs synced once section 6 passes. It ships to production in 4.2, with the transfer emails.

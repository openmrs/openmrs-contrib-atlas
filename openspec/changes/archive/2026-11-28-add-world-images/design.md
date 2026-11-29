# Design

## Context

See proposal.md, "Why".

**What the map is.**
- `web/src/map/AtlasMap.tsx` draws a MapLibre map from `config.mapStyleUrl` (OpenFreeMap "liberty").
- Markers come from `toFeatures(markers, colourBy, colours, now)`. Pins and clusters are drawn by `installPins` and `layerSpecs`.
- With no saved view, the map opens on `worldView(width)`: one copy of the world, exactly as wide as the map, centred at 15° N.

**What the export is.** `web/src/export/png.ts`:
- `renderPng(map, { scale, title, legend, date })` copies a live map's style, data, filters and camera into an off-screen map at `scale` times the size;
- it waits for it to finish, then draws the overlays on a canvas: a title and date panel, a legend, and the attribution, which is always included.

The overlays are drawn in light colours, and the font is `system-ui`.

**What the service does at night.**
- `app.jobs.nightlyPublish` runs `runPublish("scheduler")` at 03:00 UTC.
- The scheduler skips a run while the last one is still going.
- Published files are served from the data folder only through `dataFile()`'s allowlist. Pages are served with headers from `pageHeaders()`.

**The hosts.** `goba` has 4 CPUs and 11 GB free; `gode` has 2 CPUs and 1.7 GB free. The Atlas container itself uses about 130 MB. The image is `node:24-slim`, with no browser and no fonts.

## Goals / Non-Goals

**Goals:**

- Four world images, drawn from the real map code, so they look exactly like the site.
- Nothing new to run or configure on the hosts.
- A failure never breaks publishing, and never replaces good images with nothing.

**Non-Goals:**

- Images for any view other than the whole world.
- Fast drawing. A minute each night is fine.

## Decisions

### 1. A world page, not a mode of the main page

A new entry `web/world.html` with `web/src/world/` is built alongside `index.html` and `reminder.html`. Like `reminder.html`, it imports none of the site's interface: no top bar, no panels, no sign-in.

- **What it does:**
  - fetches the published `atlas.json`;
  - draws `AtlasMap` full-window, with every marker coloured by type and no filters;
  - fits the view with `worldView(innerWidth)`.
- **Query string:** `theme=light|dark`. Dark passes OpenFreeMap's `dark` style, so `AtlasMap` gains an optional `styleUrl` prop that defaults to `config.mapStyleUrl`.
- **When it's ready:** once the map is idle and every pin image is installed, the page exposes `window.atlasWorld = { render(scale): Promise<string> }`. `render` returns a base64 PNG.
- **Serving:** the service serves it at `/world`, with the same content security policy as the map page. That policy already allows `tiles.openfreemap.org`, which hosts both styles. It isn't linked from anywhere, and it's harmless if visited: it shows the world map.

**Alternative considered:** a `?snapshot` mode of `index.html`. That would put snapshot code into every visitor's bundle, and risk the site's interface showing in the images. Rejected.

### 2. The existing renderer, with a caption and a dark look

`renderPng` gains two options:
- `caption?: string`, drawn bottom-left in a small panel;
- `theme?: "light" | "dark"`, which changes the panel and text colours.

The world page passes:
- `caption`: "OpenMRS Atlas · 446 implementations in 90 countries · atlas.openmrs.org", with the counts worked out as the headline stats do: open markers, and countries of open markers;
- no title, legend or date;
- `scale` 1 for 1080p, 2 for 4K.

The attribution stays bottom-right, as in every export. The page's window is always 1920 × 1080, so `scale: 2` gives the 3840 × 2160 image, with the same view and everything twice as sharp.

The "Image of this view" download keeps its current behaviour: no caption, and the light look.

### 3. Drawing in the service with `playwright-core`

A new module, `service/src/world.ts`, exports `drawWorldImages({ siteUrl, port, store, log })`:

1. **Launch** Chromium once, with `playwright-core`, using the flags the e2e tests use for WebGL without a GPU: `--use-angle=swiftshader --enable-unsafe-swiftshader`.
2. **For each image, one at a time:**
   - open a 1920 × 1080 page at `http://127.0.0.1:<port>/world?theme=<theme>`. The service's own address, so the image never depends on DNS or the proxy;
   - wait up to 90 s for `atlasWorld`;
   - call `render(scale)` and decode the PNG;
   - check it is the expected size, and write it whole (temporary file, then rename) as `world/openmrs-atlas-world-<size>-<theme>.png`;
   - close the page.
3. **Finish:** write `world/manifest.json` with `{ "drawn_at": "<ISO time>", "images": [ … names … ] }`, then close the browser.

If anything fails, the module logs `{"event":"world-images-failed","reason":"…"}` and leaves whatever files exist. Images already finished that night stay too: a half-updated set is still a valid set. On success it logs `{"event":"world-images","ms":…}`.

Tiles come from OpenFreeMap over the internet, as for visitors. The page waits for the map to be idle, so a slow tile server only makes the drawing slower.

### 4. When it runs

- **After the nightly publish:** `app.jobs.nightlyPublish` runs `drawWorldImages` after `runPublish("scheduler")`, whatever the publish's result, because the page reads whatever is currently published. The scheduler already skips a run while the last is still going, so drawing can't overlap itself. It never runs after other publishes; that's the point of "nightly".
- **At startup:** when `world/manifest.json` is missing, `server.ts` starts a one-off draw 60 s after the service starts, once it's listening. It's skipped when `SCHEDULED_JOBS=off`, as in local development.
- **Not drawn when** the data folder has no `atlas.json`, because the page would have nothing to show. It logs `world-images-skipped`.

### 5. Serving

- `dataFile()` allows `world/<name>` with the same safe-name rule as `logos/` and `cards/`.
- `world/*.png` is cached with `public, max-age=3600` (`CACHE.world`), and `world/manifest.json` with `CACHE.published`.
- `/world` gets `pageHeaders("world.html", …)`: the map page's policy and `no-cache`.

### 6. The Download panel

When it opens, the panel fetches `/data/world/manifest.json`:
- **with a manifest:** a "World images" section lists Light and Dark, each with 1080p and 4K links (`download` attribute, opening in a new tab), and says "Drawn nightly · last drawn <date, time>";
- **without one, or on an error:** a single line saying the world images aren't ready yet.

Track `download` with `format: "world"` and the size and theme.

### 7. The image

The runtime stage of `service/Dockerfile`:
- adds `playwright-core`, pinned to the same version as the web's `@playwright/test`, as a service dependency;
- runs `npx playwright install --with-deps chromium` as root, with `PLAYWRIGHT_BROWSERS_PATH=/ms-playwright` readable by `node`.

`--with-deps` installs Chromium's libraries and the fonts it needs (Liberation and Noto), so `system-ui` resolves to a real font. Expected growth is about 400–500 MB. The `node` user runs the browser; Chromium's sandbox needs privileges the container doesn't have, so the browser is launched with `chromiumSandbox: false`. It only ever opens the service's own world page.

## Risks / Trade-offs

- **Memory on `gode`.** Software WebGL at 3840 × 2160 needs roughly a few hundred MB for a minute. Drawing one image at a time, closing each page, and launching only one browser keeps the peak low. The staging task measures it with `docker stats` during a draw. If it's too much, `gode` can skip 4K (a setting), but that isn't planned.
- **A bigger image.** Pulls and disk use grow by about half a gigabyte. That's acceptable on both hosts, which keep only a few images.
- **OpenFreeMap down at 03:00.** The draw times out, logs `world-images-failed`, and yesterday's images stay.
- **The dark style could change upstream.** It's OpenFreeMap's, so a change there changes our dark images. That's acceptable: it's the same source the light map relies on.
- **Chromium updates.** Chromium only changes when `@playwright/test` is upgraded. The e2e suite exercises the same renderer, so an upgrade that breaks drawing shows up in CI.
- **No sandbox for Chromium.** It runs without its sandbox inside the container, as the unprivileged `node` user, and only loads the service's own page and OpenFreeMap. Acceptable, and the usual way to run Chromium in a container.

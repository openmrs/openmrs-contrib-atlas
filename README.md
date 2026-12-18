# OpenMRS Atlas

A world map of OpenMRS implementations, at [atlas.openmrs.org](https://atlas.openmrs.org).

> **Status:** Atlas 4.x is built on `main`. Every push to `main` builds the image
> atlas-stg.openmrs.org runs, and release tags (such as `4.3`) build the one atlas.openmrs.org
> runs; [Releases](https://github.com/openmrs/openmrs-contrib-atlas/releases) say what each added.
> Atlas 2.0 (Express + MySQL) is retired; its code is kept, unmaintained, on the `2.x` branch. See
> [`infra/README.md`](infra/README.md) for the environments.

## What it does

- **The map.** Every OpenMRS implementation as a pin, coloured by type, distribution or version,
  clustered where they're close, and faded as they go longer without being confirmed. Search finds
  sites and places, a list shows the sites in view, and headline stats count what's shown. Each
  site shows how long it has been around: "Since" its start date when known, otherwise when it
  was added to the Atlas.
- **Filters.** By type, distribution, version, country, organisation, how recently a site was
  confirmed, and whether closed sites show. The address keeps the view and filters, so any view
  can be shared.
- **Sharing.** _Share this map_ copies a link to the view, gives an `<iframe>` to embed it on any
  website (`/embed`, the only page other sites may frame), and a feed of changes to the sites
  shown. Each marker has a permalink, `/marker/<id>`, with a social card and an "On the OpenMRS
  Atlas" badge for the implementation's own website.
- **Downloads.** The data as CSV or GeoJSON, an image of the current view, and world images: the
  whole map at 1080p or 4K, light or dark, redrawn nightly at fixed addresses.
- **Feeds.** `/rss` lists the newest additions and changes, and takes the map's filters, such as
  `/rss?org=Partners+In+Health`.
- **Contact.** Sites can opt in to messages: visitors write from the site's details, and the
  Atlas emails the site's contact with replies going straight back to the sender. No address is
  ever shown. Signed-in people send at once; anyone else confirms their address by email first.
- **Editing.** People sign in with their OpenMRS ID to add sites, edit their own, add editors,
  transfer ownership (with emails to both people), and claim sites that have no owner. Admins
  review claims, can edit any site, and see who owns and edits every site in an Ownership panel
  (searchable, with a CSV download) and in each site's details. A site's notes can use basic
  formatting (bold, italics, links and lists), with a small toolbar and a preview; anything
  else shows as typed, and only `https:` and `mailto:` links are made.
- **Staying current.** Owners get emailed reminders to confirm their sites are still running,
  with a one-click "Still current" link.

## How it works

- **Data lives in a Google Sheet.** One row per marker; private fields (owners, editors, contact
  details) sit on a separate tab and are never published. Admins can edit the sheet directly; an
  Apps Script bound to it logs those edits and asks for a publish.
- **Visitors never read the sheet.** A TypeScript service (Node 24, Hono) validates the sheet and
  publishes snapshot files (`atlas.json`, GeoJSON, CSV, the RSS feed) on every change and
  nightly. It also serves the map site, the published files and logos, takes the site's edits
  through its API and writes them to the sheet, sends email through Mandrill, and runs the daily
  jobs: the nightly publish, social cards, world images (drawn with headless Chromium) and
  reminders.
- **One container per environment.** The service runs as a Docker image on OpenMRS
  infrastructure on Jetstream 2, staging on `gode` and production on `goba`, keeping its files in
  a backed-up volume.
- **The map is a static site** (React, Vite, MapLibre GL JS with OpenFreeMap tiles) that loads the
  snapshot. Its embed page, world-image page, and the pages behind emailed reminder and
  contact links are separate, smaller entries.
- **Sign-in** uses OpenMRS Keycloak (OIDC). Admins are the Keycloak group
  `atlas-administrators`.

The requirements and design live in [`openspec/`](openspec/). Each piece of work is an OpenSpec
change: proposed, applied, then archived into `openspec/specs/`. Background and rationale are in the
[Atlas 3.0 design spec](https://claude.ai/artifact/GKHHVKkbSRPtCpya5DZVfZ).

## Repository layout

| Path           | What it is                                                                   |
| -------------- | ---------------------------------------------------------------------------- |
| `shared/`      | Sheet schema, validation, snapshot and feed builders, the map's filters.     |
| `web/`         | The map site.                                                                |
| `service/`     | The service: publish, serve, edit, email, daily jobs. `npm run setup:sheet`. |
| `apps-script/` | Apps Script bound to the sheet: edit bookkeeping and publish triggers.       |
| `migration/`   | The one-off copy of Atlas 2.0 data into the sheet (done); 2.0 SQL fixtures.  |
| `infra/`       | Building, deploying and running the image; security headers.                 |
| `openspec/`    | Specs and change proposals.                                                  |

## Local development

Prerequisites: Node 24+, Docker, and (for anything touching Google) the
[Google Cloud CLI](https://cloud.google.com/sdk/docs/install).

```sh
npm install
npm test            # unit tests (no network, no Google account needed)
npm run typecheck
npm run lint
```

### The map site

```sh
npm run dev -w web                                    # sample data, http://localhost:5173
npm run fixtures -w web -- --live                     # once: fetch the Atlas's ~450 real markers
VITE_DATA_FILE=live.json npm run dev -w web           # the map with real data
npm run e2e -w web                                    # Playwright tests (offline map style)
```

Run `npx -w web playwright install chromium` once before the first `e2e` run.

### Local services

Only for work on the migration: `docker compose up -d` starts **mysql** on port 3306, an Atlas 2.0
database with the 2.0 schema and demo data (database `atlasdb`, user `atlas`, password `atlas`).

### The service

The service needs a [test sheet](#test-sheet). It writes published files, cards and logos to a
local folder, `.data/` (git-ignored), and serves them as the deployed Atlas does:

```sh
SHEET_ID=<test sheet id> DATA_DIR=.data SITE_URL=http://localhost:5173 PUBLISH_SECRET=local \
  SCHEDULED_JOBS=off node service/src/server.ts
curl -X POST -H "Authorization: Bearer local" http://localhost:8080/publish
npm run dev -w web       # forwards /api, /data, /rss and /marker to the service
```

`SCHEDULED_JOBS=off` keeps the nightly publish and the reminder job from starting on their own.
See [`service/README.md`](service/README.md) for every setting, and
[`infra/README.md`](infra/README.md) for building and running the Docker image.

## Test sheet

Code that talks to Google Sheets is tested against a real sheet in your own Google account. There
is no Sheets emulator, and the unit tests don't need one.

1. **Create a development service account** in a personal Google Cloud project (free), and allow
   your account to act as it. Google no longer lets the gcloud CLI request the Sheets scope
   directly, so local code reaches Sheets as this service account, just as the deployed service
   does.

   ```sh
   P=<your-project-id>
   SA=atlas-dev@$P.iam.gserviceaccount.com
   gcloud services enable sheets.googleapis.com iamcredentials.googleapis.com --project $P
   gcloud iam service-accounts create atlas-dev --display-name="Atlas local development" --project $P
   gcloud iam service-accounts add-iam-policy-binding $SA \
     --member=user:<your-google-account> --role=roles/iam.serviceAccountTokenCreator --project $P
   ```

2. **Sign in with Application Default Credentials** that impersonate it:

   ```sh
   gcloud auth application-default login --impersonate-service-account=$SA
   ```

3. **Create an empty Google Sheet**, share it with the service account (`$SA`) as an Editor, and
   copy its id from the URL (`https://docs.google.com/spreadsheets/d/<id>/edit`).
4. **Set it up:**

   ```sh
   npm run setup:sheet -- <id> --sample
   ```

   This adds every tab with its headers and seed lookups, plus five clearly labelled sample markers.
   It is safe to re-run, and never changes existing data rows. It finishes by printing the tab
   names. On an existing sheet it adds any column a newer Atlas needs at its proper place,
   inserting a new sheet column so every value stays under its own header. Add `--dry-run` to
   see what it would change without writing anything.

5. **Save the id** in `.env` (copy `.env.example`) as `TEST_SHEET_ID`. Then
   `npm run test:sheet` runs the sheet integration tests.

Sheet integration tests (`*.sheet.test.ts`) are not run in CI. Run them before merging changes to
code that reads or writes the sheet.

## Contributing

Changes go through OpenSpec: propose a change (`/opsx:propose` in Claude Code, or by hand under
`openspec/changes/`), get it reviewed, implement it, then archive it. Pull requests target
`main`.

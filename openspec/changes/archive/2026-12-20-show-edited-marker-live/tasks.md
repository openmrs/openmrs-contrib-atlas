# Tasks

## 1. Draft source and layers

- [x] 1.1 In `web/src/map/layers.ts`:
  - factor the selected layers' layout and paint into `selectedStyle()`;
  - add `DRAFT_SOURCE` (unclustered) and the `draft`/`draft-count` layer specs built from it;
  - add `toFeature()`, with `toFeatures()` built on it.

  Verify with unit tests that the draft and selected layers share layout and paint, and that `toFeature` gives the closed grey, the "not set" grey and a site count, as the map does.
- [x] 1.2 Add `useDraftPin(map, feature, { draggable, onMove })` in `web/src/map/draftPin.ts` (design decision 3): add and remove the source and layers, `setData` on change, and mouse and touch dragging that calls `onMove` once on release, ignoring the click that ends a drag. Verify with a unit test against a fake map that records `addSource`, `addLayer`, `setData` and the drag events.

## 2. Form and app

- [x] 2.1 In `App.tsx`, leave the edited marker out of the map's features while the form is open, and pass the form a `draftFeature(values)` callback built from the current colour-by and colours. Verify with a test that the features leave out the edited id only while the form is open. Covered by the e2e tests "One pin while editing" (the map's data has no Kampala while editing) and "Cancel" / "Save" (it is back afterwards).
- [x] 2.2 In `MarkerForm.tsx`, replace the MapLibre `Marker` with `useDraftPin`, built from the form's values (coordinates, type, distribution, version, site count, status), with `draggable: !locked` and `onMove: place`. Verify that typecheck passes and the existing editing e2e tests still pass.

## 3. End to end

- [x] 3.1 Add e2e tests for:
  - "One pin while editing": no `.maplibregl-marker` element, and the draft layer has one feature;
  - "Colour follows the form" and "Field not used for colour";
  - "Site count follows the form";
  - "Adding a site";
  - "Moving the pin": a mouse drag, and a touch drag with touch emulation;
  - "Not while saving";
  - "Out of clusters";
  - "Cancel" and "Save".

  Read the map state through `window.atlasMap` (source data and rendered features). Verify with `npm run e2e`. Note: the e2e data has no co-located sites to cluster. "Out of clusters" is covered by the edited site being absent from the clustered source while editing (see "One pin while editing"); MapLibre counts only what that source holds.
- [x] 3.2 Run `npm test`, `npm run typecheck`, `npx eslint web service shared`, Prettier and `openspec validate show-edited-marker-live --strict`, and verify they all pass.
- [x] 3.3 Push to `main`. When CI has passed, update staging on `gode` and check that `/health` reports the new commit.

## Workflow follow-up

- The user reviews on staging, on desktop and a phone. Then archive the change with its specs synced.
- Tag the release. Once CI has deployed it, update `goba` with the user's OK.
- Rewrite the GitHub release notes.

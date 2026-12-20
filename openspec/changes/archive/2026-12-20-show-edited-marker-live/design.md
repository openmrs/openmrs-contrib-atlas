# Design: show-edited-marker-live

## Context

- **The map's data.** `App.tsx` builds the map's GeoJSON with `toFeatures(markers, colourBy, colours, now)` and passes it to `AtlasMap`. Each feature carries `colour`, `opacity`, `sites` and `closed`.
- **The selected marker.** It is drawn by two layers on the clustered `markers` source, `selected` and `selected-count`. `AtlasMap.highlight()` sets their filters to the selected id.
- **The form's pin today.** `MarkerForm` receives the map instance. It listens for map clicks, and puts a draggable `maplibregl.Marker` (an orange DOM element) at the form's latitude and longitude. It turns dragging off while the form is `locked`, that is, while saving or showing a preview.
- **Colours.** `colourOf()` returns the closed grey for a closed marker. Otherwise it returns the colour of the value under the current colour-by, or the "not set" grey (`UNKNOWN_COLOUR`) when that value is empty.

## Goals / Non-Goals

**Goals:**
- The pin shown while editing is drawn exactly like the selected marker: the same image, scale, ring and count. It also scales with zoom the same way.
- A single source of truth: the form's values.

**Non-Goals:**
- Updating clusters, the list, the stats or the legend while editing.
- Dragging the pin with the keyboard.

## Decisions

### 1. A separate, unclustered "draft" source, drawn with the selected layout

`layers.ts` gains a `DRAFT_SOURCE` (GeoJSON, `cluster: false`) and two layers, `draft` and `draft-count`. They are added last, so they're drawn above everything else.

- **Shared layout.** Their `layout` and `paint` come from the same function that builds `selected`/`selected-count`, factored out as `selectedStyle()`. The two can't drift apart.
- **One feature at most.** The draft source holds a single feature, or none.
- **The edited marker leaves the main data.** While the form is open, `App.tsx` builds the main features without the edited marker's id. The selected layers then have nothing to show, and the cluster counts leave it out, as agreed.
- **Alternatives considered:**
  - **Restyle the DOM `Marker` with the selected pin image.** It wouldn't scale with zoom as the layers do, and it would duplicate the drawing code.
  - **Update the main source on every change.** It re-clusters all ~450 markers on every keystroke and drag move, and the pin would join clusters.

### 2. The draft feature comes from the form's values

`toFeatures` gains a single-marker form, `toFeature(marker, colourBy, colours, now)`, which builds one feature exactly as the map does. `App.tsx` passes the form a `draftFeature(values)` callback that closes over the current `colourBy` and `colours`.

- **What the form passes.** It turns its values into a `PublicMarker`-shaped object: coordinates, type, distribution, version, site count and status. The callback gives back the feature.
- **Opacity is always 1.** Being edited counts as current, and the selected style is drawn at full strength anyway.
- **When there's no feature.** With no valid location, the draft source is emptied.

### 3. `useDraftPin(map, feature, { draggable, onMove })` owns the source, layers and dragging

The hook lives in `web/src/map/draftPin.ts`:

- **On mount,** it adds the draft source and layers, unless they already exist. On unmount, it removes them.
- **On each change,** it calls `setData` on the draft source.
- **Dragging:**
  - On `mousedown` or `touchstart` over the `draft` layer, while `draggable`, it starts a drag: it calls `preventDefault()` and pauses `dragPan`.
  - On `mousemove` or `touchmove`, it moves the feature locally and calls `setData`, so the drag is smooth without a React render on every frame.
  - On `mouseup` or `touchend`, it calls `onMove(lat, lng)` once and restores `dragPan`.
  - While dragging, and on hover, the cursor is `grab` or `grabbing`.
- **Map clicks** keep setting the location. A click that ends a drag is ignored, so dropping the pin doesn't also count as a click on the map below it.

This is MapLibre's documented pattern for dragging a point. It needs no new dependency.

### 4. The form drops the MapLibre `Marker`

The `MapPin` code goes, along with its draggable toggling. `MarkerForm` calls `useDraftPin` with `draggable: !locked` and `onMove: place`.

- **Preview first.** While the form shows the map's preview and its data is still loading, the draft is drawn from the preview values. It isn't draggable, as now.
- **Saving.** After a save, the form closes, the draft disappears, and the new snapshot shows the marker as selected.

## Risks / Trade-offs

- **[Risk] A touch drag fights the map's own panning.** → Dragging starts only on a touch that lands on the pin. It calls `preventDefault()` and turns off `dragPan` and `touchZoomRotate` until the touch ends. An e2e test uses touch emulation.
- **[Risk] The pin's grab area is small on phones.** → The selected pin is 1.3× normal size, which is already larger than the old orange pin's grab area. Typing coordinates and clicking the map still work.
- **[Trade-off] Cluster counts drop by one while editing.** The user accepted this.
- **[Trade-off] The pin isn't keyboard-draggable.** As before: the orange pin wasn't either. The coordinate boxes are the keyboard route.

## Migration Plan

This is a web-only change: deploy to staging, check it by hand on desktop and on a phone, then release.

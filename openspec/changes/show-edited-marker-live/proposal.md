# Proposal: show-edited-marker-live

## Why

Atlas 4.5 made the selected marker larger, with a ring at its foot. The add/edit form wasn't updated to match: it still drops its own orange MapLibre pin on the map so the location can be dragged. While a marker is being edited, two pins show. The highlighted saved marker sits underneath, and a plain orange pin sits on top that doesn't look like any marker on the map.

An editor should see one pin: the site as it will look once saved.

## What Changes

- **While the add/edit form is open, the map draws the site from the form's values, in the selected style.** The pin follows the form as it changes:
  - **Location:** it moves when dragged, when the map is clicked, when a place is chosen from search, and when coordinates are typed.
  - **Colour:** it follows the map's current colour-by (type, distribution or version). It is the neutral "not set" grey while that field is empty, and the closed grey when an admin sets the status to closed.
  - **Site count:** it shows the number of sites when it is more than 1.
- **One pin at a time.** The map's own copy of the site is hidden while it's being edited, and the orange MapLibre pin is removed.
- **Dragging works by mouse and by touch.** It is turned off while a save is in progress, as now. The latitude and longitude boxes stay for keyboard users.
- **The pin stays out of clusters while being edited.** It is always drawn on its own, above other pins. A nearby cluster's count leaves it out until the form is saved or cancelled.
- **Cancel and Save.** Cancel puts the site back as it was. Save shows it as saved. The site list, the stats bar and the legend reflect the saved data only.
- **Adding a site** uses the same pin from the first click on the map.

Requirement IDs served: the add/edit form (C2, C3).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `marker-editing`: a new requirement that the map shows the site as it will be saved, while the form is open.

## Impact

- **web:**
  - `web/src/map/layers.ts`: an unclustered "draft" source, with two layers that share the selected marker's layout;
  - a small `web/src/map/draftPin.ts`: the draft source and layers, and dragging;
  - `MarkerForm.tsx`: the MapLibre `Marker` pin is replaced by the draft pin;
  - `App.tsx`: leaves the edited marker out of the map's data while the form is open, and gives the form the colouring it needs.
- **Unchanged:** the service, shared, the sheet and published data.

## Out of scope

- Updating clusters, the list, the stats or the legend live while editing.
- Showing the site's logo or name on the map pin.
- Dragging the pin with the keyboard. Typing coordinates remains the keyboard route.
- Any change to how the selected marker looks outside editing.

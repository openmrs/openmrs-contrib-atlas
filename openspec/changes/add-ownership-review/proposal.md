# Proposal

## Why

Admins can see who owns a site, and who can edit it, only by opening that site in the editor. In the sheet, they have to match each `private` row to its `markers` row by id. With about 450 markers, reviewing ownership is tedious: who owns what, which sites have no owner, and where transfers or claims are waiting. This builds on the ownership model (O1 to O4) and claims, and makes admin oversight practical.

## What Changes

- **A new admin-only endpoint returns every marker's ownership in one response.** For each marker that isn't deleted, it gives the name, country, status, owner, editors, any pending transfer, and the OpenMRS IDs and dates of its pending claims. People who aren't admins get 403. It returns nothing that admins can't already see one marker at a time, and nothing new is published.
- **An Ownership panel for admins.** It opens from a button in My markers, which only admins see. The panel:
  - lists every site with its owner and editors;
  - can be searched by site name or OpenMRS ID;
  - has three filters: "No owner", "Transfer pending" and "Has claims";
  - can be sorted by site or by owner;
  - shows how many sites match;
  - opens a site when its row is chosen, as My markers does, with a back control that returns to the panel;
  - offers a CSV download of the rows shown.
- **Names on demand.** Usernames are shown as they are. An admin can see the account's name by pointing at or focusing a username. Names are looked up one at a time, within the existing account-search limit, and remembered for the rest of the visit.
- **Ownership in the marker details card, for admins.** When an admin opens a marker, its card shows "Owner: … · Editors: …", and any pending transfer, without opening the editor.

## Capabilities

### New Capabilities
- `ownership-review`: lets admins review the ownership of every marker in the Atlas. It covers the admin ownership endpoint, the Ownership panel with its search, filters, sort and CSV download, names on demand, and ownership in the details card for admins.

### Modified Capabilities
None. Existing requirements still hold:
- `marker-ownership`: roles, permissions and My markers;
- `marker-claims`: claims stay unpublished, and who owns a site is shown only to signed-in people;
- `account-lookup`: account lookups happen only during a signed-in request, within the search limit;
- `site-list`: the public list still shows no ownership.

## Impact

- **Service:**
  - a read method beside `me()` and `read()` in `service/src/edits/markers.ts`;
  - a route in `service/src/api.ts`;
  - tests in `api.test.ts`;
  - the endpoint documented in `service/README.md`.
- **Web:**
  - a new lazy-loaded `OwnershipPanel` component;
  - an admin-only entry point in `MyMarkers.tsx`;
  - `panel=ownership` in `lib/urlState.ts`;
  - ownership lines in `MarkerDetails` for admins;
  - a fetch helper and types in `lib/api.ts`;
  - styles, unit tests, and e2e tests with a fixture for the new endpoint.
- **No changes** to the sheet, the public snapshot, Keycloak, Mandrill or DNS.

## Out of scope

- Any change to the sheet, such as a joined ownership tab or a name column.
- Colouring or filtering map pins by ownership.
- Editing owners or editors from the Ownership panel. Changes still go through the marker's editor, as now.
- Showing deleted markers in the panel. Admins restore a deleted marker by changing its status in the sheet.
- Looking up full names for every row at once. Names come only on demand.
- Ownership for people who aren't admins, apart from what My markers already shows them.

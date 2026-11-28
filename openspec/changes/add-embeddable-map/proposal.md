# Proposal

## Why

The design spec's M10 asks for an embeddable map: openmrs.org and partner sites showing the Atlas, or part of it, on their own pages. With the organisation filter (`add-organisation-filter`), an organisation such as Partners In Health can narrow the Atlas to its own sites. The next step is to put that view on its own website, always current.

Today the site can't be framed by other sites; the content security policy allows framing only by the Atlas itself. Links to a view work but are hard to find: you'd have to know the address bar keeps the view and filters.

## What Changes

- **A Share button in the top bar** for the current view. It opens a dialog with two parts:
  - **Link to this view:** an address with the map's position, colouring and filters (including organisation), and a copy button;
  - **Embed this map:** a ready-to-paste `<iframe>` showing the same view, with a size choice (full width × 500 px, or a width and height you set), a starting view (this map area, or fitted to the sites shown) and a copy button.

  The view is shared without any selected marker or open panel. Sharing a single site stays with the marker's own Share dialog, which doesn't change.
- **An embed page, `/embed`,** taking the same parameters as a view link. It shows:
  - the map with the same pins, colours, clusters, fading and filters, starting at the shared view or fitted to the sites shown, with pan and zoom that don't capture the host page's scrolling;
  - a slim strip with "OpenMRS Atlas" (linking to the full Atlas at this view, in a new tab), the implementation and country counts for what's shown, and a key to the colours;
  - for a clicked marker, a small card with its name, organisation, type and country, and "Open in the Atlas" in a new tab.

  It reads the live published data, so an embed is always current. It has no search, filter panel, sign-in or editing.
- **Framing allowed for `/embed` only.** Any site may frame the embed page. Every other page still refuses to be framed. The map attribution stays visible, as the licence requires.

### Out of scope

- Choosing the view or filters in the embed itself. The embed shows the view it was made from. To change it, share a new view.
- Embed analytics. The embed page sends nothing to Google Analytics, so it sets no cookies on partners' pages. Copying a link or snippet is recorded as a share event on the Atlas.
- A dark embed. The Atlas has no dark theme yet.
- A WordPress plugin, a script tag or oEmbed. The `<iframe>` snippet covers the common case.
- Restricting which sites may embed. Anything public on the Atlas is already public.
- The organisation filter itself, which `add-organisation-filter` adds.

## Capabilities

### New Capabilities

- `map-embed`: sharing the current view as a link or an embeddable map, and the embed page itself.

### Modified Capabilities

- `deployment`: "The site is served with security headers" now lets any site frame the embed page, and only that page.

## Impact

- **Web:**
  - a `web/embed.html` entry and `web/src/embed/`: the map, the strip, the colour key and the marker card;
  - a `ShareViewDialog` and its top-bar button in `App.tsx`;
  - `urlState.ts` helpers for a view's address without a marker or panel.
- **Service:** `site.ts`, which serves `/embed` with `pageHeaders("embed.html")`: the map page's policy, with `frame-ancestors *`.
- **Docs:** `infra/README.md`, "Security headers", for the one framed page.
- **No data or settings changes.**

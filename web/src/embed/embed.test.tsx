// specs/map-embed: the view link, the snippet, the embed page's helpers, strip and card, and the
// Share this map dialog.
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ShareViewDialog } from "../components/ShareViewDialog.tsx";
import { applyFilters } from "../lib/filters.ts";
import { listsOf } from "../lib/groups.ts";
import { clampSize, embedSnippet } from "../lib/share.ts";
import { NO_FILTERS, type AtlasSnapshot, type PublicMarker } from "../lib/types.ts";
import { parseUrlState, viewLink } from "../lib/urlState.ts";
import { EmbedCard, EmbedStrip } from "./EmbedPage.tsx";
import { FIT_MAX_ZOOM, countsText, fromEmbed, markerFromEmbed, markersBounds } from "./view.ts";

const track = vi.hoisted(() => vi.fn());
vi.mock("../lib/analytics.ts", () => ({ track }));

const ORIGIN = "https://atlas.openmrs.org";
const VIEW = { zoom: 5, lat: -1.3, lng: 36.8 };
const PIH = { ...NO_FILTERS, organisations: ["Partners In Health"] };

const marker = (id: string, extra: Partial<PublicMarker> = {}): PublicMarker => ({
  id,
  name: `Site ${id}`,
  latitude: 0,
  longitude: 0,
  type: "Clinical",
  status: "active",
  ...extra,
});

beforeEach(() => track.mockReset());

describe("viewLink (Share this view)", () => {
  it("Scenario: Copy a filtered view: carries org= and map=", () => {
    const link = viewLink({ view: VIEW, colourBy: "type", filters: PIH }, ORIGIN);
    expect(link).toBe(`${ORIGIN}/?map=5.00/-1.3000/36.8000&org=Partners+In+Health`);
    const back = parseUrlState(new URL(link).search);
    expect(back.filters.organisations).toEqual(["Partners In Health"]);
    expect(back.view).toEqual(VIEW);
  });

  it("Scenario: Selected marker left out: has no marker, panel or sort", () => {
    const state = { ...parseUrlState("?marker=abc&panel=list&sort=country&colour=version") };
    const link = viewLink(state, ORIGIN);
    expect(link).toBe(`${ORIGIN}/?colour=version`);
  });

  it("builds the embed page's address, fitted when there's no view", () => {
    expect(viewLink({ colourBy: "type", filters: PIH }, `${ORIGIN}/`, "embed")).toBe(
      `${ORIGIN}/embed?org=Partners+In+Health`,
    );
    expect(viewLink({ colourBy: "type", filters: NO_FILTERS }, ORIGIN)).toBe(`${ORIGIN}/`);
  });
});

describe("embedSnippet (Embed snippet)", () => {
  const src = `${ORIGIN}/embed?org=A&type=Clinical`;

  it("Scenario: Default snippet: full width × 500", () => {
    expect(embedSnippet(src, { width: "full", height: 500 })).toBe(
      `<iframe src="${ORIGIN}/embed?org=A&amp;type=Clinical" title="OpenMRS Atlas map" width="100%" height="500" style="border:0" loading="lazy" allowfullscreen></iframe>`,
    );
  });

  it("Scenario: Fixed size", () => {
    const snippet = embedSnippet(src, { width: 800, height: 600 });
    expect(snippet).toContain('width="800"');
    expect(snippet).toContain('height="600"');
  });

  it("clamps sizes to 200–4000 whole pixels", () => {
    expect(clampSize(10)).toBe(200);
    expect(clampSize(99999)).toBe(4000);
    expect(clampSize(640.6)).toBe(641);
    expect(clampSize(Number(""))).toBe(200);
    expect(clampSize(NaN)).toBe(200);
  });

  it("escapes the address", () => {
    expect(
      embedSnippet(`${ORIGIN}/embed?org="><script>`, { width: "full", height: 500 }),
    ).not.toContain("<script>");
  });
});

describe("embed page helpers (Embed page)", () => {
  it("Scenario: Organisation embed: filters as the Atlas does", () => {
    const markers = [
      marker("a", { organisation: "Partners In Health" }),
      marker("b", { organisation: "partners in  health" }),
      marker("c", { organisation: "Other" }),
      marker("d"),
    ];
    const snapshot = {
      markers,
      types: [],
      distributions: [],
      versions: [],
    } as unknown as AtlasSnapshot;
    const { filters } = parseUrlState("?org=partners+in+health");
    const shown = applyFilters(markers, filters, new Date(), listsOf(snapshot));
    expect(shown.map((m) => m.id)).toEqual(["a", "b"]);
  });

  it("fits the markers shown, and nothing for none", () => {
    expect(
      markersBounds([
        { longitude: 32.5, latitude: 0.3 },
        { longitude: 36.8, latitude: -1.3 },
      ]),
    ).toEqual([
      [32.5, -1.3],
      [36.8, 0.3],
    ]);
    expect(markersBounds([])).toBeUndefined();
    expect(FIT_MAX_ZOOM).toBe(8);
  });

  it("Scenario: Counts follow the filters", () => {
    expect(countsText(12, 3)).toBe("12 implementations in 3 countries");
    expect(countsText(1, 1)).toBe("1 implementation in 1 country");
  });
});

describe("links out of the embed", () => {
  it("are tagged utm_source=embed", () => {
    expect(fromEmbed(`${ORIGIN}/`)).toBe(`${ORIGIN}/?utm_source=embed`);
    expect(fromEmbed(`${ORIGIN}/?org=A`)).toBe(`${ORIGIN}/?org=A&utm_source=embed`);
    expect(markerFromEmbed("a b", `${ORIGIN}/`)).toBe(`${ORIGIN}/?marker=a%20b&utm_source=embed`);
  });

  it("don't change what the Atlas opens", () => {
    const state = parseUrlState(new URL(fromEmbed(`${ORIGIN}/?org=A&map=3/1/2`)).search);
    expect(state.filters.organisations).toEqual(["A"]);
    expect(state.view).toEqual({ zoom: 3, lat: 1, lng: 2 });
  });
});

describe("EmbedStrip (Embed strip)", () => {
  const atlasUrl = `${ORIGIN}/?org=A`;

  it("Scenario: Open the full Atlas: a new tab at the embed's view", () => {
    render(
      <EmbedStrip
        atlasUrl={atlasUrl}
        counts="12 implementations in 3 countries"
        legend={[{ value: "Clinical", colour: "#123456" }]}
      />,
    );
    const link = screen.getByRole("link", { name: /OpenMRS Atlas/ });
    expect(link.getAttribute("href")).toBe(atlasUrl);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener");
    expect(screen.getByText("12 implementations in 3 countries")).toBeTruthy();
    expect(screen.getByText("Key")).toBeTruthy();
    expect(screen.getByText("Clinical")).toBeTruthy();
  });

  it("Scenario: Nothing matches: says so and still links to the Atlas", () => {
    render(<EmbedStrip atlasUrl={atlasUrl} message="No sites match this map." legend={[]} />);
    expect(screen.getByRole("status").textContent).toContain("No sites match this map.");
    expect(screen.getByRole("link", { name: /OpenMRS Atlas/ }).getAttribute("href")).toBe(atlasUrl);
    expect(screen.queryByText("Key")).toBeNull();
  });

  it("says when the data couldn't be loaded", () => {
    render(<EmbedStrip atlasUrl={atlasUrl} message="The Atlas couldn't be loaded." legend={[]} />);
    expect(screen.getByRole("status").textContent).toContain("couldn't be loaded");
  });
});

describe("EmbedCard (Embed marker card)", () => {
  const kampala = marker("k-1", {
    name: "Kampala Rollout",
    organisation: "Partners In Health",
    country: "UG",
  });

  it("Scenario: Marker chosen", () => {
    render(<EmbedCard marker={kampala} origin={ORIGIN} onClose={() => {}} />);
    const card = screen.getByRole("region", { name: "Kampala Rollout" });
    expect(card.textContent).toContain("Partners In Health");
    expect(card.textContent).toContain("Clinical · Uganda");
    const open = screen.getByRole("link", { name: "Open in the Atlas" });
    expect(open.getAttribute("href")).toBe(`${ORIGIN}/?marker=k-1&utm_source=embed`);
    expect(open.getAttribute("target")).toBe("_blank");
  });

  it("Scenario: Card closed: Escape or the close button", () => {
    const onClose = vi.fn();
    render(<EmbedCard marker={kampala} origin={ORIGIN} onClose={onClose} />);
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe("ShareViewDialog (Share this view)", () => {
  function open(filters = PIH) {
    // userEvent brings its own clipboard, so ours goes in after it.
    const user = userEvent.setup();
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const onClose = vi.fn();
    render(
      <ShareViewDialog
        view={VIEW}
        colourBy="type"
        filters={filters}
        origin={ORIGIN}
        onClose={onClose}
      />,
    );
    return { user, writeText, onClose };
  }
  const snippet = () =>
    (screen.getByRole("textbox", { name: "HTML for the embedded map" }) as HTMLTextAreaElement)
      .value;

  it("copies the link to this view, recording the share", async () => {
    const { user, writeText } = open();
    expect(screen.getByRole("dialog", { name: "Share this map" })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Copy link" }));
    await user.click(screen.getByRole("button", { name: "Copy link" }));
    expect(writeText).toHaveBeenCalledWith(
      `${ORIGIN}/?map=5.00/-1.3000/36.8000&org=Partners+In+Health`,
    );
    expect(track).toHaveBeenCalledWith("share", { method: "view_link", source: "view" });
    expect(screen.getByRole("status").textContent).toContain("Link copied");
  });

  it("Scenario: Fit to the sites shown: the default with a filter, leaving out map=", async () => {
    const { user } = open();
    expect(
      (screen.getByRole("radio", { name: "Fit to the sites shown" }) as HTMLInputElement).checked,
    ).toBe(true);
    expect(snippet()).toContain(`src="${ORIGIN}/embed?org=Partners+In+Health"`);
    await user.click(screen.getByRole("radio", { name: "This map area" }));
    expect(snippet()).toContain("embed?map=5.00/-1.3000/36.8000&amp;org=");
  });

  it("starts at this map area with no filters", () => {
    open(NO_FILTERS);
    expect((screen.getByRole("radio", { name: "This map area" }) as HTMLInputElement).checked).toBe(
      true,
    );
    expect(snippet()).toContain(`src="${ORIGIN}/embed?map=5.00/-1.3000/36.8000"`);
  });

  it("Scenario: Fixed size: the snippet follows the size chosen", async () => {
    const { user, writeText } = open();
    expect(snippet()).toContain('width="100%" height="500"');
    await user.click(screen.getByRole("radio", { name: "Fixed" }));
    const width = screen.getByRole("spinbutton", { name: "Width in pixels" });
    const height = screen.getByRole("spinbutton", { name: "Height in pixels" });
    await user.clear(width);
    await user.type(width, "800");
    await user.clear(height);
    await user.type(height, "600");
    expect(snippet()).toContain('width="800" height="600"');
    await user.click(screen.getByRole("button", { name: "Copy code" }));
    expect(writeText).toHaveBeenCalledWith(snippet());
    expect(track).toHaveBeenCalledWith("share", { method: "embed_copy", source: "view" });
  });

  // specs/change-feed, "Follow a filtered view".
  it("offers the feed for this view: filters only, recording the copy", async () => {
    const { user, writeText } = open({ ...PIH, hideClosed: true });
    const feed = screen.getByRole("textbox", { name: "Feed for this view" }) as HTMLInputElement;
    expect(feed.value).toBe(`${ORIGIN}/rss?org=Partners+In+Health&closed=hide`);
    await user.click(screen.getByRole("button", { name: "Copy feed link" }));
    expect(writeText).toHaveBeenCalledWith(feed.value);
    expect(track).toHaveBeenCalledWith("share", { method: "feed_copy", source: "view" });
  });

  it("offers the full feed with no filters", () => {
    open(NO_FILTERS);
    const feed = screen.getByRole("textbox", { name: "Feed for this view" }) as HTMLInputElement;
    expect(feed.value).toBe(`${ORIGIN}/rss`);
  });

  it("closes with Escape", async () => {
    const { user, onClose } = open();
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
  });
});

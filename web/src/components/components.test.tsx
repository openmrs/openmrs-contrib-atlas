import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import fixture from "../../e2e/static/atlas.json";
import { legendEntries, palette } from "../lib/colours.ts";
import { listsOf } from "../lib/groups.ts";
import { NO_FILTERS, type AtlasSnapshot, type PublicMarker } from "../lib/types.ts";
import { FilterPanel } from "./FilterPanel.tsx";
import { Legend } from "./Legend.tsx";
import { MarkerDetails } from "./MarkerDetails.tsx";
import { SearchBox } from "./SearchBox.tsx";

const snapshot = fixture as AtlasSnapshot;
const byName = (name: string) => snapshot.markers.find((m) => m.name === name)!;

describe("MarkerDetails", () => {
  it("Scenario: Popup content", () => {
    const marker: PublicMarker = {
      id: "m1",
      name: "Example Clinic",
      latitude: 0,
      longitude: 0,
      type: "Clinical",
      status: "active",
      url: "https://example.org",
      notes: "Open weekdays",
      confirmed_at: "2025-06-01T00:00:00.000Z",
    };
    const { container } = render(<MarkerDetails marker={marker} onClose={() => {}} />);
    expect(screen.getByRole("heading", { name: "Example Clinic" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Website" }).getAttribute("href")).toBe(
      "https://example.org",
    );
    expect(screen.getByText("Open weekdays")).toBeTruthy();
    expect(screen.getByText("Last confirmed June 2025")).toBeTruthy();
    expect(container.querySelector("img")).toBeNull();
    expect(screen.queryByText("Distribution")).toBeNull();
  });

  it("Scenario: Markup in notes", async () => {
    const marker = byName("Nairobi Teaching Hospital");
    const { container } = render(<MarkerDetails marker={marker} onClose={() => {}} />);
    // Formatted once the renderer has loaded.
    expect(await screen.findByRole("link", { name: "https://example.org/about" })).toBeTruthy();
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector(".notes")?.textContent).toContain(
      "<script>window.hacked = true</script>",
    );
  });

  it("shows site count only above 1 and closes on Escape", async () => {
    const onClose = vi.fn();
    render(<MarkerDetails marker={byName("Kampala Rollout")} onClose={onClose} />);
    expect(screen.getByText("50")).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
  });
});

describe("Other values (specs/map-view)", () => {
  const ampath = {
    ...byName("Kampala Rollout"),
    distribution: "AMPATH-Custom",
    openmrs_version: "2.4.2",
  };

  it("Scenario: Other value in the details", () => {
    render(<MarkerDetails marker={ampath} onClose={() => {}} />);
    expect(screen.getByText("AMPATH-Custom")).toBeTruthy();
    expect(screen.getByText("2.4.2")).toBeTruthy();
  });

  it("offers list values, then one Other, then Unknown, as filters", () => {
    const markers = [
      ampath,
      { ...ampath, id: "o2", distribution: "iSantePlus" },
      { ...ampath, id: "o3", distribution: "Bahmni" },
      { ...ampath, id: "o4", distribution: undefined },
    ];
    render(
      <FilterPanel
        markers={markers}
        order={{
          types: snapshot.types.map((t) => t.name),
          distributions: snapshot.distributions.map((d) => d.name),
          versions: snapshot.versions.map((v) => v.version),
        }}
        lists={listsOf(snapshot)}
        filters={NO_FILTERS}
        onChange={() => {}}
        onClose={() => {}}
      />,
    );
    const group = screen.getByRole("group", { name: "Distribution" });
    expect(
      within(group)
        .getAllByRole("checkbox")
        .map((c) => c.closest("label")!.textContent),
    ).toEqual(["Bahmni", "Other", "Unknown"]);
  });

  // specs/map-view, "Clear filters".
  it("offers Clear filters at the top and the bottom, on only when a filter is", async () => {
    const onChange = vi.fn();
    const props = {
      markers: [ampath],
      order: { types: [], distributions: [], versions: [] },
      lists: listsOf(snapshot),
      onChange,
      onClose: () => {},
    };
    const { rerender } = render(<FilterPanel {...props} filters={NO_FILTERS} />);
    let buttons = screen.getAllByRole("button", { name: "Clear filters" });
    expect(buttons).toHaveLength(2);
    expect(buttons.every((b) => (b as HTMLButtonElement).disabled)).toBe(true);
    // The top one comes straight after the heading, before any filter.
    expect(
      buttons[0]!.compareDocumentPosition(screen.getByLabelText("Confirmed within")) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    rerender(<FilterPanel {...props} filters={{ ...NO_FILTERS, countries: ["KE"] }} />);
    buttons = screen.getAllByRole("button", { name: "Clear filters" });
    expect(buttons.every((b) => !(b as HTMLButtonElement).disabled)).toBe(true);
    await userEvent.click(buttons[0]!);
    expect(onChange).toHaveBeenCalledWith(NO_FILTERS);
  });

  // specs/map-view, "Filter by organisation".
  it("offers each organisation once, in its usual spelling, and ticks a link's other spelling", async () => {
    const onChange = vi.fn();
    const markers = [
      { ...ampath, id: "p1", organisation: "Partners In Health" },
      { ...ampath, id: "p2", organisation: "Partners In Health" },
      { ...ampath, id: "p3", organisation: "partners  in health " },
      { ...ampath, id: "p4", organisation: "Partners In Health Lesotho" },
      { ...ampath, id: "p5", organisation: undefined },
    ];
    render(
      <FilterPanel
        markers={markers}
        order={{ types: [], distributions: [], versions: [] }}
        lists={listsOf(snapshot)}
        filters={{ ...NO_FILTERS, organisations: ["partners in health"] }}
        onChange={onChange}
        onClose={() => {}}
      />,
    );
    const group = screen.getByRole("group", { name: "Organisation" });
    const boxes = within(group).getAllByRole("checkbox") as HTMLInputElement[];
    expect(boxes.map((c) => c.closest("label")!.textContent)).toEqual([
      "Partners In Health",
      "Partners In Health Lesotho",
    ]);
    expect(boxes.map((c) => c.checked)).toEqual([true, false]);
    await userEvent.click(boxes[0]!);
    expect(onChange).toHaveBeenLastCalledWith({ ...NO_FILTERS, organisations: [] });
  });

  it("has no Organisation group when no marker gives one", () => {
    render(
      <FilterPanel
        markers={[{ ...ampath, organisation: undefined }]}
        order={{ types: [], distributions: [], versions: [] }}
        lists={listsOf(snapshot)}
        filters={NO_FILTERS}
        onChange={() => {}}
        onClose={() => {}}
      />,
    );
    expect(screen.queryByRole("group", { name: "Organisation" })).toBeNull();
  });
});

describe("Legend", () => {
  it("Scenario: Switch to distribution", async () => {
    const onChange = vi.fn();
    const colours = palette(snapshot, "distribution");
    render(
      <Legend
        colourBy="distribution"
        entries={legendEntries(snapshot.markers, "distribution", colours)}
        onColourByChange={onChange}
      />,
    );
    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toContain("Unknown");
    await userEvent.selectOptions(screen.getByRole("combobox"), "version");
    expect(onChange).toHaveBeenCalledWith("version");
  });
});

describe("SearchBox", () => {
  it("picks a result with the keyboard", async () => {
    const onPick = vi.fn();
    render(<SearchBox markers={snapshot.markers} onPick={onPick} />);
    await userEvent.type(screen.getByRole("combobox"), "Uganda");
    expect(screen.getAllByRole("option")).toHaveLength(3);
    await userEvent.keyboard("{ArrowDown}{Enter}");
    expect(onPick).toHaveBeenCalledWith(byName("Makerere Research Clinic"));
  });
});

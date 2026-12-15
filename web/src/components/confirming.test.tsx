import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Me, MarkerResult } from "../lib/api.ts";
import type { PublicMarker } from "../lib/types.ts";
import { MarkerActions } from "./MarkerActions.tsx";
import { MarkerDetails } from "./MarkerDetails.tsx";
import { MyMarkers } from "./MyMarkers.tsx";

const api = vi.hoisted(() => vi.fn());
vi.mock("../lib/api.ts", async (original) => ({
  ...(await original<typeof import("../lib/api.ts")>()),
  api,
}));

const monthsAgo = (months: number, days = 0) => {
  const d = new Date();
  d.setUTCMonth(d.getUTCMonth() - months);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString();
};

const RESULT: MarkerResult = { version: "v", status: "active", marker: null, published: true };

beforeEach(() => {
  api.mockReset();
  api.mockResolvedValue(RESULT);
});

describe("Still current", () => {
  const actions = (confirmedAt: string | undefined, closed = false) =>
    render(
      <MarkerActions
        markerId="m1"
        canManage
        closed={closed}
        confirmedAt={confirmedAt}
        onEdit={() => {}}
        onResult={() => {}}
      />,
    );

  it("Scenario: Recently confirmed marker", () => {
    actions(monthsAgo(3));
    expect(screen.queryByRole("button", { name: "Still current" })).toBeNull();
    expect(screen.getByRole("button", { name: "Edit" })).toBeTruthy();
  });

  it("is not offered a day before 12 months", () => {
    actions(monthsAgo(11, 29));
    expect(screen.queryByRole("button", { name: "Still current" })).toBeNull();
  });

  it("Scenario: Confirming a faded marker", async () => {
    actions(monthsAgo(48));
    await userEvent.click(screen.getByRole("button", { name: "Still current" }));
    expect(api).toHaveBeenCalledWith("/markers/m1/confirm", "POST");
  });

  it("offers to share after Still current, not after closing", async () => {
    const onResult = vi.fn();
    render(
      <MarkerActions
        markerId="m1"
        canManage
        closed={false}
        confirmedAt={monthsAgo(48)}
        onEdit={() => {}}
        onResult={onResult}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Still current" }));
    expect(onResult).toHaveBeenLastCalledWith(RESULT, true);
    await userEvent.click(screen.getByRole("button", { name: "More actions" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Close site" }));
    expect(onResult).toHaveBeenLastCalledWith(RESULT, false);
  });

  it("Scenario: Never confirmed", () => {
    actions(undefined);
    expect(screen.getByRole("button", { name: "Still current" })).toBeTruthy();
  });

  it("Scenario: Closed site", () => {
    actions(monthsAgo(48), true);
    expect(screen.queryByRole("button", { name: "Still current" })).toBeNull();
  });
});

describe("My markers: Update", () => {
  const me = (markers: Me["markers"]): Me => ({
    username: "jdoe",
    admin: false,
    email: "jdoe@example.org",
    reminders: true,
    markers,
    offers: [],
  });
  const marker = (id: string, confirmed_at: string, status = "active") => ({
    id,
    name: `Site ${id}`,
    role: "owner" as const,
    status,
    confirmed_at,
  });
  const mine = (m: Me, props: Partial<React.ComponentProps<typeof MyMarkers>> = {}) =>
    render(
      <MyMarkers
        me={m}
        onOpen={() => {}}
        onResult={() => {}}
        onChanged={() => {}}
        onAdd={() => {}}
        onSignOut={() => {}}
        onClose={() => {}}
        {...props}
      />,
    );

  it("Scenario: Update an old marker", async () => {
    const onResult = vi.fn();
    mine(me([marker("a", monthsAgo(20))]), { onResult });
    await userEvent.click(screen.getByRole("button", { name: "Mark Site a still current" }));
    expect(api).toHaveBeenCalledWith("/markers/a/confirm", "POST");
    // `true`: the notice offers to share (specs/marker-sharing).
    expect(onResult).toHaveBeenCalledWith("a", RESULT, true);
  });

  it("Scenario: Recent marker, and closed or hidden ones", () => {
    mine(
      me([
        marker("recent", monthsAgo(2)),
        marker("closed", monthsAgo(30), "closed"),
        marker("hidden", monthsAgo(30), "hidden"),
      ]),
    );
    expect(screen.queryByRole("button", { name: /still current/ })).toBeNull();
  });

  it("Scenario: Update an old marker (the note goes once confirmed)", () => {
    const { rerender } = mine(me([marker("a", monthsAgo(20))]));
    expect(screen.getByText("Needs confirming")).toBeTruthy();
    rerender(
      <MyMarkers
        me={me([marker("a", monthsAgo(0))])}
        onOpen={() => {}}
        onResult={() => {}}
        onChanged={() => {}}
        onAdd={() => {}}
        onSignOut={() => {}}
        onClose={() => {}}
      />,
    );
    expect(screen.queryByText("Needs confirming")).toBeNull();
    expect(screen.queryByRole("button", { name: /still current/ })).toBeNull();
  });

  it("Scenario: Recent marker (no note)", () => {
    mine(me([marker("recent", monthsAgo(2))]));
    expect(screen.queryByText("Needs confirming")).toBeNull();
  });

  // specs/marker-ownership, "My markers"
  it("Scenario: Dates in My markers", () => {
    mine(
      me([
        { ...marker("a", monthsAgo(2)), started_at: "2016", created_at: "2021-01-01T00:00:00Z" },
        { ...marker("b", monthsAgo(2)), created_at: "2012-11-12T00:00:00.000Z" },
      ]),
    );
    expect(screen.getByText(/Since 2016\./)).toBeTruthy();
    expect(screen.getByText(/Added to Atlas November 2012\./)).toBeTruthy();
    expect(screen.queryByText(/Last confirmed/)).toBeNull();
  });

  it("offers Update on a never-confirmed active marker", () => {
    mine(me([marker("new", "")]));
    expect(screen.getByRole("button", { name: "Mark Site new still current" })).toBeTruthy();
  });

  it("explains a failure in the panel", async () => {
    const { ApiError } = await import("../lib/api.ts");
    api.mockRejectedValueOnce(new ApiError(409, "This site is closed. Reopen it instead."));
    mine(me([marker("a", monthsAgo(20))]));
    await userEvent.click(screen.getByRole("button", { name: "Mark Site a still current" }));
    expect((await screen.findByRole("alert")).textContent).toContain("closed");
  });

  it("Scenario: Back to the list (focus returns to the entry)", () => {
    mine(me([marker("a", monthsAgo(2)), marker("b", monthsAgo(2))]), { focusId: "b" });
    expect(document.activeElement?.textContent).toBe("Site b");
  });
});

describe("Back to My markers", () => {
  const MARKER: PublicMarker = {
    id: "m1",
    name: "Example Clinic",
    latitude: 0,
    longitude: 0,
    type: "Clinical",
    status: "active",
  };

  it("Scenario: Back to the list", async () => {
    const onBack = vi.fn();
    render(<MarkerDetails marker={MARKER} onClose={() => {}} onBack={onBack} />);
    await userEvent.click(screen.getByRole("button", { name: "Back to My markers" }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("Scenario: Backspace back to My markers (and Delete)", async () => {
    const onBack = vi.fn();
    render(<MarkerDetails marker={MARKER} onClose={() => {}} onBack={onBack} />);
    await userEvent.keyboard("{Backspace}");
    await userEvent.keyboard("{Delete}");
    expect(onBack).toHaveBeenCalledTimes(2);
  });

  it("Scenario: Backspace while typing", async () => {
    const onBack = vi.fn();
    render(
      <MarkerDetails marker={MARKER} onClose={() => {}} onBack={onBack}>
        <input aria-label="Note" />
      </MarkerDetails>,
    );
    await userEvent.type(screen.getByRole("textbox", { name: "Note" }), "ab{Backspace}");
    expect(onBack).not.toHaveBeenCalled();
    expect((screen.getByRole("textbox", { name: "Note" }) as HTMLInputElement).value).toBe("a");
  });

  it("ignores Backspace with a modifier held", async () => {
    const onBack = vi.fn();
    render(<MarkerDetails marker={MARKER} onClose={() => {}} onBack={onBack} />);
    await userEvent.keyboard("{Meta>}{Backspace}{/Meta}");
    expect(onBack).not.toHaveBeenCalled();
  });

  it("Scenario: Opened from the map", async () => {
    render(<MarkerDetails marker={MARKER} onClose={() => {}} />);
    expect(screen.queryByRole("button", { name: "Back to My markers" })).toBeNull();
  });
});

// specs/marker-ownership, "Answering an offer shows progress".
describe("My markers: answering an offer", () => {
  const withOffer: Me = {
    username: "asmith",
    admin: false,
    markers: [],
    offers: [{ marker_id: "m1", name: "Kampala Clinic", from: "jdoe", expires_at: "2026-12-28" }],
  };
  const show = () =>
    render(
      <MyMarkers
        me={withOffer}
        onOpen={() => {}}
        onResult={() => {}}
        onChanged={() => {}}
        onAdd={() => {}}
        onSignOut={() => {}}
        onClose={() => {}}
      />,
    );

  for (const [verb, label, busy] of [
    ["accept", "Accept", "Accepting…"],
    ["decline", "Decline", "Declining…"],
  ] as const) {
    it(`Scenario: ${verb === "accept" ? "Accepting" : "Declining"}: both buttons wait, and a second tap sends nothing`, async () => {
      let answer!: (value: unknown) => void;
      api.mockReturnValue(new Promise((done) => (answer = done)));
      show();
      await userEvent.click(screen.getByRole("button", { name: label }));
      const pressed = screen.getByRole("button", { name: busy });
      expect(pressed.hasAttribute("disabled")).toBe(true);
      const other = screen.getByRole("button", { name: verb === "accept" ? "Decline" : "Accept" });
      expect(other.hasAttribute("disabled")).toBe(true);
      await userEvent.click(pressed);
      expect(api).toHaveBeenCalledTimes(1);
      expect(api).toHaveBeenCalledWith(`/markers/m1/transfer/${verb}`, "POST");
      answer({});
      expect(await screen.findByRole("button", { name: label })).toBeTruthy();
    });
  }
});

// specs/map-view, "Dates in the marker details"
describe("Dates in the marker details", () => {
  const base: PublicMarker = {
    id: "m1",
    name: "Kisumu Clinic",
    latitude: -0.1,
    longitude: 34.75,
    type: "Clinical",
    status: "active",
    created_at: "2012-11-12T00:00:00.000Z",
    confirmed_at: "2025-06-10T00:00:00.000Z",
  };
  const details = (marker: PublicMarker) => {
    render(<MarkerDetails marker={marker} onClose={() => {}} />);
    const row = (label: string) =>
      [...document.querySelectorAll(".details dt")].find((dt) => dt.textContent === label)
        ?.nextElementSibling?.textContent;
    return row;
  };

  it("Scenario: Known start date", () => {
    const row = details({ ...base, started_at: "2019-03" });
    expect(row("Since")).toBe("March 2019");
    expect(row("Added to Atlas")).toBeUndefined();
  });

  it("Scenario: Start year only", () => {
    expect(details({ ...base, started_at: "2019" })("Since")).toBe("2019");
  });

  it("Scenario: No start date", () => {
    const row = details(base);
    expect(row("Added to Atlas")).toBe("November 2012");
    expect(row("Since")).toBeUndefined();
  });

  it("Scenario: Last confirmed is de-emphasised", () => {
    const row = details(base);
    expect(row("Last confirmed")).toBeUndefined();
    const line = document.querySelector(".details .last-confirmed")!;
    expect(line.textContent).toBe("Last confirmed June 2025");
    // After the owner and editors, when they're shown.
    expect(line.previousElementSibling?.matches("dl, .notes, p, .ownership-lines")).toBe(true);
  });

  it("puts Last confirmed after the owner and editors", () => {
    render(
      <MarkerDetails
        marker={base}
        onClose={() => {}}
        ownership={{ owner: "", editors: [] } as never}
      />,
    );
    const line = document.querySelector(".details .last-confirmed")!;
    expect(line.previousElementSibling?.className).toBe("ownership-lines");
  });
});

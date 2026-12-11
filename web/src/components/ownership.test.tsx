import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, type Me } from "../lib/api.ts";
import {
  NO_QUERY,
  ownershipCsv,
  queryOwnership,
  useOwnership,
  type OwnershipEntry,
  type OwnershipLoad,
} from "../lib/ownership.ts";
import type { PublicMarker } from "../lib/types.ts";
import { AccountName, LOOKUP_DELAY_MS, forgetNames } from "./AccountName.tsx";
import { MarkerDetails } from "./MarkerDetails.tsx";
import { MyMarkers } from "./MyMarkers.tsx";
import { OwnershipPanel } from "./OwnershipPanel.tsx";

/** specs/ownership-review */

const calls = vi.hoisted(() => ({ api: vi.fn(), saveBlob: vi.fn() }));
vi.mock("../lib/api.ts", async (original) => ({
  ...(await original<typeof import("../lib/api.ts")>()),
  api: calls.api,
}));
vi.mock("../export/download.ts", async (original) => ({
  ...(await original<typeof import("../export/download.ts")>()),
  saveBlob: calls.saveBlob,
}));

const entry = (fields: Partial<OwnershipEntry>): OwnershipEntry => ({
  id: "m",
  name: "Site",
  country: "KE",
  status: "active",
  owner: "",
  editors: [],
  claims: [],
  ...fields,
});

const ENTRIES: OwnershipEntry[] = [
  entry({ id: "m1", name: "Beta Clinic", owner: "jdoe", editors: ["asmith", "bkim"] }),
  entry({ id: "m2", name: "Alpha Hospital", owner: "jdoe" }),
  entry({ id: "m3", name: "Gamma Centre", owner: "bkim", editors: ["jdoe"] }),
  entry({
    id: "m4",
    name: "Delta Post",
    status: "hidden",
    country: "UG",
    claims: [
      { username: "cdoe", created_at: "2026-11-01T00:00:00Z" },
      { username: "dlee", created_at: "2026-11-02T00:00:00Z" },
    ],
  }),
  entry({
    id: "m5",
    name: 'Epsilon, "Main"',
    owner: "asmith",
    transfer: { to: "elin", expires_at: "2027-01-01T00:00:00Z" },
  }),
  entry({ id: "m6", name: "Jdo's Clinic", owner: "zed" }),
];

const ids = (entries: OwnershipEntry[]) => entries.map((e) => e.id);

beforeEach(() => {
  calls.api.mockReset();
  calls.saveBlob.mockReset();
  forgetNames();
});
afterEach(() => vi.useRealTimers());

describe("Searching and filtering ownership", () => {
  it("Scenario: Finding what a person owns or edits", () => {
    const shown = queryOwnership(ENTRIES, { ...NO_QUERY, search: "JDO" });
    expect(ids(shown).sort()).toEqual(["m1", "m2", "m3", "m6"]);
  });

  it("matches transfer recipients and claimants too", () => {
    expect(ids(queryOwnership(ENTRIES, { ...NO_QUERY, search: "elin" }))).toEqual(["m5"]);
    expect(ids(queryOwnership(ENTRIES, { ...NO_QUERY, search: "dle" }))).toEqual(["m4"]);
  });

  it("Scenario: Sites with no owner", () => {
    expect(ids(queryOwnership(ENTRIES, { ...NO_QUERY, noOwner: true }))).toEqual(["m4"]);
  });

  it("Scenario: Filters combine", () => {
    const both = { ...NO_QUERY, noOwner: true, claims: true };
    expect(ids(queryOwnership(ENTRIES, both))).toEqual(["m4"]);
    expect(queryOwnership(ENTRIES, { ...both, transfer: true })).toEqual([]);
    expect(ids(queryOwnership(ENTRIES, { ...NO_QUERY, transfer: true }))).toEqual(["m5"]);
  });
});

describe("Sorting ownership", () => {
  it("sorts by site name by default", () => {
    expect(ids(queryOwnership(ENTRIES, NO_QUERY))).toEqual(["m2", "m1", "m4", "m5", "m3", "m6"]);
  });

  it("Scenario: Sorting by owner", () => {
    expect(ids(queryOwnership(ENTRIES, { ...NO_QUERY, sort: "owner" }))).toEqual([
      "m5", // asmith
      "m3", // bkim
      "m2", // jdoe: Alpha
      "m1", // jdoe: Beta
      "m6", // zed
      "m4", // no owner
    ]);
  });
});

describe("Downloading ownership", () => {
  it("writes the columns in order, quoting as the Atlas's CSV does", () => {
    const csv = ownershipCsv([ENTRIES[3]!, ENTRIES[4]!, entry({ id: "x", name: "=SUM(A1)" })]);
    const lines = csv.split("\r\n");
    expect(lines[0]).toBe(
      "id,name,country,status,owner,editors,transfer_to,transfer_expires,claims,claimants",
    );
    expect(lines[1]).toBe("m4,Delta Post,UG,hidden,,,,,2,cdoe dlee");
    expect(lines[2]).toBe('m5,"Epsilon, ""Main""",KE,active,asmith,,elin,2027-01-01T00:00:00Z,0,');
    expect(lines[3]).toBe("x,'=SUM(A1),KE,active,,,,,0,");
    expect(csv.endsWith("\r\n")).toBe(true);
  });

  it("Scenario: Downloading a filtered list", async () => {
    renderPanel();
    await userEvent.click(screen.getByLabelText("No owner"));
    await userEvent.click(screen.getByRole("button", { name: "Download CSV" }));
    expect(calls.saveBlob).toHaveBeenCalledTimes(1);
    const [blob, name] = calls.saveBlob.mock.calls[0] as [Blob, string];
    expect(name).toMatch(/^openmrs-atlas-ownership-\d{4}-\d{2}-\d{2}\.csv$/);
    const rows = (await blob.text()).trim().split("\r\n");
    expect(rows).toHaveLength(2);
    expect(rows[1]).toMatch(/^m4,Delta Post,/);
  });
});

const READY: OwnershipLoad = {
  state: "ready",
  entries: ENTRIES,
  byId: new Map(ENTRIES.map((e) => [e.id, e])),
};

function renderPanel(props: Partial<React.ComponentProps<typeof OwnershipPanel>> = {}) {
  const onOpen = vi.fn();
  const onRetry = vi.fn();
  // The page keeps the query, so "Back to Ownership" can restore it.
  function Harness() {
    const [query, setQuery] = useState(NO_QUERY);
    return (
      <OwnershipPanel
        load={READY}
        onRetry={onRetry}
        query={query}
        onQueryChange={setQuery}
        onOpen={onOpen}
        onClose={() => {}}
        {...props}
      />
    );
  }
  render(<Harness />);
  return { onOpen, onRetry };
}

describe("Ownership panel", () => {
  it("Scenario: An owned marker with editors", () => {
    renderPanel();
    const item = screen.getByRole("button", { name: "Beta Clinic" }).closest("li")!;
    expect(item.textContent).toContain("Owner: jdoe · Editors: asmith, bkim");
    expect(item.textContent).toContain("Kenya");
    expect(item.textContent).not.toContain("Active");
  });

  it("Scenario: A marker with no owner and two claims", () => {
    renderPanel();
    const item = screen.getByRole("button", { name: "Delta Post" }).closest("li")!;
    expect(item.textContent).toContain("No owner");
    expect(item.textContent).toContain("Hidden");
    expect(item.textContent).toContain("2 claims");
  });

  it("shows a pending transfer and the count of what's shown", async () => {
    renderPanel();
    expect(screen.getByText("6 of 6 sites")).toBeTruthy();
    const item = screen.getByRole("button", { name: 'Epsilon, "Main"' }).closest("li")!;
    expect(item.textContent).toContain("Transfer to elin");
    await userEvent.type(screen.getByLabelText("Search by site or OpenMRS ID"), "bkim");
    expect(screen.getByText("2 of 6 sites")).toBeTruthy();
  });

  it("opens a marker when its entry is chosen", async () => {
    const { onOpen } = renderPanel();
    await userEvent.click(screen.getByRole("button", { name: "Gamma Centre" }));
    expect(onOpen).toHaveBeenCalledWith("m3");
  });

  it("focuses the entry the admin came back from", () => {
    renderPanel({ focusId: "m3" });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Gamma Centre" }));
  });

  it("Scenario: The list can't be fetched", async () => {
    const { onRetry } = renderPanel({ load: { state: "error" } });
    expect(screen.getByRole("alert").textContent).toContain(
      "The ownership list could not be loaded.",
    );
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalled();
  });
});

describe("The Ownership button in My markers", () => {
  const me = (admin: boolean): Me => ({ username: "root", admin, markers: [], offers: [] });
  const mine = (m: Me, onOwnership?: () => void) =>
    render(
      <MyMarkers
        me={m}
        onOpen={() => {}}
        onResult={() => {}}
        onChanged={() => {}}
        onAdd={() => {}}
        onOwnership={onOwnership}
        onSignOut={() => {}}
        onClose={() => {}}
      />,
    );

  it("Scenario: An admin opens the panel", async () => {
    const onOwnership = vi.fn();
    mine(me(true), onOwnership);
    await userEvent.click(screen.getByRole("button", { name: "Ownership" }));
    expect(onOwnership).toHaveBeenCalled();
  });

  it("Scenario: People who aren't admins don't see it", () => {
    mine(me(false));
    expect(screen.queryByRole("button", { name: "Ownership" })).toBeNull();
  });
});

describe("Account names on demand", () => {
  const lookUp = () =>
    calls.api.mock.calls.filter(([path]) => String(path).startsWith("/accounts/")).length;

  it("Scenario: Seeing an owner's name", async () => {
    calls.api.mockResolvedValue({ username: "jdoe", name: "Jane Doe" });
    const { unmount } = render(<AccountName username="jdoe" />);
    const id = screen.getByText("jdoe");
    act(() => id.focus());
    await waitFor(() => expect(id.textContent).toBe("jdoe (Jane Doe)"));
    expect(calls.api).toHaveBeenCalledWith("/accounts/jdoe");
    unmount();

    // Remembered for the visit: a new element shows it without another lookup.
    render(<AccountName username="jdoe" />);
    const again = screen.getByText("jdoe");
    act(() => again.focus());
    await waitFor(() => expect(again.textContent).toBe("jdoe (Jane Doe)"));
    expect(lookUp()).toBe(1);
  });

  it("Scenario: Opening the panel looks up nobody", async () => {
    vi.useFakeTimers();
    renderPanel();
    await act(() => vi.advanceTimersByTimeAsync(LOOKUP_DELAY_MS * 3));
    expect(lookUp()).toBe(0);
  });

  it("waits before looking up, so passing over a name looks nobody up", async () => {
    vi.useFakeTimers();
    calls.api.mockResolvedValue({ username: "jdoe", name: "Jane Doe" });
    render(<AccountName username="jdoe" />);
    const id = screen.getByText("jdoe");
    act(() => {
      id.focus();
      id.blur();
    });
    await act(() => vi.advanceTimersByTimeAsync(LOOKUP_DELAY_MS * 2));
    expect(lookUp()).toBe(0);
  });

  it("Scenario: Too many lookups", async () => {
    calls.api.mockRejectedValueOnce(new ApiError(429, "Too many searches."));
    render(<AccountName username="bkim" />);
    const id = screen.getByText("bkim");
    await userEvent.click(id);
    await waitFor(() => expect(id.textContent).toBe("bkim (name unavailable)"));

    calls.api.mockResolvedValueOnce({ username: "bkim", name: "B Kim" });
    await userEvent.click(id);
    await waitFor(() => expect(id.textContent).toBe("bkim (B Kim)"));
    expect(lookUp()).toBe(2);
  });
});

describe("Ownership in the details card for admins", () => {
  const MARKER: PublicMarker = {
    id: "m1",
    name: "Beta Clinic",
    latitude: -0.1,
    longitude: 34.75,
    type: "Clinical",
    status: "active",
  };
  const card = (ownership?: OwnershipEntry) =>
    render(<MarkerDetails marker={MARKER} onClose={() => {}} ownership={ownership} />);

  it("Scenario: An admin opens a marker", () => {
    card(entry({ owner: "jdoe", editors: ["asmith"] }));
    expect(screen.getByText(/^Owner:/).textContent).toBe("Owner: jdoe · Editors: asmith");
  });

  it("Scenario: A marker with no owner", () => {
    card(entry({}));
    expect(screen.getByText(/^Owner:/).textContent).toBe("Owner: none");
  });

  it("shows a pending transfer", () => {
    card(entry({ owner: "jdoe", transfer: { to: "elin", expires_at: "2027-01-01" } }));
    expect(screen.getByText(/^Transfer offered to/).textContent).toBe("Transfer offered to elin");
  });

  it("Scenario: Others see no ownership", () => {
    card(undefined);
    expect(screen.queryByText(/^Owner:/)).toBeNull();
  });
});

describe("The shared ownership list", () => {
  const admin: Me = { username: "root", admin: true, markers: [], offers: [] };

  it("fetches once for the panel and the card, and again after `me` changes", async () => {
    calls.api.mockResolvedValue({ markers: ENTRIES });
    const { result, rerender } = renderHook(
      ({ me, wanted }: { me: Me | undefined; wanted: boolean }) => useOwnership(me, wanted),
      { initialProps: { me: admin, wanted: false } },
    );
    expect(result.current.load.state).toBe("idle");
    expect(calls.api).not.toHaveBeenCalled();

    rerender({ me: admin, wanted: true });
    await waitFor(() => expect(result.current.load.state).toBe("ready"));
    rerender({ me: admin, wanted: true });
    expect(calls.api).toHaveBeenCalledTimes(1);
    expect(calls.api).toHaveBeenCalledWith("/ownership");

    // A change in this tab refreshes `me`, which drops the list.
    const refreshed = { ...admin };
    rerender({ me: refreshed, wanted: true });
    await waitFor(() => expect(calls.api).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.load.state).toBe("ready"));
  });

  it("never fetches for someone who isn't an admin", async () => {
    const { result } = renderHook(() => useOwnership({ ...admin, admin: false }, true));
    await act(async () => {});
    expect(result.current.load.state).toBe("idle");
    expect(calls.api).not.toHaveBeenCalled();
  });

  it("tries again after a failure", async () => {
    calls.api.mockRejectedValueOnce(new Error("down")).mockResolvedValue({ markers: ENTRIES });
    const { result } = renderHook(() => useOwnership(admin, true));
    await waitFor(() => expect(result.current.load.state).toBe("error"));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.load.state).toBe("ready"));
    expect(calls.api).toHaveBeenCalledTimes(2);
  });
});

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AtlasSnapshot } from "../lib/types.ts";
import { MarkerForm } from "./MarkerForm.tsx";

vi.mock("../auth/session.ts", async (original) => ({
  ...(await original<typeof import("../auth/session.ts")>()),
  getToken: async () => "test-token",
}));

// specs/marker-editing, "Start date on the form"
const SNAPSHOT: AtlasSnapshot = {
  generated_at: "2026-12-01T00:00:00.000Z",
  types: [{ name: "Clinical", colour: "#7B3FBF", sort: 1 }],
  distributions: [],
  versions: [],
  markers: [],
};
const ID = "00000000-0000-4000-8000-000000000001";

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

function renderForm(markerId?: string) {
  return render(
    <MarkerForm
      markerId={markerId}
      snapshot={SNAPSHOT}
      admin={false}
      map={null}
      draftFeature={(m) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [m.longitude, m.latitude] },
        properties: {},
      })}
      onSaved={() => {}}
      onChanged={() => {}}
      onClose={() => {}}
      onSignIn={() => {}}
      sessionEnded={false}
    />,
  );
}

const year = () => screen.getByRole<HTMLInputElement>("textbox", { name: "Year" });
const month = () => screen.getByRole<HTMLSelectElement>("combobox", { name: "Month" });

/** The fields the form sent with its last save. */
function sentFields(): Record<string, string> {
  const call = fetchMock.mock.calls.at(-1)!;
  return (JSON.parse(String((call[1] as RequestInit).body)) as { fields: Record<string, string> })
    .fields;
}

async function fillRequired(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByRole("textbox", { name: /^Name/ }), "New site");
  await user.type(screen.getByRole("textbox", { name: "Latitude" }), "1");
  await user.type(screen.getByRole("textbox", { name: "Longitude" }), "2");
  await user.selectOptions(screen.getByRole("combobox", { name: /^Type/ }), "Clinical");
}

describe("Start date on the form", () => {
  it("Scenario: Month waits for a year", async () => {
    const user = userEvent.setup();
    renderForm();
    expect(month().disabled).toBe(true);
    await user.type(year(), "1998");
    expect(month().disabled).toBe(true);
    await user.clear(year());
    await user.type(year(), "2019");
    expect(month().disabled).toBe(false);
  });

  it("explains what the start date is", () => {
    renderForm();
    expect(screen.getByText(/When this site began using OpenMRS/)).toBeTruthy();
  });

  it("Scenario: Year only", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ id: ID }), { status: 201 }));
    const user = userEvent.setup();
    renderForm();
    await fillRequired(user);
    await user.type(year(), "2019");
    await user.click(screen.getByRole("button", { name: /^Save/ }));
    expect(sentFields().started_at).toBe("2019");
  });

  it("Scenario: Year and month", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ id: ID }), { status: 201 }));
    const user = userEvent.setup();
    renderForm();
    await fillRequired(user);
    await user.type(year(), "2019");
    await user.selectOptions(month(), "March");
    await user.click(screen.getByRole("button", { name: /^Save/ }));
    expect(sentFields().started_at).toBe("2019-03");
  });

  it("Scenario: Clearing the start date", async () => {
    const user = userEvent.setup();
    renderForm();
    await user.type(year(), "2019");
    await user.selectOptions(month(), "March");
    await user.clear(year());
    expect(month().value).toBe("");
    expect(month().disabled).toBe(true);
  });

  it("Scenario: Editing a marker with a start date", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          id: ID,
          role: "owner",
          version: "v1",
          status: "active",
          fields: {
            name: "Clinic",
            latitude: 1,
            longitude: 2,
            type: "Clinical",
            started_at: "2019-03",
          },
          problems: [],
        }),
        { status: 200 },
      ),
    );
    renderForm(ID);
    expect((await screen.findByRole<HTMLInputElement>("textbox", { name: "Year" })).value).toBe(
      "2019",
    );
    expect(month().value).toBe("03");
  });

  it("Scenario: Future date refused", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          error: "Please check the form.",
          errors: [
            {
              field: "started_at",
              reason: "started_at must be a year from 2004, or a year and month, not in the future",
            },
          ],
        }),
        { status: 422 },
      ),
    );
    const user = userEvent.setup();
    renderForm();
    await fillRequired(user);
    await user.type(year(), "2099");
    await user.click(screen.getByRole("button", { name: /^Save/ }));
    expect(await screen.findByText(/can't be in the future/)).toBeTruthy();
  });
});

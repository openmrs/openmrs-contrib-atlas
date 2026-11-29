import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PublicMarker } from "../lib/types.ts";
import { ContactDialog } from "./ContactDialog.tsx";
import { MarkerDetails } from "./MarkerDetails.tsx";

const track = vi.hoisted(() => vi.fn());
vi.mock("../lib/analytics.ts", () => ({ track }));

const MARKER: PublicMarker = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Kisumu Clinic",
  latitude: -0.1,
  longitude: 34.75,
  type: "Clinical",
  status: "active",
  contact: true,
};

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  track.mockReset();
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("Contact from the marker details (specs/contact-relay)", () => {
  it("shows Contact only for a marker that accepts messages", () => {
    const { rerender } = render(
      <MarkerDetails marker={MARKER} onClose={() => {}} onContact={() => {}} />,
    );
    expect(screen.getByRole("button", { name: "Contact" })).toBeTruthy();
    rerender(
      <MarkerDetails
        marker={{ ...MARKER, contact: undefined }}
        onClose={() => {}}
        onContact={() => {}}
      />,
    );
    expect(screen.queryByRole("button", { name: "Contact" })).toBeNull();
  });
});

describe("ContactDialog", () => {
  it("keeps the honeypot out of reach of people and screen readers", () => {
    render(<ContactDialog marker={MARKER} onClose={() => {}} />);
    expect(screen.queryByRole("textbox", { name: "Website" })).toBeNull();
    const field = document.querySelector<HTMLInputElement>(".honeypot input")!;
    expect(field.tabIndex).toBe(-1);
  });

  it("records contact_sent with the marker id only, not the message", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ state: "confirm" }), { status: 200 }),
    );
    const user = userEvent.setup();
    render(<ContactDialog marker={MARKER} onClose={() => {}} />);
    await user.type(screen.getByLabelText("Your name"), "Ana");
    await user.type(screen.getByLabelText("Your email address"), "ana@example.org");
    await user.type(screen.getByLabelText("Message"), "Hello there, Kisumu!");
    await user.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText("Check your email.");
    expect(track).toHaveBeenCalledWith("contact_sent", { marker_id: MARKER.id, signed_in: "no" });
    expect(JSON.stringify(track.mock.calls)).not.toContain("Hello there");
  });

  it("says so when the Atlas can't be reached, keeping the message", async () => {
    fetchMock.mockRejectedValue(new TypeError("offline"));
    const user = userEvent.setup();
    render(<ContactDialog marker={MARKER} onClose={() => {}} />);
    await user.type(screen.getByLabelText("Message"), "Hello there, Kisumu!");
    await user.click(screen.getByRole("button", { name: "Send" }));
    expect((await screen.findByRole("alert")).textContent).toContain("couldn't be reached");
    expect((screen.getByLabelText("Message") as HTMLTextAreaElement).value).toBe(
      "Hello there, Kisumu!",
    );
  });
});

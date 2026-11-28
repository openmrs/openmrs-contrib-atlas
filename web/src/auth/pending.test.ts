// specs/user-sign-in, "Weighty actions need a recent sign-in": finishing after signing in.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PENDING_MS, rememberPending, takePending } from "./pending.ts";

beforeEach(() => {
  sessionStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-28T12:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("pending actions", () => {
  it("gives back a matching action once, within 10 minutes", () => {
    rememberPending("offer", "m1", { to: "asmith" });
    vi.advanceTimersByTime(PENDING_MS);
    expect(takePending("offer", "m1")).toEqual({ to: "asmith" });
    expect(takePending("offer", "m1")).toBeUndefined();
  });

  it("leaves another kind's or marker's action alone", () => {
    rememberPending("offer", "m1", { to: "asmith" });
    expect(takePending("save", "m1")).toBeUndefined();
    expect(takePending("offer", "m2")).toBeUndefined();
    expect(takePending("offer", "m1")).toEqual({ to: "asmith" });
  });

  it("Scenario: Back too late: nothing after 10 minutes, and the entry is gone", () => {
    rememberPending("decline-claim", "m1", { claimId: "c1", reason: "" });
    vi.advanceTimersByTime(PENDING_MS + 1);
    expect(takePending("decline-claim", "m1")).toBeUndefined();
    expect(sessionStorage.getItem("atlas.pending")).toBeNull();
  });

  it("clears a stale entry even when another component looks", () => {
    rememberPending("offer", "m1", {});
    vi.advanceTimersByTime(PENDING_MS + 1);
    expect(takePending("save", "m9")).toBeUndefined();
    expect(sessionStorage.getItem("atlas.pending")).toBeNull();
  });

  it("does without storage", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("denied");
    });
    expect(() => rememberPending("offer", "m1", {})).not.toThrow();
    expect(takePending("offer", "m1")).toBeUndefined();
  });
});

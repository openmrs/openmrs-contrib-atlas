import { describe, expect, it } from "vitest";
import { COLUMNS } from "@openmrs-atlas/shared";
import { headerPlan, insertRequests } from "./header-plan.ts";

// Requirement: Sheet setup adds missing columns in place (specs/marker-data)
describe("headerPlan", () => {
  const wanted = ["id", "name", "started_at", "created_at", "status", "contact"];

  it("Scenario: Adding started_at to an existing sheet", () => {
    expect(headerPlan(["id", "name", "created_at", "status", "contact"], wanted)).toEqual({
      added: ["started_at"],
      inserts: [{ column: "started_at", index: 2 }],
    });
  });

  it("Scenario: Missing column at the end", () => {
    expect(headerPlan(["id", "name", "started_at", "created_at", "status"], wanted)).toEqual({
      added: ["contact"],
      inserts: [],
    });
  });

  it("inserts several missing columns left to right, and writes trailing ones", () => {
    expect(headerPlan(["id", "created_at"], wanted)).toEqual({
      added: ["name", "started_at", "status", "contact"],
      inserts: [
        { column: "name", index: 1 },
        { column: "started_at", index: 2 },
      ],
    });
  });

  it("writes every column on an empty tab, and nothing on an up-to-date one", () => {
    expect(headerPlan([], wanted)).toEqual({ added: wanted, inserts: [] });
    expect(headerPlan(wanted, wanted)).toEqual({ added: [], inserts: [] });
  });

  it("ignores blank cells after the last header", () => {
    expect(headerPlan([...wanted, "", ""], wanted)).toEqual({ added: [], inserts: [] });
  });

  it("Scenario: Columns out of order", () => {
    expect(headerPlan(["name", "id", "status"], wanted)).toBe("mismatch");
  });

  it("leaves renamed, unknown, repeated or gapped columns alone", () => {
    expect(headerPlan(["id", "title"], wanted)).toBe("mismatch");
    expect(headerPlan([...wanted, "extra"], wanted)).toBe("mismatch");
    expect(headerPlan(["id", "id", "name"], wanted)).toBe("mismatch");
    expect(headerPlan(["id", "", "name"], wanted)).toBe("mismatch");
  });
});

describe("insertRequests", () => {
  it("inserts one sheet column for started_at on a markers tab set up before it", () => {
    const before = COLUMNS.markers.filter((c) => c !== "started_at");
    const plan = headerPlan(before, COLUMNS.markers);
    if (plan === "mismatch") throw new Error("unexpected mismatch");
    const index = COLUMNS.markers.indexOf("started_at");
    expect(COLUMNS.markers[index + 1]).toBe("created_at");
    expect(insertRequests(7, plan)).toEqual([
      {
        insertDimension: {
          range: { sheetId: 7, dimension: "COLUMNS", startIndex: index, endIndex: index + 1 },
          inheritFromBefore: false,
        },
      },
    ]);
  });
});

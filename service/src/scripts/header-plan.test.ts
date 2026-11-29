import { describe, expect, it } from "vitest";
import { headerPlan } from "./header-plan.ts";

describe("headerPlan", () => {
  const wanted = ["id", "name", "status", "contact"];

  it("adds new columns after the existing ones", () => {
    expect(headerPlan(["id", "name", "status"], wanted)).toEqual(["contact"]);
  });

  it("writes every column on an empty tab, and nothing on an up-to-date one", () => {
    expect(headerPlan([], wanted)).toEqual(wanted);
    expect(headerPlan(wanted, wanted)).toEqual([]);
  });

  it("leaves reordered, renamed or extra columns alone", () => {
    expect(headerPlan(["name", "id", "status"], wanted)).toBe("mismatch");
    expect(headerPlan(["id", "title"], wanted)).toBe("mismatch");
    expect(headerPlan([...wanted, "extra"], wanted)).toBe("mismatch");
  });
});

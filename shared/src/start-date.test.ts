import { describe, expect, it } from "vitest";
import { formatStartDate, parseStartDate, startDateKey } from "./start-date.ts";

// Requirement: Start date field (specs/marker-data)
const now = new Date("2026-12-14T12:00:00Z");
const parse = (cell: Parameters<typeof parseStartDate>[0]) => parseStartDate(cell, now);

/** The spreadsheet serial number for a UTC date. */
const serial = (iso: string) => Date.parse(iso) / 86_400_000 + 25569;

describe("parseStartDate", () => {
  it("Scenario: Year and month", () => {
    expect(parse("2019-03")).toBe("2019-03");
  });

  it("reads a year alone", () => {
    expect(parse("2019")).toBe("2019");
  });

  it("trims stray spaces", () => {
    expect(parse("  2019-03 ")).toBe("2019-03");
  });

  it("Scenario: Year typed into the sheet", () => {
    expect(parse(2019)).toBe("2019");
  });

  it("Scenario: Month typed into the sheet", () => {
    expect(parse(serial("2019-03-01"))).toBe("2019-03");
  });

  it("Scenario: Before OpenMRS", () => {
    expect(parse("1998")).toBeUndefined();
    expect(parse(1998)).toBeUndefined();
    expect(parse("2003-12")).toBeUndefined();
    expect(parse("2004")).toBe("2004");
  });

  it("Scenario: In the future", () => {
    expect(parse("2027-01")).toBeUndefined();
    expect(parse("2027")).toBeUndefined();
    expect(parse("2026-12")).toBe("2026-12");
    expect(parse("2026")).toBe("2026");
  });

  it("refuses an impossible month or anything else", () => {
    expect(parse("2019-13")).toBeUndefined();
    expect(parse("2019-00")).toBeUndefined();
    expect(parse("2019-3")).toBeUndefined();
    expect(parse("March 2019")).toBeUndefined();
    expect(parse("2019-03-15")).toBeUndefined();
    expect(parse(true)).toBeUndefined();
  });

  it("Scenario: Blank", () => {
    expect(parse("")).toBe("");
    expect(parse("   ")).toBe("");
    expect(parse(null)).toBe("");
    expect(parse(undefined)).toBe("");
  });
});

describe("formatStartDate", () => {
  it("names the month in full or short", () => {
    expect(formatStartDate("2019-03")).toBe("March 2019");
    expect(formatStartDate("2019-03", "short")).toBe("Mar 2019");
    expect(formatStartDate("2019")).toBe("2019");
    expect(formatStartDate("2019", "short")).toBe("2019");
  });
});

describe("startDateKey", () => {
  it("counts a year alone as its January", () => {
    expect(startDateKey("2019")).toBe("2019-01");
    expect(startDateKey("2019-03")).toBe("2019-03");
    expect(startDateKey("2019") < startDateKey("2019-03")).toBe(true);
  });
});

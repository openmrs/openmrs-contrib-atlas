import { describe, expect, it } from "vitest";
import { joinStartDate, siteDate, siteSortKey, validStartYear } from "./startDate.ts";

// specs/map-view, "Dates in the marker details"; specs/site-list, "Sorting the list"
describe("siteDate", () => {
  it("Scenario: Known start date", () => {
    expect(siteDate({ started_at: "2019-03", created_at: "2012-11-12T00:00:00.000Z" })).toEqual({
      kind: "since",
      long: "March 2019",
      short: "Mar 2019",
      label: "Since March 2019",
    });
  });

  it("Scenario: Start year only", () => {
    expect(siteDate({ started_at: "2019" })?.label).toBe("Since 2019");
  });

  it("Scenario: No start date", () => {
    expect(siteDate({ created_at: "2012-11-12T00:00:00.000Z" })).toEqual({
      kind: "added",
      long: "November 2012",
      short: "Nov 2012",
      label: "Added to Atlas November 2012",
    });
  });

  it("reads the month added in UTC", () => {
    expect(siteDate({ created_at: "2012-11-30T23:30:00.000Z" })?.long).toBe("November 2012");
  });

  it("has nothing to show without either date", () => {
    expect(siteDate({})).toBeUndefined();
    expect(siteDate({ created_at: "not a date" })).toBeUndefined();
  });
});

describe("siteSortKey", () => {
  it("uses the start date, a year alone as its January, else the month added", () => {
    expect(siteSortKey({ started_at: "2019" })).toBe("2019-01");
    expect(siteSortKey({ started_at: "2019-03", created_at: "2012-11-12T00:00:00Z" })).toBe(
      "2019-03",
    );
    expect(siteSortKey({ created_at: "2012-11-12T00:00:00Z" })).toBe("2012-11");
    expect(siteSortKey({})).toBeUndefined();
  });
});

describe("the form's start date", () => {
  const now = new Date("2026-12-14T12:00:00");

  it("accepts years from 2004 to this year", () => {
    expect(validStartYear("2004", now)).toBe(true);
    expect(validStartYear("2026", now)).toBe(true);
    expect(validStartYear("2003", now)).toBe(false);
    expect(validStartYear("2027", now)).toBe(false);
    expect(validStartYear("201", now)).toBe(false);
  });

  it("joins the year and month, a month waiting for a valid year", () => {
    expect(joinStartDate("2019", "03", now)).toBe("2019-03");
    expect(joinStartDate(" 2019 ", "", now)).toBe("2019");
    expect(joinStartDate("", "03", now)).toBe("");
    expect(joinStartDate("1998", "03", now)).toBe("1998");
  });
});

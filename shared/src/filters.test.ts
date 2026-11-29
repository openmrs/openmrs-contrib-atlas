// The map's filters, shared with the filtered feeds (specs/map-view "Filters", specs/change-feed).
import { describe, expect, it } from "vitest";
import { NO_FILTERS, appendFilters, hasFilters, parseFilters, type Filters } from "./filters.ts";

const query = (filters: Filters) => {
  const params = new URLSearchParams();
  appendFilters(params, filters);
  return params.toString();
};

describe("parseFilters and appendFilters", () => {
  it("round-trip every filter", () => {
    const filters: Filters = {
      types: ["Clinical", "Research"],
      distributions: ["Bahmni"],
      versions: ["2.4"],
      countries: ["KE"],
      organisations: ["Partners In Health"],
      confirmedWithinYears: 2,
      hideClosed: true,
    };
    const written = query(filters);
    expect(written).toBe(
      "type=Clinical&type=Research&dist=Bahmni&version=2.4&country=KE&org=Partners+In+Health&confirmed=2&closed=hide",
    );
    expect(parseFilters(new URLSearchParams(written))).toEqual(filters);
  });

  it("ignores other parameters and nonsense values", () => {
    const filters = parseFilters(
      new URLSearchParams("map=5/0/0&marker=x&confirmed=soon&closed=yes"),
    );
    expect(filters).toEqual(NO_FILTERS);
    expect(hasFilters(filters)).toBe(false);
    expect(query(NO_FILTERS)).toBe("");
  });
});

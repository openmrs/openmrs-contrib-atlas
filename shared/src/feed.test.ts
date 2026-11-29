// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { FEED_ITEMS, describeFilters, feedEvents, feedRss, toRss } from "./feed.ts";
import { NO_FILTERS, parseFilters } from "./filters.ts";
import { lookupValues, markerRow, markerValues } from "./fixtures.ts";
import { parseLookups } from "./rows.ts";
import { COLUMNS, type Cell } from "./schema.ts";
import { buildSnapshot } from "./snapshot.ts";
import { validateMarkers } from "./validate.ts";

const SITE = "https://atlas.example.org";
const A = "9f1c2a6e-0d1b-4c3e-9a51-2f7e8b1d0a01";
const B = "9f1c2a6e-0d1b-4c3e-9a51-2f7e8b1d0a02";
const lookups = parseLookups(lookupValues);
const snapshot = (() => {
  const { markers } = validateMarkers(
    markerValues(
      markerRow({ id: A, name: "Eldoret Clinic & Co" }),
      markerRow({ id: B, name: "Gone Clinic", status: "deleted" }),
    ),
    lookups,
  );
  return buildSnapshot(markers, lookups, new Date("2026-11-03T12:00:00Z"));
})();

function log(...rows: [string, string, string, string, unknown[]][]): Cell[][] {
  return [
    [...COLUMNS.changes],
    ...rows.map(([at, user, id, action, fields]) => [at, user, id, action, JSON.stringify(fields)]),
  ];
}

function items(rss: string) {
  const doc = new DOMParser().parseFromString(rss, "application/xml");
  expect(doc.querySelector("parsererror")).toBeNull();
  return [...doc.querySelectorAll("item")].map((item) => ({
    title: item.querySelector("title")?.textContent,
    link: item.querySelector("link")?.textContent,
    guid: item.querySelector("guid")?.textContent,
  }));
}

describe("RSS feed at /rss", () => {
  it("Scenario: New marker in the feed", () => {
    const rss = toRss(
      snapshot,
      log(["2026-11-03T10:00:00.000Z", "jdoe", A, "add", ["name"]]),
      SITE,
    );
    expect(items(rss)).toEqual([
      {
        title: "Eldoret Clinic & Co joins the Atlas",
        link: `${SITE}/?marker=${A}`,
        guid: `${A}/add/2026-11-03T10:00:00.000Z`,
      },
    ]);
  });

  it("titles each kind of change, newest first", () => {
    const rss = toRss(
      snapshot,
      log(
        ["2026-11-01T00:00:00.000Z", "a", A, "add", []],
        ["2026-11-02T00:00:00.000Z", "a", A, "edit", ["url"]],
        ["2026-11-03T00:00:00.000Z", "a", A, "confirm", ["confirmed_at"]],
        ["2026-11-04T00:00:00.000Z", "a", A, "close", ["status"]],
        ["2026-11-05T00:00:00.000Z", "a", A, "reopen", ["status", "confirmed_at"]],
        ["2026-11-06T00:00:00.000Z", "a", A, "edit", []],
      ),
      SITE,
    );
    expect(items(rss).map((i) => i.title)).toEqual([
      "Eldoret Clinic & Co confirmed as still current",
      "Eldoret Clinic & Co has reopened",
      "Eldoret Clinic & Co has closed",
      "Eldoret Clinic & Co confirmed as still current",
      "Eldoret Clinic & Co entry updated",
      "Eldoret Clinic & Co joins the Atlas",
    ]);
  });

  it("is well-formed RSS 2.0 with the channel elements feed readers need", () => {
    const rss = toRss(snapshot, log(), SITE);
    const doc = new DOMParser().parseFromString(rss, "application/xml");
    expect(doc.querySelector("parsererror")).toBeNull();
    expect(doc.documentElement.getAttribute("version")).toBe("2.0");
    for (const tag of ["title", "link", "description"]) {
      expect(doc.querySelector(`channel > ${tag}`)?.textContent).toBeTruthy();
    }
  });

  it(`keeps only the newest ${FEED_ITEMS} items`, () => {
    const rows = Array.from({ length: 80 }, (_, i): [string, string, string, string, unknown[]] => [
      new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(),
      "a",
      A,
      "edit",
      ["url"],
    ]);
    expect(items(toRss(snapshot, log(...rows), SITE))).toHaveLength(FEED_ITEMS);
  });
});

describe("The feed holds public data only", () => {
  it("Scenario: Who made a change", () => {
    const rss = toRss(
      snapshot,
      log(["2026-11-03T10:00:00.000Z", "asmith-editor", A, "edit", ["url", "notes"]]),
      SITE,
    );
    expect(rss).not.toContain("asmith-editor");
    expect(rss).not.toContain("notes");
  });

  it("Scenario: Private change only", () => {
    const rss = toRss(
      snapshot,
      log(
        ["2026-11-03T10:00:00.000Z", "a", A, "edit", [{ field: "editors", from: "", to: "b" }]],
        ["2026-11-03T11:00:00.000Z", "a", A, "edit", ["contact_email"]],
        ["2026-11-03T12:00:00.000Z", "a", A, "transfer", [{ field: "owner", from: "a", to: "b" }]],
        // Claims and their decisions are private (specs/marker-claims).
        ["2026-11-03T12:01:00.000Z", "b", A, "claim", [{ claim: "c1" }]],
        ["2026-11-03T12:02:00.000Z", "b", A, "claim-withdraw", [{ claim: "c1" }]],
        ["2026-11-03T12:03:00.000Z", "r", A, "claim-decline", [{ claim: "c2" }]],
        [
          "2026-11-03T12:04:00.000Z",
          "r",
          A,
          "claim-approve",
          [{ claim: "c3" }, { field: "owner", from: "", to: "b" }],
        ],
      ),
      SITE,
    );
    expect(items(rss)).toEqual([]);
  });

  it("Scenario: Deleted marker", () => {
    const rss = toRss(snapshot, log(["2026-11-03T10:00:00.000Z", "a", B, "add", []]), SITE);
    expect(items(rss)).toEqual([]);
  });
});

describe("Filtered feeds", () => {
  const PIH = "9f1c2a6e-0d1b-4c3e-9a51-2f7e8b1d0b01";
  const LIMA = "9f1c2a6e-0d1b-4c3e-9a51-2f7e8b1d0b02";
  const NAIROBI = "9f1c2a6e-0d1b-4c3e-9a51-2f7e8b1d0b03";
  const SHUT = "9f1c2a6e-0d1b-4c3e-9a51-2f7e8b1d0b04";
  const many = (() => {
    const { markers } = validateMarkers(
      markerValues(
        // Kenya by its coordinates, unless moved.
        markerRow({
          id: PIH,
          name: "PIH Rwinkwavu",
          organisation: "Partners In Health",
          latitude: -1.95,
          longitude: 30.06,
        }),
        markerRow({
          id: LIMA,
          name: "PIH Lima",
          organisation: "partners  in health ",
          type: "Research",
          latitude: -12.05,
          longitude: -77.04,
        }),
        markerRow({ id: NAIROBI, name: "Nairobi Clinic", organisation: "AMPATH" }),
        markerRow({ id: SHUT, name: "Shut Clinic", status: "closed" }),
      ),
      lookups,
    );
    return buildSnapshot(markers, lookups, new Date("2026-11-03T12:00:00Z"));
  })();
  const events = feedEvents(
    log(
      ["2026-11-01T00:00:00.000Z", "a", PIH, "add", []],
      ["2026-11-02T00:00:00.000Z", "a", LIMA, "add", []],
      ["2026-11-03T00:00:00.000Z", "a", NAIROBI, "add", []],
      ["2026-11-04T00:00:00.000Z", "a", SHUT, "close", ["status"]],
    ),
  );
  const feed = (query: string) =>
    feedRss(many, events, SITE, parseFilters(new URLSearchParams(query)), new Date("2026-11-05"));
  const titles = (rss: string) => items(rss).map((i) => i.title);
  const channel = (rss: string, tag: string) =>
    new DOMParser().parseFromString(rss, "application/xml").querySelector(`channel > ${tag}`);

  it("events hold only the kind, marker and time, newest first", () => {
    expect(events[0]).toEqual({ kind: "close", id: SHUT, at: "2026-11-04T00:00:00.000Z" });
    expect(Object.keys(events[0]!).sort()).toEqual(["at", "id", "kind"]);
  });

  it("Scenario: An organisation's feed, in any spelling the map matches", () => {
    const rss = feed("org=partners+in+health");
    expect(titles(rss)).toEqual(["PIH Lima joins the Atlas", "PIH Rwinkwavu joins the Atlas"]);
    expect(channel(rss, "title")?.textContent).toBe("OpenMRS Atlas: partners in health");
    expect(channel(rss, "description")?.textContent).toContain("Organisation: partners in health");
    expect(channel(rss, "link")?.textContent).toBe(`${SITE}/?org=partners+in+health`);
    expect(rss).toContain(`href="${SITE}/rss?org=partners+in+health"`);
  });

  it("Scenario: Several filters", () => {
    const rss = feed("country=KE&type=Clinical");
    // Shut Clinic's arrival isn't in the log, so it's dated by its created_at.
    expect(titles(rss)).toEqual([
      "Shut Clinic has closed",
      "Nairobi Clinic joins the Atlas",
      "Shut Clinic joins the Atlas",
    ]);
    expect(channel(rss, "title")?.textContent).toBe("OpenMRS Atlas: Kenya · Clinical");
  });

  it("Scenario: Closed sites hidden", () => {
    const rss = feed("closed=hide&confirmed=2");
    expect(titles(rss)).not.toContain("Shut Clinic has closed");
    expect(channel(rss, "title")?.textContent).toBe(
      "OpenMRS Atlas: Confirmed in the last 2 years · Open sites only",
    );
  });

  it("Scenario: Unfiltered feed unchanged", () => {
    const plain = feedRss(many, events, SITE, NO_FILTERS);
    expect(feed("map=5/0/0")).toBe(plain);
    expect(titles(plain)).toHaveLength(4);
    expect(channel(plain, "title")?.textContent).toBe("OpenMRS Atlas");
  });

  it("Scenario: Nothing matches", () => {
    expect(titles(feed("org=Nobody"))).toEqual([]);
  });

  it("Scenario: A quiet organisation: reaches back past 500 rows", () => {
    const rows = Array.from(
      { length: 1200 },
      (_, i): [string, string, string, string, unknown[]] => [
        new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(),
        "a",
        NAIROBI,
        "edit",
        ["url"],
      ],
    );
    const old = feedEvents(log(["2025-06-01T00:00:00.000Z", "a", PIH, "add", []], ...rows));
    const rss = feedRss(
      many,
      old,
      SITE,
      parseFilters(new URLSearchParams("org=Partners+In+Health")),
    );
    // Its logged arrival, not one made up from created_at.
    expect(items(rss)[0]).toEqual({
      title: "PIH Rwinkwavu joins the Atlas",
      link: `${SITE}/?marker=${PIH}`,
      guid: `${PIH}/add/2025-06-01T00:00:00.000Z`,
    });
  });

  it("dates arrivals missing from the log by created_at, in filtered feeds only", () => {
    const rss = feedRss(many, [], SITE, parseFilters(new URLSearchParams("country=KE")));
    expect(items(rss)).toEqual([
      {
        title: "Nairobi Clinic joins the Atlas",
        link: `${SITE}/?marker=${NAIROBI}`,
        guid: `${NAIROBI}/add/2024-03-01T00:00:00.000Z`,
      },
      {
        title: "Shut Clinic joins the Atlas",
        link: `${SITE}/?marker=${SHUT}`,
        guid: `${SHUT}/add/2024-03-01T00:00:00.000Z`,
      },
    ]);
    expect(items(feedRss(many, [], SITE, NO_FILTERS))).toEqual([]);
  });

  it("names an organisation in its usual spelling", () => {
    const spellings = new Map([["partners in health", "Partners In Health"]]);
    const filters = parseFilters(new URLSearchParams("org=PARTNERS+in+health&org=Nobody"));
    expect(describeFilters(filters, spellings).title).toBe("Partners In Health · Nobody");
  });
});

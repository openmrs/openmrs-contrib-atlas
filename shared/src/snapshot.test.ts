import { describe, expect, it } from "vitest";
import { lookupValues, markerRow, markerValues } from "./fixtures.ts";
import { parseLookups } from "./rows.ts";
import { COLUMNS } from "./schema.ts";
import { buildSnapshot, PUBLIC_FIELDS, toCsv, toGeoJson } from "./snapshot.ts";
import { validateMarkers } from "./validate.ts";

const lookups = parseLookups(lookupValues);
const now = new Date("2026-10-29T12:00:00Z");

function snapshotOf(...rows: ReturnType<typeof markerRow>[]) {
  const { markers } = validateMarkers(markerValues(...rows), lookups);
  return buildSnapshot(markers, lookups, now);
}

const ids = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

describe("buildSnapshot", () => {
  it("includes generation time and lookups", () => {
    const snapshot = snapshotOf(markerRow());
    expect(snapshot.generated_at).toBe("2026-10-29T12:00:00.000Z");
    expect(snapshot.types.map((t) => t.name)).toEqual(["Clinical", "Research", "Other"]);
    expect(snapshot.versions).toHaveLength(2);
  });

  it("Scenario: Deleted markers excluded", () => {
    const snapshot = snapshotOf(markerRow({ id: ids(1), status: "deleted" }));
    expect(snapshot.markers).toEqual([]);
  });

  it("Scenario: Hidden markers excluded", () => {
    const snapshot = snapshotOf(
      markerRow({ id: ids(1) }),
      markerRow({ id: ids(2), status: "hidden" }),
    );
    expect(snapshot.markers.map((m) => m.id)).toEqual([ids(1)]);
  });

  it("Scenario: Closed markers included", () => {
    const snapshot = snapshotOf(markerRow({ id: ids(1), status: "closed" }));
    expect(snapshot.markers.map((m) => m.status)).toEqual(["closed"]);
    expect(toGeoJson(snapshot).features[0]?.properties.status).toBe("closed");
    const [header, row] = toCsv(snapshot).split("\r\n");
    expect(header?.endsWith(",confirmed_at,status")).toBe(true);
    expect(row?.endsWith(",closed")).toBe(true);
  });

  it("Scenario: Invalid rows excluded", () => {
    const values = markerValues(markerRow({ id: ids(1) }), markerRow({ id: ids(2), type: "Bad" }));
    const { markers, problems } = validateMarkers(values, lookups);
    const snapshot = buildSnapshot(markers, lookups, now);
    expect(snapshot.markers.map((m) => m.id)).toEqual([ids(1)]);
    expect(problems.map((p) => p.markerId)).toEqual([ids(2)]);
  });

  it("Scenario: Other value published", () => {
    const { markers, problems } = validateMarkers(
      markerValues(markerRow({ id: ids(1), distribution: "iSantePlus" })),
      lookups,
    );
    expect(problems).toEqual([]);
    expect(buildSnapshot(markers, lookups, now).markers[0]?.distribution).toBe("iSantePlus");
  });

  it("Scenario: List spelling published", () => {
    const snapshot = snapshotOf(markerRow({ id: ids(1), distribution: "bahmni" }));
    expect(snapshot.markers[0]?.distribution).toBe("Bahmni");
  });

  it("publishes each distribution's name and url only", () => {
    const snapshot = snapshotOf(markerRow());
    expect(snapshot.distributions[0]).toEqual({ name: "Bahmni", url: "https://www.bahmni.org" });
    expect(JSON.stringify(snapshot)).not.toContain("is_standard");
  });

  it("Scenario: Country derived from coordinates", () => {
    const snapshot = snapshotOf(markerRow({ latitude: -1.29, longitude: 36.82 }));
    expect(snapshot.markers[0]?.country).toBe("KE");
  });

  it("omits country for a point at sea", () => {
    const snapshot = snapshotOf(markerRow({ latitude: 0, longitude: 0 }));
    expect(snapshot.markers[0]).not.toHaveProperty("country");
  });

  it("publishes status and omits blank optional fields", () => {
    const marker = snapshotOf(markerRow({ organisation: "", logo_url: "" })).markers[0];
    expect(marker).toHaveProperty("status", "active");
    expect(marker).not.toHaveProperty("organisation");
    expect(marker).not.toHaveProperty("logo_url");
  });
});

// Requirement: Download formats / Private fields stay private
describe("Spreadsheet-safe CSV", () => {
  it("Scenario: Formula in a marker name", () => {
    const name = '=HYPERLINK("http://example.org")';
    const snapshot = snapshotOf(markerRow({ name }));
    expect(toCsv(snapshot)).toContain(`"'=HYPERLINK(""http://example.org"")"`);
    expect(snapshot.markers[0]?.name).toBe(name);
  });

  it("Scenario: Negative coordinate", () => {
    const csv = toCsv(snapshotOf(markerRow({ longitude: -1.5 })));
    expect(csv).toContain(",-1.5,");
    expect(csv).not.toContain("'-1.5");
  });
});

describe("download formats", () => {
  const snapshot = snapshotOf(
    markerRow({ id: ids(1), notes: 'Says "hi", then\nleaves' }),
    markerRow({ id: ids(2), site_count: 50 }),
    markerRow({ id: ids(3), status: "hidden" }),
  );

  it("Scenario: Formats agree", () => {
    const fromJson = snapshot.markers.map((m) => m.id);
    const fromGeoJson = toGeoJson(snapshot).features.map((f) => f.id);
    const csv = toCsv(snapshot);
    const fromCsv = [...csv.matchAll(/^(\d{8}-[\d-]+),/gm)].map((m) => m[1]);
    expect(fromJson).toEqual([ids(1), ids(2)]);
    expect(fromGeoJson).toEqual(fromJson);
    expect(fromCsv).toEqual(fromJson);
  });

  it("puts coordinates in GeoJSON geometry as [longitude, latitude]", () => {
    const feature = toGeoJson(snapshot).features[0];
    expect(feature?.geometry.coordinates).toEqual([36.8219, -1.2921]);
    expect(feature?.properties).not.toHaveProperty("latitude");
  });

  it("quotes CSV cells containing commas, quotes or newlines", () => {
    expect(toCsv(snapshot)).toContain('"Says ""hi"", then\nleaves"');
  });

  it("Scenario: Contact email not published", () => {
    const outputs = [
      JSON.stringify(snapshot),
      JSON.stringify(toGeoJson(snapshot)),
      toCsv(snapshot),
    ];
    // Requirement: Reminder tabs stay private
    const privateColumns = [
      ...COLUMNS.private,
      ...COLUMNS.reminders,
      ...COLUMNS.unsubscribed,
    ].filter((c) => !(PUBLIC_FIELDS as readonly string[]).includes(c));
    for (const output of outputs) {
      for (const field of privateColumns) {
        expect(output).not.toContain(field);
      }
    }
  });
});

describe("contact (specs/contact-relay)", () => {
  it("Scenario: Contact on in the snapshot", () => {
    const snapshot = snapshotOf(
      markerRow({ id: ids(1), contact: "yes" }),
      markerRow({ id: ids(2) }),
    );
    expect(snapshot.markers[0]!.contact).toBe(true);
    expect("contact" in snapshot.markers[1]!).toBe(false);
    expect(toGeoJson(snapshot).features[0]!.properties.contact).toBe(true);
  });

  it("reads a ticked checkbox or YES as on, and anything else as off", () => {
    const snapshot = snapshotOf(
      markerRow({ id: ids(1), contact: true }),
      markerRow({ id: ids(2), contact: "YES" }),
      markerRow({ id: ids(3), contact: "no" }),
    );
    expect(snapshot.markers.map((m) => m.contact)).toEqual([true, true, undefined]);
  });

  it("keeps contact out of the CSV", () => {
    const csv = toCsv(snapshotOf(markerRow({ id: ids(1), contact: "yes" })));
    expect(csv).not.toContain("contact");
  });

  it("Scenario: Sheet without the contact column", () => {
    const values = markerValues(markerRow({ id: ids(1) }));
    const at = values[0]!.indexOf("contact");
    const without = values.map((row) => row.filter((_, i) => i !== at));
    const { markers, problems } = validateMarkers(without, lookups);
    expect(problems).toEqual([]);
    expect(markers[0]!.contact).toBeUndefined();
  });
});

// Requirement: Published snapshot contents (specs/snapshot-publishing)
describe("started_at", () => {
  it("Scenario: Start date published", () => {
    const snapshot = snapshotOf(markerRow({ id: ids(1), started_at: "2019-03" }));
    expect(snapshot.markers[0]!.started_at).toBe("2019-03");
    expect(toGeoJson(snapshot).features[0]!.properties).toMatchObject({ started_at: "2019-03" });
    const [header, row] = toCsv(snapshot).split("\r\n");
    const columns = header!.split(",");
    expect(columns.indexOf("started_at")).toBe(columns.indexOf("created_at") - 1);
    expect(row!.split(",")[columns.indexOf("started_at")]).toBe("2019-03");
  });

  it("Scenario: No start date", () => {
    const snapshot = snapshotOf(markerRow({ id: ids(1) }));
    expect(snapshot.markers[0]).not.toHaveProperty("started_at");
    expect(toGeoJson(snapshot).features[0]!.properties).not.toHaveProperty("started_at");
    const [header, row] = toCsv(snapshot).split("\r\n");
    expect(row!.split(",")[header!.split(",").indexOf("started_at")]).toBe("");
  });
});

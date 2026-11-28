// specs/map-export, "World images": the caption drawn on them.
import { describe, expect, it } from "vitest";
import type { AtlasSnapshot, PublicMarker } from "../lib/types.ts";
import { worldCaption } from "./WorldPage.tsx";

const marker = (id: string, country: string, status = "active") =>
  ({ id, country, status, latitude: 0, longitude: 0 }) as unknown as PublicMarker;

describe("World image caption", () => {
  it("Scenario: Caption and attribution: counts open implementations and their countries", () => {
    const snapshot = {
      markers: [
        marker("a", "UG"),
        marker("b", "UG"),
        marker("c", "KE"),
        // Closed sites are drawn faintly but not counted, as in the headline stats.
        marker("d", "TZ", "closed"),
      ],
    } as unknown as AtlasSnapshot;
    expect(worldCaption(snapshot, new Date("2026-11-28"), "atlas.openmrs.org")).toBe(
      "OpenMRS Atlas · 3 implementations in 2 countries · atlas.openmrs.org",
    );
  });

  it("writes large counts with separators", () => {
    const markers = Array.from({ length: 1234 }, (_, i) => marker(String(i), "UG"));
    expect(worldCaption({ markers } as unknown as AtlasSnapshot, new Date(), "x")).toContain(
      "1,234 implementations in 1 country",
    );
  });
});

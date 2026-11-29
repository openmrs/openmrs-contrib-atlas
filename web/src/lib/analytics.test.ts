// specs/map-view, "Usage analytics": campaign tags reach Google Analytics even though the app
// rewrites the address bar as it loads.
import { afterEach, describe, expect, it } from "vitest";
import { initAnalytics } from "./analytics.ts";

afterEach(() => {
  Reflect.deleteProperty(window, "gtag");
  Reflect.deleteProperty(window, "dataLayer");
  document.head.querySelectorAll("script").forEach((s) => s.remove());
  window.history.replaceState(null, "", "/");
});

describe("initAnalytics", () => {
  it("sends the address as opened, with utm_source=embed", () => {
    window.history.replaceState(null, "", "/?org=A&utm_source=embed");
    initAnalytics("G-TEST");
    // What the app does next: its own state, without the tag.
    window.history.replaceState(null, "", "/?org=A");
    const config = [...(window.dataLayer as IArguments[])]
      .map((a) => [...a])
      .find((a) => a[0] === "config");
    expect(config).toEqual([
      "config",
      "G-TEST",
      { page_location: "http://localhost:3000/?org=A&utm_source=embed" },
    ]);
  });

  it("loads nothing without a measurement id", () => {
    initAnalytics("");
    expect(window.gtag).toBeUndefined();
    expect(document.head.querySelector("script")).toBeNull();
  });
});

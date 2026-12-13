import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Page } from "@playwright/test";
import { STATIC_DIR, expect, ids, mapIdle, stat, test } from "./fixtures.ts";

test.describe("Map loads quickly with all markers", () => {
  test("Scenario: First visit", async ({ page }) => {
    await page.goto("/");
    await mapIdle(page);
    await expect(stat(page, "implementations")).toHaveText("8");
    await expect(stat(page, "sites")).toHaveText("59");
    await expect(stat(page, "countries")).toHaveText("6");
    await expect(stat(page, "confirmed in the last 2 years")).toHaveText("5");
  });

  test("Scenario: Snapshot unavailable", async ({ page }) => {
    let fail = true;
    await page.route("**/e2e/atlas.json", async (route) => {
      if (fail) return route.fulfill({ status: 503 });
      return route.fulfill({ body: await readFile(resolve(STATIC_DIR, "atlas.json")) });
    });
    await page.goto("/");
    await expect(page.getByRole("alert")).toContainText("could not be loaded");
    fail = false;
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(stat(page, "implementations")).toHaveText("8");
  });
});

test("Map attribution: Scenario: Attribution visible", async ({ page }) => {
  await page.goto("/");
  await mapIdle(page);
  const attribution = page.locator(".maplibregl-ctrl-attrib");
  await expect(attribution).toContainText("OpenStreetMap");
  await expect(attribution).toContainText("OpenFreeMap");
});

test.describe("Site counts and clusters", () => {
  test("Scenario: Cluster total", async ({ page }) => {
    // At this zoom the 50-site, single-site and 3-site Kampala markers can't be told apart.
    await page.goto("/?map=2/0.345/32.58");
    await mapIdle(page);
    const clusters = await page.evaluate(() =>
      window
        .atlasMap!.queryRenderedFeatures({ layers: ["clusters"] })
        .map((f) => f.properties.sites),
    );
    expect(clusters).toEqual([54]);
  });

  test("Scenario: Fifty-site implementation", async ({ page }) => {
    await page.goto(`/?map=13/0.3476/32.5825`);
    await mapIdle(page);
    const labelled = await page.evaluate(() =>
      window
        .atlasMap!.queryRenderedFeatures({ layers: ["marker-count"] })
        .map((f) => f.properties.sites),
    );
    expect(labelled).toContain(50);
    expect(labelled).not.toContain(1);
  });

  test("Scenario: Cluster fading", async ({ page }) => {
    // The Kampala markers, first apart and then clustered.
    const opacities = (layer: string, property: string) =>
      page.evaluate(
        ([layer, property]) => {
          const features = window.atlasMap!.queryRenderedFeatures({ layers: [layer!] });
          const byId = new Map(
            features.map((f) => [f.properties.id ?? f.properties.cluster_id, f.properties]),
          );
          return [...byId.values()].map((p) => p[property!] as number);
        },
        [layer, property],
      );
    await page.goto("/?map=7/0.345/32.58");
    await mapIdle(page);
    const separate = await opacities("markers", "opacity");
    expect(separate).toHaveLength(3);
    expect(new Set(separate).size).toBeGreaterThan(1);

    await page.goto("/?map=2/0.345/32.58");
    await mapIdle(page);
    const [sum] = await opacities("clusters", "opacity_sum");
    expect(sum).toBeCloseTo(
      separate.reduce((a, b) => a + b, 0),
      5,
    );
  });

  test("Scenario: Counts stay readable", async ({ page }) => {
    await page.goto("/?map=2/0.345/32.58");
    await mapIdle(page);
    const paint = await page.evaluate(() =>
      ["clusters", "markers", "cluster-count", "marker-count"].map((layer) => [
        window.atlasMap!.getPaintProperty(layer, "icon-opacity"),
        window.atlasMap!.getPaintProperty(layer, "text-opacity"),
      ]),
    );
    const [clusters, markers, clusterCount, markerCount] = paint;
    expect(clusters![0]).toBeDefined();
    expect(markers![0]).toBeDefined();
    expect(clusterCount![1]).toBeUndefined();
    expect(markerCount![1]).toBeUndefined();
  });

  test("Scenario: Overlapping markers stay separate", async ({ page }) => {
    await page.goto("/?map=7/0.345/32.58");
    await mapIdle(page);
    const rendered = await page.evaluate(() => ({
      clusters: window.atlasMap!.queryRenderedFeatures({ layers: ["clusters"] }).length,
      markers: new Set(
        window
          .atlasMap!.queryRenderedFeatures({ layers: ["markers"] })
          .map((f) => f.properties.id as string),
      ).size,
    }));
    expect(rendered).toEqual({ clusters: 0, markers: 3 });
  });

  test("selecting a cluster zooms in", async ({ page }) => {
    await page.goto("/?map=2/0.345/32.58");
    await mapIdle(page);
    const before = await page.evaluate(() => window.atlasMap!.getZoom());
    const point = await page.evaluate(() => {
      const f = window.atlasMap!.queryRenderedFeatures({ layers: ["clusters"] })[0]!;
      const p = window.atlasMap!.project(
        (f.geometry as GeoJSON.Point).coordinates as [number, number],
      );
      return { x: p.x, y: p.y };
    });
    await page.locator(".map canvas").click({ position: point });
    await expect
      .poll(() => page.evaluate(() => window.atlasMap!.getZoom()))
      .toBeGreaterThan(before);
  });
});

test("Colour by attribute: Scenario: Switch to distribution", async ({ page }) => {
  await page.goto("/");
  await mapIdle(page);
  const legend = page.getByRole("region", { name: "Legend" });
  await expect(legend.getByRole("listitem")).toHaveText([
    "Clinical",
    "Research",
    "Development",
    "Evaluation",
    "Other",
  ]);
  await legend.getByRole("combobox").selectOption("distribution");
  await expect(legend.getByRole("listitem").last()).toHaveText("Unknown");
  await expect(legend.getByRole("listitem")).toContainText(["Bahmni"]);
  await expect(page).toHaveURL(/colour=distribution/);
});

test.describe("Search", () => {
  test("Keyboard access: Scenario: Keyboard-only visitor", async ({ page }) => {
    await page.goto("/");
    await mapIdle(page);
    await page.keyboard.press("Tab"); // site title link
    await page.keyboard.press("Tab"); // search
    await expect(page.getByRole("combobox", { name: /Search sites/ })).toBeFocused();
    await page.keyboard.type("Uganda");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    const heading = page.getByRole("heading", { name: "Makerere Research Clinic" });
    await expect(heading).toBeFocused();
    await expect(page).toHaveURL(new RegExp(`marker=${ids.makerere}`));
    await page.keyboard.press("Escape");
    await expect(heading).toBeHidden();
  });

  test("Keyboard access: Scenario: Escape with focus on the map", async ({ page }) => {
    await page.goto(`/?marker=${ids.makerere}`);
    await mapIdle(page);
    const heading = page.getByRole("heading", { name: "Makerere Research Clinic" });
    await expect(heading).toBeVisible();
    await page.locator("canvas.maplibregl-canvas").focus();
    await page.keyboard.press("Escape");
    await expect(heading).toBeHidden();
  });

  for (const name of ["Filters", "Download"]) {
    test(`Keyboard access: Scenario: Escape closes the ${name} panel`, async ({ page }) => {
      await page.goto("/");
      await mapIdle(page);
      await page.getByRole("button", { name }).click();
      const panel = page.getByRole("complementary", { name });
      await expect(panel).toBeVisible();
      await page.locator("canvas.maplibregl-canvas").focus();
      await page.keyboard.press("Escape");
      await expect(panel).toBeHidden();
    });
  }

  test("Keyboard access: Scenario: Escape with a marker selected behind a panel", async ({
    page,
  }) => {
    await page.goto(`/?marker=${ids.makerere}`);
    await mapIdle(page);
    const heading = page.getByRole("heading", { name: "Makerere Research Clinic" });
    await page.getByRole("button", { name: "Filters" }).click();
    const panel = page.getByRole("complementary", { name: "Filters" });
    await expect(panel).toBeVisible();
    await expect(heading).toBeHidden();
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(heading).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(heading).toBeHidden();
  });

  test("Keyboard access: Scenario: Escape in the search box", async ({ page }) => {
    await page.goto(`/?marker=${ids.makerere}`);
    await mapIdle(page);
    const heading = page.getByRole("heading", { name: "Makerere Research Clinic" });
    await expect(heading).toBeVisible();
    const search = page.getByRole("combobox", { name: /Search sites/ });
    await search.fill("Uganda");
    await expect(page.getByRole("listbox")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("listbox")).toBeHidden();
    await expect(heading).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(heading).toBeVisible();
  });

  // specs/map-view, "Focus rings mark controls, not headings".
  const outline = (el: Element) => getComputedStyle(el).outlineStyle;

  for (const name of ["List", "Filters"]) {
    test(`Focus rings: Scenario: Escape leaves the marker's name without a focus ring (${name})`, async ({
      page,
    }) => {
      await page.goto(`/?marker=${ids.makerere}`);
      await mapIdle(page);
      const heading = page.getByRole("heading", { name: "Makerere Research Clinic" });
      await page.getByRole("button", { name, exact: true }).click();
      await expect(heading).toBeHidden();
      await page.keyboard.press("Escape");
      await expect(heading).toBeFocused();
      expect(await heading.evaluate(outline)).toBe("none");
    });
  }

  test("Focus rings: Scenario: Escape leaves a button's focus ring", async ({ page }) => {
    await page.goto("/");
    await mapIdle(page);
    const filters = page.getByRole("button", { name: "Filters", exact: true });
    await filters.click();
    await expect(page.getByRole("complementary", { name: "Filters" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("complementary", { name: "Filters" })).toBeHidden();
    await expect(filters).toBeFocused();
    expect(await filters.evaluate(outline)).not.toBe("none");
  });

  test("Keyboard access: Scenario: Slash moves focus to search", async ({ page }) => {
    await page.goto("/");
    await mapIdle(page);
    await page.locator("canvas.maplibregl-canvas").focus();
    await page.keyboard.press("/");
    const search = page.getByRole("combobox", { name: /Search sites/ });
    await expect(search).toBeFocused();
    await expect(search).toHaveValue("");
    await page.keyboard.press("/");
    await expect(search).toHaveValue("/");
  });

  test("selecting a result reveals the marker out of its cluster", async ({ page }) => {
    await page.goto("/");
    await mapIdle(page);
    await page.getByRole("combobox", { name: /Search sites/ }).fill("Kampala");
    await page.getByRole("option", { name: /Kampala Rollout/ }).click();
    await expect(page.getByRole("heading", { name: "Kampala Rollout" })).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(
          (id) =>
            window
              .atlasMap!.queryRenderedFeatures({ layers: ["markers"] })
              .some((f) => f.properties.id === id),
          ids.kampala,
        ),
      )
      .toBe(true);
  });
});

test.describe("The selected marker stands out", () => {
  /** The markers the selected-marker layers draw: the pin, and the count on a multi-site pin. */
  const drawn = (page: Page) =>
    page.evaluate(() => {
      const ids = (layer: string) =>
        window.atlasMap!.queryRenderedFeatures({ layers: [layer] }).map((f) => f.properties.id);
      return { pin: ids("selected"), count: ids("selected-count") };
    });

  test("draws only the selected marker, with its count, until it is closed", async ({ page }) => {
    await page.goto(`/?marker=${ids.kampala}&map=9/0.3476/32.5825`);
    await mapIdle(page);
    await expect(page.getByRole("heading", { name: "Kampala Rollout" })).toBeVisible();
    // Kampala has 50 sites, so its larger pin keeps the count.
    await expect.poll(() => drawn(page)).toEqual({ pin: [ids.kampala], count: [ids.kampala] });
    await page.getByRole("button", { name: "Close details" }).click();
    await expect.poll(() => drawn(page)).toEqual({ pin: [], count: [] });
  });

  test("shows no count on a single-site marker", async ({ page }) => {
    await page.goto(`/?marker=${ids.makerere}&map=12/0.3349/32.5677`);
    await mapIdle(page);
    await expect(page.getByRole("heading", { name: "Makerere Research Clinic" })).toBeVisible();
    await expect.poll(() => drawn(page)).toEqual({ pin: [ids.makerere], count: [] });
  });
});

test.describe("Filters", () => {
  test("Scenario: Hide old markers on request, then Clear filters", async ({ page }) => {
    await page.goto("/");
    await mapIdle(page);
    await page.getByRole("button", { name: "Filters" }).click();
    const panel = page.getByRole("complementary", { name: "Filters" });
    await panel.getByLabel("Confirmed within").selectOption("2");
    await expect(stat(page, "implementations")).toHaveText("5");
    await expect(page).toHaveURL(/confirmed=2/);
    // One at the top and one at the bottom; the top one is in reach without scrolling.
    const clear = panel.getByRole("button", { name: "Clear filters" });
    await expect(clear).toHaveCount(2);
    await expect(clear.first()).toBeInViewport();
    await clear.first().click();
    await expect(stat(page, "implementations")).toHaveText("8");
    await expect(clear.first()).toBeDisabled();
    await expect(clear.last()).toBeDisabled();
  });

  test("type and country filters apply to stats and legend", async ({ page }) => {
    await page.goto("/");
    await mapIdle(page);
    await page.getByRole("button", { name: "Filters" }).click();
    const panel = page.getByRole("complementary", { name: "Filters" });
    await panel.getByRole("checkbox", { name: "Clinical", exact: true }).check();
    await expect(stat(page, "implementations")).toHaveText("3");
    await expect(stat(page, "sites")).toHaveText("54");
    await panel.getByRole("checkbox", { name: "Uganda", exact: true }).check();
    await expect(stat(page, "implementations")).toHaveText("2");
    await expect(page.getByRole("region", { name: "Legend" }).getByRole("listitem")).toHaveText([
      "Clinical",
    ]);
  });

  // specs/map-view, "Filter by organisation".
  test("Scenario: Filter by organisation", async ({ page }) => {
    await page.goto("/");
    await mapIdle(page);
    await page.getByRole("button", { name: "Filters" }).click();
    const panel = page.getByRole("complementary", { name: "Filters" });
    const orgs = panel.getByRole("group", { name: "Organisation" });
    await expect(orgs.getByRole("checkbox")).toHaveCount(3);
    await orgs.getByRole("checkbox", { name: "Partners In Health", exact: true }).check();
    await expect(stat(page, "implementations")).toHaveText("1");
    await expect(page).toHaveURL(/org=Partners\+In\+Health/);
    // A copied link keeps the choice, in any spelling.
    await page.goto("/?org=partners%20in%20health");
    await mapIdle(page);
    await expect(stat(page, "implementations")).toHaveText("1");
    await page.getByRole("button", { name: /^Filters/ }).click();
    await expect(
      page
        .getByRole("complementary", { name: "Filters" })
        .getByRole("checkbox", { name: "Partners In Health", exact: true }),
    ).toBeChecked();
  });
});

test.describe("Shareable URLs", () => {
  test("Scenario: Legacy marker link", async ({ page }) => {
    await page.goto(`/?marker=${ids.nairobi}`);
    await expect(page.getByRole("heading", { name: "Nairobi Teaching Hospital" })).toBeVisible();
    await mapIdle(page);
    await expect
      .poll(() => page.evaluate(() => window.atlasMap!.getCenter().lat))
      .toBeCloseTo(-1.29, 0);
  });

  test("Scenario: Unknown marker link", async ({ page }) => {
    await page.goto("/?marker=00000000-0000-4000-8000-00000000dead");
    await mapIdle(page);
    await expect(page.getByRole("status")).toContainText("not found");
    await expect(stat(page, "implementations")).toHaveText("8");
    await expect(page).not.toHaveURL(/marker=/);
  });

  test("Scenario: Copied view", async ({ page, browser }) => {
    await page.goto("/");
    await mapIdle(page);
    await page.getByRole("button", { name: "Filters" }).click();
    const panel = page.getByRole("complementary", { name: "Filters" });
    await panel.getByRole("checkbox", { name: "Research", exact: true }).check();
    await panel.getByRole("checkbox", { name: "Kenya", exact: true }).check();
    await page
      .getByRole("region", { name: "Legend" })
      .getByRole("combobox")
      .selectOption("distribution");
    await page.evaluate(() => window.atlasMap!.jumpTo({ center: [36.8, -1.3], zoom: 6 }));
    await expect(page).toHaveURL(/map=6\.00\//);
    const copied = page.url();

    const other = await browser.newPage();
    await other.clock.setFixedTime(new Date("2026-11-01T00:00:00Z"));
    await other.route("**/e2e/**", async (route) => {
      const path = new URL(route.request().url()).pathname.replace(/^\/e2e\//, "");
      await route.fulfill({ body: await readFile(resolve(STATIC_DIR, decodeURIComponent(path))) });
    });
    await other.goto(copied);
    await expect(stat(other, "implementations")).toHaveText("1");
    await expect(other.getByRole("region", { name: "Legend" }).getByRole("combobox")).toHaveValue(
      "distribution",
    );
    await expect
      .poll(() => other.evaluate(() => Math.round(window.atlasMap?.getZoom() ?? 0)))
      .toBe(6);
    await other.close();
  });
});

test.describe("Works on phones", () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });

  test("Scenario: Phone visitor", async ({ page }) => {
    await page.goto("/");
    await mapIdle(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      360,
    );
    await page.getByRole("combobox", { name: /Search sites/ }).tap();
    await page.keyboard.type("Nairobi");
    await page.getByRole("option", { name: /Nairobi/ }).tap();
    const details = page.getByRole("complementary", { name: /Details for Nairobi/ });
    await expect(details).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      360,
    );
    await details.getByRole("button", { name: "Close details" }).tap();
    await page.getByRole("button", { name: "Filters" }).tap();
    await expect(page.getByRole("complementary", { name: "Filters" })).toBeVisible();
  });
});

// specs/map-view, "Close stays in reach".
test("Scenario: Close stays in reach", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  await mapIdle(page);
  await page.getByRole("button", { name: "Filters" }).click();
  const panel = page.getByRole("complementary", { name: "Filters" });
  await panel.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect(panel.getByRole("button", { name: "Clear filters" }).last()).toBeInViewport();
  const close = panel.getByRole("button", { name: "Close filters" });
  await expect(close).toBeInViewport();
  await close.click();
  await expect(panel).toHaveCount(0);
});

test("Scenario: First view on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/");
  await mapIdle(page);
  // The westernmost and easternmost places with sites, at the time of writing.
  const xs = await page.evaluate(() =>
    [-122.8, 172.98].map((lng) => window.atlasMap!.project([lng, 0]).x),
  );
  expect(xs[0]).toBeGreaterThanOrEqual(0);
  expect(xs[1]).toBeLessThanOrEqual(360);
});

test("Scenario: First view on a wide screen", async ({ page }) => {
  await page.setViewportSize({ width: 1728, height: 1000 });
  await page.goto("/");
  await mapIdle(page);
  const xs = await page.evaluate(() =>
    [-180, 180].map((lng) => window.atlasMap!.project([lng, 0]).x),
  );
  expect(xs[0]).toBeCloseTo(0, 0);
  expect(xs[1]).toBeCloseTo(1728, 0);
});

test("Usage analytics: Scenario: Staging without analytics", async ({ page }) => {
  const analytics: string[] = [];
  page.on("request", (r) => {
    if (/googletagmanager|google-analytics/.test(r.url())) analytics.push(r.url());
  });
  await page.goto("/");
  await mapIdle(page);
  await page.getByRole("combobox", { name: /Search sites/ }).fill("Nairobi");
  await page.getByRole("option", { name: /Nairobi/ }).click();
  expect(analytics).toEqual([]);
});

test("Top bar tooltips: Scenario: Hover over an icon button", async ({ page }) => {
  await page.goto("/");
  await mapIdle(page);
  const filters = page.getByRole("button", { name: "Filters", exact: true });
  await filters.hover();
  await expect
    .poll(() => filters.evaluate((el) => getComputedStyle(el, "::after").opacity))
    .toBe("1");
  await page.screenshot({ path: `${process.env.TIP_SHOT ?? "test-results/tooltip"}-filters.png` });
  const list = page.getByRole("button", { name: "List", exact: true });
  const tip = () =>
    list.evaluate((el) => {
      const after = getComputedStyle(el, "::after");
      return { content: after.content, opacity: after.opacity };
    });
  expect((await tip()).opacity).toBe("0");
  await list.hover();
  await expect.poll(async () => (await tip()).opacity).toBe("1");
  expect((await tip()).content).toBe('"List the sites in view"');
  await page.screenshot({ path: `${process.env.TIP_SHOT ?? "test-results/tooltip"}-list.png` });
});

// specs/map-embed: sharing this view, and the embed page other websites frame.
import type { Page } from "@playwright/test";
import { expect, ids, mapIdle, test } from "./fixtures.ts";

const LIMA = { lng: -77.0428, lat: -12.0464 };
const PIH = "org=Partners+In+Health";

/** Clicks where a marker is drawn on the map. */
async function clickAt(page: Page, lngLat: { lng: number; lat: number }) {
  const point = await page.evaluate(({ lng, lat }) => {
    const p = window.atlasMap!.project([lng, lat]);
    return { x: p.x, y: p.y };
  }, lngLat);
  await page.locator(".map canvas").click({ position: point });
}

test.describe("Share this view", () => {
  test("Scenario: Copy a filtered view", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/?org=partners%20in%20health&map=3.00/-10.0000/-70.0000");
    await mapIdle(page);
    await page.getByRole("button", { name: "Share this map" }).click();
    const dialog = page.getByRole("dialog", { name: "Share this map" });
    const link = await dialog.getByRole("textbox", { name: "Link to this view" }).inputValue();
    expect(link).toContain("org=partners+in+health");
    expect(link).toContain("map=3.00/-10.0000/-70.0000");

    // Fitted to the sites shown by default, with a filter on; then at this map area, fixed size.
    const snippet = dialog.getByRole("textbox", { name: "HTML for the embedded map" });
    await expect(snippet).toHaveValue(
      /<iframe src="http:\/\/localhost:4173\/embed\?org=partners\+in\+health"/,
    );
    await expect(snippet).toHaveValue(/width="100%" height="500"/);
    await dialog.getByRole("radio", { name: "This map area" }).check();
    await dialog.getByRole("radio", { name: "Fixed" }).check();
    await dialog.getByRole("spinbutton", { name: "Width in pixels" }).fill("640");
    await dialog.getByRole("spinbutton", { name: "Height in pixels" }).fill("480");
    await expect(snippet).toHaveValue(/embed\?map=3\.00\/-10\.0000\/-70\.0000&amp;org=/);
    await expect(snippet).toHaveValue(/width="640" height="480"/);

    // specs/change-feed, "Follow a filtered view": the filters, without the map area.
    await expect(dialog.getByRole("textbox", { name: "Feed for this view" })).toHaveValue(
      "http://localhost:4173/rss?org=partners+in+health",
    );

    await dialog.getByRole("button", { name: "Copy link" }).click();
    await expect(dialog.getByRole("status")).toHaveText("Link copied");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);

    // The copied view opens as it was.
    await page.goto(link.replace("http://localhost:4173", ""));
    await mapIdle(page);
    await expect(page.locator('[data-stat="implementations"] dd')).toHaveText("1");
    expect(await page.evaluate(() => window.atlasMap!.getZoom())).toBeCloseTo(3, 1);
  });

  test("Scenario: Selected marker left out", async ({ page }) => {
    await page.goto(`/?marker=${ids.nairobi}`);
    await expect(page.getByRole("heading", { name: "Nairobi Teaching Hospital" })).toBeVisible();
    await page.getByRole("button", { name: "Share this map" }).click();
    const link = await page.getByRole("textbox", { name: "Link to this view" }).inputValue();
    expect(link).not.toContain("marker=");
    expect(link).not.toContain("panel=");
  });
});

test("Scenario: Phone top bar", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  await mapIdle(page);
  await expect(page.getByRole("button", { name: "Share this map" })).toBeHidden();
  const search = await page.locator(".topbar .search").boundingBox();
  expect(search!.width).toBeGreaterThan(120);
});

test.describe("Embed page", () => {
  test("Scenario: Organisation embed: fitted, with counts, strip and card", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 600 });
    await page.goto(`/embed.html?${PIH}`);
    await mapIdle(page);
    // None of the Atlas's controls.
    await expect(page.getByRole("button", { name: /Filters|Sign in|Share/ })).toHaveCount(0);
    await expect(page.getByRole("combobox")).toHaveCount(0);
    await expect(page.getByText("1 implementation in 1 country")).toBeVisible();
    await expect(page.getByText("Key")).toBeVisible();
    await expect(page.locator(".maplibregl-ctrl-attrib")).toBeVisible();
    // One site: fitted on it, no closer than zoom 8.
    const { zoom, lng, lat } = await page.evaluate(() => {
      const map = window.atlasMap!;
      return { zoom: map.getZoom(), ...map.getCenter() };
    });
    expect(zoom).toBeCloseTo(8, 1);
    expect(lng).toBeCloseTo(LIMA.lng, 0);
    expect(lat).toBeCloseTo(LIMA.lat, 0);

    // Scenario: Open the full Atlas, at the same view and filters.
    const title = page.getByRole("link", { name: /OpenMRS Atlas/ });
    await expect(title).toHaveAttribute("target", "_blank");
    await expect(title).toHaveAttribute(
      "href",
      /\/\?map=8\.00\/.*&org=Partners\+In\+Health&utm_source=embed$/,
    );

    // Scenario: Marker chosen, then Card closed.
    await clickAt(page, LIMA);
    const card = page.getByRole("region", { name: "Clínica Nuevas Raíces" });
    await expect(card).toContainText("Partners In Health");
    await expect(card).toContainText("Evaluation · Peru");
    await expect(card.getByRole("link", { name: "Open in the Atlas" })).toHaveAttribute(
      "href",
      /\/\?marker=e2e00000-0000-4000-8000-000000000006&utm_source=embed$/,
    );
    await page.keyboard.press("Escape");
    await expect(card).toHaveCount(0);
    await clickAt(page, LIMA);
    await expect(card).toBeVisible();
    await clickAt(page, { lng: LIMA.lng + 0.3, lat: LIMA.lat - 0.3 });
    await expect(card).toHaveCount(0);
  });

  test("Scenario: Page scrolls past the map", async ({ page }) => {
    await page.goto("/embed.html");
    await mapIdle(page);
    const before = await page.evaluate(() => window.atlasMap!.getZoom());
    await page.mouse.move(500, 300);
    await page.mouse.wheel(0, -500);
    await expect(page.locator(".maplibregl-cooperative-gesture-screen")).toHaveClass(/show/);
    expect(await page.evaluate(() => window.atlasMap!.getZoom())).toBe(before);
    // Every marker with no filters: the counts the Atlas shows.
    await expect(page.getByText("8 implementations in 6 countries")).toBeVisible();
  });

  test("Scenario: Nothing matches, in a small frame", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 300 });
    await page.goto("/embed.html?org=Nobody");
    await expect(page.getByRole("status")).toHaveText("No sites match this map.");
    await expect(page.getByRole("link", { name: /OpenMRS Atlas/ })).toBeVisible();
    // With nothing shown, there is nothing to key.
    await expect(page.getByText("Key")).toHaveCount(0);
  });

  test("the key starts closed in a small frame", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 300 });
    await page.goto(`/embed.html?${PIH}`);
    await mapIdle(page);
    await expect(page.getByText("Key")).toBeVisible();
    await expect(page.locator(".embed-key")).not.toHaveAttribute("open", "");
    const strip = await page.locator(".embed-strip").boundingBox();
    expect(strip!.width).toBeLessThanOrEqual(304);
  });

  test("Scenario: No analytics", async ({ page }) => {
    const requests: string[] = [];
    page.on("request", (r) => requests.push(r.url()));
    await page.goto(`/embed.html?${PIH}`);
    await mapIdle(page);
    expect(requests.filter((u) => /google/.test(u))).toEqual([]);
  });
});

test.describe("Framing (specs/deployment)", () => {
  test.use({ allowCspViolations: true });

  for (const [path, shown] of [
    ["/embed.html", true],
    ["/", false],
  ] as const) {
    test(`a partner site frames ${path}: ${shown ? "shown" : "refused"}`, async ({ page }) => {
      await page.route("http://partner.e2e.invalid/", (route) =>
        route.fulfill({
          contentType: "text/html",
          body: `<!doctype html><title>Partner</title><iframe src="http://localhost:4173${path}?${PIH}" width="800" height="500"></iframe>`,
        }),
      );
      const response = page.waitForResponse((r) =>
        r.url().startsWith(`http://localhost:4173${path}`),
      );
      await page.goto("http://partner.e2e.invalid/");
      const headers = (await response).headers()["content-security-policy"];
      expect(headers).toContain(shown ? "frame-ancestors *" : "frame-ancestors 'self'");
      const frame = page.frameLocator("iframe");
      if (shown) {
        await expect(frame.getByText("1 implementation in 1 country")).toBeVisible();
      } else {
        // Chromium shows its own error page instead of the Atlas.
        await expect.poll(() => page.frames()[1]?.url()).toMatch(/^chrome-error:/);
      }
    });
  }
});

// specs/change-feed, "Feed reader finds the feed".
test("Scenario: Feed reader finds the feed", async ({ page }) => {
  await page.goto("/");
  const feed = page.locator('link[rel="alternate"][type="application/rss+xml"]');
  await expect(feed).toHaveAttribute("href", "/rss");
});

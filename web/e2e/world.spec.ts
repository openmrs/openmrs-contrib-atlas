// specs/map-export, "World images": the page the service draws them from.
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures.ts";

test.use({ viewport: { width: 1920, height: 1080 } });

/** Width and height from a base64 PNG's IHDR chunk. */
function pngSize(base64: string): [number, number] {
  const bytes = Buffer.from(base64, "base64");
  expect(bytes.subarray(1, 4).toString("ascii")).toBe("PNG");
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

async function ready(page: Page) {
  await page.waitForFunction(() => window.atlasWorld !== undefined, null, { timeout: 30_000 });
}

test.describe("World images", () => {
  test("Scenario: What a world image shows: the map alone, at 1080p and 4K", async ({ page }) => {
    await page.goto("/world.html");
    await ready(page);
    // None of the site's interface: no top bar, no search, no panels.
    await expect(page.getByRole("heading", { name: "OpenMRS Atlas" })).toHaveCount(0);
    await expect(page.getByRole("combobox")).toHaveCount(0);
    await expect(page.getByRole("region", { name: "World map of OpenMRS sites" })).toBeVisible();

    const hd = await page.evaluate(() => window.atlasWorld!.render(1));
    expect(pngSize(hd)).toEqual([1920, 1080]);
    // Scenario: 4K matches 1080p: the same view, twice the pixels.
    const uhd = await page.evaluate(() => window.atlasWorld!.render(2));
    expect(pngSize(uhd)).toEqual([3840, 2160]);
  });

  test("Scenario: Dark theme", async ({ page }) => {
    await page.goto("/world.html?theme=dark");
    await ready(page);
    expect(await page.evaluate(() => window.atlasMap?.getStyle().name)).toContain("dark");
    expect(pngSize(await page.evaluate(() => window.atlasWorld!.render(1)))).toEqual([1920, 1080]);
  });

  test("uses the light style by default", async ({ page }) => {
    await page.goto("/world.html");
    await ready(page);
    expect(await page.evaluate(() => window.atlasMap?.getStyle().name)).not.toContain("dark");
  });
});

import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Page } from "@playwright/test";
import { STATIC_DIR, expect, ids, test } from "./fixtures.ts";

/** Formatted notes in the marker details (specs/notes-formatting). */

const NOTES = [
  "Serves **12 clinics** with *Moi University*:",
  "",
  "* Kisumu",
  "* Siaya",
  "",
  "Read [our report](https://example.org/report) or write to info@example.org.",
  "",
  "# Not a heading",
  "![Our team](https://example.org/team.png)",
  "<script>window.hacked = true</script>",
].join("\n");

/** Serves the map's data with Kampala's notes set to `notes`. */
async function kampalaNotes(page: Page, notes: string) {
  await page.route("**/e2e/atlas.json", async (route) => {
    const snapshot = JSON.parse(await readFile(resolve(STATIC_DIR, "atlas.json"), "utf8")) as {
      markers: Record<string, unknown>[];
    };
    for (const marker of snapshot.markers) if (marker.id === ids.kampala) marker.notes = notes;
    await route.fulfill({ contentType: "application/json", body: JSON.stringify(snapshot) });
  });
}

test.describe("Formatted notes", () => {
  test("Scenario: Formatted notes in the details, and links that are safe", async ({ page }) => {
    await kampalaNotes(page, NOTES);
    await page.goto(`/?marker=${ids.kampala}&map=6/0.3476/32.5825`);
    const notes = page
      .getByRole("complementary", { name: "Details for Kampala Rollout" })
      .locator(".notes");
    await expect(notes.locator("strong")).toHaveText("12 clinics");
    await expect(notes.locator("em")).toHaveText("Moi University");
    await expect(notes.locator("ul > li")).toHaveText(["Kisumu", "Siaya"]);

    const report = notes.getByRole("link", { name: "our report" });
    await expect(report).toHaveAttribute("href", "https://example.org/report");
    await expect(report).toHaveAttribute("target", "_blank");
    await expect(report).toHaveAttribute("rel", "nofollow ugc noopener noreferrer");
    await expect(notes.getByRole("link", { name: "info@example.org" })).toHaveAttribute(
      "href",
      "mailto:info@example.org",
    );

    // Unsupported formatting and HTML stay as typed.
    await expect(notes).toContainText("# Not a heading");
    await expect(notes).toContainText("![Our team](https://example.org/team.png)");
    await expect(notes).toContainText("<script>window.hacked = true</script>");
    await expect(notes.locator("h1, img, script")).toHaveCount(0);
    expect(await page.evaluate(() => (window as { hacked?: boolean }).hacked)).toBeUndefined();
  });
});

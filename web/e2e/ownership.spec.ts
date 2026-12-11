import { readFile } from "node:fs/promises";
import type { Page, Route } from "@playwright/test";
import { expect, ids, test } from "./fixtures.ts";

/** specs/ownership-review, with the service stubbed (rules are tested in service/src/api.test.ts). */

const NOW = "2026-11-01T00:00:00.000Z";
const HIDDEN = "e2e00000-0000-4000-8000-0000000000ff";

const OWNERSHIP = [
  {
    id: ids.kampala,
    name: "Kampala Rollout",
    country: "UG",
    status: "active",
    owner: "jdoe",
    editors: ["asmith"],
    claims: [],
  },
  {
    id: ids.makerere,
    name: "Makerere Research Clinic",
    country: "UG",
    status: "active",
    owner: "",
    editors: [],
    claims: [{ username: "bjones", created_at: NOW }],
  },
  {
    id: ids.nairobi,
    name: "Nairobi Teaching Hospital",
    country: "KE",
    status: "active",
    owner: "bkim",
    editors: ["jdoe"],
    transfer: { to: "asmith", expires_at: "2026-12-01T00:00:00.000Z" },
    claims: [],
  },
  {
    id: HIDDEN,
    name: "Quiet Hidden Site",
    country: "KE",
    status: "hidden",
    owner: "",
    editors: [],
    claims: [],
  },
];

interface Calls {
  ownership: number;
  accounts: string[];
  /** Set once the admin approves bjones's claim on Makerere. */
  approved: boolean;
}

async function stubApi(page: Page, admin: boolean): Promise<Calls> {
  const calls: Calls = { ownership: 0, accounts: [], approved: false };
  await page.route("**/api/**", async (route: Route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api/, "");
    const json = (status: number, data: unknown) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(data) });
    if (path === "/me/confirm-recent") return json(200, { confirmed: [], published: false });
    if (path === "/me") {
      return json(200, {
        username: admin ? "root" : "jdoe",
        admin,
        markers: [],
        offers: [],
        claimable: [],
        claims: [],
        ...(admin
          ? {
              review: calls.approved
                ? []
                : [
                    {
                      id: "c1",
                      marker_id: ids.makerere,
                      name: "Makerere Research Clinic",
                      username: "bjones",
                      message: "I run the EMR",
                      created_at: NOW,
                    },
                  ],
            }
          : {}),
      });
    }
    if (path === "/ownership") {
      calls.ownership += 1;
      if (!admin) return json(403, { error: "Admins only." });
      const markers = OWNERSHIP.map((m) =>
        calls.approved && m.id === ids.makerere ? { ...m, owner: "bjones", claims: [] } : m,
      );
      return json(200, { markers });
    }
    const account = path.match(/^\/accounts\/([^/]+)$/);
    if (account) {
      calls.accounts.push(account[1]!);
      return json(200, { username: account[1], name: `Name of ${account[1]}` });
    }
    if (path === `/markers/${ids.makerere}/claims/c1/approve`) {
      calls.approved = true;
      return json(200, {
        version: NOW,
        status: "active",
        published: true,
        marker: {
          id: ids.makerere,
          name: "Makerere Research Clinic",
          latitude: 0.3349,
          longitude: 32.5677,
          country: "UG",
          type: "Research",
          confirmed_at: NOW,
        },
      });
    }
    if (path === `/markers/${HIDDEN}`) {
      return json(200, {
        id: HIDDEN,
        role: "admin",
        version: NOW,
        status: "hidden",
        fields: { name: "Quiet Hidden Site", latitude: -1.2, longitude: 36.8, type: "Clinical" },
        problems: [],
        owner: "",
        editors: [],
      });
    }
    return json(404, { error: "not stubbed" });
  });
  return calls;
}

const signedIn = (page: Page, token: string) =>
  page.addInitScript((value) => sessionStorage.setItem("atlas.e2e.token", value), token);

const ownershipPanel = (page: Page) => page.getByRole("complementary", { name: "Ownership" });

async function openOwnership(page: Page) {
  await page.getByRole("button", { name: "root" }).click();
  await page
    .getByRole("complementary", { name: "My markers" })
    .getByRole("button", { name: "Ownership" })
    .click();
  await expect(ownershipPanel(page)).toBeVisible();
}

test.describe("Ownership review for admins", () => {
  test("Scenario: An admin opens the panel", async ({ page }) => {
    await signedIn(page, "root");
    const calls = await stubApi(page, true);
    await page.goto("/?map=5/0.3/32.5");
    await openOwnership(page);
    await expect(page).toHaveURL(/panel=ownership/);
    await expect(ownershipPanel(page)).toContainText("4 of 4 sites");
    const kampala = ownershipPanel(page).getByRole("listitem").filter({ hasText: "Kampala" });
    await expect(kampala).toContainText("Owner: jdoe · Editors: asmith");
    await expect(
      ownershipPanel(page).getByRole("listitem").filter({ hasText: "Quiet Hidden Site" }),
    ).toContainText("Hidden");
    // Opening the panel looks up nobody.
    expect(calls.accounts).toEqual([]);
  });

  test("Scenario: People who aren't admins don't see it", async ({ page }) => {
    await signedIn(page, "jdoe");
    const calls = await stubApi(page, false);
    await page.goto("/?panel=ownership");
    // Scenario: The address is ignored for someone who isn't an admin.
    await expect(ownershipPanel(page)).toHaveCount(0);
    await page.getByRole("button", { name: "jdoe" }).click();
    const mine = page.getByRole("complementary", { name: "My markers" });
    await expect(mine).toBeVisible();
    await expect(mine.getByRole("button", { name: "Ownership" })).toHaveCount(0);
    // Opening a marker as someone who isn't an admin shows no ownership, and asks for none.
    await page.goto(`/?marker=${ids.kampala}&map=8/0.3/32.5`);
    await expect(page.getByRole("complementary", { name: /Details for/ })).toBeVisible();
    await expect(page.getByText(/^Owner:/)).toHaveCount(0);
    expect(calls.ownership).toBe(0);
  });

  test("opens from the address for an admin", async ({ page }) => {
    await signedIn(page, "root");
    await stubApi(page, true);
    await page.goto("/?panel=ownership");
    await expect(ownershipPanel(page)).toContainText("4 of 4 sites");
  });

  test("Scenario: Opening an active marker and coming back", async ({ page }) => {
    await signedIn(page, "root");
    await stubApi(page, true);
    await page.goto("/?map=5/0.3/32.5");
    await openOwnership(page);
    await ownershipPanel(page).getByLabel("Search by site or OpenMRS ID").fill("jdoe");
    await ownershipPanel(page).getByLabel("Transfer pending").check();
    await expect(ownershipPanel(page)).toContainText("1 of 4 sites");
    await ownershipPanel(page).getByRole("button", { name: "Nairobi Teaching Hospital" }).click();

    const details = page.getByRole("complementary", {
      name: "Details for Nairobi Teaching Hospital",
    });
    await expect(details).toBeVisible();
    // Scenario: An admin opens a marker (ownership in the card).
    await expect(details.getByText(/^Owner:/)).toHaveText("Owner: bkim · Editors: jdoe");
    await expect(details).toContainText("Transfer offered to asmith");

    await details.getByRole("button", { name: "Back to Ownership" }).click();
    await expect(ownershipPanel(page).getByLabel("Search by site or OpenMRS ID")).toHaveValue(
      "jdoe",
    );
    await expect(ownershipPanel(page).getByLabel("Transfer pending")).toBeChecked();
    await expect(
      ownershipPanel(page).getByRole("button", { name: "Nairobi Teaching Hospital" }),
    ).toBeFocused();
  });

  test("Scenario: Opening a hidden marker", async ({ page }) => {
    await signedIn(page, "root");
    await stubApi(page, true);
    await page.goto("/?map=5/0.3/32.5");
    await openOwnership(page);
    await ownershipPanel(page).getByRole("button", { name: "Quiet Hidden Site" }).click();
    await expect(page).toHaveURL(/panel=edit/);
    await expect(page.getByRole("textbox", { name: /^Name/ })).toHaveValue("Quiet Hidden Site");
  });

  test("Scenario: Downloading a filtered list", async ({ page }) => {
    await signedIn(page, "root");
    await stubApi(page, true);
    await page.goto("/?map=5/0.3/32.5");
    await openOwnership(page);
    await ownershipPanel(page).getByLabel("No owner").check();
    await expect(ownershipPanel(page)).toContainText("2 of 4 sites");
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      ownershipPanel(page).getByRole("button", { name: "Download CSV" }).click(),
    ]);
    expect(download.suggestedFilename()).toBe("openmrs-atlas-ownership-2026-11-01.csv");
    const rows = (await readFile(await download.path(), "utf8")).trim().split("\r\n");
    expect(rows[0]).toBe(
      "id,name,country,status,owner,editors,transfer_to,transfer_expires,claims,claimants",
    );
    expect(rows.slice(1)).toEqual([
      `${ids.makerere},Makerere Research Clinic,UG,active,,,,,1,bjones`,
      `${HIDDEN},Quiet Hidden Site,KE,hidden,,,,,0,`,
    ]);
  });

  test("Scenario: Seeing an owner's name", async ({ page }) => {
    await signedIn(page, "root");
    const calls = await stubApi(page, true);
    await page.goto("/?map=5/0.3/32.5");
    await openOwnership(page);
    const kampala = ownershipPanel(page).getByRole("listitem").filter({ hasText: "Kampala" });
    await kampala.getByText("jdoe", { exact: true }).hover();
    await expect(kampala).toContainText("jdoe (Name of jdoe)");
    expect(calls.accounts).toEqual(["jdoe"]);
  });

  test("fetches the list once for the panel and several cards", async ({ page }) => {
    await signedIn(page, "root");
    const calls = await stubApi(page, true);
    await page.goto("/?map=5/0.3/32.5");
    await openOwnership(page);
    await ownershipPanel(page).getByRole("button", { name: "Makerere Research Clinic" }).click();
    const makerere = page.getByRole("complementary", {
      name: "Details for Makerere Research Clinic",
    });
    // Scenario: A marker with no owner.
    await expect(makerere.getByText(/^Owner:/)).toHaveText("Owner: none");
    await makerere.getByRole("button", { name: "Back to Ownership" }).click();
    await ownershipPanel(page).getByRole("button", { name: "Kampala Rollout" }).click();
    await expect(
      page.getByRole("complementary", { name: "Details for Kampala Rollout" }).getByText(/^Owner:/),
    ).toHaveText("Owner: jdoe · Editors: asmith");
    expect(calls.ownership).toBe(1);
  });

  test("Scenario: Approving a claim updates the panel", async ({ page }) => {
    await signedIn(page, "root");
    const calls = await stubApi(page, true);
    await page.goto("/?map=5/0.3/32.5");
    await openOwnership(page);
    await ownershipPanel(page).getByLabel("Has claims").check();
    await ownershipPanel(page).getByRole("button", { name: "Makerere Research Clinic" }).click();
    const details = page.getByRole("complementary", {
      name: "Details for Makerere Research Clinic",
    });
    await expect(details.getByText(/^Owner:/)).toHaveText("Owner: none");
    await details.getByRole("button", { name: "Approve bjones's claim" }).click();
    // The card shows the new owner without a reload.
    await expect(details.getByText(/^Owner:/)).toHaveText("Owner: bjones");
    await details.getByRole("button", { name: "Back to Ownership" }).click();
    await expect(ownershipPanel(page)).toContainText("0 of 4 sites");
    await ownershipPanel(page).getByLabel("Has claims").uncheck();
    await expect(
      ownershipPanel(page).getByRole("listitem").filter({ hasText: "Makerere" }),
    ).toContainText("Owner: bjones");
    // Fetched again after the change (once per refresh of who is signed in).
    expect(calls.ownership).toBeGreaterThan(1);
  });
});

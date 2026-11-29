import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Page } from "@playwright/test";
import { STATIC_DIR, expect, ids, test } from "./fixtures.ts";

/** The Contact form and its confirmation page (specs/contact-relay). The service is stubbed. */

const openKampala = `/?marker=${ids.kampala}&map=6/0.3476/32.5825`;

/** Serves the map's data with Kampala accepting messages, or not. */
async function kampalaContact(page: Page, on: boolean) {
  await page.route("**/e2e/atlas.json", async (route) => {
    const snapshot = JSON.parse(await readFile(resolve(STATIC_DIR, "atlas.json"), "utf8")) as {
      markers: Record<string, unknown>[];
    };
    for (const marker of snapshot.markers) {
      if (marker.id === ids.kampala) {
        if (on) marker.contact = true;
        else delete marker.contact;
      }
    }
    await route.fulfill({ contentType: "application/json", body: JSON.stringify(snapshot) });
  });
}

interface Sent {
  path: string;
  auth?: string;
  body: Record<string, unknown>;
}

/** Stubs the service: the signed-in basics, and the contact routes' answers. */
async function stubApi(page: Page, answers: Record<string, { status: number; body: unknown }>) {
  const sent: Sent[] = [];
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api/, "");
    const reply = (status: number, body: unknown) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (path === "/me") {
      return reply(200, {
        username: "ana",
        admin: false,
        email: "ana@example.org",
        markers: [],
        offers: [],
        claimable: [],
        claims: [],
        reminders: true,
      });
    }
    if (path === "/me/confirm-recent") return reply(200, { confirmed: [], publish: false });
    if (path.startsWith("/contact/")) {
      sent.push({
        path,
        auth: request.headers().authorization,
        body: (request.postDataJSON() ?? {}) as Record<string, unknown>,
      });
      const answer = answers[path.slice("/contact/".length)] ?? answers["*"];
      if (answer) return reply(answer.status, answer.body);
    }
    return reply(404, { error: "not stubbed" });
  });
  return sent;
}

test.describe("Contact from the marker details", () => {
  test("a marker that doesn't accept messages has no Contact button", async ({ page }) => {
    await kampalaContact(page, false);
    await page.goto(openKampala);
    await expect(page.getByRole("button", { name: "Share", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Contact" })).toHaveCount(0);
  });

  test("Scenario: Anonymous visitor opens the form, and sends", async ({ page }) => {
    await kampalaContact(page, true);
    const sent = await stubApi(page, {
      [ids.kampala]: { status: 200, body: { state: "confirm" } },
    });
    await page.goto(openKampala);
    await page.getByRole("button", { name: "Contact" }).click();
    const dialog = page.getByRole("dialog", { name: "Contact Kampala Rollout" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("We'll email you a link to confirm your address")).toBeVisible();
    await dialog.getByLabel("Your name").fill("Visitor");
    await dialog.getByLabel("Your email address").fill("visitor@example.org");
    await dialog.getByLabel("Message").fill("Hello, how is the rollout going?");
    await expect(dialog.getByText("32 of 2,000 characters")).toBeVisible();
    await dialog.getByRole("button", { name: "Send" }).click();
    await expect(dialog.getByText("Check your email.")).toBeVisible();
    await expect(dialog.getByText("visitor@example.org")).toBeVisible();
    expect(sent).toEqual([
      {
        path: `/contact/${ids.kampala}`,
        auth: undefined,
        body: {
          name: "Visitor",
          email: "visitor@example.org",
          message: "Hello, how is the rollout going?",
        },
      },
    ]);
  });

  test("Scenario: Signed-in visitor opens the form, and sends", async ({ page }) => {
    await kampalaContact(page, true);
    const sent = await stubApi(page, { [ids.kampala]: { status: 200, body: { state: "sent" } } });
    await page.addInitScript(() => sessionStorage.setItem("atlas.e2e.token", "ana"));
    await page.goto(openKampala);
    await page.getByRole("button", { name: "Contact" }).click();
    const dialog = page.getByRole("dialog", { name: "Contact Kampala Rollout" });
    await expect(dialog.getByLabel("Your name")).toHaveValue("ana");
    await expect(dialog.getByLabel("Your email address")).toHaveCount(0);
    await expect(
      dialog.getByText("Replies will go to the email on your OpenMRS ID."),
    ).toBeVisible();
    await dialog.getByLabel("Message").fill("Hello from a signed-in person.");
    await dialog.getByRole("button", { name: "Send" }).click();
    await expect(dialog.getByText("Message sent.")).toBeVisible();
    expect(sent[0]!.auth).toBe("Bearer ana");
    expect(sent[0]!.body).toEqual({ name: "ana", message: "Hello from a signed-in person." });
  });

  test("Scenario: Unlisted visitor on staging", async ({ page }) => {
    await kampalaContact(page, true);
    await stubApi(page, { [ids.kampala]: { status: 200, body: { state: "withheld" } } });
    await page.goto(openKampala);
    await page.getByRole("button", { name: "Contact" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Your name").fill("Visitor");
    await dialog.getByLabel("Your email address").fill("visitor@example.org");
    await dialog.getByLabel("Message").fill("Hello, how is the rollout going?");
    await dialog.getByRole("button", { name: "Send" }).click();
    await expect(dialog.getByText("Nothing was emailed.")).toBeVisible();
    await expect(dialog.getByText("your address isn't on it", { exact: false })).toBeVisible();
    await expect(dialog.getByText("Check your email.")).toHaveCount(0);
  });

  test("shows the service's reasons beside the fields, keeping what was typed", async ({
    page,
  }) => {
    await kampalaContact(page, true);
    await stubApi(page, {
      [ids.kampala]: {
        status: 422,
        body: {
          error: "Please check the form.",
          errors: [{ field: "message", reason: "Your message must be at least 10 characters." }],
        },
      },
    });
    await page.goto(openKampala);
    await page.getByRole("button", { name: "Contact" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Message").fill("hi");
    await dialog.getByRole("button", { name: "Send" }).click();
    await expect(dialog.getByText("Your message must be at least 10 characters.")).toBeVisible();
    await expect(dialog.getByLabel("Message")).toHaveValue("hi");
  });

  test("Escape closes the form and returns to the details", async ({ page }) => {
    await kampalaContact(page, true);
    await page.goto(openKampala);
    await page.getByRole("button", { name: "Contact" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Kampala Rollout" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Contact" })).toBeFocused();
  });
});

test.describe("Confirming an address: the emailed link's page", () => {
  const view = {
    state: "ready",
    marker: { id: ids.kampala, name: "Kampala Rollout" },
    name: "Visitor",
    message: "Hello,\nhow is the rollout going?",
  };

  test("Scenario: Link opened by a mail scanner: opening sends nothing", async ({ page }) => {
    const sent = await stubApi(page, { view: { status: 200, body: view } });
    await page.goto("/message.html#tok");
    await expect(
      page.getByRole("heading", { name: "Send your message to Kampala Rollout?" }),
    ).toBeVisible();
    await expect(page.getByText("how is the rollout going?")).toBeVisible();
    expect(sent.map((s) => s.path)).toEqual(["/contact/view"]);
    expect(sent[0]!.body).toEqual({ token: "tok" });
  });

  test("Scenario: Confirmed in time", async ({ page }) => {
    const sent = await stubApi(page, {
      view: { status: 200, body: view },
      send: { status: 200, body: { state: "sent" } },
    });
    await page.goto("/message.html#tok");
    await page.getByRole("button", { name: "Send my message" }).click();
    await expect(page.getByRole("heading", { name: "Message sent" })).toBeVisible();
    expect(sent.map((s) => s.path)).toEqual(["/contact/view", "/contact/send"]);
    expect(sent.every((s) => s.auth === undefined)).toBe(true);
  });

  test("Scenario: Unlisted recipient on staging, after confirming", async ({ page }) => {
    await stubApi(page, {
      view: { status: 200, body: view },
      send: { status: 200, body: { state: "withheld" } },
    });
    await page.goto("/message.html#tok");
    await page.getByRole("button", { name: "Send my message" }).click();
    await expect(
      page.getByRole("heading", { name: "Your message wasn't delivered" }),
    ).toBeVisible();
  });

  test("Scenario: Too late", async ({ page }) => {
    await stubApi(page, {
      view: { status: 200, body: { state: "expired", marker: view.marker } },
    });
    await page.goto("/message.html#tok");
    await expect(page.getByRole("heading", { name: "This link has expired" })).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Open Kampala Rollout on the map" }),
    ).toHaveAttribute("href", `/?marker=${ids.kampala}`);
  });

  test("Scenario: Used twice", async ({ page }) => {
    await stubApi(page, { view: { status: 200, body: { ...view, state: "already" } } });
    await page.goto("/message.html#tok");
    await expect(page.getByRole("heading", { name: "Already sent" })).toBeVisible();
  });

  test("a link with no token isn't valid", async ({ page }) => {
    await page.goto("/message.html");
    await expect(page.getByRole("heading", { name: "This link isn't valid" })).toBeVisible();
  });
});

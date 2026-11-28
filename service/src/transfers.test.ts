// specs/marker-ownership, "Transfer emails", and specs/email-delivery for how they're sent.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Account, Accounts } from "./accounts.ts";
import { createApp } from "./app.ts";
import type { TransferNotice } from "./edits/index.ts";
import type { Email, Mailer } from "./mailer.ts";
import { FakeBucket, FakeSheet, ID, NOW, testPerson } from "./testing.ts";
import { renderTransferEmail, sendTransferEmail } from "./transfer-mail.ts";

const SITE = "https://atlas.example.org";
const POSTSCRIPT =
  "P.S. If you want to avoid clicking on links in email, you can go to the OpenMRS Atlas in your browser at atlas.example.org and sign in with your OpenMRS ID.";

const USERS: Record<string, Account> = {
  jdoe: { username: "jdoe", name: "Jane Doe", email: "jane@example.org", enabled: true },
  asmith: { username: "asmith", name: "Al Smith", email: "al@example.org", enabled: true },
  bjones: { username: "bjones", name: "Bo Jones", email: "bo@example.org", enabled: true },
  cnomail: { username: "cnomail", name: "No Mail", enabled: true },
};

const accounts: Accounts = {
  lookup: async (username) => USERS[username],
  check: async (username) => USERS[username]?.enabled === true,
  search: async () => [],
};

class SpyMailer implements Mailer {
  sent: Email[] = [];
  failing = false;
  async send(email: Email) {
    this.sent.push(email);
    if (this.failing) throw new Error("mandrill timed out");
    return { status: "sent" as const };
  }
}

const offered: TransferNotice = {
  kind: "offered",
  to: "bjones",
  other: "jdoe",
  marker_id: ID,
  name: "Clinic <One> & Co",
  expires_at: "2026-12-28T12:00:00.000Z",
};

describe("renderTransferEmail", () => {
  it("offered: who offered which marker, how to answer, when it expires", () => {
    const email = renderTransferEmail(offered, SITE);
    expect(email.subject).toBe("jdoe offered you ownership of Clinic <One> & Co");
    expect(email.text).toContain("jdoe has offered you ownership of Clinic <One> & Co");
    expect(email.text).toContain("accept or decline the offer in My markers");
    expect(email.text).toContain("The offer expires on 28 December 2026.");
    expect(email.text).toContain(`Open My markers: ${SITE}/?panel=mine`);
    expect(email.text).toContain(POSTSCRIPT);
    // Names are escaped in the HTML.
    expect(email.html).toContain("<strong>Clinic &lt;One&gt; &amp; Co</strong>");
    expect(email.html).not.toContain("<One>");
    expect(email.html).toContain(`href="${SITE}/?panel=mine"`);
  });

  it("accepted: the previous owner stays on as an editor", () => {
    const email = renderTransferEmail(
      { kind: "accepted", to: "jdoe", other: "bjones", marker_id: ID, name: "Clinic One" },
      SITE,
    );
    expect(email.subject).toBe("bjones accepted ownership of Clinic One");
    expect(email.text).toContain("bjones accepted your offer and now owns Clinic One");
    expect(email.text).toContain("You stay on as an editor");
    expect(email.text).toContain(`See it on the map: ${SITE}/?marker=${ID}`);
    expect(email.text).toContain(POSTSCRIPT);
  });

  it("declined: the owner is still the owner", () => {
    const email = renderTransferEmail(
      { kind: "declined", to: "jdoe", other: "bjones", marker_id: ID, name: "Clinic One" },
      SITE,
    );
    expect(email.subject).toBe("bjones declined ownership of Clinic One");
    expect(email.text).toContain("You are still its owner.");
    expect(email.html).toContain("You are still its owner.");
  });
});

describe("sendTransferEmail", () => {
  let logs: string[];
  beforeEach(() => {
    logs = [];
    vi.spyOn(console, "error").mockImplementation((line: string) => logs.push(line));
  });
  afterEach(() => vi.restoreAllMocks());

  it("Scenario: No email address: nothing sent, and the log names neither address nor user", async () => {
    const mailer = new SpyMailer();
    await sendTransferEmail({ mailer, siteUrl: SITE }, accounts, { ...offered, to: "cnomail" });
    expect(mailer.sent).toEqual([]);
    expect(JSON.parse(logs[0]!)).toEqual({
      event: "transfer-email-no-email",
      kind: "offered",
      marker: ID,
    });
    expect(logs.join("")).not.toMatch(/cnomail|jdoe|@/);
  });

  it("logs a failed send and doesn't throw", async () => {
    const mailer = new SpyMailer();
    mailer.failing = true;
    await expect(
      sendTransferEmail({ mailer, siteUrl: SITE }, accounts, offered),
    ).resolves.toBeUndefined();
    expect(JSON.parse(logs[0]!)).toMatchObject({ event: "transfer-email-failed", kind: "offered" });
    expect(logs.join("")).not.toMatch(/bo@example|jane@example/);
  });
});

describe("Transfer emails from the routes", () => {
  let sheet: FakeSheet;
  let mailer: SpyMailer;
  let app: ReturnType<typeof createApp>;
  beforeEach(() => {
    sheet = new FakeSheet();
    mailer = new SpyMailer();
    app = createApp({
      siteUrl: SITE,
      sheet,
      snapshots: new FakeBucket(),
      auth: { publishSecret: "s" },
      now: () => NOW,
      editing: {
        store: sheet,
        verifyPerson: async (token) => testPerson(token, NOW),
        logos: {
          publicPrefix: "https://bucket.example/",
          listLogos: async () => [],
          removeLogos: async () => {},
          saveLogo: async (name) => name,
        },
      },
      accounts,
      notices: { mailer, siteUrl: SITE, sheetUrl: "https://docs.google.com/x" },
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  const call = (who: string, method: string, path: string, body?: unknown) =>
    app.request(`/api${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${who}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  const offer = (who = "jdoe", to = "bjones") =>
    call(who, "POST", `/markers/${ID}/transfer`, { username: to });
  const name = () => String(sheet.marker("name"));

  it("Scenario: Offer made: emails the person it's offered to", async () => {
    const res = await offer();
    expect(res.status).toBe(200);
    expect(await res.json()).not.toHaveProperty("transfer");
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]).toMatchObject({
      to: "bo@example.org",
      kind: "transfer-offer",
      markers: [ID],
      subject: `jdoe offered you ownership of ${name()}`,
    });
  });

  it("Scenario: Offer accepted: emails the previous owner only", async () => {
    await offer();
    mailer.sent = [];
    const res = await call("bjones", "POST", `/markers/${ID}/transfer/accept`);
    expect(res.status).toBe(200);
    expect(await res.json()).not.toHaveProperty("transfer");
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]).toMatchObject({
      to: "jane@example.org",
      kind: "transfer-accepted",
      subject: `bjones accepted ownership of ${name()}`,
    });
  });

  it("Scenario: Offer declined: emails the owner", async () => {
    await offer();
    mailer.sent = [];
    const res = await call("bjones", "POST", `/markers/${ID}/transfer/decline`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]).toMatchObject({ to: "jane@example.org", kind: "transfer-declined" });
  });

  it("Scenario: Offer cancelled: nobody is emailed", async () => {
    await offer();
    mailer.sent = [];
    expect((await call("jdoe", "DELETE", `/markers/${ID}/transfer`)).status).toBe(200);
    expect(mailer.sent).toEqual([]);
  });

  it("Scenario: Offer made by an admin: the email names the owner", async () => {
    expect((await offer("admin:root")).status).toBe(200);
    expect(mailer.sent[0]).toMatchObject({
      to: "bo@example.org",
      subject: `jdoe offered you ownership of ${name()}`,
    });
    mailer.sent = [];
    await call("bjones", "POST", `/markers/${ID}/transfer/decline`);
    expect(mailer.sent[0]).toMatchObject({ to: "jane@example.org", kind: "transfer-declined" });
  });

  it("Scenario: No email address: the transfer goes ahead", async () => {
    expect((await offer("jdoe", "cnomail")).status).toBe(200);
    expect(mailer.sent).toEqual([]);
    expect((await call("cnomail", "POST", `/markers/${ID}/transfer/accept`)).status).toBe(200);
    expect(sheet.priv("owner")).toBe("cnomail");
  });

  it("Scenario: Transfer accepted while Mandrill is slow: the accept still succeeds", async () => {
    await offer();
    mailer.sent = [];
    mailer.failing = true;
    const res = await call("bjones", "POST", `/markers/${ID}/transfer/accept`);
    expect(res.status).toBe(200);
    expect(sheet.priv("owner")).toBe("bjones");
    expect(mailer.sent).toHaveLength(1);
  });
});

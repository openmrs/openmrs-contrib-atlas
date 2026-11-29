import { beforeEach, describe, expect, it } from "vitest";
import { createApp, type AppDeps } from "./app.ts";
import { linkSigner } from "./links.ts";
import type { Email, Mailer, SendResult } from "./mailer.ts";
import { FakeBucket, FakeSheet, ID, NOW, SECRET_EMAIL } from "./testing.ts";

/** Specs: contact-relay. */

const signer = linkSigner("k".repeat(43));
const SITE = "https://atlas.example.org";

class SpyMailer implements Mailer {
  sent: Email[] = [];
  result: SendResult = { status: "sent" };
  async send(email: Email) {
    this.sent.push(email);
    return this.result;
  }
  of(kind: Email["kind"]) {
    return this.sent.filter((e) => e.kind === kind);
  }
}

let sheet: FakeSheet;
let mailer: SpyMailer;
let now: Date;
let app: ReturnType<typeof createApp>;
/** Every response body, to check none gives away an address. */
let seen: string[];

function build(overrides: Partial<AppDeps> = {}) {
  return createApp({
    siteUrl: SITE,
    sheet,
    snapshots: new FakeBucket(),
    auth: { publishSecret: "publish-secret" },
    now: () => now,
    editing: {
      store: sheet,
      verifyPerson: async (token) => {
        const [kind, username] = token.split(":");
        if (kind !== "person" && kind !== "admin" && kind !== "noemail") return undefined;
        return {
          username: username!,
          admin: kind === "admin",
          signedInAt: now.getTime(),
          ...(kind === "noemail" ? {} : { email: `${username}@own-token.example` }),
        };
      },
      logos: {
        publicPrefix: "https://bucket.example/",
        listLogos: async () => [],
        removeLogos: async () => {},
        saveLogo: async (name) => name,
      },
    },
    reminders: { mailer, signer },
    ...overrides,
  });
}

beforeEach(() => {
  sheet = new FakeSheet();
  sheet.setMarker("contact", "yes");
  mailer = new SpyMailer();
  now = NOW;
  seen = [];
  app = build();
});

async function call(who: string | undefined, path: string, body: unknown, target = app) {
  const res = await target.request(`/api/contact${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(who ? { Authorization: `Bearer ${who}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  seen.push(text);
  return { status: res.status, body: JSON.parse(text) as Record<string, unknown> };
}

const MESSAGE = { name: "Ana", message: "Hello, could we talk about your rollout?" };
const send = (who = "person:ana", body: object = MESSAGE) => call(who, `/${ID}`, body);
const ask = (email = "visitor@example.org", body: object = MESSAGE) =>
  call(undefined, `/${ID}`, { ...body, email });
const messages = () => sheet.tabs.messages!.slice(1);
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);

/** The token from the last confirmation email's link. */
function emailedToken() {
  const link = /https:\S+\/message#(\S+)/.exec(mailer.of("contact-confirm").at(-1)!.text);
  return link![1]!;
}

describe("Contact only where it is turned on", () => {
  it("Scenario: Migrated marker with a contact email", async () => {
    sheet.setMarker("contact", "");
    const res = await send();
    expect(res.status).toBe(409);
    expect(res.body.error).toBe("This site isn't taking messages right now.");
    expect(mailer.sent).toEqual([]);
  });

  it("Scenario: Turned on in the sheet without an address", async () => {
    sheet.tabs.private![1]![4] = "";
    const res = await send();
    expect(res.status).toBe(409);
    expect(res.body.error).toBe("This site isn't taking messages right now.");
    expect(mailer.sent).toEqual([]);
  });

  it("refuses a hidden marker, as for one that isn't there", async () => {
    sheet.setMarker("status", "hidden");
    expect((await send()).status).toBe(404);
    expect((await call("person:ana", "/nope", MESSAGE)).status).toBe(404);
  });

  it("Scenario: Closed site still takes messages", async () => {
    sheet.setMarker("status", "closed");
    expect((await send()).body).toEqual({ state: "sent" });
  });
});

describe("Signed-in senders", () => {
  it("Scenario: Signed-in send", async () => {
    const res = await send();
    expect(res).toEqual({ status: 200, body: { state: "sent" } });
    const [email] = mailer.sent;
    expect(email).toMatchObject({
      to: SECRET_EMAIL,
      replyTo: "ana@own-token.example",
      kind: "contact-message",
      markers: [ID],
      subject: "Message about Clinic from the OpenMRS Atlas",
    });
    expect(email!.text.startsWith("Ana (OpenMRS ID: ana) wrote:")).toBe(true);
    expect(messages()).toEqual([[ID, NOW.toISOString(), "ana", "sent"]]);
  });

  it("answers 401 for a token that doesn't verify, rather than sending anonymously", async () => {
    expect((await send("expired-token")).status).toBe(401);
    expect(mailer.sent).toEqual([]);
  });

  it("asks someone whose OpenMRS ID has no email to confirm an address instead", async () => {
    const res = await send("noemail:bo");
    expect(res.status).toBe(422);
    expect(res.body.error).toContain("no email address");
    expect(mailer.sent).toEqual([]);
  });

  it("Scenario: Message too long", async () => {
    const res = await send(undefined, { ...MESSAGE, message: "x".repeat(2001) });
    expect(res.status).toBe(422);
    expect(res.body.errors).toEqual([
      { field: "message", reason: "Your message must be 2,000 characters or fewer." },
    ]);
  });

  it("Scenario: Hidden field filled", async () => {
    const res = await send("person:ana", { ...MESSAGE, website: "https://spam.example" });
    expect(res.body).toEqual({ state: "sent" });
    expect(mailer.sent).toEqual([]);
    expect(messages()).toEqual([[ID, NOW.toISOString(), "ana", "trapped"]]);
  });

  it("Scenario: Unlisted recipient on staging", async () => {
    mailer.result = { status: "withheld" };
    expect((await send()).body).toEqual({ state: "withheld" });
    expect(messages()[0]![3]).toBe("withheld");
    // Nothing went, so nothing counts against the day's limits.
    mailer.result = { status: "sent" };
    for (let i = 0; i < 10; i++) expect((await send()).status).toBe(200);
  });

  it("gives the day's uses back when the email fails", async () => {
    mailer.result = { status: "failed", message: "down" };
    for (let i = 0; i < 10; i++) expect((await send()).status).toBe(502);
    expect(messages().every((row) => row[3] === "failed")).toBe(true);
    mailer.result = { status: "sent" };
    expect((await send()).status).toBe(200);
  });
});

describe("Confirming an address", () => {
  it("Scenario: Confirmed in time, and Link opened by a mail scanner", async () => {
    expect((await ask()).body).toEqual({ state: "confirm" });
    const [confirm] = mailer.sent;
    expect(confirm).toMatchObject({ to: "visitor@example.org", kind: "contact-confirm" });
    expect(confirm!.text).toContain(`${SITE}/message#`);
    expect(mailer.of("contact-message")).toEqual([]);

    now = later(3);
    const token = emailedToken();
    // Opening the page only views: a scanner that never presses the button sends nothing.
    const view = await call(undefined, "/view", { token });
    expect(view.body).toEqual({
      state: "ready",
      marker: { id: ID, name: "Clinic" },
      name: "Ana",
      message: MESSAGE.message,
    });
    expect(mailer.of("contact-message")).toEqual([]);

    expect((await call(undefined, "/send", { token })).body).toEqual({ state: "sent" });
    const [relayed] = mailer.of("contact-message");
    expect(relayed).toMatchObject({ to: SECRET_EMAIL, replyTo: "visitor@example.org" });
    expect(relayed!.text).toContain("confirmed their email address by opening a link");
    expect(messages()).toEqual([[ID, later(3).toISOString(), "", "sent"]]);
  });

  it("Scenario: Unlisted visitor on staging", async () => {
    mailer.result = { status: "withheld" };
    expect((await ask()).body).toEqual({ state: "withheld" });
    // No link went out, so no pending message, and the address keeps its 3 a day.
    mailer.result = { status: "sent" };
    for (let i = 0; i < 3; i++) expect((await ask()).body).toEqual({ state: "confirm" });
  });

  it("reports a relayed message held back after confirming", async () => {
    await ask();
    mailer.result = { status: "withheld" };
    expect((await call(undefined, "/send", { token: emailedToken() })).body).toEqual({
      state: "withheld",
    });
  });

  it("Scenario: Too late", async () => {
    await ask();
    now = later(11);
    const token = emailedToken();
    expect((await call(undefined, "/view", { token })).body).toEqual({
      state: "expired",
      marker: { id: ID, name: "Clinic" },
    });
    expect((await call(undefined, "/send", { token })).body).toEqual({ state: "expired" });
    expect(mailer.of("contact-message")).toEqual([]);
  });

  it("Scenario: Used twice", async () => {
    await ask();
    const token = emailedToken();
    await call(undefined, "/send", { token });
    expect((await call(undefined, "/send", { token })).body).toEqual({ state: "already" });
    expect((await call(undefined, "/view", { token })).body.state).toBe("already");
    expect(mailer.of("contact-message")).toHaveLength(1);
  });

  it("forgets pending messages on a restart, saying the link expired", async () => {
    await ask();
    const token = emailedToken();
    const restarted = build();
    expect((await call(undefined, "/send", { token }, restarted)).body).toEqual({
      state: "expired",
    });
    expect(mailer.of("contact-message")).toEqual([]);
  });

  it("refuses forged tokens and reminder tokens", async () => {
    expect((await call(undefined, "/view", { token: "forged.token" })).status).toBe(400);
    const reminder = signer.unsubscribe("jdoe", NOW);
    expect((await call(undefined, "/send", { token: reminder })).status).toBe(400);
  });

  it("needs a real-looking email from a visitor", async () => {
    const res = await ask("not-an-address");
    expect(res.status).toBe(422);
    expect(mailer.sent).toEqual([]);
  });
});

describe("Limits on sending", () => {
  it("Scenario: Confirmation flood", async () => {
    for (let i = 0; i < 3; i++) expect((await ask("Victim@Example.org")).status).toBe(200);
    const res = await ask("victim@example.org");
    expect(res.status).toBe(429);
    expect(res.body.error).toContain("Try again tomorrow");
    expect(mailer.of("contact-confirm")).toHaveLength(3);
    // A new UTC day starts the count again.
    now = new Date("2026-11-04T00:00:01Z");
    expect((await ask("victim@example.org")).status).toBe(200);
  });

  it("Scenario: Busy marker", async () => {
    for (let i = 0; i < 20; i++) expect((await send(`person:p${i}`)).status).toBe(200);
    const res = await send("person:p20");
    expect(res.status).toBe(429);
    expect(res.body.error).toBe("This site has had a lot of messages today. Try again tomorrow.");
    expect(messages().at(-1)).toEqual([ID, NOW.toISOString(), "p20", "limited"]);
  });

  it("limits a signed-in person to 10 messages a day", async () => {
    for (let i = 0; i < 10; i++) expect((await send()).status).toBe(200);
    expect((await send()).status).toBe(429);
  });
});

describe("Addresses stay hidden", () => {
  it("Scenario: Sender learns nothing", async () => {
    await send();
    await ask();
    const token = emailedToken();
    await call(undefined, "/view", { token });
    await call(undefined, "/send", { token });
    await send("person:ana", { ...MESSAGE, message: "x" });
    for (const body of seen) {
      expect(body).not.toContain(SECRET_EMAIL);
      expect(body).not.toContain("J Doe");
    }
  });

  it("keeps addresses, names and messages out of the messages tab", () => {
    return send().then(() => {
      const rows = JSON.stringify(messages());
      expect(rows).not.toContain("@");
      expect(rows).not.toContain("Ana");
      expect(rows).not.toContain("rollout");
    });
  });
});

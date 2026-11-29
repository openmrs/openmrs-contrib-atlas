import { createHash, randomUUID } from "node:crypto";
import {
  checkMessage,
  type FieldError,
  type MessageResult,
  type Person,
} from "@openmrs-atlas/shared";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { renderContactConfirm, renderContactMessage, type RelayedMessage } from "./contact-mail.ts";
import type { EditStore, MarkerEditor } from "./edits/index.ts";
import type { PersonVerifier } from "./keycloak.ts";
import { DailyLimit, MinuteLimit } from "./limits.ts";
import type { LinkSigner } from "./links.ts";
import type { Mailer, SendResult } from "./mailer.ts";
import type { WriteQueue } from "./queue.ts";

/**
 * The contact relay (specs/contact-relay): visitors write to a marker that accepts messages, and
 * the Atlas emails its contact address with Reply-To set to the sender. Neither address is ever
 * in a response or a log. A signed-in person's message goes at once; anyone else confirms their
 * address with an emailed link first, and their message waits here, in memory, for 10 minutes.
 *
 * Mounted ahead of /api's sign-in check, since visitors needn't sign in. A token that is sent
 * but doesn't verify is a 401, so the page renews the session rather than quietly sending as
 * an anonymous visitor.
 */

export const LIMITS = {
  perPerson: 10,
  confirmationsPerAddress: 3,
  perMarker: 20,
  confirmationsPerHour: 100,
} as const;

/** Most messages waiting for confirmation at once; the hourly cap keeps it far below this. */
const MAX_PENDING = 1000;

export interface ContactDeps {
  /** Must be constructed without `Accounts`: nothing here looks up an OpenMRS account. */
  editor: MarkerEditor;
  store: EditStore;
  queue: WriteQueue;
  mailer: Mailer;
  signer: LinkSigner;
  verifyPerson: PersonVerifier;
  siteUrl: string;
  now: () => Date;
}

interface Pending {
  marker: string;
  name: string;
  email: string;
  message: string;
  expires: number;
  /** Set once delivered (or while delivering), so a second press sends nothing. */
  sent?: boolean;
}

const UNAVAILABLE = "This site isn't taking messages right now.";
const BUSY_MARKER = "This site has had a lot of messages today. Try again tomorrow.";

/** Limits are kept by address without holding the address itself. */
const addressKey = (email: string) =>
  createHash("sha256").update(email.trim().toLowerCase()).digest("hex");

export function createContact(deps: ContactDeps) {
  const app = new Hono();
  const pending = new Map<string, Pending>();
  const perPerson = new DailyLimit(LIMITS.perPerson);
  const confirmations = new DailyLimit(LIMITS.confirmationsPerAddress);
  const perMarker = new DailyLimit(LIMITS.perMarker);
  const hourly = new MinuteLimit(LIMITS.confirmationsPerHour, 3_600_000);

  app.use(async (c, next) => {
    await next();
    c.header("Cache-Control", "no-store");
  });
  app.use(
    bodyLimit({
      maxSize: 16 * 1024,
      onError: (c) => c.json({ error: "That message is too long." }, 413),
    }),
  );

  function sweep(now: number) {
    for (const [id, p] of pending) if (p.expires < now) pending.delete(id);
  }

  /** One row in `messages`: never an address, a name or the message. A failure is only logged. */
  async function record(marker: string, username: string, result: MessageResult) {
    const stamp = deps.now().toISOString();
    console.log(JSON.stringify({ event: "contact", marker, result }));
    try {
      await deps.queue.run(() =>
        deps.store.appendRow("messages", [marker, stamp, username, result]),
      );
    } catch (err) {
      console.error(
        JSON.stringify({ event: "contact-record-failed", marker, message: (err as Error).message }),
      );
    }
  }

  const delivered = (status: SendResult["status"]): MessageResult | undefined =>
    status === "sent" ? "sent" : status === "withheld" ? "withheld" : undefined;

  /**
   * Relays a message to the marker's contact email; the marker's daily use is already taken.
   * Undefined when it failed; `withheld` when an allowlist (staging) held it back.
   */
  async function relay(
    target: { id: string; name: string; email: string },
    message: Omit<RelayedMessage, "markerId" | "markerName">,
    replyTo: string,
  ): Promise<"sent" | "withheld" | undefined> {
    const result = await deps.mailer.send({
      to: target.email,
      replyTo,
      kind: "contact-message",
      markers: [target.id],
      ...renderContactMessage(
        { ...message, markerId: target.id, markerName: target.name },
        deps.siteUrl,
      ),
    });
    const outcome = delivered(result.status);
    await record(target.id, message.username ?? "", outcome ?? "failed");
    return outcome as "sent" | "withheld" | undefined;
  }

  const fieldErrors = (errors: FieldError[]) => ({ error: "Please check the form.", errors });
  const failed = { error: "Your message couldn't be sent. Please try again later." };

  // The confirmation page (specs/contact-relay, "Confirming an address"). Opening it only views.
  app.post("/view", async (c) => {
    const check = await tokenFrom(c);
    if (!check) return c.json({ state: "invalid" }, 400);
    const p = check.ok ? pending.get(check.pending) : undefined;
    // A restart forgets pending messages: say so as for a late link.
    if (!check.ok || !p) {
      const marker = await deps.editor.viewForLink(check.marker);
      return c.json({ state: "expired", marker: marker && { id: marker.id, name: marker.name } });
    }
    const target = await deps.editor.contactFor(p.marker);
    return c.json({
      state: p.sent ? "already" : "ready",
      marker: { id: p.marker, name: target?.name ?? "" },
      name: p.name,
      message: p.message,
    });
  });

  app.post("/send", async (c) => {
    const check = await tokenFrom(c);
    if (!check) return c.json({ state: "invalid" }, 400);
    const now = deps.now();
    const p = check.ok ? pending.get(check.pending) : undefined;
    if (!check.ok || !p) return c.json({ state: "expired" });
    if (p.sent) return c.json({ state: "already" });
    const target = await deps.editor.contactFor(p.marker);
    if (!target?.on || !target.email) return c.json({ state: "unavailable", error: UNAVAILABLE });
    // Checked again after the read: another press may have started sending meanwhile.
    if (p.sent) return c.json({ state: "already" });

    // An address's messages are capped by its 3 confirmation links a day.
    if (!perMarker.take(target.id, now)) {
      await record(target.id, "", "limited");
      return c.json({ state: "limited", error: BUSY_MARKER }, 429);
    }
    p.sent = true;
    const outcome = await relay(target, { senderName: p.name, message: p.message }, p.email);
    if (!outcome) {
      p.sent = false;
      perMarker.giveBack(target.id, now);
      return c.json({ state: "failed", ...failed }, 502);
    }
    // Held back by staging's allowlist: say so, rather than "sent" (specs/contact-relay).
    if (outcome === "withheld") perMarker.giveBack(target.id, now);
    return c.json({ state: outcome });
  });

  app.post("/:id", async (c) => {
    const id = c.req.param("id");
    const now = deps.now();
    sweep(now.getTime());

    const header = c.req.header("Authorization");
    let person: Person | undefined;
    if (header) {
      const token = /^Bearer (.+)$/.exec(header)?.[1];
      person = token ? await deps.verifyPerson(token) : undefined;
      if (!person) return c.json({ error: "Please sign in." }, 401);
    }

    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object")
      return c.json({ error: "That request is not valid." }, 400);
    const str = (v: unknown) => (typeof v === "string" ? v : "");
    const name = str(body.name).trim();
    const message = str(body.message).trim();
    const email = person ? undefined : str(body.email).trim();
    const errors = checkMessage({ name, message, ...(email !== undefined ? { email } : {}) });
    if (errors.length > 0) return c.json(fieldErrors(errors), 422);
    if (person && !person.email) {
      return c.json(
        {
          error:
            "Your OpenMRS ID has no email address for replies. Sign out, and you can confirm an address to send from instead.",
        },
        422,
      );
    }

    const target = await deps.editor.contactFor(id);
    if (!target) return c.json({ error: "This site isn't on the Atlas." }, 404);
    if (!target.on || !target.email) return c.json({ error: UNAVAILABLE }, 409);

    // The hidden field: answer as if all went well, and send nothing.
    if (str(body.website)) {
      await record(id, person?.username ?? "", "trapped");
      return c.json({ state: person ? "sent" : "confirm" });
    }

    if (person) {
      if (!person.admin && !perPerson.take(person.username, now)) {
        return c.json(
          { error: "You've sent all the messages you can today. Try again tomorrow." },
          429,
        );
      }
      if (!perMarker.take(id, now)) {
        if (!person.admin) perPerson.giveBack(person.username, now);
        await record(id, person.username, "limited");
        return c.json({ error: BUSY_MARKER }, 429);
      }
      const outcome = await relay(
        target,
        { senderName: name, username: person.username, message },
        person.email!,
      );
      if (!outcome || outcome === "withheld") {
        if (!person.admin) perPerson.giveBack(person.username, now);
        perMarker.giveBack(id, now);
      }
      if (!outcome) return c.json(failed, 502);
      // Held back by staging's allowlist: say so, rather than "sent" (specs/contact-relay).
      return c.json({ state: outcome });
    }

    // Not signed in: email a link to confirm the address first.
    const key = addressKey(email!);
    if (pending.size >= MAX_PENDING || !hourly.take("all", now)) {
      return c.json({ error: "The Atlas is busy. Please try again in an hour." }, 429);
    }
    if (!confirmations.take(key, now)) {
      return c.json(
        { error: "We've already sent that address several links today. Try again tomorrow." },
        429,
      );
    }
    const pendingId = randomUUID();
    pending.set(pendingId, {
      marker: id,
      name,
      email: email!,
      message,
      expires: now.getTime() + 10 * 60_000,
    });
    const token = deps.signer.contact(pendingId, id, now);
    const link = `${deps.siteUrl.replace(/\/+$/, "")}/message#${token}`;
    const result = await deps.mailer.send({
      to: email!,
      kind: "contact-confirm",
      markers: [id],
      ...renderContactConfirm({ markerName: target.name, link }),
    });
    const outcome = delivered(result.status);
    if (outcome !== "sent") {
      pending.delete(pendingId);
      confirmations.giveBack(key, now);
    }
    if (!outcome) return c.json(failed, 502);
    // Held back by staging's allowlist: no link was sent, so don't say to check for one.
    return c.json({ state: outcome === "withheld" ? "withheld" : "confirm" });
  });

  async function tokenFrom(c: { req: { json: () => Promise<unknown> } }) {
    const body = (await c.req.json().catch(() => null)) as { token?: unknown } | null;
    const check = deps.signer.check(body?.token, deps.now());
    if (!check.ok && check.reason === "invalid") return undefined;
    if (check.payload.purpose !== "contact") return undefined;
    return { ok: check.ok, pending: check.payload.pending, marker: check.payload.marker };
  }

  return app;
}

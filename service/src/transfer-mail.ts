import type { Accounts } from "./accounts.ts";
import type { TransferNotice } from "./edits/index.ts";
import {
  NO_REPLY_TEXT,
  emailLink,
  emailPage,
  signInInsteadHtml,
  signInInsteadText,
} from "./help.ts";
import { escapeHtml } from "./html.ts";
import type { EmailKind } from "./mailer.ts";
import type { NoticeConfig } from "./notices.ts";

/**
 * Transfer email (specs/marker-ownership, "Transfer emails"): told to the person who didn't act
 * when an offer of ownership is made, accepted or declined. It never blocks or undoes the
 * transfer, and no address or username is ever logged.
 */

const site = (siteUrl: string) => siteUrl.replace(/\/+$/, "");
const markerUrl = (siteUrl: string, id: string) =>
  `${site(siteUrl)}/?marker=${encodeURIComponent(id)}`;
/** My markers, where offers are accepted or declined; signing in first if need be. */
const myMarkersUrl = (siteUrl: string) => `${site(siteUrl)}/?panel=mine`;

const expiryFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const KINDS: Record<TransferNotice["kind"], EmailKind> = {
  offered: "transfer-offer",
  accepted: "transfer-accepted",
  declined: "transfer-declined",
};

export function renderTransferEmail(
  notice: TransferNotice,
  siteUrl: string,
): { subject: string; text: string; html: string } {
  const { other, name } = notice;
  const html = (sentences: string[], href: string, label: string) =>
    emailPage([...sentences, emailLink(href, label)], signInInsteadHtml(siteUrl));
  const text = (sentences: string[], href: string, label: string) =>
    [
      ...sentences.flatMap((s) => [s, ""]),
      `${label}: ${href}`,
      "",
      NO_REPLY_TEXT,
      "",
      signInInsteadText(siteUrl),
      "",
    ].join("\n");
  const n = escapeHtml(name);
  const o = escapeHtml(other);

  if (notice.kind === "offered") {
    const expires = notice.expires_at ? expiryFormat.format(new Date(notice.expires_at)) : "";
    const lapse = expires ? ` The offer expires on ${expires}.` : "";
    const url = myMarkersUrl(siteUrl);
    return {
      subject: `${other} offered you ownership of ${name}`,
      text: text(
        [
          `${other} has offered you ownership of ${name} on the OpenMRS Atlas.`,
          `You can accept or decline the offer in My markers once you sign in with your OpenMRS ID.${lapse}`,
        ],
        url,
        "Open My markers",
      ),
      html: html(
        [
          `${o} has offered you ownership of <strong>${n}</strong> on the OpenMRS Atlas.`,
          `You can accept or decline the offer in My markers once you sign in with your OpenMRS ID.${escapeHtml(lapse)}`,
        ],
        url,
        "Open My markers",
      ),
    };
  }

  const url = markerUrl(siteUrl, notice.marker_id);
  if (notice.kind === "accepted") {
    return {
      subject: `${other} accepted ownership of ${name}`,
      text: text(
        [
          `${other} accepted your offer and now owns ${name} on the OpenMRS Atlas.`,
          "You stay on as an editor, so you can still update and confirm it.",
        ],
        url,
        "See it on the map",
      ),
      html: html(
        [
          `${o} accepted your offer and now owns <strong>${n}</strong> on the OpenMRS Atlas.`,
          "You stay on as an editor, so you can still update and confirm it.",
        ],
        url,
        "See it on the map",
      ),
    };
  }
  return {
    subject: `${other} declined ownership of ${name}`,
    text: text(
      [
        `${other} declined your offer of ownership of ${name} on the OpenMRS Atlas.`,
        "You are still its owner. You can offer it to someone else from the marker's edit form.",
      ],
      url,
      "See it on the map",
    ),
    html: html(
      [
        `${o} declined your offer of ownership of <strong>${n}</strong> on the OpenMRS Atlas.`,
        "You are still its owner. You can offer it to someone else from the marker's edit form.",
      ],
      url,
      "See it on the map",
    ),
  };
}

/**
 * Emails the person a transfer concerns. The address comes from Keycloak inside the signed-in
 * request and goes no further than the mailer.
 */
export async function sendTransferEmail(
  config: Pick<NoticeConfig, "mailer" | "siteUrl">,
  accounts: Accounts | undefined,
  notice: TransferNotice,
): Promise<void> {
  const log = (event: string, extra: Record<string, unknown> = {}) =>
    console.error(JSON.stringify({ event, kind: notice.kind, marker: notice.marker_id, ...extra }));
  try {
    const account = accounts ? await accounts.lookup(notice.to) : undefined;
    if (!account?.email) {
      log("transfer-email-no-email");
      return;
    }
    await config.mailer.send({
      to: account.email,
      ...renderTransferEmail(notice, config.siteUrl),
      kind: KINDS[notice.kind],
      markers: [notice.marker_id],
    });
  } catch (err) {
    log("transfer-email-failed", { message: (err as Error).message });
  }
}

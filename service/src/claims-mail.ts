import type { Accounts } from "./accounts.ts";
import type { ClaimDecision } from "./edits/index.ts";
import {
  NO_REPLY_TEXT,
  emailLink,
  emailPage,
  signInInsteadHtml,
  signInInsteadText,
} from "./help.ts";
import type { NoticeConfig } from "./notices.ts";
import { escapeHtml } from "./html.ts";

/**
 * Claim email (specs/marker-claims): the notice to admins when someone claims a marker, and
 * the decision sent to the claimant. Neither ever blocks or undoes the claim or decision, and
 * no address is ever logged.
 */

const markerUrl = (siteUrl: string, id: string) =>
  `${siteUrl.replace(/\/+$/, "")}/?marker=${encodeURIComponent(id)}`;

/** Message text as HTML: escaped, with its line breaks kept. */
const quoted = (message: string) => escapeHtml(message).replace(/\r?\n/g, "<br>");

export interface NewClaim {
  marker_id: string;
  name: string;
  username: string;
  message: string;
  /** The marker's owner, when it has one: they can decide the claim too. */
  owner?: string;
}

export function renderClaimNotice(
  claim: NewClaim,
  config: Pick<NoticeConfig, "siteUrl" | "sheetUrl">,
) {
  const url = markerUrl(config.siteUrl, claim.marker_id);
  const subject = `Claim for ${claim.name} on the OpenMRS Atlas`;
  const text = [
    `${claim.username} has asked to become the owner of ${claim.name} on the OpenMRS Atlas.`,
    "",
    "How they are connected to the site:",
    claim.message,
    "",
    ...(claim.owner
      ? [`This site is owned by ${claim.owner}, who can also decide this claim.`, ""]
      : []),
    `Approve or decline it on the map: ${url}`,
    `The claims tab in the sheet: ${config.sheetUrl}`,
    "",
    NO_REPLY_TEXT,
    "",
  ].join("\n");
  const html = emailPage([
    `${escapeHtml(claim.username)} has asked to become the owner of <strong>${escapeHtml(claim.name)}</strong> on the OpenMRS Atlas.`,
    `How they are connected to the site:<br><em>${quoted(claim.message)}</em>`,
    ...(claim.owner
      ? [`This site is owned by ${escapeHtml(claim.owner)}, who can also decide this claim.`]
      : []),
    `${emailLink(url, "Approve or decline it on the map")} · ${emailLink(config.sheetUrl, "Open the sheet")}`,
  ]);
  return { subject, text, html };
}

/** The email to a marker's owner about a claim on it (specs/marker-claims). */
export function renderOwnerClaimNotice(claim: NewClaim, siteUrl: string) {
  const url = markerUrl(siteUrl, claim.marker_id);
  const subject = `${claim.username} has asked to take over ${claim.name} on the OpenMRS Atlas`;
  const text = [
    `${claim.username} has asked to become the owner of ${claim.name} on the OpenMRS Atlas, which you own.`,
    "The site hasn't been confirmed in over a year, so others can ask to take it over.",
    "",
    "How they are connected to the site:",
    claim.message,
    "",
    "You, or an Atlas admin, can approve or decline the claim. If it is approved, you stay on as an editor.",
    `Approve or decline it on the map: ${url}`,
    "",
    NO_REPLY_TEXT,
    "",
  ].join("\n");
  const html = emailPage([
    `${escapeHtml(claim.username)} has asked to become the owner of <strong>${escapeHtml(claim.name)}</strong> on the OpenMRS Atlas, which you own.`,
    "The site hasn't been confirmed in over a year, so others can ask to take it over.",
    `How they are connected to the site:<br><em>${quoted(claim.message)}</em>`,
    "You, or an Atlas admin, can approve or decline the claim. If it is approved, you stay on as an editor.",
    emailLink(url, "Approve or decline it on the map"),
  ]);
  return { subject, text, html };
}

/**
 * Tells a marker's owner about a claim on it. The address comes from Keycloak inside the
 * claimant's signed-in request and goes no further than the mailer; a disabled account, or one
 * with no email, gets nothing. Failures are logged and swallowed.
 */
export async function sendOwnerClaimNotice(
  config: Pick<NoticeConfig, "mailer" | "siteUrl">,
  accounts: Accounts | undefined,
  claim: NewClaim,
): Promise<void> {
  if (!claim.owner) return;
  const log = (event: string, extra: Record<string, unknown> = {}) =>
    console.error(JSON.stringify({ event, marker: claim.marker_id, ...extra }));
  try {
    const account = accounts ? await accounts.lookup(claim.owner) : undefined;
    if (!account?.enabled || !account.email) {
      log("claim-owner-no-email");
      return;
    }
    await config.mailer.send({
      to: account.email,
      ...renderOwnerClaimNotice(claim, config.siteUrl),
      kind: "claim-owner-notice",
      markers: [claim.marker_id],
    });
  } catch (err) {
    log("claim-owner-notice-failed", { message: (err as Error).message });
  }
}

/** Tells the notice address about a claim; logs and swallows any failure. */
export async function sendClaimNotice(config: NoticeConfig, claim: NewClaim): Promise<void> {
  if (!config.to) return;
  try {
    await config.mailer.send({
      to: config.to,
      ...renderClaimNotice(claim, config),
      kind: "claim-notice",
      markers: [claim.marker_id],
    });
  } catch (err) {
    console.error(
      JSON.stringify({
        event: "claim-notice-failed",
        marker: claim.marker_id,
        message: (err as Error).message,
      }),
    );
  }
}

export function renderClaimDecision(decision: ClaimDecision, siteUrl: string) {
  const url = markerUrl(siteUrl, decision.marker_id);
  const name = decision.name;
  if (decision.approved) {
    return {
      subject: `Your claim for ${name} was approved`,
      text: [
        `Your claim for ${name} on the OpenMRS Atlas was approved. You are now its owner.`,
        "",
        "You can update it, add editors and keep it current from My markers.",
        "",
        `See it on the map: ${url}`,
        "",
        NO_REPLY_TEXT,
        "",
        signInInsteadText(siteUrl),
        "",
      ].join("\n"),
      html: emailPage(
        [
          `Your claim for <strong>${escapeHtml(name)}</strong> on the OpenMRS Atlas was approved. You are now its owner.`,
          "You can update it, add editors and keep it current from My markers.",
          emailLink(url, "See it on the map"),
        ],
        signInInsteadHtml(siteUrl),
      ),
    };
  }
  const reason = decision.reason.trim();
  return {
    subject: `Your claim for ${name} was declined`,
    text: [
      `Your claim for ${name} on the OpenMRS Atlas was declined.`,
      ...(reason ? ["", `Reason: ${reason}`] : []),
      "",
      `See it on the map: ${url}`,
      "",
      NO_REPLY_TEXT,
      "",
      signInInsteadText(siteUrl),
      "",
    ].join("\n"),
    html: emailPage(
      [
        `Your claim for <strong>${escapeHtml(name)}</strong> on the OpenMRS Atlas was declined.`,
        ...(reason ? [`Reason: ${quoted(reason)}`] : []),
        emailLink(url, "See it on the map"),
      ],
      signInInsteadHtml(siteUrl),
    ),
  };
}

/**
 * Emails each claimant their decision. The address comes from Keycloak inside the admin's
 * signed-in request and goes no further than the mailer.
 */
export async function sendClaimDecisions(
  config: Pick<NoticeConfig, "mailer" | "siteUrl">,
  accounts: Accounts | undefined,
  decisions: ClaimDecision[],
): Promise<void> {
  for (const decision of decisions) {
    const log = (event: string, extra: Record<string, unknown> = {}) =>
      console.error(JSON.stringify({ event, marker: decision.marker_id, ...extra }));
    try {
      const account = accounts ? await accounts.lookup(decision.username) : undefined;
      if (!account?.email) {
        log("claim-decision-no-email");
        continue;
      }
      await config.mailer.send({
        to: account.email,
        ...renderClaimDecision(decision, config.siteUrl),
        kind: "claim-decision",
        markers: [decision.marker_id],
      });
    } catch (err) {
      log("claim-decision-failed", { message: (err as Error).message });
    }
  }
}

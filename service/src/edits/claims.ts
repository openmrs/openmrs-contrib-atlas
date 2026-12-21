import { randomUUID } from "node:crypto";
import {
  needsConfirming,
  normaliseUsername,
  text,
  type Cell,
  type Person,
} from "@openmrs-atlas/shared";
import {
  ANOTHER_APPROVED,
  ApiError,
  MAX_CLAIM_MESSAGE,
  MAX_CLAIM_REASON,
  MAX_PENDING_CLAIMS,
  Tabs,
  forbidden,
  notFound,
  requireRecentSignIn,
  type Claim,
  type ClaimDecision,
  type MarkerResult,
} from "./core.ts";
import { EditorBase } from "./editor-base.ts";

/** How long a person waits to claim a site again after their claim on it was declined. */
export const CLAIM_AGAIN_AFTER_DAYS = 30;
const DAY_MS = 86_400_000;

export type MayClaim =
  { ok: true } | { ok: false; status: 404 | 409 | 429; error: string; until?: string };

/**
 * Who may claim which marker (specs/marker-claims, "Claim a site" and "Claim limits"): an active
 * or closed marker the person doesn't own, with no owner or not confirmed for 12 months, and
 * within the claim limits. Used by both `me` and the claim endpoint, so they agree.
 */
export function mayClaim(tabs: Tabs, person: Person, id: string, now: Date): MayClaim {
  const marker = tabs.marker(id);
  const status = text(marker?.cells.status);
  if (!marker || (status !== "active" && status !== "closed")) {
    return { ok: false, status: 404, error: "That marker was not found." };
  }
  const owner = normaliseUsername(tabs.privateOf(id)?.owner ?? "");
  if (owner === person.username) {
    return { ok: false, status: 409, error: "You already own this site." };
  }
  const confirmed = text(marker.cells.confirmed_at) || undefined;
  if (owner && !needsConfirming(confirmed, now)) {
    return { ok: false, status: 409, error: "This site has an owner who keeps it current." };
  }
  const mine = tabs.claims.filter((c) => c.username === person.username);
  if (mine.some((c) => c.status === "pending" && c.marker_id === id)) {
    return { ok: false, status: 409, error: "Your claim for this site is already waiting." };
  }
  const lastDecline = mine
    .filter((c) => c.marker_id === id && c.status === "declined" && c.decided_at)
    .map((c) => new Date(c.decided_at).getTime())
    .filter((t) => !Number.isNaN(t))
    .sort((a, b) => b - a)[0];
  if (lastDecline !== undefined && now.getTime() < lastDecline + CLAIM_AGAIN_AFTER_DAYS * DAY_MS) {
    const until = new Date(lastDecline + CLAIM_AGAIN_AFTER_DAYS * DAY_MS).toISOString();
    return {
      ok: false,
      status: 429,
      error: `Your last claim for this site was declined. You can claim it again on ${until.slice(0, 10)}.`,
      until,
    };
  }
  if (mine.filter((c) => c.status === "pending").length >= MAX_PENDING_CLAIMS) {
    return {
      ok: false,
      status: 429,
      error: `You have ${MAX_PENDING_CLAIMS} claims waiting. Please wait for them to be answered.`,
    };
  }
  return { ok: true };
}

/** Claims on markers with no owner (specs/marker-claims). */
export class Claims extends EditorBase {
  /** Markers this person may claim now (`mayClaim`). Used by `me`. */
  claimable(tabs: Tabs, person: Person): string[] {
    const now = this.now();
    return tabs.markers
      .map((m) => text(m.cells.id))
      .filter((id) => id !== "" && mayClaim(tabs, person, id, now).ok);
  }

  /** Markers this person may claim again once 30 days have passed since a decline. */
  claimAgain(tabs: Tabs, person: Person): { marker_id: string; until: string }[] {
    const now = this.now();
    const ids = new Set(
      tabs.claims
        .filter((c) => c.username === person.username && c.status === "declined")
        .map((c) => c.marker_id),
    );
    return [...ids].flatMap((id) => {
      const answer = mayClaim(tabs, person, id, now);
      return !answer.ok && answer.until ? [{ marker_id: id, until: answer.until }] : [];
    });
  }

  private isOwner(tabs: Tabs, person: Person, id: string): boolean {
    const owner = normaliseUsername(tabs.privateOf(id)?.owner ?? "");
    return owner !== "" && owner === person.username;
  }

  /** Admins decide any claim; an owner decides claims on their own marker. */
  private canDecide(tabs: Tabs, person: Person, id: string): boolean {
    if (person.admin) return true;
    const owner = normaliseUsername(tabs.privateOf(id)?.owner ?? "");
    return owner !== "" && owner === person.username;
  }

  /** Asks for ownership of a marker with no owner, or a lapsed one (specs/marker-claims). */
  async claim(person: Person, id: string, message: unknown) {
    const tabs = await this.tabs();
    const marker = tabs.marker(id);
    const status = text(marker?.cells.status);
    if (!marker || (status !== "active" && status !== "closed")) throw notFound();
    const text_ = typeof message === "string" ? message.trim() : "";
    if (!text_) {
      throw new ApiError(422, {
        error: "Please say how you are connected to this site.",
        errors: [{ field: "message", reason: "Please say how you are connected to this site." }],
      });
    }
    if (text_.length > MAX_CLAIM_MESSAGE) {
      throw new ApiError(422, {
        error: `Please keep the message to ${MAX_CLAIM_MESSAGE.toLocaleString("en")} characters.`,
        errors: [{ field: "message", reason: `At most ${MAX_CLAIM_MESSAGE} characters.` }],
      });
    }
    const allowed = mayClaim(tabs, person, id, this.now());
    if (!allowed.ok) throw new ApiError(allowed.status, { error: allowed.error });
    const claim = {
      id: randomUUID(),
      marker_id: id,
      username: person.username,
      message: text_,
      created_at: this.stamp(),
      status: "pending",
    };
    await this.store.appendRow(
      "claims",
      tabs.header.claims.map((column) => (claim as Record<string, Cell>)[column] ?? ""),
    );
    // The message stays in the claims tab; the change log names only the claim.
    await this.log(person, id, "claim", [{ claim: claim.id }]);
    const owner = tabs.privateOf(id)?.owner || undefined;
    return { claim, name: text(marker.cells.name), owner };
  }

  private pendingClaim(tabs: Tabs, id: string, claimId: string) {
    const claim = tabs.claims.find((c) => c.id === claimId && c.marker_id === id);
    if (!claim) throw new ApiError(404, { error: "That claim was not found." });
    if (claim.status !== "pending") {
      throw new ApiError(410, { error: "That claim is no longer open." });
    }
    return claim;
  }

  private async decide(tabs: Tabs, claim: Claim, status: string, by: string, reason: string) {
    const header = tabs.header.claims;
    const values: Record<string, Cell> = {
      status,
      decided_by: by,
      decided_at: this.stamp(),
      reason,
    };
    await this.store.updateCells(
      Object.entries(values).map(([field, value]) => ({
        tab: "claims" as const,
        row: claim.row,
        column: header.indexOf(field),
        value,
      })),
    );
  }

  /** Used when an admin sets an owner (`change`). */
  async declineAll(
    tabs: Tabs,
    person: Person,
    id: string,
    claims: Claim[],
    reason: string,
  ): Promise<ClaimDecision[]> {
    const name = text(tabs.marker(id)?.cells.name);
    for (const claim of claims) {
      await this.decide(tabs, claim, "declined", person.username, reason);
      await this.log(person, id, "claim-decline", [{ claim: claim.id }]);
    }
    return claims.map((c) => ({
      marker_id: id,
      name,
      username: c.username,
      approved: false,
      reason,
    }));
  }

  async withdrawClaim(person: Person, id: string, claimId: string) {
    const tabs = await this.tabs();
    const claim = this.pendingClaim(tabs, id, claimId);
    if (claim.username !== person.username) throw forbidden();
    await this.decide(tabs, claim, "withdrawn", person.username, "");
    await this.log(person, id, "claim-withdraw", [{ claim: claim.id }]);
  }

  /** Makes the claimant the owner and answers every other claim on the marker. */
  async approveClaim(
    person: Person,
    id: string,
    claimId: string,
  ): Promise<MarkerResult & { decisions: ClaimDecision[] }> {
    // Giving a site away needs a recent sign-in, for an owner as for an admin (specs/user-sign-in).
    requireRecentSignIn(person, this.now());
    const tabs = await this.tabs();
    const marker = tabs.marker(id);
    if (!marker) throw notFound();
    if (!this.canDecide(tabs, person, id)) throw forbidden();
    const claim = this.pendingClaim(tabs, id, claimId);
    const priv = tabs.privateOf(id);
    const previous = normaliseUsername(priv?.owner ?? "");
    // The claimant leaves the editors; a previous owner stays on as one (specs/marker-claims).
    const editors = [
      ...(priv?.editors ?? []).map(normaliseUsername).filter((e) => e && e !== claim.username),
      ...(previous && previous !== claim.username ? [previous] : []),
    ].filter((e, i, all) => all.indexOf(e) === i);
    const result = await this.restartClock(tabs, marker, {
      privateCells: { owner: claim.username, editors: editors.join(",") },
      log: {
        person,
        action: "claim-approve",
        fields: [{ claim: claim.id }, { field: "owner", from: previous, to: claim.username }],
      },
    });
    await this.clearOffers(tabs, id);
    await this.decide(tabs, claim, "approved", person.username, "");
    const others = tabs.pendingClaims(id).filter((c) => c.id !== claim.id);
    const declined = await this.declineAll(tabs, person, id, others, ANOTHER_APPROVED);
    const name = text(marker.cells.name);
    return {
      ...result,
      decisions: [
        { marker_id: id, name, username: claim.username, approved: true, reason: "" },
        ...declined,
      ],
    };
  }

  async declineClaim(
    person: Person,
    id: string,
    claimId: string,
    reason: unknown,
  ): Promise<ClaimDecision> {
    if (reason !== undefined && typeof reason !== "string") {
      throw new ApiError(400, { error: "That request is not valid." });
    }
    const why = (reason ?? "").trim();
    if (why.length > MAX_CLAIM_REASON) {
      throw new ApiError(422, {
        error: `Please keep the reason to ${MAX_CLAIM_REASON} characters.`,
        errors: [{ field: "reason", reason: `At most ${MAX_CLAIM_REASON} characters.` }],
      });
    }
    const tabs = await this.tabs();
    if (!tabs.marker(id)) throw notFound();
    if (!this.canDecide(tabs, person, id)) throw forbidden();
    // An admin acting as admin needs a recent sign-in; an owner declining on their own site doesn't.
    if (!this.isOwner(tabs, person, id)) requireRecentSignIn(person, this.now());
    const claim = this.pendingClaim(tabs, id, claimId);
    const [decision] = await this.declineAll(tabs, person, id, [claim], why);
    return decision!;
  }
}

import { needsConfirming } from "@openmrs-atlas/shared/freshness";
import { useEffect, useRef, useState } from "react";
import { config } from "../config.ts";
import {
  ApiError,
  api,
  markerPath,
  withdrawClaim,
  type Me,
  type MarkerResult,
  type MyMarker,
} from "../lib/api.ts";
import { siteDate } from "../lib/startDate.ts";
import { NewTabIcon } from "./Icons.tsx";
import { useEscape } from "./useEscape.ts";

interface Props {
  me: Me;
  onOpen: (id: string) => void;
  /** `prompt`: offer to share afterwards, as after "Update" (specs/marker-sharing). */
  onResult: (id: string, result: MarkerResult, prompt?: boolean) => void;
  onChanged: () => void;
  onAdd: () => void;
  /** Admins only: opens the Ownership panel (specs/ownership-review). */
  onOwnership?: () => void;
  onSignOut: () => void;
  onClose: () => void;
  /** The marker the person came back from, whose entry gets focus. */
  focusId?: string;
}

const dayMonthYear = new Intl.DateTimeFormat("en", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** "December 21, 2026", or "" for a date that can't be read. */
function claimedOn(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : dayMonthYear.format(date);
}

/** "Since 2016." or "Added to Atlas November 2012." (specs/marker-ownership). */
function dateLine(marker: MyMarker): string {
  const dated = siteDate(marker);
  return dated ? `${dated.label}.` : "";
}

/** Everything a person owns or edits, and the offers waiting for their answer. */
export function MyMarkers({
  me,
  onOpen,
  onResult,
  onChanged,
  onAdd,
  onOwnership,
  onSignOut,
  onClose,
  focusId,
}: Props) {
  useEscape(onClose);
  const list = useRef<HTMLUListElement>(null);
  const [updating, setUpdating] = useState<string>();

  // Back from a marker: return to its entry, where the person left the list.
  useEffect(() => {
    if (!focusId) return;
    const entry = list.current?.querySelector<HTMLButtonElement>(
      `button[data-marker-id="${CSS.escape(focusId)}"]`,
    );
    entry?.focus();
    entry?.scrollIntoView?.({ block: "nearest" });
  }, [focusId]);
  const [error, setError] = useState<string>();
  // The offer being answered: its buttons wait, so a second tap can't answer it again
  // (specs/marker-ownership, "Answering an offer shows progress").
  const [answering, setAnswering] = useState<{ id: string; verb: "accept" | "decline" }>();
  const [reminders, setReminders] = useState(me.reminders !== false);
  const [savingReminders, setSavingReminders] = useState(false);

  async function changeReminders(on: boolean) {
    setError(undefined);
    setSavingReminders(true);
    setReminders(on);
    try {
      const result = await api<{ reminders: boolean }>("/me/reminders", "PUT", { on });
      setReminders(result.reminders);
    } catch (err) {
      setReminders(!on);
      setError(err instanceof ApiError ? err.message : "That didn't work. Please try again.");
    } finally {
      setSavingReminders(false);
    }
  }

  /** "Update": confirms a marker 12 months past its last confirmation, without opening it. */
  async function update(id: string) {
    setError(undefined);
    setUpdating(id);
    try {
      onResult(id, await api<MarkerResult>(`${markerPath(id)}/confirm`, "POST"), true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "That didn't work. Please try again.");
    } finally {
      setUpdating(undefined);
    }
  }

  async function withdraw(markerId: string, claimId: string) {
    setError(undefined);
    try {
      await withdrawClaim(markerId, claimId);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "That didn't work. Please try again.");
    }
    onChanged();
  }

  const review = me.review ?? [];
  // Claims on this person's own sites, which they may decide (specs/marker-ownership), and, for
  // admins, every other claim.
  const onMine = review.filter((c) => c.mine);
  const toReview = review.filter((c) => !c.mine);
  const claims = me.claims ?? [];

  async function answer(id: string, verb: "accept" | "decline") {
    if (answering) return;
    setAnswering({ id, verb });
    setError(undefined);
    try {
      const result = await api<MarkerResult>(`${markerPath(id)}/transfer/${verb}`, "POST");
      if (verb === "accept") onResult(id, result);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "That didn't work. Please try again.");
    } finally {
      setAnswering(undefined);
    }
    onChanged();
  }

  return (
    <aside className="panel my-markers" aria-label="My markers">
      <div className="panel-header">
        <h2>My markers</h2>
        <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
          ×
        </button>
      </div>
      <p className="hint">
        Signed in as {me.username}
        {me.admin ? " (admin)" : ""}.{" "}
        <button type="button" className="link" onClick={onSignOut}>
          Sign out
        </button>
      </p>
      <div className="button-row add-site">
        <button type="button" className="primary" onClick={onAdd}>
          Add a site
        </button>
        {onOwnership && (
          <button type="button" className="secondary" onClick={onOwnership}>
            Ownership
          </button>
        )}
        {me.admin && me.sheetUrl && (
          // The source sheet, for bulk edits: admins only, in a new tab.
          <a
            className="button secondary new-tab"
            href={me.sheetUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Google Sheet (opens in a new tab)"
          >
            Google Sheet <NewTabIcon />
          </a>
        )}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {onMine.length > 0 && (
        <section aria-labelledby="claims-on-mine-heading">
          <h3 id="claims-on-mine-heading">Claims on your sites</h3>
          <ul className="marker-list">
            {onMine.map((claim) => (
              <li key={claim.id}>
                <button type="button" className="link" onClick={() => onOpen(claim.marker_id)}>
                  {claim.name || "(no name)"}
                </button>
                <p className="hint">
                  Claimed by {claim.username}
                  {claimedOn(claim.created_at) && ` on ${claimedOn(claim.created_at)}`}. Open it to
                  approve or decline.
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {toReview.length > 0 && (
        <section aria-labelledby="review-heading">
          <h3 id="review-heading">Claims to review</h3>
          <ul className="marker-list">
            {toReview.map((claim) => (
              <li key={claim.id}>
                <button type="button" className="link" onClick={() => onOpen(claim.marker_id)}>
                  {claim.name || "(no name)"}
                </button>
                <p className="hint">Claimed by {claim.username}.</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {me.offers.length > 0 && (
        <section aria-label="Offers waiting for you">
          <h3>Waiting for your answer</h3>
          <ul className="marker-list">
            {me.offers.map((offer) => (
              <li key={offer.marker_id}>
                <p>
                  <strong>{offer.name}</strong>: {offer.from} offered you ownership.
                </p>
                <div className="button-row">
                  <button
                    type="button"
                    className="primary"
                    disabled={answering?.id === offer.marker_id}
                    onClick={() => void answer(offer.marker_id, "accept")}
                  >
                    {answering?.id === offer.marker_id && answering.verb === "accept"
                      ? "Accepting…"
                      : "Accept"}
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    disabled={answering?.id === offer.marker_id}
                    onClick={() => void answer(offer.marker_id, "decline")}
                  >
                    {answering?.id === offer.marker_id && answering.verb === "decline"
                      ? "Declining…"
                      : "Decline"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {me.markers.length === 0 ? (
        <p>You don't own or edit any markers yet.</p>
      ) : (
        <ul className="marker-list" ref={list}>
          {me.markers.map((marker) => (
            <li key={marker.id}>
              <button
                type="button"
                className="link"
                data-marker-id={marker.id}
                onClick={() => onOpen(marker.id)}
              >
                {marker.name || "(no name)"}
              </button>
              <p className="hint">
                {marker.role === "owner" ? "Owner" : "Editor"}
                {marker.status !== "active" ? `, ${marker.status}` : ""}. {dateLine(marker)}
                {marker.status === "active" && needsConfirming(marker.confirmed_at, new Date()) && (
                  <>
                    {" "}
                    <span className="needs-confirming">Needs confirming</span>{" "}
                    <button
                      type="button"
                      className="link"
                      aria-label={`Mark ${marker.name || "this marker"} still current`}
                      disabled={updating !== undefined}
                      onClick={() => void update(marker.id)}
                    >
                      {updating === marker.id ? "Updating…" : "Update"}
                    </button>
                  </>
                )}
              </p>
              {marker.problems && (
                <p className="error">Needs fixing: {marker.problems.join("; ")}</p>
              )}
            </li>
          ))}
        </ul>
      )}
      {claims.length > 0 && (
        <section aria-labelledby="claims-heading">
          <h3 id="claims-heading">Your claims</h3>
          <ul className="marker-list">
            {claims.map((claim) => (
              <li key={claim.id}>
                <button type="button" className="link" onClick={() => onOpen(claim.marker_id)}>
                  {claim.name || "(no name)"}
                </button>
                <p className="hint">
                  Waiting for an admin.{" "}
                  <button
                    type="button"
                    className="link"
                    aria-label={`Withdraw your claim for ${claim.name || "this site"}`}
                    onClick={() => void withdraw(claim.marker_id, claim.id)}
                  >
                    Withdraw
                  </button>
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="reminder-setting" aria-label="Reminders">
        <h3>Reminders</h3>
        <label>
          <input
            type="checkbox"
            checked={reminders}
            disabled={savingReminders}
            onChange={(e) => void changeReminders(e.target.checked)}
          />
          Email me when my markers need confirming
        </label>
        <p className="hint">
          {me.email ? (
            <>Reminders go to {me.email}, the email on your OpenMRS ID. </>
          ) : (
            <>Your OpenMRS ID has no email, so reminders can't reach you. </>
          )}
          {config.keycloakIssuer && (
            <a href={`${config.keycloakIssuer}/account`} target="_blank" rel="noreferrer">
              {me.email ? "Change it" : "Add one"} in your OpenMRS ID account
            </a>
          )}
        </p>
      </section>
    </aside>
  );
}

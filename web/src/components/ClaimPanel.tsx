import { useEffect, useRef, useState } from "react";
import { track } from "../lib/analytics.ts";
import { rememberPending, takePending } from "../auth/pending.ts";
import {
  ApiError,
  approveClaim,
  claimMarker,
  declineClaim,
  needsSignInAgain,
  withdrawClaim,
  type ClaimToReview,
  type MarkerResult,
  type MyClaim,
} from "../lib/api.ts";

export const MAX_MESSAGE = 1000;
export const MAX_REASON = 500;

const dayMonthYear = new Intl.DateTimeFormat("en", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const claimDate = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : dayMonthYear.format(date);
};

const failed = (err: unknown) =>
  err instanceof ApiError ? err.message : "That didn't work. Please try again.";

interface Props {
  markerId: string;
  /** This person may claim the marker: no owner, or a lapsed one, and no claim of theirs waiting. */
  claimable: boolean;
  /** It has an owner who hasn't confirmed it for a year (specs/marker-claims). */
  lapsed?: boolean;
  /** After a declined claim, when this person may claim it again (an ISO time). */
  claimAgain?: string;
  /** Their own claim on it, waiting for a decision. */
  mine?: MyClaim;
  /** Admins, and the marker's owner: the claims waiting on it. */
  review: ClaimToReview[];
  /** Reload what the service says about this person. */
  onChanged: () => void;
  /** An approval changed the marker. */
  onApproved: (result: MarkerResult) => void;
  /** Reviewing a claim needs a recent sign-in (specs/user-sign-in). */
  onSignInAgain?: () => void;
}

/** A decline reason being typed, kept across the fresh sign-in a review may need. */
const DECLINE_DRAFT = "atlas.decline-draft";

function takeDecline(markerId: string): { claimId: string; reason: string } | undefined {
  try {
    const stored = sessionStorage.getItem(DECLINE_DRAFT);
    sessionStorage.removeItem(DECLINE_DRAFT);
    const draft = stored
      ? (JSON.parse(stored) as { markerId?: string; claimId?: string; reason?: string })
      : undefined;
    return draft?.markerId === markerId && draft.claimId && typeof draft.reason === "string"
      ? { claimId: draft.claimId, reason: draft.reason }
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Claiming a marker with no owner or a lapsed one, and the review of claims by admins and the
 * marker's owner (specs/marker-claims).
 */
export function ClaimPanel({
  markerId,
  claimable,
  lapsed = false,
  claimAgain,
  mine,
  review,
  onChanged,
  onApproved,
  onSignInAgain,
}: Props) {
  if (review.length > 0) {
    return (
      <ClaimReview
        markerId={markerId}
        review={review}
        onChanged={onChanged}
        onApproved={onApproved}
        onSignInAgain={onSignInAgain}
      />
    );
  }
  if (mine) return <WaitingClaim markerId={markerId} claim={mine} onChanged={onChanged} />;
  if (claimable) return <ClaimForm markerId={markerId} lapsed={lapsed} onChanged={onChanged} />;
  if (claimAgain && claimDate(claimAgain)) {
    return (
      <section className="claim" aria-label="Claim this site">
        <p className="hint">
          Your last claim for this site was declined. You can claim it again on{" "}
          {claimDate(claimAgain)}.
        </p>
      </section>
    );
  }
  return null;
}

function ClaimForm({
  markerId,
  lapsed,
  onChanged,
}: {
  markerId: string;
  lapsed: boolean;
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const field = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) field.current?.focus();
  }, [open]);

  if (!open) {
    return (
      <section className="claim" aria-label="Claim this site">
        <p className="hint">
          {lapsed
            ? "This site hasn't been confirmed in over a year. If you run it now, you can ask to take it over."
            : "This site has no owner on the Atlas. If you run it, you can claim it."}
        </p>
        <button type="button" className="secondary" onClick={() => setOpen(true)}>
          Claim this site
        </button>
      </section>
    );
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!message.trim()) {
      setError("Please say how you are connected to this site.");
      field.current?.focus();
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      await claimMarker(markerId, message.trim());
      track("claim", { marker_id: markerId });
      onChanged();
    } catch (err) {
      setError(failed(err));
      setBusy(false);
    }
  }

  return (
    <form className="claim" aria-label="Claim this site" onSubmit={(e) => void send(e)} noValidate>
      <label htmlFor="claim-message">How are you connected to this site?</label>
      <textarea
        id="claim-message"
        ref={field}
        rows={4}
        maxLength={MAX_MESSAGE}
        value={message}
        aria-describedby="claim-message-hint"
        aria-invalid={error ? true : undefined}
        onChange={(e) => setMessage(e.target.value)}
      />
      <p className="hint" id="claim-message-hint">
        {lapsed ? "The owner or an admin" : "An admin"} reads this before making you the owner.{" "}
        {message.length} of {MAX_MESSAGE.toLocaleString("en")} characters.
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="button-row">
        <button type="submit" className="primary" disabled={busy}>
          {busy ? "Sending…" : "Send claim"}
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => {
            setOpen(false);
            setError(undefined);
          }}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

function WaitingClaim({
  markerId,
  claim,
  onChanged,
}: {
  markerId: string;
  claim: MyClaim;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function withdraw() {
    setBusy(true);
    setError(undefined);
    try {
      await withdrawClaim(markerId, claim.id);
      onChanged();
    } catch (err) {
      setError(failed(err));
      setBusy(false);
    }
  }

  return (
    <section className="claim" aria-label="Your claim">
      <p role="status">
        Your claim is waiting for {claim.owned ? "the owner or an admin" : "an admin"}.
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="button" className="secondary" disabled={busy} onClick={() => void withdraw()}>
        {busy ? "Withdrawing…" : "Withdraw claim"}
      </button>
    </section>
  );
}

function ClaimReview({
  markerId,
  review,
  onChanged,
  onApproved,
  onSignInAgain,
}: {
  markerId: string;
  review: ClaimToReview[];
  onChanged: () => void;
  onApproved: (result: MarkerResult) => void;
  onSignInAgain?: () => void;
}) {
  const [kept] = useState(() => takeDecline(markerId));
  const [busy, setBusy] = useState<string>();
  const [declining, setDeclining] = useState<string | undefined>(kept?.claimId);
  const [reason, setReason] = useState(kept?.reason ?? "");
  const [error, setError] = useState<string>();
  const [freshNeeded, setFreshNeeded] = useState(false);

  function signInAgain() {
    if (declining) {
      try {
        sessionStorage.setItem(
          DECLINE_DRAFT,
          JSON.stringify({ markerId, claimId: declining, reason }),
        );
      } catch {
        // Without storage the reason is typed again.
      }
    }
    onSignInAgain?.();
  }
  const reasonField = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (declining) reasonField.current?.focus();
  }, [declining]);

  /**
   * Answers one claim. A first answer that needs a fresh sign-in goes straight to sign in and is
   * finished on the way back; a resumed one asks instead (specs/user-sign-in).
   */
  async function run(
    id: string,
    action: () => Promise<void>,
    pending: { kind: "approve-claim" | "decline-claim"; reason: string },
    resumed = false,
  ) {
    setBusy(id);
    setError(undefined);
    setFreshNeeded(false);
    try {
      await action();
      setDeclining(undefined);
      setReason("");
      onChanged();
      if (resumed) area.current?.scrollIntoView({ block: "center" });
    } catch (err) {
      if (needsSignInAgain(err) && onSignInAgain && !resumed) {
        rememberPending(pending.kind, markerId, { claimId: id, reason: pending.reason });
        signInAgain();
        return;
      }
      if (needsSignInAgain(err) && onSignInAgain) setFreshNeeded(true);
      else setError(failed(err));
    } finally {
      setBusy(undefined);
    }
  }

  const approve = (id: string, resumed = false) =>
    run(
      id,
      async () => onApproved(await approveClaim(markerId, id)),
      { kind: "approve-claim", reason: "" },
      resumed,
    );
  const decline = (id: string, why = reason, resumed = false) =>
    run(
      id,
      async () => {
        await declineClaim(markerId, id, why.trim());
      },
      { kind: "decline-claim", reason: why },
      resumed,
    );

  // Back from signing in: finish the answer that was pressed, once.
  const area = useRef<HTMLElement>(null);
  useEffect(() => {
    type Answer = { claimId: string; reason: string };
    const approving = takePending<Answer>("approve-claim", markerId);
    const declined = takePending<Answer>("decline-claim", markerId);
    void Promise.resolve().then(() => {
      if (approving?.claimId) void approve(approving.claimId, true);
      else if (declined?.claimId) void decline(declined.claimId, declined.reason ?? "", true);
    });
    // Once, when the review appears after signing in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section ref={area} className="claim claim-review" aria-labelledby="claim-review-heading">
      <h3 id="claim-review-heading">
        {review.length === 1 ? "A claim to review" : `${review.length} claims to review`}
      </h3>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {freshNeeded && (
        <div role="alert" className="confirm">
          <p>
            For your safety, please sign in again to review this claim.
            {declining ? " Your reason will be kept." : ""}
          </p>
          <button type="button" className="primary" onClick={signInAgain}>
            Sign in again
          </button>
        </div>
      )}
      <ul>
        {review.map((claim) => (
          <li key={claim.id}>
            <p>
              <strong>{claim.username}</strong> asked to become the owner
              {claimDate(claim.created_at) ? ` on ${claimDate(claim.created_at)}` : ""}:
            </p>
            <blockquote className="claim-message">{claim.message}</blockquote>
            {declining === claim.id ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void decline(claim.id);
                }}
              >
                <label htmlFor={`reason-${claim.id}`}>
                  Reason (optional, sent to {claim.username})
                </label>
                <textarea
                  id={`reason-${claim.id}`}
                  ref={reasonField}
                  rows={3}
                  maxLength={MAX_REASON}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
                <div className="button-row">
                  <button type="submit" className="primary" disabled={busy !== undefined}>
                    {busy === claim.id ? "Declining…" : "Decline claim"}
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => {
                      setDeclining(undefined);
                      setReason("");
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <div className="button-row">
                <button
                  type="button"
                  className="primary"
                  aria-label={`Approve ${claim.username}'s claim`}
                  disabled={busy !== undefined}
                  onClick={() => void approve(claim.id)}
                >
                  {busy === claim.id ? "Approving…" : "Approve"}
                </button>
                <button
                  type="button"
                  className="secondary"
                  aria-label={`Decline ${claim.username}'s claim`}
                  disabled={busy !== undefined}
                  onClick={() => {
                    setReason("");
                    setDeclining(claim.id);
                  }}
                >
                  Decline
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

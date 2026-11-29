import { MESSAGE_LIMITS } from "@openmrs-atlas/shared/schema";
import { useEffect, useId, useRef, useState } from "react";
import { track } from "../lib/analytics.ts";
import { ApiError, sendContact, type FieldError } from "../lib/api.ts";
import type { PublicMarker } from "../lib/types.ts";

interface Props {
  marker: PublicMarker;
  /** The signed-in person's OpenMRS ID, or undefined for a visitor. */
  username?: string;
  onClose: () => void;
}

const FOCUSABLE =
  "a[href], button:not([disabled]), input:not([tabindex='-1']), textarea, [tabindex]:not([tabindex='-1'])";

/**
 * Writes to a marker that accepts messages (specs/contact-relay). The marker's address is never
 * shown: the Atlas relays the message. A signed-in person's message goes at once; a visitor gets
 * an email with a link to confirm their address first.
 */
export function ContactDialog({ marker, username, onClose }: Props) {
  const headingId = useId();
  const countId = useId();
  const dialog = useRef<HTMLDivElement>(null);
  const firstField = useRef<HTMLInputElement>(null);
  const signedIn = Boolean(username);
  const [name, setName] = useState(username ?? "");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  // Hidden from people; anything that fills it in is answered as if sent, and nothing is.
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<"sent" | "confirm" | "withheld">();

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    firstField.current?.focus();
    return () => {
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  // Escape closes only the dialog; Backspace mustn't reach the details' "back" behind it.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        e.preventDefault();
        onClose();
      } else if (e.key === "Backspace" || e.key === "Delete") {
        e.stopPropagation();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [onClose]);

  // Tab stays inside the dialog.
  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key !== "Tab" || !dialog.current) return;
    const items = [...dialog.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setErrors([]);
    setError(undefined);
    try {
      const state = await sendContact(
        marker.id,
        { name, message, ...(signedIn ? {} : { email }), ...(website ? { website } : {}) },
        signedIn,
      );
      if (state !== "withheld") {
        track("contact_sent", { marker_id: marker.id, signed_in: signedIn ? "yes" : "no" });
      }
      setDone(state);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.errors);
        setError(
          err.status === 401
            ? "Your session has ended. Sign in again to send this, or close this form and send it without signing in."
            : err.errors.length > 0
              ? undefined
              : err.message,
        );
      } else {
        setError("The Atlas couldn't be reached. Please try again.");
      }
    } finally {
      setSending(false);
    }
  }

  const errorFor = (field: string) => errors.filter((e) => e.field === field).map((e) => e.reason);
  const fieldErrors = (field: string) =>
    errorFor(field).map((reason) => (
      <span key={reason} className="error">
        {reason}
      </span>
    ));

  return (
    <div
      className="share-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        className="share-dialog contact-dialog"
        onKeyDown={onKeyDown}
      >
        <div className="panel-header">
          <h2 id={headingId}>Contact {marker.name}</h2>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>

        {done === "sent" && (
          <div role="status">
            <p>
              <strong>Message sent.</strong> Replies will come to the email on your OpenMRS ID.
            </p>
            <button type="button" className="primary" onClick={onClose}>
              Done
            </button>
          </div>
        )}

        {done === "withheld" && (
          <div role="status">
            <p>
              <strong>Nothing was emailed.</strong> This is a test copy of the Atlas, which only
              sends email to addresses on its list, and{" "}
              {signedIn ? "this site's contact address" : "your address"} isn't on it.
            </p>
            <button type="button" className="primary" onClick={onClose}>
              Done
            </button>
          </div>
        )}

        {done === "confirm" && (
          <div role="status">
            <p>
              <strong>Check your email.</strong> We've sent a link to <strong>{email}</strong>. Open
              it within 10 minutes and press "Send my message" to send it.
            </p>
            <p className="hint">If it doesn't arrive, check your spam folder.</p>
            <button type="button" className="primary" onClick={onClose}>
              Done
            </button>
          </div>
        )}

        {!done && (
          <form onSubmit={(e) => void submit(e)} noValidate>
            <p className="hint">
              The Atlas sends your message to the people behind this site. Their address isn't shown
              to you, and they'll see yours only so they can reply.
            </p>
            <label>
              Your name
              <input
                ref={firstField}
                value={name}
                maxLength={MESSAGE_LIMITS.name.max}
                autoComplete="name"
                aria-invalid={errorFor("name").length > 0}
                onChange={(e) => setName(e.target.value)}
              />
              {fieldErrors("name")}
            </label>
            {!signedIn && (
              <label>
                Your email address
                <input
                  type="email"
                  value={email}
                  maxLength={MESSAGE_LIMITS.email.max}
                  autoComplete="email"
                  aria-invalid={errorFor("email").length > 0}
                  onChange={(e) => setEmail(e.target.value)}
                />
                {fieldErrors("email")}
              </label>
            )}
            <label>
              Message
              <textarea
                rows={6}
                value={message}
                maxLength={MESSAGE_LIMITS.message.max}
                aria-invalid={errorFor("message").length > 0}
                aria-describedby={countId}
                onChange={(e) => setMessage(e.target.value)}
              />
            </label>
            <span id={countId} className="hint count">
              {message.length.toLocaleString("en")} of{" "}
              {MESSAGE_LIMITS.message.max.toLocaleString("en")} characters
            </span>
            {fieldErrors("message")}
            <label className="honeypot" aria-hidden="true">
              Website
              <input
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
              />
            </label>
            <p className="hint">
              {signedIn
                ? "Replies will go to the email on your OpenMRS ID."
                : "We'll email you a link to confirm your address before your message is sent."}
            </p>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <div className="button-row">
              <button type="submit" className="primary" disabled={sending}>
                {sending ? "Sending…" : "Send"}
              </button>
              <button type="button" className="secondary" onClick={onClose}>
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

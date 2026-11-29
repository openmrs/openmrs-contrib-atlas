import { useEffect, useState } from "react";
import { config } from "../config.ts";

/**
 * The page behind the link that confirms a visitor's address before their message is sent
 * (specs/contact-relay). Opening it only shows the message; nothing is sent until "Send my
 * message" is pressed, so mail scanners that open links send nothing.
 */

interface View {
  state: string;
  marker?: { id: string; name: string };
  name?: string;
  message?: string;
  error?: string;
}

type Phase =
  | { kind: "loading" }
  | { kind: "view"; view: View }
  | { kind: "sending"; view: View }
  | { kind: "after"; view: View; state: string; error?: string };

async function post(path: string, token: string): Promise<View> {
  const res = await fetch(`${config.apiBaseUrl}/contact/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  });
  return (await res.json().catch(() => ({ state: "error" }))) as View;
}

const mapLink = (id?: string) => (id ? `/?marker=${encodeURIComponent(id)}` : "/");

export function MessagePage({ token }: { token: string }) {
  const [phase, setPhase] = useState<Phase>(() =>
    token ? { kind: "loading" } : { kind: "view", view: { state: "invalid" } },
  );

  useEffect(() => {
    if (!token) return;
    let live = true;
    post("view", token)
      .then((view) => live && setPhase({ kind: "view", view }))
      .catch(() => live && setPhase({ kind: "view", view: { state: "error" } }));
    return () => {
      live = false;
    };
  }, [token]);

  async function send(view: View) {
    setPhase({ kind: "sending", view });
    try {
      const result = await post("send", token);
      setPhase({ kind: "after", view, state: result.state, error: result.error });
    } catch {
      setPhase({ kind: "after", view, state: "error" });
    }
  }

  return (
    <div className="reminder-page">
      <header className="topbar">
        <h1>
          <a href="/">
            <img className="logo" src="/openmrs-cross.png" alt="" width="28" height="28" />
            <span className="wordmark">
              OpenMRS <span>Atlas</span>
            </span>
          </a>
        </h1>
      </header>
      <main className="reminder-card" aria-live="polite">
        <Body phase={phase} onSend={(view) => void send(view)} />
      </main>
    </div>
  );
}

function Body({ phase, onSend }: { phase: Phase; onSend: (view: View) => void }) {
  if (phase.kind === "loading") return <p>Checking your link…</p>;
  const { view } = phase;
  const state = phase.kind === "after" ? phase.state : view.state;
  const name = view.marker?.name || "this site";
  const again = (
    <p>
      <a href={mapLink(view.marker?.id)}>Open {view.marker?.name || "the Atlas"} on the map</a> and
      press <strong>Contact</strong> to write it again.
    </p>
  );

  switch (state) {
    case "ready":
      return (
        <>
          <h2>Send your message to {name}?</h2>
          <p className="hint">From {view.name}</p>
          <blockquote className="message-preview">{view.message}</blockquote>
          <p>Pressing the button sends it. They'll see your email address so they can reply.</p>
          <button
            type="button"
            className="primary"
            disabled={phase.kind === "sending"}
            onClick={() => onSend(view)}
          >
            {phase.kind === "sending" ? "Sending…" : "Send my message"}
          </button>
        </>
      );
    case "sent":
      return (
        <>
          <h2>Message sent</h2>
          <p>
            Your message is on its way to <strong>{name}</strong>. Their replies will come straight
            to your email.
          </p>
          <p>
            <a href={mapLink(view.marker?.id)}>Back to the map</a>
          </p>
        </>
      );
    case "withheld":
      return (
        <>
          <h2>Your message wasn't delivered</h2>
          <p>
            This is a test copy of the Atlas, which only sends email to addresses on its list, and
            this site's contact address isn't on it.
          </p>
          <p>
            <a href={mapLink(view.marker?.id)}>Back to the map</a>
          </p>
        </>
      );
    case "already":
      return (
        <>
          <h2>Already sent</h2>
          <p>This message was already sent, so there's nothing more to do.</p>
          <p>
            <a href={mapLink(view.marker?.id)}>Back to the map</a>
          </p>
        </>
      );
    case "expired":
      return (
        <>
          <h2>This link has expired</h2>
          <p>Links to confirm a message work for 10 minutes, and your message wasn't sent.</p>
          {again}
        </>
      );
    case "unavailable":
    case "limited":
    case "failed":
      return (
        <>
          <h2>Your message wasn't sent</h2>
          <p>{phase.kind === "after" && phase.error ? phase.error : "Please try again later."}</p>
          <p>
            <a href={mapLink(view.marker?.id)}>Back to the map</a>
          </p>
        </>
      );
    case "error":
      return (
        <>
          <h2>Something went wrong</h2>
          <p>We couldn't reach the Atlas just now. Please try the link again in a few minutes.</p>
        </>
      );
    default:
      return (
        <>
          <h2>This link isn't valid</h2>
          <p>
            It may have been cut short when it was copied. Try opening it straight from the email.
          </p>
          <p>
            <a href="/">Go to the Atlas</a>
          </p>
        </>
      );
  }
}

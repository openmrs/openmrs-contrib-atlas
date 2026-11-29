import { useEffect, useId, useRef, useState } from "react";
import { track } from "../lib/analytics.ts";
import { hasFilters } from "../lib/filters.ts";
import { EMBED_SIZE, clampSize, embedSnippet, type ShareMethod } from "../lib/share.ts";
import type { ColourBy, Filters, MapView } from "../lib/types.ts";
import { viewFeed, viewLink } from "../lib/urlState.ts";

interface Props {
  view?: MapView;
  colourBy: ColourBy;
  filters: Filters;
  onClose: () => void;
  /** The address links are built on: the one the visitor is using. */
  origin?: string;
}

const FOCUSABLE =
  "a[href], button:not([disabled]), input, textarea, [tabindex]:not([tabindex='-1'])";
const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const FULL_HEIGHT = 500;

/**
 * Share what the map shows now (specs/map-embed): a link to this view, and an `<iframe>` of it
 * for any website. A selected marker is left out; its own Share dialog shares it.
 */
export function ShareViewDialog({
  view,
  colourBy,
  filters,
  onClose,
  origin = window.location.origin,
}: Props) {
  const headingId = useId();
  const dialog = useRef<HTMLDivElement>(null);
  const linkField = useRef<HTMLInputElement>(null);
  const snippetField = useRef<HTMLTextAreaElement>(null);
  const feedField = useRef<HTMLInputElement>(null);
  const copyLink = useRef<HTMLButtonElement>(null);
  const [fullWidth, setFullWidth] = useState(true);
  const [width, setWidth] = useState("800");
  const [height, setHeight] = useState("500");
  // An organisation's map is best fitted to its sites, whatever size the frame is.
  const [fit, setFit] = useState(() => hasFilters(filters));
  const [status, setStatus] = useState<string>();
  const clearStatus = useRef<ReturnType<typeof setTimeout>>(undefined);

  const link = viewLink({ view, colourBy, filters }, origin);
  const feed = viewFeed(filters, origin);
  const src = viewLink({ view: fit ? undefined : view, colourBy, filters }, origin, "embed");
  const snippet = embedSnippet(
    src,
    fullWidth
      ? { width: "full", height: FULL_HEIGHT }
      : { width: clampSize(Number(width)), height: clampSize(Number(height)) },
  );

  // Focus moves in, and back to whatever opened the dialog when it closes.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    copyLink.current?.focus();
    return () => {
      clearTimeout(clearStatus.current);
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  // Escape closes only the dialog, and Backspace mustn't reach the map's shortcuts behind it.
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

  function say(message: string, fades = true) {
    clearTimeout(clearStatus.current);
    setStatus(message);
    if (fades) clearStatus.current = setTimeout(() => setStatus(undefined), 4000);
  }

  async function copy(
    text: string,
    field: HTMLInputElement | HTMLTextAreaElement | null,
    method: ShareMethod,
    done: string,
  ) {
    track("share", { method, source: "view" });
    try {
      await navigator.clipboard.writeText(text);
      say(done);
    } catch {
      // No clipboard here (or it refused): leave the text selected to copy by hand.
      field?.focus();
      field?.select();
      say(`Press ${isMac() ? "⌘C" : "Ctrl+C"} to copy.`, false);
    }
  }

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
        className="share-dialog share-view"
        onKeyDown={onKeyDown}
      >
        <div className="panel-header">
          <h2 id={headingId}>Share this map</h2>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>

        <section>
          <h3>Link to this view</h3>
          <p className="hint">
            Opens the Atlas at this map area, with the same colours and filters.
          </p>
          <div className="copy-row">
            <input
              ref={linkField}
              aria-label="Link to this view"
              readOnly
              value={link}
              onFocus={(e) => e.currentTarget.select()}
            />
            <button
              ref={copyLink}
              type="button"
              className="primary"
              onClick={() => void copy(link, linkField.current, "view_link", "Link copied")}
            >
              Copy link
            </button>
          </div>
        </section>

        <section className="share-embed">
          <h3>Embed this map</h3>
          <p className="hint">
            Add this to any website to show this map there. It stays up to date as sites change.
          </p>
          <fieldset>
            <legend className="hint">Size</legend>
            <label>
              <input
                type="radio"
                name={`${headingId}-size`}
                checked={fullWidth}
                onChange={() => setFullWidth(true)}
              />
              Full width × {FULL_HEIGHT} px
            </label>
            <label>
              <input
                type="radio"
                name={`${headingId}-size`}
                checked={!fullWidth}
                onChange={() => setFullWidth(false)}
              />
              Fixed
            </label>
            {!fullWidth && (
              <span className="embed-size">
                <input
                  type="number"
                  aria-label="Width in pixels"
                  min={EMBED_SIZE.min}
                  max={EMBED_SIZE.max}
                  value={width}
                  onChange={(e) => setWidth(e.target.value)}
                />
                ×
                <input
                  type="number"
                  aria-label="Height in pixels"
                  min={EMBED_SIZE.min}
                  max={EMBED_SIZE.max}
                  value={height}
                  onChange={(e) => setHeight(e.target.value)}
                />
                px
              </span>
            )}
          </fieldset>
          <fieldset>
            <legend className="hint">Starting view</legend>
            <label>
              <input
                type="radio"
                name={`${headingId}-start`}
                checked={!fit}
                onChange={() => setFit(false)}
              />
              This map area
            </label>
            <label>
              <input
                type="radio"
                name={`${headingId}-start`}
                checked={fit}
                onChange={() => setFit(true)}
              />
              Fit to the sites shown
            </label>
          </fieldset>
          <textarea
            ref={snippetField}
            aria-label="HTML for the embedded map"
            readOnly
            rows={4}
            value={snippet}
            onFocus={(e) => e.currentTarget.select()}
          />
          <button
            type="button"
            className="secondary"
            onClick={() => void copy(snippet, snippetField.current, "embed_copy", "Code copied")}
          >
            Copy code
          </button>
        </section>

        <section className="share-feed">
          <h3>Follow this view</h3>
          <p className="hint">
            {hasFilters(filters)
              ? "A feed of the newest changes to the sites shown, for a feed reader or website."
              : "A feed of the newest changes to the Atlas, for a feed reader or website."}
          </p>
          <div className="copy-row">
            <input
              ref={feedField}
              aria-label="Feed for this view"
              readOnly
              value={feed}
              onFocus={(e) => e.currentTarget.select()}
            />
            <button
              type="button"
              className="secondary"
              onClick={() => void copy(feed, feedField.current, "feed_copy", "Feed link copied")}
            >
              Copy feed link
            </button>
          </div>
        </section>

        <p className="share-status" role="status">
          {status}
        </p>
      </div>
    </div>
  );
}

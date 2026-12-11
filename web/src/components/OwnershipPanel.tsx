import { useEffect, useMemo, useRef } from "react";
import { datedFileName, saveBlob } from "../export/download.ts";
import { countryName } from "../lib/countries.ts";
import {
  ownershipCsv,
  queryOwnership,
  type OwnershipEntry,
  type OwnershipLoad,
  type OwnershipQuery,
} from "../lib/ownership.ts";
import { AccountName } from "./AccountName.tsx";
import { useEscape } from "./useEscape.ts";

const count = new Intl.NumberFormat("en");

const STATUS_LABELS: Record<string, string> = { hidden: "Hidden", closed: "Closed" };

interface Props {
  load: OwnershipLoad;
  onRetry: () => void;
  /** Search, filters and sort, kept by the page so "Back to Ownership" restores them. */
  query: OwnershipQuery;
  onQueryChange: (query: OwnershipQuery) => void;
  onOpen: (id: string) => void;
  onClose: () => void;
  /** The marker the admin came back from, whose entry gets focus. */
  focusId?: string;
}

/** Comma-separated OpenMRS IDs, each showing its name on demand. */
function People({ usernames }: { usernames: string[] }) {
  return (
    <>
      {usernames.map((u, i) => (
        <span key={u}>
          {i > 0 && ", "}
          <AccountName username={u} />
        </span>
      ))}
    </>
  );
}

function Entry({ entry, onOpen }: { entry: OwnershipEntry; onOpen: (id: string) => void }) {
  const meta: React.ReactNode[] = [
    entry.country ? countryName(entry.country) : "",
    STATUS_LABELS[entry.status] ?? "",
    entry.transfer ? (
      <>
        Transfer to <AccountName username={entry.transfer.to} />
      </>
    ) : (
      ""
    ),
    entry.claims.length > 0
      ? `${entry.claims.length} ${entry.claims.length === 1 ? "claim" : "claims"}`
      : "",
  ].filter(Boolean);
  return (
    <li>
      <button
        type="button"
        className="site-name"
        data-marker-id={entry.id}
        onClick={() => onOpen(entry.id)}
      >
        {entry.name || entry.id}
      </button>
      <span className="ownership-people">
        {entry.owner ? (
          <>
            Owner: <AccountName username={entry.owner} />
          </>
        ) : (
          "No owner"
        )}
        {entry.editors.length > 0 && (
          <>
            {" · Editors: "}
            <People usernames={entry.editors} />
          </>
        )}
      </span>
      {meta.length > 0 && (
        <span className="site-meta">
          {meta.map((part, i) => (
            <span key={i}>
              {i > 0 && " · "}
              {part}
            </span>
          ))}
        </span>
      )}
    </li>
  );
}

/** Who owns and edits every marker, for admins (specs/ownership-review). */
export function OwnershipPanel({
  load,
  onRetry,
  query,
  onQueryChange,
  onOpen,
  onClose,
  focusId,
}: Props) {
  useEscape(onClose);
  const list = useRef<HTMLUListElement>(null);
  const entries = load.state === "ready" ? load.entries : undefined;
  const shown = useMemo(() => (entries ? queryOwnership(entries, query) : []), [entries, query]);

  // Back from a marker: return to its entry.
  useEffect(() => {
    if (!focusId || !entries) return;
    const entry = list.current?.querySelector<HTMLButtonElement>(
      `button[data-marker-id="${CSS.escape(focusId)}"]`,
    );
    entry?.focus();
    entry?.scrollIntoView?.({ block: "nearest" });
  }, [focusId, entries]);

  const set = (change: Partial<OwnershipQuery>) => onQueryChange({ ...query, ...change });

  const download = () => {
    const name = datedFileName("csv").replace("openmrs-atlas-", "openmrs-atlas-ownership-");
    saveBlob(new Blob([ownershipCsv(shown)], { type: "text/csv;charset=utf-8" }), name);
  };

  return (
    <aside className="panel site-list ownership" aria-label="Ownership">
      <div className="panel-header">
        <h2>Ownership</h2>
        <button
          type="button"
          className="icon-button"
          aria-label="Close Ownership"
          onClick={onClose}
        >
          ×
        </button>
      </div>
      {load.state === "error" && (
        <div className="error" role="alert">
          <p>The ownership list could not be loaded.</p>
          <button type="button" className="secondary" onClick={onRetry}>
            Try again
          </button>
        </div>
      )}
      {(load.state === "loading" || load.state === "idle") && (
        <p className="hint" role="status">
          Loading…
        </p>
      )}
      {entries && (
        <>
          <label className="ownership-search">
            Search by site or OpenMRS ID
            <input
              type="search"
              value={query.search}
              onChange={(e) => set({ search: e.target.value })}
            />
          </label>
          <fieldset className="ownership-filters">
            <legend>Show only</legend>
            <label>
              <input
                type="checkbox"
                checked={query.noOwner}
                onChange={(e) => set({ noOwner: e.target.checked })}
              />
              No owner
            </label>
            <label>
              <input
                type="checkbox"
                checked={query.transfer}
                onChange={(e) => set({ transfer: e.target.checked })}
              />
              Transfer pending
            </label>
            <label>
              <input
                type="checkbox"
                checked={query.claims}
                onChange={(e) => set({ claims: e.target.checked })}
              />
              Has claims
            </label>
          </fieldset>
          <div className="ownership-bar">
            <label className="sort-by">
              Sort by
              <select
                value={query.sort}
                onChange={(e) => set({ sort: e.target.value as OwnershipQuery["sort"] })}
              >
                <option value="name">Site</option>
                <option value="owner">Owner</option>
              </select>
            </label>
            <button
              type="button"
              className="secondary"
              disabled={shown.length === 0}
              onClick={download}
            >
              Download CSV
            </button>
          </div>
          <p className="ownership-count" aria-live="polite">
            {count.format(shown.length)} of {count.format(entries.length)}{" "}
            {entries.length === 1 ? "site" : "sites"}
          </p>
          {shown.length === 0 ? (
            <p className="hint empty">No sites match. Change the search or the filters.</p>
          ) : (
            <ul className="site-entries ownership-entries" ref={list}>
              {shown.map((entry) => (
                <Entry key={entry.id} entry={entry} onOpen={onOpen} />
              ))}
            </ul>
          )}
        </>
      )}
    </aside>
  );
}

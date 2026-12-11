import { useCallback, useEffect, useState } from "react";
import { api, type Me } from "./api.ts";

/** One marker's ownership, as admins review it (specs/ownership-review). */
export interface OwnershipEntry {
  id: string;
  name: string;
  /** ISO 3166-1 alpha-2; blank without coordinates. */
  country: string;
  status: string;
  owner: string;
  editors: string[];
  transfer?: { to: string; expires_at: string };
  claims: { username: string; created_at: string }[];
}

export const fetchOwnership = () => api<{ markers: OwnershipEntry[] }>("/ownership");

export type OwnershipLoad =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "error" }
  | { state: "ready"; entries: OwnershipEntry[]; byId: ReadonlyMap<string, OwnershipEntry> };

/**
 * The ownership list, shared by the Ownership panel and the admin details card. It is fetched
 * only for admins and only once `wanted`, and fetched again after each change to `me`: every
 * change made in this tab refreshes `me`, so the list never outlives one.
 */
export function useOwnership(me: Me | undefined, wanted: boolean) {
  const [loaded, setLoaded] = useState<{ for: Me; attempt: number; load: OwnershipLoad }>();
  const [attempt, setAttempt] = useState(0);
  const admin = me?.admin === true;
  const current = me && loaded?.for === me && loaded.attempt === attempt ? loaded.load : undefined;
  // What to fetch for: this `me`, until its answer arrives.
  const target = admin && wanted && current === undefined ? me : undefined;

  useEffect(() => {
    if (!target) return;
    let live = true;
    fetchOwnership().then(
      ({ markers }) =>
        live &&
        setLoaded({
          for: target,
          attempt,
          load: { state: "ready", entries: markers, byId: new Map(markers.map((m) => [m.id, m])) },
        }),
      () => live && setLoaded({ for: target, attempt, load: { state: "error" } }),
    );
    return () => {
      live = false;
    };
  }, [target, attempt]);

  // "Try again" fetches once more for the same `me`.
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  if (!admin || (!wanted && !current)) return { load: { state: "idle" } as OwnershipLoad, retry };
  return { load: current ?? ({ state: "loading" } as OwnershipLoad), retry };
}

export interface OwnershipQuery {
  search: string;
  noOwner: boolean;
  transfer: boolean;
  claims: boolean;
  sort: "name" | "owner";
}

export const NO_QUERY: OwnershipQuery = {
  search: "",
  noOwner: false,
  transfer: false,
  claims: false,
  sort: "name",
};

const byName = (a: OwnershipEntry, b: OwnershipEntry) =>
  a.name.localeCompare(b.name, "en", { sensitivity: "base" });

/** The entries the search and filters match, all of them at once, in the chosen order. */
export function queryOwnership(entries: OwnershipEntry[], query: OwnershipQuery) {
  const needle = query.search.trim().toLowerCase();
  const matches = (e: OwnershipEntry) =>
    !needle ||
    e.name.toLowerCase().includes(needle) ||
    [e.owner, ...e.editors, e.transfer?.to ?? "", ...e.claims.map((c) => c.username)].some((u) =>
      u.toLowerCase().includes(needle),
    );
  const shown = entries.filter(
    (e) =>
      matches(e) &&
      (!query.noOwner || !e.owner) &&
      (!query.transfer || e.transfer !== undefined) &&
      (!query.claims || e.claims.length > 0),
  );
  return shown.sort(
    query.sort === "owner"
      ? (a, b) =>
          a.owner && b.owner
            ? a.owner.localeCompare(b.owner, "en") || byName(a, b)
            : a.owner
              ? -1
              : b.owner
                ? 1
                : byName(a, b)
      : byName,
  );
}

export const OWNERSHIP_COLUMNS = [
  "id",
  "name",
  "country",
  "status",
  "owner",
  "editors",
  "transfer_to",
  "transfer_expires",
  "claims",
  "claimants",
] as const;

/**
 * Quoted as the Atlas's own CSV download does (shared/src/snapshot.ts): RFC 4180, and text that
 * a spreadsheet would run as a formula gets a leading `'`.
 */
export function csvCell(value: string | number): string {
  const s = typeof value === "string" && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** The entries shown, in their order, as a CSV file's text (specs/ownership-review). */
export function ownershipCsv(entries: OwnershipEntry[]): string {
  const lines = [OWNERSHIP_COLUMNS.join(",")];
  for (const e of entries) {
    lines.push(
      [
        e.id,
        e.name,
        e.country,
        e.status,
        e.owner,
        e.editors.join(" "),
        e.transfer?.to ?? "",
        e.transfer?.expires_at ?? "",
        e.claims.length,
        e.claims.map((c) => c.username).join(" "),
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return `${lines.join("\r\n")}\r\n`;
}

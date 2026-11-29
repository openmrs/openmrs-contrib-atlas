import { appendFilters, applyFilters, hasFilters, listsOf, type Filters } from "./filters.ts";
import { toRawRows, text } from "./rows.ts";
import { COLUMNS, type Cell } from "./schema.ts";
import type { AtlasSnapshot, PublicMarker } from "./snapshot.ts";
import { toIsoDate } from "./validate.ts";

/**
 * The public RSS feed at /rss, built from the change log and the published snapshot.
 * See openspec specs/change-feed. Only each change's time, marker and kind are read from the
 * log; who made it and which fields changed never reach the output.
 */

/**
 * How many log rows to read for events, and how many items a feed has. The rows reach well back,
 * so a small organisation's filtered feed still has items (specs/change-feed).
 */
export const FEED_SOURCE_ROWS = 5000;
export const FEED_ITEMS = 50;

/** Fields whose changes are not news: nothing public changed. */
const PRIVATE_FIELDS = new Set(["owner", "editors", "contact_name", "contact_email"]);

type Kind = "add" | "update" | "confirm" | "close" | "reopen";

const TITLES: Record<Kind, (name: string) => string> = {
  add: (name) => `${name} joins the Atlas`,
  update: (name) => `${name} entry updated`,
  confirm: (name) => `${name} confirmed as still current`,
  close: (name) => `${name} has closed`,
  reopen: (name) => `${name} has reopened`,
};

/**
 * One change for the feeds: what kind, to which marker, and when (ISO). Nothing else from the log,
 * so the saved events (feed-events.json) hold no names or fields.
 */
export interface FeedEvent {
  kind: Kind;
  id: string;
  at: string;
}

/** What a publish saves for filtered feeds; never served as a file. */
export interface FeedEvents {
  generated_at: string;
  events: FeedEvent[];
}

/** The kind of a logged change for the feed, or undefined if it isn't news. */
function kindOf(action: string, fields: Cell): Kind | undefined {
  switch (action) {
    case "add":
      return "add";
    case "confirm":
      return "confirm";
    case "close":
      return "close";
    case "reopen":
      return "reopen";
    case "edit": {
      const names = fieldNames(fields);
      // Saving the form unchanged restarts the clock, which is a confirmation.
      if (names.length === 0) return "confirm";
      return names.every((n) => PRIVATE_FIELDS.has(n)) ? undefined : "update";
    }
    default:
      // Transfers, offers and deletions are not published.
      return undefined;
  }
}

/** Field names from a log row's `fields` cell: strings, or `{ field, from, to }` objects. */
function fieldNames(cell: Cell): string[] {
  try {
    const parsed: unknown = JSON.parse(text(cell) || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((f: unknown) => (typeof f === "string" ? f : (f as { field?: unknown } | null)?.field))
      .filter((f): f is string => typeof f === "string");
  } catch {
    // An unreadable entry is treated as a public change rather than dropped silently.
    return ["unknown"];
  }
}

/** The feed's events from the newest `rows` log rows, newest first, for every marker. */
export function feedEvents(changes: Cell[][], rows = FEED_SOURCE_ROWS): FeedEvent[] {
  if (changes.length === 0) return [];
  const raw = toRawRows(
    [changes[0]!, ...changes.slice(1).slice(-rows)],
    COLUMNS.changes,
    "changes",
  );
  const out: FeedEvent[] = [];
  for (const { cells } of raw) {
    const kind = kindOf(text(cells.action), cells.fields);
    const at = new Date(toIsoDate(cells.timestamp) ?? "");
    const id = text(cells.marker_id);
    if (kind && id && !Number.isNaN(at.getTime())) out.push({ kind, id, at: at.toISOString() });
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

/** Characters XML 1.0 can't hold at all are dropped; the rest are escaped. */
function xml(value: string): string {
  return (
    value
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;")
  );
}

function summary(marker: PublicMarker): string {
  const parts = [marker.organisation, marker.type, marker.country];
  if (marker.site_count && marker.site_count > 1) parts.push(`${marker.site_count} sites`);
  if (marker.status === "closed") parts.push("Closed");
  return parts.filter(Boolean).join(" · ");
}

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
function countryName(code: string): string {
  try {
    return countryNames.of(code) ?? code;
  } catch {
    return code;
  }
}

/** The filters in words, for a filtered feed's title ("Partners In Health · Kenya") and description. */
export function describeFilters(filters: Filters): { title: string; details: string[] } {
  const parts: [string, string[]][] = [
    ["Organisation", filters.organisations],
    ["Country", filters.countries.map(countryName)],
    ["Type", filters.types],
    ["Distribution", filters.distributions],
    ["OpenMRS version", filters.versions],
  ];
  const title = parts.flatMap(([, values]) => values);
  const details = parts
    .filter(([, values]) => values.length > 0)
    .map(([label, values]) => `${label}: ${values.join(", ")}`);
  if (filters.confirmedWithinYears !== undefined) {
    const years = filters.confirmedWithinYears;
    const text = `confirmed in the last ${years} ${years === 1 ? "year" : "years"}`;
    title.push(text.charAt(0).toUpperCase() + text.slice(1));
    details.push(`Only sites ${text}`);
  }
  if (filters.hideClosed) {
    title.push("Open sites only");
    details.push("Open sites only");
  }
  return { title: title.join(" · "), details };
}

/** RSS 2.0 for the newest published-marker events. `siteUrl` has no trailing slash. */
export function toRss(snapshot: AtlasSnapshot, changes: Cell[][], siteUrl: string): string {
  return feedRss(snapshot, feedEvents(changes), siteUrl);
}

/**
 * RSS 2.0 for the newest events of the published markers, or only those the filters match, as
 * the map matches them (specs/change-feed, "Filtered feeds"). `now` judges `confirmed=`.
 */
export function feedRss(
  snapshot: AtlasSnapshot,
  events: FeedEvent[],
  siteUrl: string,
  filters?: Filters,
  now = new Date(),
): string {
  const site = siteUrl.replace(/\/+$/, "");
  const filtered = filters && hasFilters(filters) ? filters : undefined;
  const shown = filtered
    ? applyFilters(snapshot.markers, filtered, now, listsOf(snapshot))
    : snapshot.markers;
  const markers = new Map(shown.map((m) => [m.id, m]));
  const items = events
    .filter((e) => markers.has(e.id))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, FEED_ITEMS)
    .map((e) => {
      const marker = markers.get(e.id)!;
      const link = `${site}/?marker=${encodeURIComponent(marker.id)}`;
      const at = new Date(e.at);
      return [
        "    <item>",
        `      <title>${xml(TITLES[e.kind](marker.name))}</title>`,
        `      <link>${xml(link)}</link>`,
        `      <guid isPermaLink="false">${xml(`${marker.id}/${e.kind}/${at.toISOString()}`)}</guid>`,
        `      <pubDate>${at.toUTCString()}</pubDate>`,
        `      <description>${xml(summary(marker))}</description>`,
        "    </item>",
      ].join("\n");
    });

  let title = "OpenMRS Atlas";
  let description = "New and updated OpenMRS implementations on the OpenMRS Atlas";
  let query = "";
  if (filtered) {
    const words = describeFilters(filtered);
    title = `OpenMRS Atlas: ${words.title}`;
    description = `${description}. ${words.details.join(". ")}.`;
    const params = new URLSearchParams();
    appendFilters(params, filtered);
    query = `?${params.toString()}`;
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    `    <title>${xml(title)}</title>`,
    `    <link>${xml(`${site}/${query}`)}</link>`,
    `    <description>${xml(description)}</description>`,
    "    <language>en</language>",
    `    <lastBuildDate>${new Date(snapshot.generated_at).toUTCString()}</lastBuildDate>`,
    `    <atom:link href="${xml(`${site}/rss${query}`)}" rel="self" type="application/rss+xml"/>`,
    ...items,
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
}

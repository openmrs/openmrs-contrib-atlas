/**
 * The Atlas sheet: tab names, column headers and the record types they hold.
 * See openspec specs/marker-data.
 */

export const TABS = {
  markers: "markers",
  private: "private",
  changes: "changes",
  pending: "pending",
  claims: "claims",
  reminders: "reminders",
  unsubscribed: "unsubscribed",
  messages: "messages",
  types: "types",
  distributions: "distributions",
  versions: "versions",
  problems: "problems",
} as const;

export const COLUMNS = {
  markers: [
    "id",
    "name",
    "organisation",
    "latitude",
    "longitude",
    "type",
    "distribution",
    "openmrs_version",
    "site_count",
    "url",
    "logo_url",
    "notes",
    "started_at",
    "created_at",
    "updated_at",
    "confirmed_at",
    "status",
    "contact",
  ],
  private: ["id", "owner", "editors", "contact_name", "contact_email"],
  changes: ["timestamp", "user", "marker_id", "action", "fields"],
  pending: ["marker_id", "from", "to", "created_at", "expires_at"],
  claims: [
    "id",
    "marker_id",
    "username",
    "message",
    "created_at",
    "status",
    "decided_by",
    "decided_at",
    "reason",
  ],
  reminders: ["marker_id", "stage", "confirmed_at", "username", "sent_at", "result"],
  unsubscribed: ["username", "unsubscribed_at"],
  messages: ["marker_id", "sent_at", "username", "result"],
  types: ["name", "colour", "sort"],
  distributions: ["name", "url"],
  versions: ["version", "release_date"],
  problems: ["marker_id", "row", "reasons"],
} as const satisfies Record<keyof typeof TABS, readonly string[]>;

/**
 * Columns a tab can be read without. A sheet set up before `contact` existed reads as contact off
 * for every marker (specs/contact-relay), and one set up before `started_at` as no start dates
 * (specs/marker-data); writing either needs its column.
 */
export const OPTIONAL_COLUMNS = new Set<string>(["contact", "started_at"]);

/** The columns a tab must have to be read. */
export function requiredColumns(tab: keyof typeof TABS): readonly string[] {
  return COLUMNS[tab].filter((c) => !OPTIONAL_COLUMNS.has(c));
}

/** Limits on a message sent through a marker's Contact form (specs/contact-relay). */
export const MESSAGE_LIMITS = {
  name: { min: 1, max: 100 },
  message: { min: 10, max: 2000 },
  email: { max: 320 },
} as const;

/** What a relayed message came to (specs/contact-relay). */
export const MESSAGE_RESULTS = ["sent", "withheld", "failed", "trapped", "limited"] as const;
export type MessageResult = (typeof MESSAGE_RESULTS)[number];

/** A `contact` cell that turns messages on: "yes" in any case, or a ticked checkbox. */
export function contactOn(cell: Cell): boolean {
  return (
    cell === true ||
    String(cell ?? "")
      .trim()
      .toLowerCase() === "yes"
  );
}

/** Columns whose cells must be plain text in the sheet, so "1.10" is not turned into 1.1. */
export const TEXT_COLUMNS = new Set<string>([
  "id",
  "openmrs_version",
  "version",
  "started_at",
  "created_at",
  "updated_at",
  "confirmed_at",
  "release_date",
  "timestamp",
  "owner",
  "editors",
  "marker_id",
  "from",
  "to",
  "expires_at",
  "username",
  "sent_at",
  "unsubscribed_at",
  "decided_by",
  "decided_at",
]);

/** A claim's life (specs/marker-claims). */
export const CLAIM_STATUSES = ["pending", "approved", "declined", "withdrawn"] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

export const MARKER_STATUSES = ["active", "hidden", "closed", "deleted"] as const;
export type MarkerStatus = (typeof MARKER_STATUSES)[number];

/** A cell as returned by the Sheets API with UNFORMATTED_VALUE rendering. */
export type Cell = string | number | boolean | null | undefined;

export interface Marker {
  id: string;
  name: string;
  organisation?: string;
  latitude: number;
  longitude: number;
  type: string;
  distribution?: string;
  openmrs_version?: string;
  /** Omitted means 1. */
  site_count?: number;
  url?: string;
  logo_url?: string;
  notes?: string;
  /** When the site began using OpenMRS: `YYYY` or `YYYY-MM` (specs/marker-data). */
  started_at?: string;
  created_at?: string;
  updated_at?: string;
  confirmed_at?: string;
  status: MarkerStatus;
  /** Accepts messages through the Atlas (specs/contact-relay). Omitted means no. */
  contact?: true;
}

export interface PrivateRow {
  id: string;
  owner?: string;
  /** Keycloak usernames. */
  editors: string[];
  contact_name?: string;
  contact_email?: string;
}

export interface MarkerType {
  name: string;
  colour: string;
  sort: number;
}

export interface Distribution {
  name: string;
  url?: string;
}

export interface Version {
  version: string;
  release_date?: string;
}

export interface Lookups {
  types: MarkerType[];
  distributions: Distribution[];
  versions: Version[];
}

/** One invalid marker row, as written to the problems tab. */
export interface Problem {
  markerId?: string;
  /** 1-based sheet row number, counting the header as row 1. */
  row: number;
  reasons: string[];
}

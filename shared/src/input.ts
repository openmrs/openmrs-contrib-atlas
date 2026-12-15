import { canonical, OTHER_MAX_LENGTH, spellings } from "./lookups.ts";
import { COLUMNS, MESSAGE_LIMITS, type Cell, type Lookups, type Marker } from "./schema.ts";
import { validateMarkers } from "./validate.ts";

/**
 * Marker fields changed through the Atlas. See openspec specs/marker-editing.
 * Other columns (id, dates, status) are set by the service, never by the form.
 */
export const EDITABLE_FIELDS = [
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
] as const;
export type EditableField = (typeof EDITABLE_FIELDS)[number];

/**
 * The edit form's contact group, sent together because they share the `contact` permission.
 * `contact` ("yes" or blank) is saved on the public marker row; the others on its private row.
 */
export const CONTACT_FIELDS = ["contact_name", "contact_email", "contact"] as const;
export type ContactField = (typeof CONTACT_FIELDS)[number];

const MAX_LENGTH: Record<string, number> = {
  name: 200,
  organisation: 200,
  url: 2000,
  logo_url: 2000,
  notes: 2000,
  contact_name: 200,
  contact_email: 320,
  // Other values only: a list entry is never refused (specs/marker-editing).
  ...OTHER_MAX_LENGTH,
};

/** The distribution and version lists, by field. */
function lists(lookups: Lookups): Record<"distribution" | "openmrs_version", string[]> {
  return {
    distribution: lookups.distributions.map((d) => d.name),
    openmrs_version: lookups.versions.map((v) => v.version),
  };
}

/**
 * Distribution and version spelled as their list entry when they match one ignoring case, so
 * the sheet holds the list's spelling. Other fields are returned unchanged.
 */
export function canonicalFields(
  fields: Record<string, Cell>,
  lookups: Lookups,
): Record<string, Cell> {
  const out = { ...fields };
  for (const [field, list] of Object.entries(lists(lookups))) {
    const value = out[field];
    if (typeof value === "string") out[field] = canonical(value, spellings(list));
  }
  return out;
}

export interface FieldError {
  field: string;
  reason: string;
}

/**
 * Length and format limits, applied only to values a person is changing. With the lookups, a
 * distribution or version on its list is exempt from its limit.
 */
export function checkLimits(changed: Record<string, Cell>, lookups?: Lookups): FieldError[] {
  const errors: FieldError[] = [];
  const onList = lookups ? lists(lookups) : undefined;
  for (const [field, value] of Object.entries(changed)) {
    const list = onList?.[field as keyof typeof onList];
    if (list?.includes(String(value ?? ""))) continue;
    const limit = MAX_LENGTH[field];
    if (limit !== undefined && String(value ?? "").length > limit) {
      errors.push({ field, reason: `${field} must be ${limit} characters or fewer` });
    }
  }
  const email = String(changed.contact_email ?? "").trim();
  if (email && !isEmail(email)) {
    errors.push({ field: "contact_email", reason: "contact_email must be an email address" });
  }
  return errors;
}

/** The marker rules for one whole row, with each reason tied to the field it is about. */
export function checkMarkerRow(
  cells: Record<string, Cell>,
  lookups: Lookups,
): { marker?: Marker; errors: FieldError[] } {
  const row = COLUMNS.markers.map((c) => cells[c] ?? "");
  const { markers, problems } = validateMarkers([[...COLUMNS.markers], row], lookups);
  const errors = (problems[0]?.reasons ?? []).map((reason) => ({
    field: fieldOf(reason),
    reason,
  }));
  return { marker: markers[0], errors };
}

function fieldOf(reason: string): string {
  const unknown = /^unknown (\w+):/.exec(reason);
  return unknown ? unknown[1]! : (reason.split(" ")[0] ?? "");
}

/** Looks like an email address. Delivery is what proves it. */
export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/**
 * The rules for a contact message, with the texts the form shows. `email` is checked only when
 * given: signed-in senders use the email on their OpenMRS ID.
 */
export function checkMessage(input: {
  name: string;
  message: string;
  email?: string;
}): FieldError[] {
  const errors: FieldError[] = [];
  const name = input.name.trim();
  const message = input.message.trim();
  if (name.length < MESSAGE_LIMITS.name.min) {
    errors.push({ field: "name", reason: "Please give your name." });
  } else if (name.length > MESSAGE_LIMITS.name.max) {
    errors.push({ field: "name", reason: "Your name must be 100 characters or fewer." });
  }
  if (message.length < MESSAGE_LIMITS.message.min) {
    errors.push({ field: "message", reason: "Your message must be at least 10 characters." });
  } else if (message.length > MESSAGE_LIMITS.message.max) {
    errors.push({ field: "message", reason: "Your message must be 2,000 characters or fewer." });
  }
  if (input.email !== undefined) {
    const email = input.email.trim();
    if (!email) errors.push({ field: "email", reason: "Please give your email address." });
    else if (email.length > MESSAGE_LIMITS.email.max || !isEmail(email)) {
      errors.push({ field: "email", reason: "That doesn't look like an email address." });
    }
  }
  return errors;
}

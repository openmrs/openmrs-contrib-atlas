import type { PublicMarker, Role } from "@openmrs-atlas/shared";
import { getToken, sessionEnded } from "../auth/session.ts";
import { config } from "../config.ts";

export interface FieldError {
  field: string;
  reason: string;
}

export class ApiError extends Error {
  status: number;
  errors: FieldError[];
  /** `sign-in-again`: a weighty action needs a recent sign-in (specs/user-sign-in). */
  code?: string;

  constructor(status: number, message: string, errors: FieldError[] = [], code?: string) {
    super(message);
    this.status = status;
    this.errors = errors;
    this.code = code;
  }
}

/** The service wants a fresh sign-in for this action; the session itself is fine. */
export const needsSignInAgain = (err: unknown): boolean =>
  err instanceof ApiError && err.status === 401 && err.code === "sign-in-again";

/** The session has ended, as opposed to a weighty action asking for a fresh sign-in. */
export const sessionHasEnded = (err: unknown): boolean =>
  err instanceof ApiError && err.status === 401 && err.code !== "sign-in-again";

export interface MyMarker {
  id: string;
  name: string;
  role: Role;
  status: string;
  /** `YYYY` or `YYYY-MM` when known (specs/marker-ownership). */
  started_at?: string;
  created_at?: string;
  confirmed_at: string;
  problems?: string[];
}

export interface Offer {
  marker_id: string;
  name: string;
  from: string;
  expires_at: string;
}

/** One of the person's own claims, waiting for a decision (specs/marker-claims). */
export interface MyClaim {
  id: string;
  marker_id: string;
  name: string;
  created_at: string;
  /** The marker has an owner, who may decide the claim too. */
  owned?: boolean;
}

/** A pending claim as admins, and the marker's owner, see it, with the claimant's message. */
export interface ClaimToReview extends MyClaim {
  username: string;
  message: string;
  /** On a marker this person owns. */
  mine?: boolean;
}

export interface Me {
  username: string;
  admin: boolean;
  /** Their own email, from their sign-in: where reminders go. */
  email?: string;
  /** False once they have unsubscribed from reminders. */
  reminders?: boolean;
  markers: MyMarker[];
  offers: Offer[];
  /** Markers this person may claim: no owner, or an owner who let them lapse. */
  claimable?: string[];
  /** Of `claimable`, those with an owner. */
  lapsed?: string[];
  /** Markers they may claim again on a date, after a decline. */
  claimAgain?: { marker_id: string; until: string }[];
  claims?: MyClaim[];
  /** Claims they may decide: every one for admins, those on their own markers for an owner. */
  review?: ClaimToReview[];
  /** Admins only: the Atlas's Google Sheet, for bulk edits. */
  sheetUrl?: string;
}

const claimPath = (markerId: string, claimId?: string) =>
  `${markerPath(markerId)}/claims${claimId ? `/${encodeURIComponent(claimId)}` : ""}`;

export const claimMarker = (markerId: string, message: string) =>
  api<{ claim: { id: string } }>(claimPath(markerId), "POST", { message });

export const withdrawClaim = (markerId: string, claimId: string) =>
  api<{ ok: true }>(claimPath(markerId, claimId), "DELETE");

export const approveClaim = (markerId: string, claimId: string) =>
  api<MarkerResult>(`${claimPath(markerId, claimId)}/approve`, "POST");

export const declineClaim = (markerId: string, claimId: string, reason: string) =>
  api<{ ok: true }>(`${claimPath(markerId, claimId)}/decline`, "POST", { reason });

export interface AccountSummary {
  username: string;
  name: string;
}

/** Suggestions for an OpenMRS ID field: usernames and names only. */
export async function searchAccounts(q: string): Promise<AccountSummary[]> {
  const { accounts } = await api<{ accounts: AccountSummary[] }>(
    `/accounts?q=${encodeURIComponent(q)}`,
  );
  return accounts;
}

export interface MarkerForm {
  id: string;
  role: Role;
  version: string;
  status: string;
  fields: Record<string, string | number>;
  problems: string[];
  contact?: { contact_name: string; contact_email: string; contact?: string };
  owner?: string;
  editors?: string[];
  offer_to?: string;
}

/** What the service says after a change that may have touched the public map. */
export interface MarkerResult {
  id?: string;
  version: string;
  status: string;
  marker: PublicMarker | null;
  published: boolean;
  editors?: string[];
  offer_to?: string;
}

export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const token = await getToken();
  if (token === undefined) {
    sessionEnded();
    throw new ApiError(401, "Please sign in.");
  }
  const form = body instanceof FormData;
  const res = await fetch(`${config.apiBaseUrl}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body && !form ? { "Content-Type": "application/json" } : {}),
    },
    body: form ? body : body ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    errors?: FieldError[];
    code?: string;
  };
  // A request for a fresh sign-in isn't the end of the session.
  if (res.status === 401 && data.code !== "sign-in-again") sessionEnded();
  if (!res.ok) {
    throw new ApiError(res.status, data.error ?? "Something went wrong.", data.errors, data.code);
  }
  return data as T;
}

export const markerPath = (id: string) => `/markers/${encodeURIComponent(id)}`;

/** Told to whoever made a change: they see it now, others when the cached files expire. */
export function savedNotice(published: boolean): string {
  return published
    ? "Saved. Others will see this within 10 minutes."
    : "Saved. Others will see this after the next publish, within a day at most.";
}

/**
 * What sending a message did: delivered, waiting for the visitor to confirm their address, or
 * held back by a test site's email allowlist (staging), so nothing was emailed.
 */
export type ContactState = "sent" | "confirm" | "withheld";

/**
 * Sends a message through a marker's Contact form (specs/contact-relay). Signed in, it goes as
 * the person, with replies to the email on their OpenMRS ID; otherwise `email` is required and
 * the service emails a link to confirm it first.
 */
export async function sendContact(
  markerId: string,
  body: { name: string; message: string; email?: string; website?: string },
  signedIn: boolean,
): Promise<ContactState> {
  const path = `/contact/${encodeURIComponent(markerId)}`;
  if (signedIn) return (await api<{ state: ContactState }>(path, "POST", body)).state;
  const res = await fetch(`${config.apiBaseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as {
    state?: ContactState;
    error?: string;
    errors?: FieldError[];
  };
  if (!res.ok) throw new ApiError(res.status, data.error ?? "Something went wrong.", data.errors);
  return data.state ?? "confirm";
}

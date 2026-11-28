/**
 * The one weighty action waiting on a fresh sign-in (specs/user-sign-in, "Weighty actions need
 * a recent sign-in"). It lives in this tab's sessionStorage, so it never reaches another tab, and
 * taking it removes it, so a reload can't repeat it.
 */

export type PendingKind = "offer" | "editors" | "save" | "approve-claim" | "decline-claim";

interface Pending {
  kind: PendingKind;
  markerId: string;
  input: unknown;
  /** When the person pressed the button, in ms. */
  at: number;
}

const KEY = "atlas.pending";
/** Longer than this between pressing and returning, and the person is asked instead. */
export const PENDING_MS = 10 * 60_000;

/** Remembers the action the person pressed, to finish once they've signed in again. */
export function rememberPending(kind: PendingKind, markerId: string, input: unknown): void {
  const pending: Pending = { kind, markerId, input, at: Date.now() };
  try {
    sessionStorage.setItem(KEY, JSON.stringify(pending));
  } catch {
    // Without storage, the person finishes it themselves after signing in.
  }
}

/**
 * The input of the action waiting for this marker, if it's that kind and recent enough; nothing
 * otherwise. Either way the entry is gone afterwards, so it's done at most once.
 */
export function takePending<T>(kind: PendingKind, markerId: string): T | undefined {
  let pending: Pending | undefined;
  try {
    const stored = sessionStorage.getItem(KEY);
    if (!stored) return undefined;
    pending = JSON.parse(stored) as Pending;
    // Another kind or marker leaves it for its own component; anything stale goes.
    if (pending.kind !== kind || pending.markerId !== markerId) {
      if (Date.now() - pending.at > PENDING_MS) sessionStorage.removeItem(KEY);
      return undefined;
    }
    sessionStorage.removeItem(KEY);
  } catch {
    return undefined;
  }
  return Date.now() - pending.at <= PENDING_MS ? (pending.input as T) : undefined;
}

import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api.ts";

/** Names already looked up this visit. Failures aren't kept, so asking again retries. */
const names = new Map<string, string>();

/** Waits this long after pointing or focusing, so passing over a list looks nobody up. */
export const LOOKUP_DELAY_MS = 300;

/** For tests: forget the names looked up so far. */
export function forgetNames() {
  names.clear();
}

/**
 * An OpenMRS ID that shows the account's name beside it once an admin points at it, focuses it
 * or taps it (specs/ownership-review, "Account names on demand"). One lookup per account per
 * visit, through the service's account check and its search limit.
 */
export function AccountName({ username }: { username: string }) {
  const key = username.toLowerCase();
  const [name, setName] = useState(() => names.get(key));
  const [state, setState] = useState<"idle" | "loading" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const live = useRef(true);

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      clearTimeout(timer.current);
    };
  }, []);

  const lookUp = async () => {
    const known = names.get(key);
    if (known !== undefined) {
      setName(known);
      return;
    }
    setState("loading");
    try {
      const account = await api<{ username: string; name: string }>(
        `/accounts/${encodeURIComponent(username)}`,
      );
      names.set(key, account.name);
      if (live.current) {
        setName(account.name);
        setState("idle");
      }
    } catch {
      if (live.current) setState("failed");
    }
  };

  const ask = (now = false) => {
    if (name !== undefined || state === "loading") return;
    clearTimeout(timer.current);
    if (now) void lookUp();
    else timer.current = setTimeout(() => void lookUp(), LOOKUP_DELAY_MS);
  };
  const cancel = () => clearTimeout(timer.current);

  return (
    <span
      className="account-id"
      tabIndex={0}
      onPointerEnter={() => ask()}
      onPointerLeave={cancel}
      onFocus={() => ask()}
      onBlur={cancel}
      onClick={() => ask(true)}
    >
      {username}
      {name !== undefined && name !== "" && <span className="account-full-name"> ({name})</span>}
      {state === "loading" && <span className="account-full-name"> (looking up…)</span>}
      {state === "failed" && <span className="account-full-name"> (name unavailable)</span>}
    </span>
  );
}

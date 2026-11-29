import { config } from "../config.ts";

type Gtag = (...args: unknown[]) => void;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: Gtag;
  }
}

/** Loads Google Analytics only when a measurement id is configured (specs/map-view, "Usage analytics"). */
export function initAnalytics(gaId = config.gaId): void {
  if (!gaId || window.gtag) return;
  window.dataLayer = window.dataLayer ?? [];
  window.gtag = function gtag() {
    // gtag.js expects the arguments object itself.
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments);
  };
  window.gtag("js", new Date());
  // The address as opened, before the app rewrites it: campaign tags such as utm_source=embed
  // are dropped from the address bar, and gtag.js reads the page only once it has loaded.
  window.gtag("config", gaId, { page_location: window.location.href });
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
  document.head.appendChild(script);
}

export type AtlasEvent =
  | "search"
  | "filter_change"
  | "marker_open"
  | "list_open"
  | "download"
  | "share"
  | "claim"
  // The Contact form, with the marker's id and nothing from the message (specs/map-view).
  | "contact_open"
  | "contact_sent";

export function track(event: AtlasEvent, params: Record<string, string | number> = {}): void {
  window.gtag?.("event", event, params);
}

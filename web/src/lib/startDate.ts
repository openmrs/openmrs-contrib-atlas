import {
  FIRST_START_YEAR,
  formatStartDate,
  MONTH_NAMES,
  startDateKey,
} from "@openmrs-atlas/shared/start-date";
import type { PublicMarker } from "./types.ts";

export { FIRST_START_YEAR, MONTH_NAMES };

/**
 * The date shown for a site: "Since" its start date when known, otherwise when it was added to
 * the Atlas, so a start date is never implied (specs/map-view, "Dates in the marker details").
 */
export interface SiteDate {
  kind: "since" | "added";
  /** "March 2019", "2019" or "November 2012". */
  long: string;
  /** "Mar 2019", "2019" or "Nov 2012", for the list. */
  short: string;
  /** "Since March 2019" or "Added to Atlas November 2012". */
  label: string;
}

type Dated = Pick<PublicMarker, "started_at" | "created_at">;

/** `YYYY-MM` of an ISO timestamp, in UTC so a marker added at midnight keeps its month. */
function isoMonth(iso: string | undefined): string | undefined {
  if (!iso) return undefined;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return undefined;
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function siteDate(marker: Dated): SiteDate | undefined {
  if (marker.started_at) {
    const long = formatStartDate(marker.started_at);
    return {
      kind: "since",
      long,
      short: formatStartDate(marker.started_at, "short"),
      label: `Since ${long}`,
    };
  }
  const added = isoMonth(marker.created_at);
  if (!added) return undefined;
  const long = formatStartDate(added);
  return {
    kind: "added",
    long,
    short: formatStartDate(added, "short"),
    label: `Added to Atlas ${long}`,
  };
}

/**
 * The "Date" sort's key, `YYYY-MM`: the start date when known (a year alone counting as its
 * January), otherwise the month added. Undefined when neither is known.
 */
export function siteSortKey(marker: Dated): string | undefined {
  return marker.started_at ? startDateKey(marker.started_at) : isoMonth(marker.created_at);
}

/** A year the month menu can be used with: four digits, from 2004 to this year. */
export function validStartYear(year: string, now = new Date()): boolean {
  if (!/^\d{4}$/.test(year)) return false;
  const n = Number(year);
  return n >= FIRST_START_YEAR && n <= now.getFullYear();
}

/** `YYYY` or `YYYY-MM` from the form's year box and month menu; a month waits for a valid year. */
export function joinStartDate(year: string, month: string, now = new Date()): string {
  const y = year.trim();
  if (!y) return "";
  return month && validStartYear(y, now) ? `${y}-${month}` : y;
}

import { groupOf } from "./lookups.ts";
import type { AtlasSnapshot, PublicMarker } from "./snapshot.ts";

/**
 * The map's filters, shared by the map, the embed page and the filtered feeds, so they always
 * agree on which sites a view shows (specs/map-view, "Filters"; specs/change-feed). This module
 * imports no country data, so the web app can load it.
 */

/** Matches markers with no value for a filtered or coloured attribute. */
export const UNKNOWN = "Unknown";

export interface Filters {
  types: string[];
  distributions: string[];
  versions: string[];
  /** ISO 3166-1 alpha-2 codes. */
  countries: string[];
  /** Organisations as given; matched ignoring case and extra spaces (organisationKey). */
  organisations: string[];
  /** Only markers confirmed within this many years. */
  confirmedWithinYears?: number;
  /** Closed sites are shown unless this is set. */
  hideClosed?: boolean;
}

export const NO_FILTERS: Filters = {
  types: [],
  distributions: [],
  versions: [],
  countries: [],
  organisations: [],
};

/** The distribution and version lists, for telling list values from Other values. */
export interface Lists {
  distributions: ReadonlySet<string>;
  versions: ReadonlySet<string>;
}

export function listsOf(snapshot: AtlasSnapshot | undefined): Lists {
  return {
    distributions: new Set(snapshot?.distributions.map((d) => d.name) ?? []),
    versions: new Set(snapshot?.versions.map((v) => v.version) ?? []),
  };
}

/** The marker's distribution, or `OTHER` when it is not on the list; undefined when blank. */
export const distributionGroup = (m: PublicMarker, lists: Lists) =>
  groupOf(m.distribution, lists.distributions);

/** The marker's version, or `OTHER` when it is not on the list; undefined when blank. */
export const versionGroup = (m: PublicMarker, lists: Lists) =>
  groupOf(m.openmrs_version, lists.versions);

const MS_PER_YEAR = 365.25 * 24 * 60 * 60 * 1000;

/** The date a marker was last confirmed, falling back to its last update or creation. */
export function lastConfirmed(marker: PublicMarker): string | undefined {
  return marker.confirmed_at ?? marker.updated_at ?? marker.created_at;
}

export function yearsSince(iso: string | undefined, now: Date): number {
  if (!iso) return Infinity;
  return (now.getTime() - new Date(iso).getTime()) / MS_PER_YEAR;
}

/**
 * What makes two organisation names the same: case and extra spaces don't count
 * (specs/map-view, "Filter by organisation").
 */
export function organisationKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Each organisation's usual spelling, by key: the most common among the markers, ties
 * alphabetical. The filter panel lists these, and filtered feeds name them.
 */
export function organisationSpellings(markers: PublicMarker[]): Map<string, string> {
  const spellings = new Map<string, Map<string, number>>();
  for (const m of markers) {
    const name = m.organisation?.trim().replace(/\s+/g, " ");
    if (!name) continue;
    const key = organisationKey(name);
    const counts = spellings.get(key) ?? new Map<string, number>();
    counts.set(name, (counts.get(name) ?? 0) + 1);
    spellings.set(key, counts);
  }
  return new Map(
    [...spellings].map(([key, counts]) => [
      key,
      [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]![0],
    ]),
  );
}

function matchesOrganisation(selected: string[], value: string | undefined): boolean {
  if (selected.length === 0) return true;
  if (!value?.trim()) return false;
  const key = organisationKey(value);
  return selected.some((s) => organisationKey(s) === key);
}

function matches(selected: string[], value: string | undefined): boolean {
  return selected.length === 0 || selected.includes(value ?? UNKNOWN);
}

/** Distribution and version filters match by group, so "Other" matches every Other value. */
export function applyFilters<M extends PublicMarker>(
  markers: M[],
  filters: Filters,
  now: Date,
  lists: Lists,
): M[] {
  return markers.filter(
    (m) =>
      matches(filters.types, m.type) &&
      matches(filters.distributions, distributionGroup(m, lists)) &&
      matches(filters.versions, versionGroup(m, lists)) &&
      matches(filters.countries, m.country) &&
      matchesOrganisation(filters.organisations, m.organisation) &&
      !(filters.hideClosed && m.status === "closed") &&
      (filters.confirmedWithinYears === undefined ||
        yearsSince(lastConfirmed(m), now) <= filters.confirmedWithinYears),
  );
}

export function hasFilters(filters: Filters): boolean {
  return (
    filters.types.length +
      filters.distributions.length +
      filters.versions.length +
      filters.countries.length +
      filters.organisations.length >
      0 ||
    filters.confirmedWithinYears !== undefined ||
    Boolean(filters.hideClosed)
  );
}

/**
 * Filters from an address's query, as a shared view writes them:
 *   type=, dist=, version=, country=, org=   repeated once per selected value
 *   confirmed=<years>
 *   closed=hide
 */
export function parseFilters(params: URLSearchParams): Filters {
  const filters: Filters = {
    types: params.getAll("type"),
    distributions: params.getAll("dist"),
    versions: params.getAll("version"),
    countries: params.getAll("country"),
    organisations: params.getAll("org"),
  };
  const years = Number(params.get("confirmed"));
  if (params.has("confirmed") && years > 0) filters.confirmedWithinYears = years;
  if (params.get("closed") === "hide") filters.hideClosed = true;
  return filters;
}

/** Adds the filters to a query, in the order `parseFilters` reads them. */
export function appendFilters(params: URLSearchParams, filters: Filters): void {
  filters.types.forEach((v) => params.append("type", v));
  filters.distributions.forEach((v) => params.append("dist", v));
  filters.versions.forEach((v) => params.append("version", v));
  filters.countries.forEach((v) => params.append("country", v));
  filters.organisations.forEach((v) => params.append("org", v));
  if (filters.confirmedWithinYears !== undefined) {
    params.set("confirmed", String(filters.confirmedWithinYears));
  }
  if (filters.hideClosed) params.set("closed", "hide");
}

import { useMemo } from "react";
import { countryName } from "../lib/countries.ts";
import { hasFilters, organisationKey } from "../lib/filters.ts";
import { distributionGroup, OTHER, versionGroup, type Lists } from "../lib/groups.ts";
import { NO_FILTERS, UNKNOWN, type Filters, type PublicMarker } from "../lib/types.ts";
import { useEscape } from "./useEscape.ts";

interface Props {
  markers: PublicMarker[];
  /** Lookup order for each list, so options read in a sensible order. */
  order: { types: string[]; distributions: string[]; versions: string[] };
  /** The distribution and version lists, which tell their values from Other values. */
  lists: Lists;
  filters: Filters;
  onChange: (filters: Filters) => void;
  onClose: () => void;
}

type ListKey = "types" | "distributions" | "versions" | "countries";

function present(markers: PublicMarker[], pick: (m: PublicMarker) => string | undefined) {
  return new Set(markers.map((m) => pick(m) ?? UNKNOWN));
}

/**
 * One option per organisation, ignoring case and extra spaces, shown in the spelling most markers
 * use (ties go to the alphabetically first), sorted (specs/map-view, "Filter by organisation").
 */
export function organisationOptions(markers: PublicMarker[]): string[] {
  const spellings = new Map<string, Map<string, number>>();
  for (const m of markers) {
    const name = m.organisation?.trim().replace(/\s+/g, " ");
    if (!name) continue;
    const key = organisationKey(name);
    const counts = spellings.get(key) ?? new Map<string, number>();
    counts.set(name, (counts.get(name) ?? 0) + 1);
    spellings.set(key, counts);
  }
  return [...spellings.values()]
    .map((counts) => [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]![0])
    .sort((a, b) => a.localeCompare(b));
}

function ordered(values: Set<string>, order: string[]): string[] {
  const known = order.filter((v) => values.has(v));
  const rest = [...values].filter((v) => v !== UNKNOWN && !order.includes(v)).sort();
  return [...known, ...rest, ...(values.has(UNKNOWN) ? [UNKNOWN] : [])];
}

export function FilterPanel({ markers, order, lists, filters, onChange, onClose }: Props) {
  useEscape(onClose);

  const options = useMemo(() => {
    const countries = [...present(markers, (m) => m.country)]
      .filter((c) => c !== UNKNOWN)
      .sort((a, b) => countryName(a).localeCompare(countryName(b)));
    return {
      types: ordered(
        present(markers, (m) => m.type),
        order.types,
      ),
      // List values first, then one Other for every value not on the list, then Unknown.
      distributions: ordered(
        present(markers, (m) => distributionGroup(m, lists)),
        [...order.distributions, OTHER],
      ),
      versions: ordered(
        present(markers, (m) => versionGroup(m, lists)),
        [...order.versions, OTHER],
      ),
      countries,
      organisations: organisationOptions(markers),
    };
  }, [markers, order, lists]);

  // A link may carry another spelling of an organisation, so these compare by key.
  const chosenOrganisation = (value: string) =>
    filters.organisations.some((v) => organisationKey(v) === organisationKey(value));
  function toggleOrganisation(value: string, on: boolean) {
    const others = filters.organisations.filter(
      (v) => organisationKey(v) !== organisationKey(value),
    );
    onChange({ ...filters, organisations: on ? [...others, value] : others });
  }

  function toggle(key: ListKey, value: string, on: boolean) {
    const current = filters[key];
    onChange({ ...filters, [key]: on ? [...current, value] : current.filter((v) => v !== value) });
  }

  function group(key: ListKey, legend: string, label = (v: string) => v) {
    return (
      <fieldset>
        <legend>{legend}</legend>
        {options[key].map((value) => (
          <label key={value}>
            <input
              type="checkbox"
              checked={filters[key].includes(value)}
              onChange={(e) => toggle(key, value, e.target.checked)}
            />
            {label(value)}
          </label>
        ))}
      </fieldset>
    );
  }

  // At the top as well as the bottom, so it's in reach past a long list of organisations.
  const clear = (className: string) => (
    <button
      type="button"
      className={className}
      disabled={!hasFilters(filters)}
      onClick={() => onChange(NO_FILTERS)}
    >
      Clear filters
    </button>
  );

  return (
    <aside className="panel filter-panel" aria-label="Filters">
      <div className="panel-header">
        <h2>Filters</h2>
        <button type="button" className="icon-button" aria-label="Close filters" onClick={onClose}>
          ×
        </button>
      </div>
      {clear("secondary clear-top")}
      <label className="confirmed">
        Confirmed within
        <select
          value={filters.confirmedWithinYears ?? ""}
          onChange={(e) =>
            onChange({
              ...filters,
              confirmedWithinYears: e.target.value ? Number(e.target.value) : undefined,
            })
          }
        >
          <option value="">Any time</option>
          {[1, 2, 3, 5].map((y) => (
            <option key={y} value={y}>
              the last {y === 1 ? "year" : `${y} years`}
            </option>
          ))}
        </select>
      </label>
      {(filters.hideClosed || markers.some((m) => m.status === "closed")) && (
        <label>
          <input
            type="checkbox"
            checked={!filters.hideClosed}
            onChange={(e) => onChange({ ...filters, hideClosed: !e.target.checked || undefined })}
          />
          Show closed sites
        </label>
      )}
      {group("types", "Type")}
      {group("distributions", "Distribution")}
      {group("versions", "OpenMRS version")}
      {group("countries", "Country", countryName)}
      {options.organisations.length > 0 && (
        <fieldset>
          <legend>Organisation</legend>
          {options.organisations.map((value) => (
            <label key={value}>
              <input
                type="checkbox"
                checked={chosenOrganisation(value)}
                onChange={(e) => toggleOrganisation(value, e.target.checked)}
              />
              {value}
            </label>
          ))}
        </fieldset>
      )}
      {clear("secondary")}
    </aside>
  );
}

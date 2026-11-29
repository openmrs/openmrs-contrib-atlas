import type { Map as MapLibreMap } from "maplibre-gl";
import { useCallback, useEffect, useMemo, useState } from "react";
import { config } from "../config.ts";
import { legendEntries, palette } from "../lib/colours.ts";
import { countryName } from "../lib/countries.ts";
import { applyFilters, hasFilters } from "../lib/filters.ts";
import { listsOf } from "../lib/groups.ts";
import { computeStats } from "../lib/stats.ts";
import type { AtlasSnapshot, MapView, PublicMarker } from "../lib/types.ts";
import { parseUrlState, viewLink } from "../lib/urlState.ts";
import { AtlasMap } from "../map/AtlasMap.tsx";
import { LAYERS, toFeatures } from "../map/layers.ts";
import { FIT_MAX_ZOOM, countsText, fromEmbed, markerFromEmbed, markersBounds } from "./view.ts";

type Load = { state: "loading" } | { state: "error" } | { state: "ready"; snapshot: AtlasSnapshot };

interface Props {
  /** The page's query: the same parameters as a link to a view on the Atlas. */
  search: string;
  /** The Atlas's own address, which its links open in a new tab. */
  origin: string;
}

/**
 * The map other websites frame (specs/map-embed): one view of the Atlas, from the live data, with
 * a strip linking to the Atlas and a card for a chosen marker. Nothing here signs in or changes
 * anything.
 */
export function EmbedPage({ search, origin }: Props) {
  const initial = useMemo(() => parseUrlState(search), [search]);
  const [now] = useState(() => new Date());
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [view, setView] = useState<MapView | undefined>(initial.view);
  const [selectedId, setSelectedId] = useState<string>();

  useEffect(() => {
    let current = true;
    fetch(`${config.dataBaseUrl}/${config.dataFile}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<AtlasSnapshot>;
      })
      .then((snapshot) => current && setLoad({ state: "ready", snapshot }))
      .catch(() => current && setLoad({ state: "error" }));
    return () => {
      current = false;
    };
  }, []);

  const snapshot = load.state === "ready" ? load.snapshot : undefined;
  const markers = useMemo(
    () => (snapshot ? applyFilters(snapshot.markers, initial.filters, now, listsOf(snapshot)) : []),
    [snapshot, initial, now],
  );
  const colours = useMemo(
    () => (snapshot ? palette(snapshot, initial.colourBy) : new Map<string, string>()),
    [snapshot, initial],
  );
  const features = useMemo(
    () => toFeatures(markers, initial.colourBy, colours, now),
    [markers, initial, colours, now],
  );
  const legend = useMemo(
    () => legendEntries(markers, initial.colourBy, colours),
    [markers, initial, colours],
  );
  const stats = useMemo(() => computeStats(markers, now), [markers, now]);
  const selected = markers.find((m) => m.id === selectedId);
  const close = useCallback(() => setSelectedId(undefined), []);

  // Fitted when there's no map area in the address and a filter narrows the sites. The map is
  // created once the data is in, so the markers are known by now.
  const onReady = useCallback(
    (map: MapLibreMap) => {
      map.on("click", (e) => {
        const hit = map.queryRenderedFeatures(e.point, {
          layers: [LAYERS.clusters, LAYERS.markers],
        });
        if (hit.length === 0) setSelectedId(undefined);
      });
      const bounds = markersBounds(markers);
      if (initial.view || !hasFilters(initial.filters) || !bounds) return;
      map.fitBounds(bounds, { padding: 48, maxZoom: FIT_MAX_ZOOM, animate: false });
    },
    [markers, initial],
  );

  const atlasUrl = fromEmbed(
    viewLink({ view, colourBy: initial.colourBy, filters: initial.filters }, origin),
  );
  const message =
    load.state === "error"
      ? "The Atlas couldn't be loaded."
      : snapshot && markers.length === 0
        ? "No sites match this map."
        : undefined;

  return (
    <div className="embed">
      {snapshot && (
        <AtlasMap
          features={features}
          initialView={initial.view}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onViewChange={setView}
          onReady={onReady}
          cooperativeGestures
        />
      )}
      <EmbedStrip
        atlasUrl={atlasUrl}
        counts={snapshot && !message ? countsText(stats.markers, stats.countries) : undefined}
        message={message}
        legend={message ? [] : legend}
      />
      {selected && <EmbedCard marker={selected} origin={origin} onClose={close} />}
    </div>
  );
}

interface StripProps {
  atlasUrl: string;
  counts?: string;
  message?: string;
  legend: { value: string; colour: string }[];
}

/** "OpenMRS Atlas", linking to the full Atlas; what the map shows; and a key to its colours. */
export function EmbedStrip({ atlasUrl, counts, message, legend }: StripProps) {
  // The key starts open where there's room for it.
  const [keyOpen] = useState(() => window.innerWidth >= 600);
  return (
    <header className="embed-strip">
      <a className="embed-title" href={atlasUrl} target="_blank" rel="noopener">
        <img src="/openmrs-cross.png" alt="" width="20" height="20" />
        <span>
          OpenMRS <strong>Atlas</strong>
        </span>
      </a>
      {counts && <span className="embed-counts">{counts}</span>}
      {message && (
        <span className="embed-message" role="status">
          {message}
        </span>
      )}
      {legend.length > 0 && (
        <details className="embed-key" open={keyOpen}>
          <summary>Key</summary>
          <ul>
            {legend.map((e) => (
              <li key={e.value}>
                <span className="swatch" style={{ background: e.colour }} aria-hidden="true" />
                {e.value}
              </li>
            ))}
          </ul>
        </details>
      )}
    </header>
  );
}

interface CardProps {
  marker: PublicMarker;
  origin: string;
  onClose: () => void;
}

/** A chosen marker: what it is, and a way to see more on the Atlas. */
export function EmbedCard({ marker, origin, onClose }: CardProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const facts = [marker.type, countryName(marker.country)].filter(Boolean).join(" · ");
  return (
    <section className="embed-card" aria-label={marker.name}>
      <button type="button" className="embed-close" aria-label="Close" onClick={onClose}>
        ×
      </button>
      <h2>{marker.name}</h2>
      {marker.organisation && <p className="embed-org">{marker.organisation}</p>}
      {facts && <p>{facts}</p>}
      <a href={markerFromEmbed(marker.id, origin)} target="_blank" rel="noopener">
        Open in the Atlas
      </a>
    </section>
  );
}

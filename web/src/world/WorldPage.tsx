import type { Map as MapLibreMap } from "maplibre-gl";
import { useEffect, useMemo, useState } from "react";
import { config } from "../config.ts";
import { palette } from "../lib/colours.ts";
import { computeStats } from "../lib/stats.ts";
import type { AtlasSnapshot } from "../lib/types.ts";
import { AtlasMap } from "../map/AtlasMap.tsx";
import { toFeatures } from "../map/layers.ts";
import { worldView } from "../map/worldView.ts";
import { renderPng, type OverlayTheme } from "../export/png.ts";

/**
 * What the service drives to draw the world images (specs/map-export, "World images"): the
 * map alone, as the site draws it, fitted to the world. `render(1)` is the 1080p image and
 * `render(2)` the 4K one, as base64 PNG.
 */
export interface WorldImages {
  render: (scale: 1 | 2) => Promise<string>;
}

declare global {
  interface Window {
    atlasWorld?: WorldImages;
    /** Set if the page can't draw, so the service stops waiting. */
    atlasWorldError?: string;
  }
}

const noop = () => {};

/** "atlas.openmrs.org", from the public site's address, whoever opened this page. */
function siteHost(): string {
  try {
    return new URL(config.siteUrl).host || window.location.host;
  } catch {
    return window.location.host;
  }
}

/** The caption under the world images, with the counts the headline stats show. */
export function worldCaption(snapshot: AtlasSnapshot, now: Date, host: string): string {
  const { markers, countries } = computeStats(snapshot.markers, now);
  const count = (value: number, one: string, many: string) =>
    `${value.toLocaleString("en")} ${value === 1 ? one : many}`;
  return `OpenMRS Atlas · ${count(markers, "implementation", "implementations")} in ${count(countries, "country", "countries")} · ${host}`;
}

async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

export function WorldPage({ theme }: { theme: OverlayTheme }) {
  const [snapshot, setSnapshot] = useState<AtlasSnapshot>();
  const [now] = useState(() => new Date());

  useEffect(() => {
    fetch(`${config.dataBaseUrl}/${config.dataFile}`)
      .then((res) => {
        if (!res.ok) throw new Error(`atlas.json answered ${res.status}`);
        return res.json() as Promise<AtlasSnapshot>;
      })
      .then(setSnapshot)
      .catch((err: unknown) => {
        window.atlasWorldError = String(err);
      });
  }, []);

  // Every marker, coloured by type, with no filters: the map as a first-time visitor sees it.
  const features = useMemo(
    () => (snapshot ? toFeatures(snapshot.markers, "type", palette(snapshot, "type"), now) : null),
    [snapshot, now],
  );

  if (!snapshot || !features) return null;
  const caption = worldCaption(snapshot, now, siteHost());

  const onReady = (map: MapLibreMap) => {
    // Pins, clusters and tiles drawn: only then can the image be taken.
    void map.once("idle").then(() => {
      window.atlasWorld = {
        render: async (scale) => toBase64(await renderPng(map, { scale, caption, theme })),
      };
    });
  };

  return (
    <AtlasMap
      features={features}
      initialView={worldView(window.innerWidth)}
      styleUrl={theme === "dark" ? config.mapDarkStyleUrl : config.mapStyleUrl}
      onSelect={noop}
      onViewChange={noop}
      onReady={onReady}
    />
  );
}

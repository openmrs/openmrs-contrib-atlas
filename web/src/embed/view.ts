import type { PublicMarker } from "../lib/types.ts";

/** The closest the embed zooms when fitting its sites, so one site doesn't fill it with streets. */
export const FIT_MAX_ZOOM = 8;

/** [[west, south], [east, north]] around the markers, or undefined for none. */
export function markersBounds(
  markers: Pick<PublicMarker, "longitude" | "latitude">[],
): [[number, number], [number, number]] | undefined {
  if (markers.length === 0) return undefined;
  let [west, south, east, north] = [180, 90, -180, -90];
  for (const { longitude, latitude } of markers) {
    west = Math.min(west, longitude);
    east = Math.max(east, longitude);
    south = Math.min(south, latitude);
    north = Math.max(north, latitude);
  }
  return [
    [west, south],
    [east, north],
  ];
}

const count = (value: number, one: string, many: string) =>
  `${value.toLocaleString("en")} ${value === 1 ? one : many}`;

/** "12 implementations in 3 countries". */
export function countsText(markers: number, countries: number): string {
  return `${count(markers, "implementation", "implementations")} in ${count(countries, "country", "countries")}`;
}

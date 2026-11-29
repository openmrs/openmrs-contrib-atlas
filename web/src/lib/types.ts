// Type-only imports keep shared's runtime (and its country data) out of the browser bundle.
export type { AtlasSnapshot, PublicMarker } from "@openmrs-atlas/shared";

export type ColourBy = "type" | "distribution" | "version";

export { NO_FILTERS, UNKNOWN, type Filters } from "@openmrs-atlas/shared/filters";

export interface MapView {
  zoom: number;
  lat: number;
  lng: number;
}

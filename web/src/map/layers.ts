import type {
  ExpressionSpecification,
  GeoJSONSourceSpecification,
  SymbolLayerSpecification,
} from "maplibre-gl";
import { colourOf } from "../lib/colours.ts";
import { opacityFor } from "../lib/freshness.ts";
import type { ColourBy, PublicMarker } from "../lib/types.ts";
import { HEAD_HEIGHT, SELECTED_BELOW, SELECTED_PREFIX, dotPrefix, plainPrefix } from "./pins.ts";

export const SOURCE = "markers";
export const LAYERS = {
  clusters: "clusters",
  clusterCount: "cluster-count",
  markers: "markers",
  markerCount: "marker-count",
  selected: "selected",
  selectedCount: "selected-count",
} as const;

/** The layers that show only the selected marker: their filter is set to its id. */
export const SELECTED_LAYERS = [LAYERS.selected, LAYERS.selectedCount];

/** A fraction of a pixel: only markers that can't be told apart at this zoom are merged. */
const CLUSTER_RADIUS = 0.25;
const CLUSTER_COLOUR = "#3D4F6B";

/** Present in both OpenFreeMap styles and the offline test style. */
const FONT = ["Noto Sans Bold"];

/** One marker as the map draws it. */
export function toFeature(
  m: PublicMarker,
  colourBy: ColourBy,
  colours: Map<string, string>,
  now: Date,
): GeoJSON.Feature<GeoJSON.Point> {
  return {
    type: "Feature",
    geometry: { type: "Point", coordinates: [m.longitude, m.latitude] },
    properties: {
      id: m.id,
      colour: colourOf(m, colourBy, colours),
      opacity: opacityFor(m, now),
      sites: m.site_count ?? 1,
      closed: m.status === "closed",
    },
  };
}

export function toFeatures(
  markers: PublicMarker[],
  colourBy: ColourBy,
  colours: Map<string, string>,
  now: Date,
): GeoJSON.FeatureCollection<GeoJSON.Point> {
  return {
    type: "FeatureCollection",
    features: markers.map((m) => toFeature(m, colourBy, colours, now)),
  };
}

export function sourceSpec(
  data: GeoJSON.FeatureCollection<GeoJSON.Point>,
): GeoJSONSourceSpecification {
  return {
    type: "geojson",
    data,
    cluster: true,
    clusterRadius: CLUSTER_RADIUS,
    clusterMaxZoom: 14,
    // Clusters are labelled with total sites, not marker count (specs/map-view).
    clusterProperties: {
      sites: ["+", ["get", "sites"]],
      opacity_sum: ["+", ["get", "opacity"]],
    },
  };
}

const isMulti: ExpressionSpecification = [">", ["get", "sites"], 1];
const isClosed: ExpressionSpecification = ["boolean", ["get", "closed"], false];
/** Closed sites are drawn beneath the others. */
const closedBelow: ExpressionSpecification = ["case", isClosed, 0, 1];

const MULTI_SIZE = 1.35;
const markerSize: ExpressionSpecification = ["case", isMulti, MULTI_SIZE, 1];
/** A cluster fades to the average of its markers. */
const clusterOpacity: ExpressionSpecification = [
  "/",
  ["get", "opacity_sum"],
  ["get", "point_count"],
];

/** A value per cluster size: pins grow with the number of sites. */
const clusterStep = (value: (size: number) => unknown) =>
  [
    "step",
    ["get", "sites"],
    value(1.15),
    10,
    value(1.3),
    100,
    value(1.5),
    1000,
    value(1.7),
  ] as ExpressionSpecification;

/** Places a count in the head of a pin of the given size. */
const countOffset = (size: number, textSize: number): [number, number] => [
  0,
  -(HEAD_HEIGHT * size) / textSize,
];

const pinLayout = {
  "icon-anchor": "bottom",
  "icon-allow-overlap": true,
  "icon-ignore-placement": true,
} as const;
const countLayout = {
  "text-font": FONT,
  "text-allow-overlap": true,
  "text-ignore-placement": true,
} as const;

/** How much larger the selected marker is drawn than its pin on the map. */
const SELECTED_SCALE = 1.3;
const noMarker: ExpressionSpecification = ["==", ["get", "id"], ""];

export const layerSpecs: SymbolLayerSpecification[] = [
  {
    id: LAYERS.clusters,
    type: "symbol",
    source: SOURCE,
    filter: ["has", "point_count"],
    layout: {
      ...pinLayout,
      "icon-image": `${plainPrefix}${CLUSTER_COLOUR}`,
      "icon-size": clusterStep((size) => size),
    },
    paint: { "icon-opacity": clusterOpacity },
  },
  {
    id: LAYERS.markers,
    type: "symbol",
    source: SOURCE,
    filter: ["!", ["has", "point_count"]],
    layout: {
      ...pinLayout,
      "icon-image": [
        "concat",
        ["case", isMulti, plainPrefix, dotPrefix],
        ["get", "colour"],
      ] as ExpressionSpecification,
      "icon-size": markerSize,
      "symbol-sort-key": closedBelow,
    },
    paint: { "icon-opacity": ["get", "opacity"] },
  },
  {
    id: LAYERS.clusterCount,
    type: "symbol",
    source: SOURCE,
    filter: ["has", "point_count"],
    layout: {
      ...countLayout,
      "text-field": ["to-string", ["get", "sites"]],
      "text-size": 12,
      "text-offset": clusterStep((size) => ["literal", countOffset(size, 12)]),
    },
    paint: { "text-color": "#FFFFFF" },
  },
  {
    id: LAYERS.markerCount,
    type: "symbol",
    source: SOURCE,
    filter: ["all", ["!", ["has", "point_count"]], isMulti],
    layout: {
      ...countLayout,
      "text-field": ["to-string", ["get", "sites"]],
      "text-size": 11,
      "text-offset": countOffset(MULTI_SIZE, 11),
      "symbol-sort-key": closedBelow,
    },
    // White wouldn't read on a closed site's pale grey.
    paint: { "text-color": ["case", isClosed, "#3D4852", "#FFFFFF"] },
  },
  // The selected marker, larger and in a ring, above every other pin (filters set by AtlasMap).
  ...selectedStyle(LAYERS.selected, LAYERS.selectedCount, SOURCE, noMarker),
];

/**
 * A marker drawn as selected: larger, in a ring. Used for the selected marker and for the site
 * being edited (specs/marker-editing), so the two always look the same.
 */
export function selectedStyle(
  id: string,
  countId: string,
  source: string,
  filter?: ExpressionSpecification,
): SymbolLayerSpecification[] {
  return [
    {
      id,
      type: "symbol",
      source,
      ...(filter ? { filter } : {}),
      layout: {
        ...pinLayout,
        "icon-image": [
          "concat",
          SELECTED_PREFIX,
          ["case", isMulti, "plain-", "dot-"],
          ["get", "colour"],
        ] as ExpressionSpecification,
        "icon-size": ["*", markerSize, SELECTED_SCALE],
        // The image has room below the tip for the ring; this puts the tip on the marker.
        "icon-offset": [0, SELECTED_BELOW],
      },
    },
    {
      id: countId,
      type: "symbol",
      source,
      ...(filter ? { filter } : {}),
      layout: {
        ...countLayout,
        // In the text, not the filter, which AtlasMap replaces with the selected marker's id.
        "text-field": ["case", isMulti, ["to-string", ["get", "sites"]], ""],
        "text-size": 13,
        "text-offset": countOffset(MULTI_SIZE * SELECTED_SCALE, 13),
      },
      paint: { "text-color": ["case", isClosed, "#3D4852", "#FFFFFF"] },
    },
  ];
}

/** The site being edited: one feature, never clustered, drawn above everything. */
export const DRAFT_SOURCE = "draft";
export const DRAFT_LAYERS = { pin: "draft", count: "draft-count" } as const;

export function draftSourceSpec(
  data: GeoJSON.FeatureCollection<GeoJSON.Point>,
): GeoJSONSourceSpecification {
  return { type: "geojson", data };
}

export const draftLayerSpecs = selectedStyle(DRAFT_LAYERS.pin, DRAFT_LAYERS.count, DRAFT_SOURCE);

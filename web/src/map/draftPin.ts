import { useEffect, useLayoutEffect, useRef } from "react";
import type {
  GeoJSONSource,
  Map as MapLibreMap,
  MapLayerMouseEvent,
  MapLayerTouchEvent,
  MapMouseEvent,
  MapTouchEvent,
} from "maplibre-gl";
import { DRAFT_LAYERS, DRAFT_SOURCE, draftLayerSpecs, draftSourceSpec } from "./layers.ts";

type Point = GeoJSON.Feature<GeoJSON.Point>;

const collection = (feature: Point | undefined): GeoJSON.FeatureCollection<GeoJSON.Point> => ({
  type: "FeatureCollection",
  features: feature ? [feature] : [],
});

/** Draws the draft source's single feature at a new place, without waiting for React. */
function moveTo(map: MapLibreMap, feature: Point, lng: number, lat: number) {
  map
    .getSource<GeoJSONSource>(DRAFT_SOURCE)
    ?.setData(collection({ ...feature, geometry: { type: "Point", coordinates: [lng, lat] } }));
}

/** The map's own clicks, which also set the location, ignore the one that ends a drag. */
export const DRAG_ENDED_AT = Symbol("dragEndedAt");
type Marked = MapLibreMap & { [DRAG_ENDED_AT]?: number };

/** True if a map click is really the end of a drag of the draft pin. */
export function endsDrag(map: MapLibreMap): boolean {
  const at = (map as Marked)[DRAG_ENDED_AT];
  return at !== undefined && performance.now() - at < 300;
}

/**
 * The site being edited, drawn as the selected marker would be (specs/marker-editing, "The map
 * shows the site as it will be saved"). It can be dragged by mouse or touch while `draggable`;
 * `onMove` is called once, when the drag ends.
 */
export function useDraftPin(
  map: MapLibreMap | null,
  feature: Point | undefined,
  options: { draggable: boolean; onMove: (lat: number, lng: number) => void },
) {
  const latest = useRef({ feature, ...options });
  // Kept current for the map's event handlers, which are set up once.
  useLayoutEffect(() => {
    latest.current = { feature, ...options };
  });

  // The source and layers, for as long as the form is open.
  useEffect(() => {
    if (!map) return;
    const add = () => {
      if (!map.getSource(DRAFT_SOURCE)) {
        map.addSource(DRAFT_SOURCE, draftSourceSpec(collection(latest.current.feature)));
      }
      for (const layer of draftLayerSpecs) if (!map.getLayer(layer.id)) map.addLayer(layer);
    };
    // "load" fires once per page, and isStyleLoaded() is briefly false whenever the map's data
    // changes, as it does after a save or cancel. So add at once if the map takes it, else when
    // it next settles.
    const tryAdd = () => {
      try {
        add();
        return true;
      } catch {
        return false;
      }
    };
    const retry = () => {
      if (!tryAdd()) map.once("idle", retry);
    };
    if (!tryAdd()) map.once("idle", retry);
    return () => {
      map.off("idle", retry);
      // The map may already be gone when the form closes with the page.
      try {
        for (const layer of draftLayerSpecs) if (map.getLayer(layer.id)) map.removeLayer(layer.id);
        if (map.getSource(DRAFT_SOURCE)) map.removeSource(DRAFT_SOURCE);
      } catch {
        // Nothing left to tidy.
      }
    };
  }, [map]);

  // The pin follows the form.
  useEffect(() => {
    map?.getSource<GeoJSONSource>(DRAFT_SOURCE)?.setData(collection(feature));
  }, [map, feature]);

  // Dragging, by mouse or touch.
  useEffect(() => {
    if (!map) return;
    const canvas = map.getCanvasContainer();
    let dragging = false;
    let last: { lng: number; lat: number } | undefined;

    const start = (e: MapLayerMouseEvent | MapLayerTouchEvent) => {
      const { feature: current, draggable } = latest.current;
      if (!draggable || !current) return;
      if ("points" in e && e.points.length !== 1) return;
      e.preventDefault();
      dragging = true;
      last = undefined;
      map.dragPan.disable();
      map.touchZoomRotate.disable();
      canvas.style.cursor = "grabbing";
      if ("points" in e) {
        map.on("touchmove", move);
        map.once("touchend", end);
      } else {
        map.on("mousemove", move);
        map.once("mouseup", end);
      }
    };
    const move = (e: MapMouseEvent | MapTouchEvent) => {
      const { feature: current } = latest.current;
      if (!dragging || !current) return;
      e.preventDefault?.();
      last = { lng: e.lngLat.lng, lat: e.lngLat.lat };
      moveTo(map, current, last.lng, last.lat);
    };
    const end = () => {
      if (!dragging) return;
      dragging = false;
      map.off("mousemove", move);
      map.off("touchmove", move);
      map.dragPan.enable();
      map.touchZoomRotate.enable();
      canvas.style.cursor = "";
      (map as Marked)[DRAG_ENDED_AT] = performance.now();
      if (last) latest.current.onMove(last.lat, last.lng);
    };
    const hover = () => {
      if (latest.current.draggable && !dragging) canvas.style.cursor = "grab";
    };
    const leave = () => {
      if (!dragging) canvas.style.cursor = "";
    };

    map.on("mousedown", DRAFT_LAYERS.pin, start);
    map.on("touchstart", DRAFT_LAYERS.pin, start);
    map.on("mouseenter", DRAFT_LAYERS.pin, hover);
    map.on("mouseleave", DRAFT_LAYERS.pin, leave);
    return () => {
      end();
      map.off("mousedown", DRAFT_LAYERS.pin, start);
      map.off("touchstart", DRAFT_LAYERS.pin, start);
      map.off("mouseenter", DRAFT_LAYERS.pin, hover);
      map.off("mouseleave", DRAFT_LAYERS.pin, leave);
      canvas.style.cursor = "";
    };
  }, [map]);
}

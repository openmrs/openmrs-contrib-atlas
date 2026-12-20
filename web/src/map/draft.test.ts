import { renderHook } from "@testing-library/react";
import type { Map as MapLibreMap } from "maplibre-gl";
import { describe, expect, it, vi } from "vitest";
import type { PublicMarker } from "../lib/types.ts";
import { endsDrag, useDraftPin } from "./draftPin.ts";
import {
  DRAFT_LAYERS,
  DRAFT_SOURCE,
  LAYERS,
  draftLayerSpecs,
  layerSpecs,
  toFeature,
} from "./layers.ts";

// specs/marker-editing, "The map shows the site as it will be saved"

describe("draft layers", () => {
  it("draw the edited site exactly as the selected marker", () => {
    const style = ({ layout, paint }: { layout?: unknown; paint?: unknown }) => ({ layout, paint });
    const selected = layerSpecs.filter((l) => l.id.startsWith(LAYERS.selected));
    expect(selected.map((l) => l.id)).toEqual([LAYERS.selected, LAYERS.selectedCount]);
    expect(draftLayerSpecs.map(style)).toEqual(selected.map(style));
    expect(draftLayerSpecs.map((l) => [l.id, l.source, l.filter])).toEqual([
      [DRAFT_LAYERS.pin, DRAFT_SOURCE, undefined],
      [DRAFT_LAYERS.count, DRAFT_SOURCE, undefined],
    ]);
  });
});

describe("toFeature", () => {
  const colours = new Map([
    ["Clinical", "#7B3FBF"],
    ["Research", "#2E9E44"],
  ]);
  const marker = (fields: Partial<PublicMarker>): PublicMarker => ({
    id: "m1",
    name: "Site",
    latitude: 1,
    longitude: 2,
    type: "Clinical",
    status: "active",
    ...fields,
  });
  const now = new Date("2026-12-20T00:00:00Z");

  it("colours, counts and places a marker as the map does", () => {
    expect(toFeature(marker({ site_count: 12 }), "type", colours, now)).toMatchObject({
      geometry: { coordinates: [2, 1] },
      properties: { id: "m1", colour: "#7B3FBF", sites: 12, closed: false },
    });
  });

  it("Scenario: Closing a site — the closed grey", () => {
    expect(toFeature(marker({ status: "closed" }), "type", colours, now).properties).toMatchObject({
      colour: "#B8BDC4",
      closed: true,
    });
  });

  it("Scenario: Adding a site — the grey for a value not set", () => {
    expect(toFeature(marker({ type: "" }), "type", colours, now).properties?.colour).toBe(
      "#9AA0A6",
    );
  });
});

/** Just enough of a MapLibre map for the hook: records what it's asked to do. */
function fakeMap() {
  const sources = new Map<string, { setData: ReturnType<typeof vi.fn> }>();
  const layers = new Set<string>();
  const handlers = new Map<string, ((e: unknown) => void)[]>();
  const key = (type: string, layer?: unknown) =>
    typeof layer === "string" ? `${type}@${layer}` : type;
  const on = (type: string, layerOrFn: unknown, fn?: (e: unknown) => void) => {
    const k = key(type, layerOrFn);
    handlers.set(k, [...(handlers.get(k) ?? []), (fn ?? layerOrFn) as (e: unknown) => void]);
  };
  const off = (type: string, layerOrFn: unknown, fn?: unknown) => {
    const k = key(type, layerOrFn);
    handlers.set(
      k,
      (handlers.get(k) ?? []).filter((h) => h !== (fn ?? layerOrFn)),
    );
  };
  const map = {
    isStyleLoaded: () => true,
    addSource: vi.fn((id: string) => sources.set(id, { setData: vi.fn() })),
    getSource: (id: string) => sources.get(id),
    removeSource: vi.fn((id: string) => sources.delete(id)),
    addLayer: vi.fn((l: { id: string }) => layers.add(l.id)),
    getLayer: (id: string) => (layers.has(id) ? {} : undefined),
    removeLayer: vi.fn((id: string) => layers.delete(id)),
    on,
    off,
    once: (type: string, fn: (e: unknown) => void) => {
      const once = (e: unknown) => {
        off(type, once);
        fn(e);
      };
      on(type, once);
    },
    dragPan: { enable: vi.fn(), disable: vi.fn() },
    touchZoomRotate: { enable: vi.fn(), disable: vi.fn() },
    getCanvasContainer: () => document.createElement("div"),
  };
  const fire = (type: string, e: Record<string, unknown> = {}, layer?: string) => {
    for (const h of [...(handlers.get(key(type, layer)) ?? [])]) {
      h({ preventDefault: () => {}, ...e });
    }
  };
  return { map: map as unknown as MapLibreMap, sources, layers, fire, raw: map };
}

const feature = (lng: number, lat: number): GeoJSON.Feature<GeoJSON.Point> => ({
  type: "Feature",
  geometry: { type: "Point", coordinates: [lng, lat] },
  properties: { id: "m1", colour: "#7B3FBF", sites: 1 },
});

describe("useDraftPin", () => {
  it("adds its source and layers, follows the form, and tidies up", () => {
    const { map, sources, layers } = fakeMap();
    const options = { draggable: true, onMove: vi.fn() };
    const { rerender, unmount } = renderHook(({ f }) => useDraftPin(map, f, options), {
      initialProps: { f: feature(2, 1) },
    });
    expect([...layers]).toEqual([DRAFT_LAYERS.pin, DRAFT_LAYERS.count]);
    rerender({ f: feature(3, 4) });
    expect(sources.get(DRAFT_SOURCE)!.setData).toHaveBeenLastCalledWith({
      type: "FeatureCollection",
      features: [feature(3, 4)],
    });
    unmount();
    expect(layers.size).toBe(0);
    expect(sources.has(DRAFT_SOURCE)).toBe(false);
  });

  it("Scenario: Moving the pin — reports the drop once, and ignores the click it makes", () => {
    const { map, fire, raw, sources } = fakeMap();
    const onMove = vi.fn();
    renderHook(() => useDraftPin(map, feature(2, 1), { draggable: true, onMove }));
    fire("mousedown", { lngLat: { lng: 2, lat: 1 } }, DRAFT_LAYERS.pin);
    expect(raw.dragPan.disable).toHaveBeenCalled();
    fire("mousemove", { lngLat: { lng: 2.5, lat: 1.5 } });
    fire("mousemove", { lngLat: { lng: 3, lat: 2 } });
    expect(onMove).not.toHaveBeenCalled();
    expect(sources.get(DRAFT_SOURCE)!.setData).toHaveBeenLastCalledWith({
      type: "FeatureCollection",
      features: [feature(3, 2)],
    });
    fire("mouseup");
    expect(onMove).toHaveBeenCalledTimes(1);
    expect(onMove).toHaveBeenCalledWith(2, 3);
    expect(raw.dragPan.enable).toHaveBeenCalled();
    expect(endsDrag(map)).toBe(true);
  });

  it("drags by touch with one finger, not two", () => {
    const { map, fire } = fakeMap();
    const onMove = vi.fn();
    renderHook(() => useDraftPin(map, feature(2, 1), { draggable: true, onMove }));
    fire("touchstart", { points: [{}, {}] }, DRAFT_LAYERS.pin);
    fire("touchmove", { lngLat: { lng: 9, lat: 9 } });
    fire("touchend");
    expect(onMove).not.toHaveBeenCalled();
    fire("touchstart", { points: [{}] }, DRAFT_LAYERS.pin);
    fire("touchmove", { lngLat: { lng: 5, lat: 6 } });
    fire("touchend");
    expect(onMove).toHaveBeenCalledWith(6, 5);
  });

  it("Scenario: Not while saving", () => {
    const { map, fire } = fakeMap();
    const onMove = vi.fn();
    renderHook(() => useDraftPin(map, feature(2, 1), { draggable: false, onMove }));
    fire("mousedown", { lngLat: { lng: 2, lat: 1 } }, DRAFT_LAYERS.pin);
    fire("mousemove", { lngLat: { lng: 3, lat: 2 } });
    fire("mouseup");
    expect(onMove).not.toHaveBeenCalled();
  });
});

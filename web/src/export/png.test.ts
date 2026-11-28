// specs/map-export: the overlays drawn on exported images, including the world images' caption and
// dark theme. jsdom has no canvas, so a fake context records what is drawn.
import { describe, expect, it } from "vitest";
import { drawOverlays, type ImageOptions } from "./png.ts";

interface Drawn {
  texts: { text: string; fill: string }[];
  fills: string[];
}

function fakeContext(): { ctx: CanvasRenderingContext2D; drawn: Drawn } {
  const drawn: Drawn = { texts: [], fills: [] };
  const state = { fillStyle: "", font: "" };
  const ctx = {
    get fillStyle() {
      return state.fillStyle;
    },
    set fillStyle(v: string) {
      state.fillStyle = v;
    },
    get font() {
      return state.font;
    },
    set font(v: string) {
      state.font = v;
    },
    shadowColor: "",
    shadowBlur: 0,
    save() {},
    restore() {},
    beginPath() {},
    roundRect() {},
    arc() {},
    fill() {
      drawn.fills.push(state.fillStyle);
    },
    fillRect() {
      drawn.fills.push(state.fillStyle);
    },
    fillText(text: string) {
      drawn.texts.push({ text, fill: state.fillStyle });
    },
    measureText: (text: string) => ({ width: text.length * 7 }),
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, drawn };
}

const ATTRIBUTION = "© OpenStreetMap contributors";
const draw = (options: Omit<ImageOptions, "scale">) => {
  const { ctx, drawn } = fakeContext();
  drawOverlays(ctx, 1920, 1080, { scale: 1, ...options }, ATTRIBUTION);
  return drawn;
};

describe("Overlays on exported images", () => {
  it("draws a caption when given one, and the attribution always", () => {
    const caption = "OpenMRS Atlas · 446 implementations in 90 countries · atlas.openmrs.org";
    const drawn = draw({ caption });
    expect(drawn.texts.map((t) => t.text)).toEqual([caption, ATTRIBUTION]);
    expect(draw({}).texts.map((t) => t.text)).toEqual([ATTRIBUTION]);
  });

  it("uses dark panels and light text for the dark theme", () => {
    const light = draw({ caption: "x" });
    const dark = draw({ caption: "x", theme: "dark" });
    expect(light.fills[0]).toBe("rgba(255,255,255,0.92)");
    expect(dark.fills[0]).toBe("rgba(28,30,34,0.9)");
    expect(dark.texts.every((t) => t.fill === "#e8ecf1")).toBe(true);
    expect(dark.texts.at(-1)?.text).toBe(ATTRIBUTION);
  });

  it("keeps the title, date and legend of the view download as they were", () => {
    const drawn = draw({
      title: "OpenMRS Atlas",
      date: new Date("2026-11-28T12:00:00Z"),
      legend: [{ value: "Clinical", colour: "#7B3FBF" }],
    });
    expect(drawn.texts.map((t) => t.text)).toEqual([
      "OpenMRS Atlas",
      "November 28, 2026",
      "Clinical",
      ATTRIBUTION,
    ]);
  });
});

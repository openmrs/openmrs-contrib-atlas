import type { Map as MapLibreMap } from "maplibre-gl";

/** Pin size in CSS pixels; the tip is at the bottom centre, on the marker's position. */
const WIDTH = 24;
const HEIGHT = 32;
/** Drawn at 4x so pins stay sharp in a 4x PNG export. */
const RATIO = 4;
const HEAD_RADIUS = 10.5;
const HEAD_Y = 12;
/** How far above the tip the centre of the head is, for placing a count in it. */
export const HEAD_HEIGHT = HEIGHT - HEAD_Y;

const DOT = "pin-dot-";
const PLAIN = "pin-plain-";
export const dotPrefix = DOT;
export const plainPrefix = PLAIN;

/** `pin-selected-<dot|plain>-<colour>`: the selected marker's pin, in its own colour. */
export const SELECTED_PREFIX = "pin-selected-";
/** Room around a selected pin for its halo, and below its tip for the ring on the ground. */
const SELECTED_PAD = 4;
export const SELECTED_BELOW = 6;

/** The pin's outline, with its tip at the bottom centre of a WIDTH x HEIGHT box. */
function pinPath(ctx: CanvasRenderingContext2D) {
  const cx = WIDTH / 2;
  const r = HEAD_RADIUS;
  ctx.beginPath();
  ctx.moveTo(cx, HEIGHT - 1);
  ctx.bezierCurveTo(cx - 3, HEIGHT - 8, cx - r, HEAD_Y + 7, cx - r, HEAD_Y);
  ctx.arc(cx, HEAD_Y, r, Math.PI, 0);
  ctx.bezierCurveTo(cx + r, HEAD_Y + 7, cx + 3, HEIGHT - 8, cx, HEIGHT - 1);
  ctx.closePath();
}

function drawPin(fill: string, stroke: string, strokeWidth: number, dot: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH * RATIO;
  canvas.height = HEIGHT * RATIO;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(RATIO, RATIO);
  const cx = WIDTH / 2;
  pinPath(ctx);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = strokeWidth;
  ctx.strokeStyle = stroke;
  ctx.stroke();
  if (dot) {
    ctx.beginPath();
    ctx.arc(cx, HEAD_Y, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
  }
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

/**
 * The selected marker's pin: its own colour, a dark outline inside a white halo so it reads on
 * any base map, standing in a ring on the ground at its location. The canvas has room for the
 * halo on every side and for the ring below the tip; the layer's icon-offset puts the tip back on
 * the marker.
 */
function drawSelected(fill: string, dot: boolean) {
  const width = WIDTH + 2 * SELECTED_PAD;
  const height = HEIGHT + SELECTED_PAD + SELECTED_BELOW;
  const canvas = document.createElement("canvas");
  canvas.width = width * RATIO;
  canvas.height = height * RATIO;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(RATIO, RATIO);
  ctx.translate(SELECTED_PAD, SELECTED_PAD);
  const cx = WIDTH / 2;
  ctx.beginPath();
  ctx.ellipse(cx, HEIGHT - 1, 11, 4.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(17, 17, 17, 0.18)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#111111";
  ctx.stroke();
  pinPath(ctx);
  ctx.lineJoin = "round";
  ctx.lineWidth = 6;
  ctx.strokeStyle = "#FFFFFF";
  ctx.stroke();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#111111";
  ctx.stroke();
  if (dot) {
    ctx.beginPath();
    ctx.arc(cx, HEAD_Y, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
  }
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

function pinFor(id: string) {
  if (id.startsWith(SELECTED_PREFIX)) {
    const [kind, ...colour] = id.slice(SELECTED_PREFIX.length).split("-");
    return drawSelected(colour.join("-"), kind === "dot");
  }
  if (id.startsWith(DOT)) return drawPin(id.slice(DOT.length), "#FFFFFF", 1.5, true);
  if (id.startsWith(PLAIN)) return drawPin(id.slice(PLAIN.length), "#FFFFFF", 1.5, false);
  return null;
}

/**
 * Draws pins as the style asks for them. Runtime images aren't part of `getStyle()`, so every
 * map that shows markers calls this, including the off-screen map behind PNG export.
 */
export function installPins(map: MapLibreMap) {
  map.setMissingStyleImageResolver((id) => {
    const image = pinFor(id);
    if (image && !map.hasImage(id)) map.addImage(id, image, { pixelRatio: RATIO });
  });
}

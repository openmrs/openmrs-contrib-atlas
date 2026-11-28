/**
 * The nightly world images (specs/map-export, "World images"): the service opens its own world
 * page in headless Chromium and saves what that page draws, one image at a time.
 */
import { access } from "node:fs/promises";
import { join } from "node:path";
import { writeWhole } from "./storage.ts";

export const WORLD_FOLDER = "world";
export const WORLD_MANIFEST = `${WORLD_FOLDER}/manifest.json`;

export type WorldSize = "1080p" | "4k";
export type WorldTheme = "light" | "dark";

/** The four images, drawn in this order; 4K is the 1080p view at twice the pixels. */
export const WORLD_IMAGES: readonly { size: WorldSize; theme: WorldTheme; scale: 1 | 2 }[] = [
  { size: "1080p", theme: "light", scale: 1 },
  { size: "4k", theme: "light", scale: 2 },
  { size: "1080p", theme: "dark", scale: 1 },
  { size: "4k", theme: "dark", scale: 2 },
];

export const worldImageName = (size: WorldSize, theme: WorldTheme) =>
  `openmrs-atlas-world-${size}-${theme}.png`;

const VIEWPORT = { width: 1920, height: 1080 };

/**
 * The world page's handles, as web/src/world/WorldPage.tsx sets them. The callbacks below run in
 * the browser, where `globalThis` is `window`; the service has no DOM types. Playwright sends
 * them as source text, so each casts `globalThis` itself rather than calling a helper here.
 */
interface WorldWindow {
  atlasWorld?: { render: (scale: 1 | 2) => Promise<string> };
  atlasWorldError?: string;
}
const READY_TIMEOUT_MS = 90_000;

/** Just what the job needs from a Playwright page, so tests can stand in for Chromium. */
export interface WorldPage {
  goto(url: string, options: { timeout: number }): Promise<unknown>;
  waitForFunction(
    fn: () => boolean,
    arg: undefined,
    options: { timeout: number },
  ): Promise<unknown>;
  evaluate<R, A>(fn: (arg: A) => R | Promise<R>, arg: A): Promise<R>;
  close(): Promise<void>;
}
export interface WorldBrowser {
  newPage(options: { viewport: { width: number; height: number } }): Promise<WorldPage>;
  close(): Promise<void>;
}

export interface WorldDeps {
  /** The data folder: images go in its `world/`, and `atlas.json` must exist. */
  dataDir: string;
  /** The service's own address, such as http://127.0.0.1:8080, so DNS and the proxy don't matter. */
  baseUrl: string;
  launch?: () => Promise<WorldBrowser>;
  now?: () => Date;
}

export type WorldResult = "drawn" | "failed" | "skipped";

/** Chromium with WebGL in software, as the e2e tests run it; no sandbox inside the container. */
async function launchChromium(): Promise<WorldBrowser> {
  const { chromium } = await import("playwright-core");
  return chromium.launch({
    chromiumSandbox: false,
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  }) as unknown as Promise<WorldBrowser>;
}

/** Width and height from a PNG's IHDR chunk, or undefined if it isn't a PNG. */
export function pngSize(png: Buffer): [number, number] | undefined {
  if (png.length < 24 || png.subarray(1, 4).toString("ascii") !== "PNG") return undefined;
  return [png.readUInt32BE(16), png.readUInt32BE(20)];
}

const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false,
  );

/** True when the world images have been drawn at least once (their manifest exists). */
export const worldImagesExist = (dataDir: string) => exists(join(dataDir, WORLD_MANIFEST));

/** How long after starting to draw missing images: the service is listening by then. */
export const STARTUP_DELAY_MS = 60_000;

/**
 * When the world images have never been drawn, such as on a new data folder, draws them shortly
 * after the service starts (specs/map-export, "New data folder"). Returns whether it will.
 */
export async function drawIfMissing(
  dataDir: string,
  draw: () => Promise<unknown>,
  wait: (run: () => void, ms: number) => unknown = setTimeout,
): Promise<boolean> {
  if (await worldImagesExist(dataDir)) return false;
  wait(() => void draw(), STARTUP_DELAY_MS);
  return true;
}

/**
 * Draws the four world images and then the manifest. On failure the images already in place
 * stay, including any drawn earlier tonight, and the failure is logged without the page's data.
 */
let drawing = false;

export async function drawWorldImages(deps: WorldDeps): Promise<WorldResult> {
  // One browser at a time, even if the startup drawing runs into the nightly one.
  if (drawing) {
    console.log(JSON.stringify({ event: "world-images-skipped", reason: "already drawing" }));
    return "skipped";
  }
  drawing = true;
  try {
    return await draw(deps);
  } finally {
    drawing = false;
  }
}

async function draw(deps: WorldDeps): Promise<WorldResult> {
  const now = deps.now ?? (() => new Date());
  if (!(await exists(join(deps.dataDir, "atlas.json")))) {
    console.log(JSON.stringify({ event: "world-images-skipped", reason: "nothing published" }));
    return "skipped";
  }
  const started = Date.now();
  let browser: WorldBrowser | undefined;
  try {
    browser = await (deps.launch ?? launchChromium)();
    for (const { size, theme, scale } of WORLD_IMAGES) {
      const page = await browser.newPage({ viewport: VIEWPORT });
      try {
        await page.goto(`${deps.baseUrl}/world?theme=${theme}`, { timeout: READY_TIMEOUT_MS });
        await page.waitForFunction(
          () => {
            const w = globalThis as unknown as WorldWindow;
            return w.atlasWorld !== undefined || w.atlasWorldError !== undefined;
          },
          undefined,
          { timeout: READY_TIMEOUT_MS },
        );
        const problem = await page.evaluate(
          () => (globalThis as unknown as WorldWindow).atlasWorldError,
          undefined,
        );
        if (problem) throw new Error(`the world page couldn't load: ${problem}`);
        const base64 = await page.evaluate(
          (s) => (globalThis as unknown as WorldWindow).atlasWorld!.render(s),
          scale,
        );
        const png = Buffer.from(base64, "base64");
        const want: [number, number] = [VIEWPORT.width * scale, VIEWPORT.height * scale];
        const got = pngSize(png);
        if (!got || got[0] !== want[0] || got[1] !== want[1]) {
          throw new Error(`${size} ${theme} came out ${got ? got.join("×") : "not a PNG"}`);
        }
        await writeWhole(deps.dataDir, `${WORLD_FOLDER}/${worldImageName(size, theme)}`, png);
      } finally {
        await page.close().catch(() => {});
      }
    }
    const images = WORLD_IMAGES.map(({ size, theme }) => worldImageName(size, theme));
    await writeWhole(
      deps.dataDir,
      WORLD_MANIFEST,
      `${JSON.stringify({ drawn_at: now().toISOString(), images }, null, 2)}\n`,
    );
    console.log(JSON.stringify({ event: "world-images", ms: Date.now() - started }));
    return "drawn";
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    console.log(JSON.stringify({ event: "world-images-failed", reason: reason.slice(0, 300) }));
    return "failed";
  } finally {
    await browser?.close().catch(() => {});
  }
}

// specs/map-export, "World images are redrawn nightly": the drawing job, with a fake browser.
import { mkdtemp, readFile, readdir, rm, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  STARTUP_DELAY_MS,
  WORLD_MANIFEST,
  drawIfMissing,
  drawWorldImages,
  pngSize,
  worldImageName,
  type WorldBrowser,
  type WorldPage,
} from "./world.ts";

/** A minimal PNG header of the given size: enough for the job's size check. */
function fakePng(width: number, height: number): string {
  const png = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png, 0);
  png.writeUInt32BE(13, 8);
  png.write("IHDR", 12, "ascii");
  png.writeUInt32BE(width, 16);
  png.writeUInt32BE(height, 20);
  return png.toString("base64");
}

interface FakeOptions {
  /** Pages that never become ready (by theme). */
  stuck?: string;
  /** What `render` returns, by scale; defaults to the right size. */
  size?: (scale: number) => [number, number];
  /** Set by the page when atlas.json can't load. */
  pageError?: string;
}

function fakeBrowser(options: FakeOptions = {}) {
  const visits: string[] = [];
  let open = 0;
  let maxOpen = 0;
  let closed = false;
  const browser: WorldBrowser = {
    async newPage() {
      open++;
      maxOpen = Math.max(maxOpen, open);
      let url = "";
      const page: WorldPage = {
        async goto(u) {
          url = u;
          visits.push(u);
        },
        async waitForFunction() {
          if (options.stuck && url.includes(`theme=${options.stuck}`)) {
            throw new Error("Timeout 90000ms exceeded.");
          }
        },
        async evaluate(_fn: unknown, arg: unknown) {
          if (arg === undefined) return options.pageError as never;
          const scale = arg as number;
          const [w, h] = options.size?.(scale) ?? [1920 * scale, 1080 * scale];
          return fakePng(w, h) as never;
        },
        async close() {
          open--;
        },
      };
      return page;
    },
    async close() {
      closed = true;
    },
  };
  return { browser, visits, stats: () => ({ maxOpen, open, closed }) };
}

let dir: string;
let logs: string[];
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "atlas-world-"));
  await writeFile(join(dir, "atlas.json"), "{}");
  logs = [];
  vi.spyOn(console, "log").mockImplementation((line: string) => logs.push(line));
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(dir, { recursive: true, force: true });
});

const NOW = new Date("2026-11-29T03:00:30Z");
const draw = (fake: ReturnType<typeof fakeBrowser>) =>
  drawWorldImages({
    dataDir: dir,
    baseUrl: "http://127.0.0.1:8080",
    launch: async () => fake.browser,
    now: () => NOW,
  });
const events = () => logs.map((l) => (JSON.parse(l) as { event: string }).event);

describe("drawWorldImages", () => {
  it("draws the four images from the service's own world page, one at a time", async () => {
    const fake = fakeBrowser();
    expect(await draw(fake)).toBe("drawn");
    expect(fake.visits).toEqual([
      "http://127.0.0.1:8080/world?theme=light",
      "http://127.0.0.1:8080/world?theme=light",
      "http://127.0.0.1:8080/world?theme=dark",
      "http://127.0.0.1:8080/world?theme=dark",
    ]);
    expect(fake.stats()).toEqual({ maxOpen: 1, open: 0, closed: true });
    const files = (await readdir(join(dir, "world"))).sort();
    expect(files).toEqual(
      [
        worldImageName("1080p", "dark"),
        worldImageName("1080p", "light"),
        worldImageName("4k", "dark"),
        worldImageName("4k", "light"),
        "manifest.json",
      ].sort(),
    );
    expect(pngSize(await readFile(join(dir, "world", worldImageName("4k", "dark"))))).toEqual([
      3840, 2160,
    ]);
    const manifest = JSON.parse(await readFile(join(dir, WORLD_MANIFEST), "utf8"));
    expect(manifest).toEqual({
      drawn_at: NOW.toISOString(),
      images: [
        worldImageName("1080p", "light"),
        worldImageName("4k", "light"),
        worldImageName("1080p", "dark"),
        worldImageName("4k", "dark"),
      ],
    });
    expect(events()).toEqual(["world-images"]);
  });

  it("Scenario: Drawing fails: yesterday's images stay, and the failure is logged", async () => {
    await mkdir(join(dir, "world"), { recursive: true });
    const yesterday = join(dir, "world", worldImageName("1080p", "dark"));
    await writeFile(yesterday, "yesterday");
    await writeFile(join(dir, WORLD_MANIFEST), '{"drawn_at":"2026-11-28T03:00:30Z"}');
    const fake = fakeBrowser({ stuck: "dark" });
    expect(await draw(fake)).toBe("failed");
    expect(await readFile(yesterday, "utf8")).toBe("yesterday");
    // The manifest says when the set was last drawn whole, so it isn't moved on.
    expect(await readFile(join(dir, WORLD_MANIFEST), "utf8")).toContain("2026-11-28");
    expect(events()).toEqual(["world-images-failed"]);
    expect(fake.stats().closed).toBe(true);
  });

  it("refuses an image of the wrong size", async () => {
    const fake = fakeBrowser({ size: (scale) => (scale === 2 ? [1920, 1080] : [1920, 1080]) });
    expect(await draw(fake)).toBe("failed");
    expect(logs.join("")).toContain("4k light came out 1920×1080");
  });

  it("stops when the page can't load the published data", async () => {
    const fake = fakeBrowser({ pageError: "atlas.json answered 404" });
    expect(await draw(fake)).toBe("failed");
    expect(logs.join("")).toContain("couldn't load");
  });

  it("draws nothing when nothing has been published", async () => {
    await rm(join(dir, "atlas.json"));
    const fake = fakeBrowser();
    expect(await draw(fake)).toBe("skipped");
    expect(fake.visits).toEqual([]);
    expect(events()).toEqual(["world-images-skipped"]);
  });

  it("logs a failure to start the browser", async () => {
    const result = await drawWorldImages({
      dataDir: dir,
      baseUrl: "http://127.0.0.1:8080",
      launch: async () => {
        throw new Error("Executable doesn't exist at /ms-playwright/chromium");
      },
    });
    expect(result).toBe("failed");
    expect(events()).toEqual(["world-images-failed"]);
  });
});

describe("Scenario: New data folder: drawn soon after the service starts", () => {
  it("schedules a drawing a minute after starting when the images are missing", async () => {
    const draw = vi.fn(async () => "drawn");
    const waits: number[] = [];
    const scheduled = await drawIfMissing(dir, draw, (run, ms) => {
      waits.push(ms);
      run();
    });
    expect(scheduled).toBe(true);
    expect(waits).toEqual([STARTUP_DELAY_MS]);
    expect(draw).toHaveBeenCalledOnce();
  });

  it("waits for the night when the images exist", async () => {
    await mkdir(join(dir, "world"), { recursive: true });
    await writeFile(join(dir, WORLD_MANIFEST), "{}");
    const draw = vi.fn(async () => "drawn");
    expect(await drawIfMissing(dir, draw, () => {})).toBe(false);
    expect(draw).not.toHaveBeenCalled();
  });
});

describe("one drawing at a time", () => {
  it("skips a drawing asked for while one is running", async () => {
    let release!: () => void;
    const gate = new Promise<void>((done) => (release = done));
    const fake = fakeBrowser();
    const slow = drawWorldImages({
      dataDir: dir,
      baseUrl: "http://127.0.0.1:8080",
      launch: async () => {
        await gate;
        return fake.browser;
      },
    });
    expect(await draw(fakeBrowser())).toBe("skipped");
    release();
    expect(await slow).toBe("drawn");
    expect(events()).toEqual(["world-images-skipped", "world-images"]);
  });
});

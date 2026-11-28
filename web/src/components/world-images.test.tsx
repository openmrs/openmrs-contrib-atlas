// specs/map-export, "World images in the Download panel".
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WorldImages, worldImageUrl } from "./WorldImages.tsx";

afterEach(() => vi.unstubAllGlobals());

const answer = (status: number, body?: unknown) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(body === undefined ? "" : JSON.stringify(body), { status })),
  );

describe("World images in the Download panel", () => {
  it("Scenario: Choosing a world image: light and dark at 1080p and 4K, with when they were drawn", async () => {
    answer(200, { drawn_at: "2026-11-29T12:00:30Z", images: [] }); // midday: the same date everywhere
    render(<WorldImages />);
    expect(await screen.findByText(/Last drawn November 29, 2026/)).toBeTruthy();
    for (const [theme, label] of [
      ["light", "Light"],
      ["dark", "Dark"],
    ]) {
      expect(
        screen.getByRole("link", { name: `${label} world image, 1080p` }).getAttribute("href"),
      ).toBe(worldImageUrl("1080p", theme!));
      expect(
        screen.getByRole("link", { name: `${label} world image, 4K` }).getAttribute("href"),
      ).toBe(worldImageUrl("4k", theme!));
    }
  });

  it("Scenario: Not drawn yet: says so, with no links", async () => {
    answer(404);
    render(<WorldImages />);
    expect(await screen.findByText(/aren't ready yet/)).toBeTruthy();
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });

  it("treats a failed request like images not drawn yet", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    render(<WorldImages />);
    expect(await screen.findByText(/aren't ready yet/)).toBeTruthy();
  });

  it("uses the stable addresses under /data/world/", () => {
    expect(worldImageUrl("4k", "dark")).toMatch(/\/world\/openmrs-atlas-world-4k-dark\.png$/);
  });
});

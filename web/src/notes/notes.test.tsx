import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MarkerDetails } from "../components/MarkerDetails.tsx";
import type { PublicMarker } from "../lib/types.ts";
import { Notes } from "./Notes.tsx";
import { LINK_REL, renderNotes } from "./render.tsx";

/** The notes as the details would draw them, once the renderer has loaded. */
function notes(source: string) {
  const { container } = render(<div>{renderNotes(source)}</div>);
  return container.firstElementChild as HTMLElement;
}

// specs/notes-formatting, "Supported formatting in notes"
describe("Supported formatting in notes", () => {
  it("Scenario: Bold and italics", () => {
    const el = notes("Run by **AMPATH** with *Moi University*");
    expect(el.querySelector("strong")?.textContent).toBe("AMPATH");
    expect(el.querySelector("em")?.textContent).toBe("Moi University");
    expect(el.textContent).toBe("Run by AMPATH with Moi University");
  });

  it("reads __ and _ too", () => {
    const el = notes("__bold__ and _italic_");
    expect(el.querySelector("strong")?.textContent).toBe("bold");
    expect(el.querySelector("em")?.textContent).toBe("italic");
  });

  it("Scenario: Lists", () => {
    const el = notes("1. Outpatients\n2. Maternity\n   * Antenatal");
    const ol = el.querySelector(":scope > ol")!;
    expect([...ol.children].map((li) => li.firstChild?.textContent)).toEqual([
      "Outpatients",
      "Maternity",
    ]);
    expect(ol.querySelector("li:nth-child(2) > ul > li")?.textContent).toBe("Antenatal");
    // A tight list's items hold no paragraphs.
    expect(el.querySelector("li p")).toBeNull();
  });

  it("keeps a numbered list's starting number", () => {
    expect(notes("3. Third\n4. Fourth").querySelector("ol")?.getAttribute("start")).toBe("3");
  });

  it("Scenario: Line breaks kept", () => {
    const el = notes("Open weekdays\nClosed on public holidays\n\nSecond paragraph");
    const paragraphs = el.querySelectorAll(":scope > p");
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0]!.querySelector("br")).not.toBeNull();
    expect(paragraphs[0]!.textContent).toBe("Open weekdaysClosed on public holidays");
  });

  it("lets an escaped * stay a *", () => {
    const el = notes("\\*not italic\\*");
    expect(el.querySelector("em")).toBeNull();
    expect(el.textContent).toBe("*not italic*");
  });
});

// specs/notes-formatting, "Unsupported formatting stays as typed"
describe("Unsupported formatting stays as typed", () => {
  const asTyped = (source: string) => {
    const el = notes(source);
    expect(
      el.querySelectorAll("h1, h2, img, table, blockquote, hr, code, pre, s, del, a"),
    ).toHaveLength(0);
    return el.textContent;
  };

  it("Scenario: Heading", () => {
    expect(asTyped("# Our sites")).toBe("# Our sites");
    expect(asTyped("Title\n===")).toBe("Title===");
  });

  it("Scenario: Image", () => {
    expect(asTyped("![Our team](https://example.org/team.png)")).toBe(
      "![Our team](https://example.org/team.png)",
    );
    expect(asTyped('![Our team](https://example.org/team.png "Team")')).toBe(
      '![Our team](https://example.org/team.png "Team")',
    );
  });

  it("keeps a ! before a normal link apart from the link", () => {
    const el = notes("Wow! [our report](https://example.org/r)");
    expect(el.querySelector("a")?.textContent).toBe("our report");
  });

  it("Scenario: HTML", () => {
    const el = notes("<b>bold</b> <script>alert(1)</script>");
    expect(el.querySelector("b, script")).toBeNull();
    expect(el.textContent).toBe("<b>bold</b> <script>alert(1)</script>");
  });

  it("keeps tables, quotes, rules, code and strikethrough as text", () => {
    expect(asTyped("> quoted")).toBe("> quoted");
    expect(asTyped("---")).toBe("---");
    expect(asTyped("| a | b |\n|---|---|")).toBe("| a | b ||---|---|");
    expect(asTyped("~~old~~ and `code`")).toBe("~~old~~ and `code`");
    expect(asTyped("```\nfenced\n```")).toBe("```fenced```");
    expect(asTyped("    indented code")).toBe("indented code");
  });
});

// specs/notes-formatting, "Links in notes are safe"
describe("Links in notes are safe", () => {
  it("Scenario: Named link", () => {
    const link = notes("Read [our report](https://example.org/report)").querySelector("a")!;
    expect(link.textContent).toBe("our report");
    expect(link.getAttribute("href")).toBe("https://example.org/report");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe(LINK_REL);
    expect(LINK_REL.split(" ").sort()).toEqual(["nofollow", "noopener", "noreferrer", "ugc"]);
  });

  it("Scenario: Bare web address", () => {
    const el = notes("See https://example.org/about.");
    expect(el.querySelector("a")?.getAttribute("href")).toBe("https://example.org/about");
    expect(el.textContent).toBe("See https://example.org/about.");
  });

  it("links <https://…> too", () => {
    expect(notes("<https://example.org>").querySelector("a")?.getAttribute("href")).toBe(
      "https://example.org",
    );
  });

  it("Scenario: Email address", () => {
    const link = notes("Write to info@example.org").querySelector("a")!;
    expect(link.getAttribute("href")).toBe("mailto:info@example.org");
    expect(link.getAttribute("rel")).toBe(LINK_REL);
  });

  it("Scenario: Plain http address", () => {
    expect(notes("http://example.org").querySelector("a")).toBeNull();
    expect(notes("[x](http://example.org)").querySelector("a")).toBeNull();
    expect(notes("example.org").querySelector("a")).toBeNull();
  });

  it("Scenario: Script link", () => {
    for (const source of [
      "[click](javascript:alert(1))",
      "[click](JAVASCRIPT:alert(1))",
      "[click](data:text/html,x)",
      "<javascript:alert(1)>",
    ]) {
      const el = notes(source);
      expect(el.querySelector("a")).toBeNull();
      expect(el.textContent).toBe(source);
    }
  });

  it("never inserts HTML strings into the page", () => {
    const dir = import.meta.dirname;
    for (const file of readdirSync(dir).filter((f) => !f.includes(".test."))) {
      expect(readFileSync(join(dir, file), "utf8")).not.toMatch(
        /dangerouslySetInnerHTML|innerHTML/,
      );
    }
  });
});

describe("Notes", () => {
  it("shows the notes as typed until the renderer loads, then formatted", async () => {
    // A fresh copy of the module, so the renderer isn't loaded yet.
    vi.resetModules();
    const { Notes: FreshNotes } = await import("./Notes.tsx");
    const { container } = render(<FreshNotes source={"**Bold** line\nnext"} />);
    const plain = container.querySelector(".notes.plain")!;
    expect(plain.textContent).toBe("**Bold** line\nnext");
    expect((await screen.findByText("Bold")).tagName).toBe("STRONG");
    expect(container.querySelector(".notes.plain")).toBeNull();
  });

  it("draws at once once loaded", async () => {
    render(<Notes source="*one*" />);
    expect((await screen.findByText("one")).tagName).toBe("EM");
  });
});

// specs/map-view, "Marker details"
describe("Formatted notes in the details", () => {
  it("Scenario: Formatted notes in the details", async () => {
    const marker: PublicMarker = {
      id: "m1",
      name: "Kisumu Clinic",
      latitude: -0.1,
      longitude: 34.75,
      type: "Clinical",
      status: "active",
      notes: "Serves **12 clinics**:\n* Kisumu\n* Siaya",
    };
    const { container } = render(<MarkerDetails marker={marker} onClose={() => {}} />);
    expect((await screen.findByText("12 clinics")).tagName).toBe("STRONG");
    expect([...container.querySelectorAll(".notes ul > li")].map((li) => li.textContent)).toEqual([
      "Kisumu",
      "Siaya",
    ]);
  });
});

import { describe, expect, it } from "vitest";
import { applyFormat, editedText, type FormatKind } from "./format.ts";

/** Applies a button to `text`, where [ and ] mark the selection; returns the result the same way. */
function press(kind: FormatKind, marked: string): string {
  const start = marked.indexOf("[");
  const end = marked.indexOf("]") - 1;
  const value = marked.replace("[", "").replace("]", "");
  const edit = applyFormat(kind, value, start, end);
  const text = editedText(value, edit);
  return (
    text.slice(0, edit.selectStart) +
    "[" +
    text.slice(edit.selectStart, edit.selectEnd) +
    "]" +
    text.slice(edit.selectEnd)
  );
}

// specs/notes-formatting, "Formatting toolbar"
describe("applyFormat", () => {
  it("Scenario: Bold with nothing selected", () => {
    expect(press("bold", "Run by []")).toBe("Run by **[strong text]**");
  });

  it("Scenario: Italic around a selection", () => {
    expect(press("italic", "with [Moi University] staff")).toBe("with *[Moi University]* staff");
  });

  it("keeps spaces at the edges of a selection outside the marks", () => {
    expect(press("bold", "a[ word ]b")).toBe("a **[word]** b");
  });

  it("inserts the italic template", () => {
    expect(press("italic", "[]")).toBe("*[emphasized text]*");
  });

  it("Scenario: Link around a selection", () => {
    const value = "Read our report now";
    const edit = applyFormat("link", value, 5, 15);
    const text = editedText(value, edit);
    expect(text).toBe("Read [our report](https://example.com/) now");
    expect(text.slice(edit.selectStart, edit.selectEnd)).toBe("https://example.com/");
  });

  it("inserts the link template with its text selected", () => {
    expect(press("link", "See []")).toBe("See [[show text]](https://example.com/)");
  });

  it("Scenario: List from several lines", () => {
    expect(press("number", "Services:\n[Outpatients\nMaternity]")).toBe(
      "Services:\n[1. Outpatients\n2. Maternity]",
    );
  });

  it("extends a partial selection to whole lines, skipping blank ones", () => {
    expect(press("bullet", "Out[patients\n\nMater]nity\nEnd")).toBe(
      "[* Outpatients\n\n* Maternity]\nEnd",
    );
  });

  it("inserts a template item on its own line", () => {
    expect(press("bullet", "Services:[]")).toBe("Services:\n* [List item]");
    expect(press("number", "[]")).toBe("1. [List item]");
    expect(press("bullet", "Services:\n[]")).toBe("Services:\n* [List item]");
  });
});

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { NotesField } from "./NotesField.tsx";

function Field({ initial = "" }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return <NotesField label="Notes" value={value} onChange={setValue} errors={[]} />;
}

const box = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Notes" });
const selected = () => box().value.slice(box().selectionStart, box().selectionEnd);

// specs/notes-formatting, "Formatting toolbar"
describe("Formatting toolbar", () => {
  it("Scenario: Bold with nothing selected", async () => {
    const user = userEvent.setup();
    render(<Field />);
    await user.click(box());
    await user.click(screen.getByRole("button", { name: "Bold" }));
    expect(box().value).toBe("**strong text**");
    expect(selected()).toBe("strong text");
    await user.keyboard("AMPATH");
    expect(box().value).toBe("**AMPATH**");
  });

  it("Scenario: Italic around a selection (Ctrl+I)", async () => {
    const user = userEvent.setup();
    render(<Field initial="with Moi University staff" />);
    box().focus();
    box().setSelectionRange(5, 19);
    await user.keyboard("{Control>}i{/Control}");
    expect(box().value).toBe("with *Moi University* staff");
  });

  it("Scenario: Link around a selection", async () => {
    const user = userEvent.setup();
    render(<Field initial="Read our report now" />);
    box().focus();
    box().setSelectionRange(5, 15);
    await user.click(screen.getByRole("button", { name: "Link" }));
    expect(box().value).toBe("Read [our report](https://example.com/) now");
    expect(selected()).toBe("https://example.com/");
  });

  it("Scenario: List from several lines", async () => {
    const user = userEvent.setup();
    render(<Field initial={"Outpatients\nMaternity"} />);
    box().focus();
    box().setSelectionRange(0, box().value.length);
    await user.click(screen.getByRole("button", { name: "Numbered list" }));
    expect(box().value).toBe("1. Outpatients\n2. Maternity");
    await user.click(screen.getByRole("button", { name: "Bulleted list" }));
    expect(box().value).toBe("* 1. Outpatients\n* 2. Maternity");
  });

  it("Scenario: Keyboard and screen readers", async () => {
    const user = userEvent.setup();
    render(<Field />);
    const toolbar = screen.getByRole("toolbar", { name: "Formatting" });
    const names = ["Bold", "Italic", "Link", "Bulleted list", "Numbered list"];
    for (const name of names) expect(screen.getByRole("button", { name })).toBeTruthy();
    // One tab stop for the toolbar; arrow keys move along it.
    screen.getByRole("button", { name: "Bold" }).focus();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Link" }));
    expect(toolbar.querySelectorAll('button[tabindex="0"]')).toHaveLength(1);
    await user.keyboard("{Enter}");
    expect(box().value).toBe("[show text](https://example.com/)");
  });
});

// specs/notes-formatting, "Preview of notes"
describe("Preview of notes", () => {
  it("Scenario: Previewing, and Back to writing", async () => {
    const user = userEvent.setup();
    render(<Field initial="Serves **12 clinics**" />);
    await user.click(screen.getByRole("tab", { name: "Preview" }));
    expect((await screen.findByText("12 clinics")).tagName).toBe("STRONG");
    expect(screen.getByRole("tab", { name: "Preview" }).getAttribute("aria-selected")).toBe("true");
    await user.click(screen.getByRole("tab", { name: "Write" }));
    expect(box().value).toBe("Serves **12 clinics**");
    expect(screen.queryByText("12 clinics")).toBeNull();
  });

  it("Scenario: Empty notes", async () => {
    const user = userEvent.setup();
    render(<Field />);
    await user.click(screen.getByRole("tab", { name: "Preview" }));
    expect(screen.getByText("Nothing to preview.")).toBeTruthy();
  });
});

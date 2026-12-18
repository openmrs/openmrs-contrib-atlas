/**
 * What a notes toolbar button does to the text (specs/notes-formatting, "Formatting toolbar").
 * Pure, so it can be tested without a browser: the caller applies the edit.
 */
export type FormatKind = "bold" | "italic" | "link" | "bullet" | "number";

export interface FormatEdit {
  /** The range of the original text to replace. */
  from: number;
  to: number;
  insert: string;
  /** The selection afterwards, in the new text. */
  selectStart: number;
  selectEnd: number;
}

const WRAP: Record<"bold" | "italic", { mark: string; placeholder: string }> = {
  bold: { mark: "**", placeholder: "strong text" },
  italic: { mark: "*", placeholder: "emphasized text" },
};

export const LINK_TEMPLATE = { text: "show text", url: "https://example.com/" };
const LIST_ITEM = "List item";

export function applyFormat(
  kind: FormatKind,
  value: string,
  start: number,
  end: number,
): FormatEdit {
  if (kind === "bullet" || kind === "number") return list(kind, value, start, end);

  // Spaces at the edges of a selection go outside the marks: "** text**" isn't bold.
  const selected = value.slice(start, end);
  const lead = selected.length - selected.trimStart().length;
  const trail = selected.length - selected.trimEnd().length;
  const from = selected.trim() ? start + lead : start;
  const to = selected.trim() ? end - trail : end;
  const text = value.slice(from, to);

  if (kind === "link") {
    const label = text || LINK_TEMPLATE.text;
    const insert = `[${label}](${LINK_TEMPLATE.url})`;
    // With a selection, the address is what's left to fill in; otherwise the text.
    const [selectStart, selectEnd] = text
      ? [from + label.length + 3, from + label.length + 3 + LINK_TEMPLATE.url.length]
      : [from + 1, from + 1 + label.length];
    return { from, to, insert, selectStart, selectEnd };
  }

  const { mark, placeholder } = WRAP[kind];
  const inner = text || placeholder;
  return {
    from,
    to,
    insert: `${mark}${inner}${mark}`,
    selectStart: from + mark.length,
    selectEnd: from + mark.length + inner.length,
  };
}

/** Each selected line becomes an item; with nothing selected, a template item on its own line. */
function list(kind: "bullet" | "number", value: string, start: number, end: number): FormatEdit {
  const marker = (i: number) => (kind === "bullet" ? "* " : `${i + 1}. `);
  if (start === end) {
    const lineStart = value.lastIndexOf("\n", start - 1) + 1;
    const before = start > lineStart ? "\n" : "";
    const prefix = before + marker(0);
    return {
      from: start,
      to: end,
      insert: prefix + LIST_ITEM,
      selectStart: start + prefix.length,
      selectEnd: start + prefix.length + LIST_ITEM.length,
    };
  }
  // Whole lines: from the start of the first selected line to the end of the last.
  const from = value.lastIndexOf("\n", start - 1) + 1;
  const lastChar = end > start && value[end - 1] === "\n" ? end - 1 : end;
  const lineEnd = value.indexOf("\n", lastChar);
  const to = lineEnd === -1 ? value.length : lineEnd;
  let n = 0;
  const insert = value
    .slice(from, to)
    .split("\n")
    .map((line) => (line.trim() ? marker(n++) + line : line))
    .join("\n");
  return { from, to, insert, selectStart: from, selectEnd: from + insert.length };
}

/** The text after an edit, for tests and for editors without `insertText`. */
export function editedText(value: string, edit: FormatEdit): string {
  return value.slice(0, edit.from) + edit.insert + value.slice(edit.to);
}

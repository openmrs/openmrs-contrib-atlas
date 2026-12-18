import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import {
  BoldIcon,
  BulletListIcon,
  ItalicIcon,
  LinkIcon,
  NumberListIcon,
} from "../components/Icons.tsx";
import { applyFormat, editedText, type FormatEdit, type FormatKind } from "./format.ts";
import { loadNotesRenderer, Notes } from "./Notes.tsx";

const BUTTONS: { kind: FormatKind; label: string; keys?: string; Icon: () => React.JSX.Element }[] =
  [
    { kind: "bold", label: "Bold", keys: "B", Icon: BoldIcon },
    { kind: "italic", label: "Italic", keys: "I", Icon: ItalicIcon },
    { kind: "link", label: "Link", Icon: LinkIcon },
    { kind: "bullet", label: "Bulleted list", Icon: BulletListIcon },
    { kind: "number", label: "Numbered list", Icon: NumberListIcon },
  ];

/** Inserts through the browser's editing, so Undo works; false where that isn't available. */
function insertText(text: string): boolean {
  try {
    return document.execCommand?.("insertText", false, text) ?? false;
  } catch {
    return false;
  }
}

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

interface Props {
  label: string;
  value: string;
  onChange: (value: string) => void;
  errors: string[];
}

/**
 * The notes box with a formatting toolbar and Write / Preview tabs (specs/notes-formatting).
 * Toolbar edits go through the browser's own editing, so Undo reverses them.
 */
export function NotesField({ label, value, onChange, errors }: Props) {
  const id = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [focusIndex, setFocusIndex] = useState(0);
  const toolbar = useRef<HTMLDivElement>(null);
  /** A selection to restore after a fallback edit has re-rendered the box. */
  const pendingSelection = useRef<[number, number]>(undefined);

  // Start loading the formatter now, so Preview is ready when chosen.
  useEffect(() => {
    void loadNotesRenderer();
  }, []);

  useEffect(() => {
    const el = box.current;
    if (el && pendingSelection.current) {
      el.setSelectionRange(...pendingSelection.current);
      pendingSelection.current = undefined;
    }
  });

  function apply(kind: FormatKind) {
    const el = box.current;
    if (!el) return;
    const edit: FormatEdit = applyFormat(kind, el.value, el.selectionStart, el.selectionEnd);
    el.focus();
    el.setSelectionRange(edit.from, edit.to);
    // insertText puts the edit on the browser's Undo stack and fires the input event.
    const done = insertText(edit.insert);
    if (done && el.value === editedText(value, edit)) {
      el.setSelectionRange(edit.selectStart, edit.selectEnd);
    } else {
      pendingSelection.current = [edit.selectStart, edit.selectEnd];
      onChange(editedText(value, edit));
    }
  }

  function onBoxKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (!(isMac ? e.metaKey : e.ctrlKey) || e.altKey || e.shiftKey) return;
    const key = e.key.toLowerCase();
    const button = BUTTONS.find((b) => b.keys?.toLowerCase() === key);
    if (!button) return;
    e.preventDefault();
    apply(button.kind);
  }

  /** Arrow keys move between toolbar buttons (one tab stop for the whole toolbar). */
  function onToolbarKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const moves: Record<string, number> = {
      ArrowRight: 1,
      ArrowLeft: -1,
      Home: -BUTTONS.length,
      End: BUTTONS.length,
    };
    const move = moves[e.key];
    if (move === undefined) return;
    e.preventDefault();
    const next = Math.min(BUTTONS.length - 1, Math.max(0, focusIndex + move));
    setFocusIndex(next);
    toolbar.current?.querySelectorAll("button")[next]?.focus();
  }

  const shortcut = (keys?: string) => (keys ? ` (${isMac ? "⌘" : "Ctrl+"}${keys})` : "");

  return (
    <div className="notes-field">
      <div className="notes-field-head">
        <label htmlFor={`${id}-box`} id={`${id}-label`}>
          {label}
        </label>
        <div role="tablist" aria-label="Write or preview" className="notes-tabs">
          {(["write", "preview"] as const).map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              id={`${id}-${name}-tab`}
              aria-selected={tab === name}
              aria-controls={`${id}-${name}`}
              onClick={() => setTab(name)}
            >
              {name === "write" ? "Write" : "Preview"}
            </button>
          ))}
        </div>
      </div>
      <div
        role="tabpanel"
        id={`${id}-write`}
        aria-labelledby={`${id}-write-tab`}
        hidden={tab !== "write"}
      >
        <div
          ref={toolbar}
          role="toolbar"
          aria-label="Formatting"
          aria-controls={`${id}-box`}
          className="notes-toolbar"
          onKeyDown={onToolbarKeyDown}
        >
          {BUTTONS.map(({ kind, label: name, keys, Icon }, i) => (
            <button
              key={kind}
              type="button"
              className="icon-button"
              aria-label={name}
              data-tip={name + shortcut(keys)}
              tabIndex={i === focusIndex ? 0 : -1}
              onFocus={() => setFocusIndex(i)}
              // Keep the box's selection: a mouse press would otherwise take focus first.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => apply(kind)}
            >
              <Icon />
            </button>
          ))}
        </div>
        <textarea
          ref={box}
          id={`${id}-box`}
          rows={5}
          value={value}
          aria-invalid={errors.length > 0}
          aria-describedby={`${id}-hint`}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onBoxKeyDown}
        />
        <span id={`${id}-hint`} className="hint">
          Supports **bold**, *italics*, [links](https://example.com/), bulleted and numbered lists,
          and paragraphs.
        </span>
      </div>
      <div
        role="tabpanel"
        id={`${id}-preview`}
        aria-labelledby={`${id}-preview-tab`}
        hidden={tab !== "preview"}
        className="notes-preview"
      >
        {tab === "preview" &&
          (value.trim() ? <Notes source={value} /> : <p className="hint">Nothing to preview.</p>)}
      </div>
      {errors.map((reason) => (
        <span key={reason} className="error">
          {reason}
        </span>
      ))}
    </div>
  );
}

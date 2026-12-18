# Proposal: add-notes-formatting

## Why

A site's notes are its only free-text description, but today they are plain text. The only formatting is that line breaks are kept and web addresses become links. Implementations can't emphasise a point, link a phrase, or list their facilities. A small, safe set of Markdown would let them describe their sites better. It must not let a note break the details panel's layout or open a way to inject content.

## What Changes

- **Notes are read as a restricted subset of CommonMark.** The supported formatting is:
  - bold and italics;
  - links;
  - bare `https:` web addresses and email addresses, which become links;
  - bullet and numbered lists, including nested lists;
  - paragraphs.

  A single line break stays a line break, so the line breaks in existing notes keep working.
- **Everything else is shown as the characters typed, so no text is ever lost.** This covers headings, images, tables, blockquotes, horizontal rules, code, strikethrough and raw HTML. An image (`![alt](url)`) shows as plain text, not as a link.
- **Links are safe.**
  - Only `https:` and `mailto:` links are made. A bare `http://` address stays text.
  - Links open in a new tab, marked `rel="nofollow ugc noopener noreferrer"`.
  - Raw HTML is never interpreted, as today.
- **An established parser with an explicit allowlist.** Notes are parsed with markdown-it, starting from its empty preset and turning on only the features listed above. The result is drawn as React elements, so no HTML string is ever inserted into the page. The parser loads only when the details panel or the form needs it.
- **The form gets a small formatting toolbar.** It has Bold, Italic, Link, Bulleted list and Numbered list buttons.
  - When text is selected, a button wraps it; a list button turns each selected line into an item.
  - With nothing selected, a button inserts a template with its placeholder selected: `**strong text**`, `*emphasized text*`, `[show text](https://example.com/)`, `* List item` or `1. List item`.
  - Ctrl/Cmd+B and Ctrl/Cmd+I also work, and the browser's Undo still works after toolbar edits.
- **The form gets Write and Preview tabs.** Preview shows the notes exactly as the details panel will.
- **What stays the same:**
  - notes are stored and published as typed, so the sheet, `atlas.json`, the GeoJSON and the CSV carry the Markdown source;
  - the 2,000-character limit counts that source;
  - publishing never rejects notes for unsupported formatting.

## Capabilities

### New Capabilities

- `notes-formatting`: how notes are formatted. This covers what formatting is supported, how unsupported formatting appears, which links are allowed, and the form's toolbar and preview.

### Modified Capabilities

- `map-view`: the marker details show notes formatted as set out in `notes-formatting`, rather than as plain text with linked web addresses.

Requirement IDs served: the marker details (M8) and the add/edit form (C3).

## Impact

- **web:**
  - a new dependency, `markdown-it` (MIT), with its small dependencies, plus `@types/markdown-it` for development;
  - a notes renderer, which loads only when needed;
  - `MarkerDetails` uses it in place of `linkify` and the `pre-wrap` styling;
  - `MarkerForm` gets the toolbar and the Write/Preview tabs;
  - CSS for lists and paragraphs in notes, and for the toolbar.
- **Unchanged:** shared, the service, the sheet, the Apps Script and the published files. Existing notes look the same, since none of the 165 production notes uses Markdown syntax. The 10 that use line breaks keep them.

## Out of scope

- Headings, images, tables, blockquotes, horizontal rules, code, strikethrough, raw HTML, and any formatting not listed above.
- Formatting in any field other than notes.
- Showing formatted notes anywhere notes don't appear today: the embed card, RSS, social cards and permalink pages.
- Converting notes to plain text in the downloads.
- A rich-text (WYSIWYG) editor.

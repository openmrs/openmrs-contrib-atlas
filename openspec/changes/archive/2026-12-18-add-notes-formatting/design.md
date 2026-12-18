# Design: add-notes-formatting

## Context

- **How notes are shown today.** `MarkerDetails.tsx` draws notes through `lib/linkify.ts`: a regex that links `https?://` addresses, wrapped in `.notes { white-space: pre-wrap }`. The result is React text nodes, so nothing is ever interpreted as HTML.
- **Where notes are shown.** Only the details panel (and now the form's preview) shows notes. The embed card, RSS, social cards and permalink pages don't.
- **Notes stay plain text in the data.** They are stored and published as text of up to 2,000 characters, and shared and the service treat them that way. This change touches only the web app.
- **Production notes today.** 165 of 443 sites have notes. None contain Markdown syntax or `http://` links, and 10 rely on line breaks.
- **How the form loads.** The form (`MarkerForm`) is already loaded lazily, on demand. `MarkerDetails` is in the main bundle.

## Goals / Non-Goals

**Goals:**
- Use a CommonMark parser that is safe by construction: a fixed allowlist of rules, no HTML string ever inserted into the page, and a check on every link.
- Leave the map's first load unchanged.
- Keep every existing note looking the same.

**Non-Goals:**
- Server-side rendering of notes.
- Sanitising or rewriting the stored text.
- Supporting more than one Markdown flavour.

## Decisions

### 1. markdown-it, from the `zero` preset, with an explicit allowlist

The parser is set up once in `web/src/notes/markdown.ts`:

```ts
const md = new MarkdownIt("zero", { html: false, breaks: true, linkify: true, maxNesting: 20 });
md.enable(["list", "emphasis", "link", "autolink", "escape", "newline", "linkify"]);
md.linkify.set({ fuzzyLink: false, fuzzyEmail: true, fuzzyIP: false });
md.validateLink = (url) => /^(https:|mailto:)/i.test(url.trim());
```

Each setting does a specific job:
- **`zero` starts with only paragraphs and text.** Every other construct is off unless enabled above. Headings, blockquotes, fences and code, horizontal rules, tables, strikethrough, images, entities and HTML are never turned on.
- **Disabled constructs stay as the characters typed.** No rule claims them, so they remain text. This meets "unsupported formatting stays as typed" without any code of ours.
- **`breaks: true` keeps single line breaks.** It turns a single newline into a line break, which keeps the 10 notes that rely on line breaks looking as they do today.
- **`escape` lets an editor write a literal `*`** by typing `\*`.
- **`autolink` handles `<https://…>`.**
- **`linkify` handles bare addresses.** Its fuzzy matching is limited to emails, so `example.org` with no scheme stays text.
- **`validateLink` is applied by markdown-it to every link**, whether written `[text](url)`, `<url>` or found by linkify. When it fails, the link isn't made and its source stays as text. So `http:`, `javascript:` and `data:` are never linked.
- **`maxNesting: 20` limits how deep lists can nest.** Deeper nesting stays as text instead of running off the panel.

**Alternatives considered:**
- **react-markdown/remark.** Heavier, with a larger dependency tree. Its `unwrapDisallowed` removes the syntax rather than keeping it, which is option (b), not the chosen option (a).
- **micromark.** Lower-level, and it would need its own allowlisting code.
- **A regex-based renderer.** Ruled out by the requirement to use an established parser.

### 2. Images stay text, not links

With the `image` rule off, `![alt](url)` would otherwise parse as "!" followed by a link.

A small inline rule, `image_as_text`, is registered before `link`. At `!` followed by `[`, it uses markdown-it's own `parseLinkLabel` and `parseLinkDestination` helpers to find the end of the image syntax. It then emits the whole slice as one text token. If the slice doesn't parse as an image, the rule does nothing.

The rule is tested with an image, an image with a title, and a `!` before a normal link.

### 3. Draw tokens as React elements, never `innerHTML`

`renderNotes(source)` walks markdown-it's token stream (`md.parse`, never `md.render`) and builds React elements for an allowlist of token types:

| Tokens | React element |
|---|---|
| `paragraph_open`/`_close` | `<p>` |
| `bullet_list_*` | `<ul>` |
| `ordered_list_*` | `<ol start>`, with `start` kept only if it is a whole number |
| `list_item_*` | `<li>` |
| `strong_*` | `<strong>` |
| `em_*` | `<em>` |
| `link_*` | `<a href target="_blank" rel="nofollow ugc noopener noreferrer">` |
| `text` | a text node |
| `softbreak`/`hardbreak` | `<br>` |

- **Unknown tokens.** Any other token is drawn as its `content` text, which in practice is none.
- **No HTML insertion.** There is no `dangerouslySetInnerHTML` anywhere, so markdown-it's HTML output can never reach the page. React escapes every text node, as it does today.
- **Links.** `href` is taken from the token only after `validateLink` has passed.

`linkify.ts` is removed. Linking bare addresses now happens in the parser.

### 4. Lazy loading, with the old look until it arrives

`web/src/notes/Notes.tsx` exports `<Notes source>`. It loads `markdown.ts` with `import()` the first time it is drawn, and shares one cached module promise.

- **Until the parser has loaded,** it draws the notes as today's plain text (`pre-wrap`). The details are never blank, and an unformatted note looks the same either way.
- **The details panel starts the load** when a marker with notes is selected. The form starts it when it opens.
- **Effect on bundle size.** markdown-it and its dependencies add about 35–40 KB gzipped, all in a separate chunk. The map's first load doesn't change; the build's chunk list shows this.

Alternative considered: putting the parser in the main bundle. Simpler, but it adds weight to every visit for a panel many visitors never open.

### 5. Toolbar edits keep Undo working

The toolbar sits above the notes `<textarea>`: a `role="toolbar"` group of five icon buttons, each with an `aria-label` and a tooltip. Arrow keys move between the buttons.

- **Computing the edit.** A pure function, `applyFormat(kind, value, selectionStart, selectionEnd)`, returns `{ text, selectionStart, selectionEnd }`. It covers wrapping, the templates, and list numbering across lines. It's unit-tested without a DOM.
- **Applying the edit.** It's applied with `document.execCommand("insertText")` over the affected range, which puts it on the browser's own Undo stack. Where that isn't available, as in jsdom or a future browser that drops it, `setRangeText` is used instead: Undo is lost, but the edit still works. `execCommand` is deprecated but still supported by every engine for this use. The Undo scenario is covered by an e2e test in Chromium.
- **Shortcuts.** Ctrl/Cmd+B and Ctrl/Cmd+I are handled on the textarea's `keydown`.

### 6. Write and Preview tabs

Two tab buttons (`role="tablist"`) sit above the toolbar. Preview hides the toolbar and the textarea, and shows `<Notes source={values.notes}>`: the same component as the details. With empty notes, Preview shows "Nothing to preview." The text stays in form state while previewing, so switching back to Write loses nothing.

### 7. CSS

In `.notes`:
- `pre-wrap` applies only to the plain-text fallback;
- paragraphs and lists get tight margins;
- list indentation is modest, so nested lists fit the panel;
- `overflow-wrap: anywhere` stays, so long addresses wrap.

The toolbar uses the existing button and icon styles.

## Risks / Trade-offs

- **[Risk] A note that already contains `*` or `_` characters changes appearance.** → None of today's 165 production notes match those patterns. An editor can escape a character with `\*`, and Preview shows the result before saving.
- **[Risk] A markdown-it update enables something by default.** → The `zero` preset plus an explicit `enable` list doesn't depend on defaults. Unit tests check that each unsupported construct stays as text, so an update that changes this fails the tests.
- **[Risk] Notes look unformatted for a moment before the parser loads.** → The fallback is today's look, and the parser starts loading as the panel opens, so the delay is brief and only on first use.
- **[Trade-off] Downloads carry Markdown source.** It is what was typed, and it reads well as plain text.
- **[Trade-off] Losing Undo where `execCommand` is unavailable.** This is acceptable. The edit still applies, and it's limited to test environments and possible future browsers.

## Migration Plan

There is no data migration: notes are unchanged.

1. Deploy to staging.
2. Check a few real notes for regressions, especially those with line breaks.
3. Try the toolbar and Preview.
4. Release as usual.

Rollback is a redeploy of the previous release. Notes written with Markdown would then show the characters as typed, which is what the previous release already does.

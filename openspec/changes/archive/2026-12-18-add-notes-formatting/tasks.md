# Tasks

## 1. Parser and renderer

- [x] 1.1 Add `markdown-it` to `web` dependencies (it bundles its own types since v15, so `@types/markdown-it` is not needed). Verify `npm install` succeeds, `npm audit` reports no new vulnerabilities, and the licences are permissive. Result: MIT, apart from `entities` (BSD-2-Clause) and `argparse` (PSF), which is used only by markdown-it's command-line tool. `npm audit` showed two existing advisories, in `vite` and `semver`, that are unrelated to this change.
- [x] 1.2 Create `web/src/notes/markdown.ts`:
  - configure markdown-it from the `zero` preset with the allowlist, `breaks`, linkify (emails only as fuzzy), `validateLink` (`https:`/`mailto:` only) and `maxNesting` (design decisions 1 and 2);
  - add the `image_as_text` inline rule.

  Verify with unit tests over the token stream for each supported construct, and for each unsupported one (heading, image, image with title, table, blockquote, horizontal rule, code span and fence, strikethrough, HTML) staying as text.
- [x] 1.3 Add `renderNotes(source)`, which turns tokens into React elements for the allowlisted token types only, with `target="_blank"` and `rel="nofollow ugc noopener noreferrer"` on links (design decision 3). Verify with unit tests for every scenario in the notes-formatting requirements "Supported formatting in notes", "Unsupported formatting stays as typed" and "Links in notes are safe", including `javascript:`, `http:` and `data:` links. Also check that no `dangerouslySetInnerHTML` is used (by grep in the test).
- [x] 1.4 Add `<Notes source>`, which loads the parser lazily and shows the plain-text fallback until it arrives (design decision 4). Verify with a component test that it shows the fallback and then the formatted notes.

## 2. Marker details

- [x] 2.1 Use `<Notes>` in `MarkerDetails` in place of `linkify`, and update the `.notes` CSS for paragraphs and lists (design decision 7).
  - Remove `lib/linkify.ts` and its tests.
  - Verify with component tests for the map-view scenarios "Formatted notes in the details" and "Markup in notes".
- [x] 2.2 Verify that existing notes look the same: render every note in `web/dev-data/live.json` (git-ignored, refreshed from production), both as today's plain text and through `renderNotes`. Check that the visible text and line breaks match for all 165. Record the result in this task. Result (2026-12-17): 165 of 165 notes show the same text and line breaks (10 have line breaks), and every web address that was a link is still one.

## 3. Form: toolbar and preview

- [x] 3.1 Add `applyFormat(kind, value, start, end)` (design decision 5). Verify with unit tests for each button with and without a selection, list numbering across several lines, and the placeholder selection.
- [x] 3.2 Add the toolbar above the notes textarea:
  - five labelled buttons with tooltips, in a `role="toolbar"` group with arrow-key movement;
  - Ctrl/Cmd+B and Ctrl/Cmd+I;
  - edits applied through `execCommand("insertText")`, falling back to `setRangeText`.

  Verify with component tests for "Bold with nothing selected", "Italic around a selection", "Link around a selection", "List from several lines", and "Keyboard and screen readers".
- [x] 3.3 Add the Write and Preview tabs, with Preview showing `<Notes>` (design decision 6). Verify with component tests for "Previewing", "Back to writing" and "Empty notes".

## 4. End to end and docs

- [x] 4.1 Add e2e tests in Chromium for:
  - formatted notes in the details (bold, a list, a link opening in a new tab with the right `rel`);
  - an image and `<script>` shown as text;
  - toolbar Bold followed by Undo restoring the text;
  - Preview matching the details.

  Verify with `npm run e2e`.
- [x] 4.2 Check the build's chunk list to confirm markdown-it is in its own chunk and the main entry chunk hasn't grown by more than a few hundred bytes. Record the sizes in this task. Result: the main entry chunk grew by 979 bytes (192 bytes gzipped) compared with production 4.6. The new `render` chunk holds markdown-it at 102 KB (42.5 KB gzipped) and loads only when notes are drawn. That is a little over the design's estimate, because it includes markdown-it's HTML-entity table.
- [x] 4.3 Update the README: mention under Editing that notes support basic formatting. Update the form's help text to name the supported formatting. Verify by reading the diff.
- [x] 4.4 Run `npm test`, `npm run typecheck`, `npx eslint web service shared`, Prettier and `openspec validate add-notes-formatting --strict`, and verify they all pass.
- [x] 4.5 Push to `main`. When CI has passed, update staging on `gode` and check that `/health` reports the new commit, then view a few real notes with line breaks.

## Workflow follow-up

- The user reviews on staging. Then archive the change with its specs synced.
- Tag the release. Once CI has deployed it, update `goba` with the user's OK.
- Rewrite the GitHub release notes.

# notes-formatting Specification

## Purpose

Lets the people who maintain a site describe it with a small, safe set of Markdown in its notes, which the Atlas shows formatted without letting a note break the layout or inject content.

## Requirements

### Requirement: Supported formatting in notes
Notes SHALL be read as CommonMark limited to: paragraphs, bold, italics, links, bullet and numbered lists (which may be nested), and web and email addresses made into links. A single line break SHALL be shown as a line break, and a blank line SHALL start a new paragraph. Notes SHALL be stored and published as typed.

#### Scenario: Bold and italics
- **WHEN** a marker's notes are "Run by **AMPATH** with *Moi University*"
- **THEN** the details show "AMPATH" in bold and "Moi University" in italics

#### Scenario: Lists
- **WHEN** a marker's notes contain the lines "1. Outpatients", "2. Maternity" and "   * Antenatal"
- **THEN** the details show a numbered list of two items, the second holding a bulleted list with "Antenatal"

#### Scenario: Line breaks kept
- **WHEN** a marker's notes are "Open weekdays" and "Closed on public holidays" on two lines
- **THEN** the details show them on two lines, and a blank line between two passages shows them as two paragraphs

#### Scenario: Published as typed
- **WHEN** a marker's notes are "Serves **12 clinics**"
- **THEN** `atlas.json`, the GeoJSON and the CSV give its notes as "Serves **12 clinics**"

### Requirement: Unsupported formatting stays as typed
Formatting outside the supported set SHALL be shown as the characters typed, so no text is lost. This includes headings, images, tables, blockquotes, horizontal rules, code, strikethrough and HTML. An image SHALL NOT become a link. Publishing SHALL NOT reject notes for their formatting.

#### Scenario: Heading
- **WHEN** a marker's notes contain the line "# Our sites"
- **THEN** the details show "# Our sites" as text, the same size as the rest of the notes

#### Scenario: Image
- **WHEN** a marker's notes contain `![Our team](https://example.org/team.png)`
- **THEN** the details show those characters as text, with no image and no link

#### Scenario: HTML
- **WHEN** a marker's notes contain `<b>bold</b>` or `<script>`
- **THEN** the details show those characters as text and nothing is executed

#### Scenario: Unsupported formatting is published
- **WHEN** a marker's notes contain "~~old~~ and `code`" and the sheet is published
- **THEN** the marker is published with those notes and is not listed in `problems`

### Requirement: Links in notes are safe
Links in notes SHALL be made only for `https:` and `mailto:` addresses; any other link SHALL be shown as the characters typed. Bare `https:` web addresses and email addresses SHALL become links, without trailing punctuation. Every link SHALL open in a new tab, marked `nofollow`, `ugc`, `noopener` and `noreferrer`.

#### Scenario: Named link
- **WHEN** a marker's notes contain `[our report](https://example.org/report)`
- **THEN** the details show "our report" as a link to that address, opening in a new tab

#### Scenario: Bare web address
- **WHEN** a marker's notes are "See https://example.org/about."
- **THEN** "https://example.org/about" is a link and the full stop is not part of it

#### Scenario: Email address
- **WHEN** a marker's notes contain "info@example.org"
- **THEN** it is a `mailto:info@example.org` link

#### Scenario: Plain http address
- **WHEN** a marker's notes contain "http://example.org"
- **THEN** it is shown as text, not a link

#### Scenario: Script link
- **WHEN** a marker's notes contain `[click](javascript:alert(1))`
- **THEN** no link is made and the characters are shown as typed

### Requirement: Formatting toolbar
The notes field SHALL have Bold, Italic, Link, Bulleted list and Numbered list buttons. With text selected, a button SHALL wrap it, and a list button SHALL make each selected line an item. Otherwise it SHALL insert `**strong text**`, `*emphasized text*`, `[show text](https://example.com/)`, `* List item` or `1. List item` with the placeholder selected. Ctrl/Cmd+B and Ctrl/Cmd+I SHALL act as Bold and Italic, and Undo SHALL reverse a button's change.

#### Scenario: Bold with nothing selected
- **WHEN** an editor presses Bold with nothing selected
- **THEN** `**strong text**` is inserted with "strong text" selected, so typing replaces it

#### Scenario: Italic around a selection
- **WHEN** an editor selects "Moi University" and presses Ctrl+I
- **THEN** the text becomes `*Moi University*`

#### Scenario: Link around a selection
- **WHEN** an editor selects "our report" and presses Link
- **THEN** the text becomes `[our report](https://example.com/)` with the address selected

#### Scenario: List from several lines
- **WHEN** an editor selects the lines "Outpatients" and "Maternity" and presses Numbered list
- **THEN** they become "1. Outpatients" and "2. Maternity"

#### Scenario: Undo
- **WHEN** an editor presses Bold and then Undo
- **THEN** the notes are as they were before pressing Bold

#### Scenario: Keyboard and screen readers
- **WHEN** a keyboard user tabs to the toolbar
- **THEN** each button can be reached and pressed, and has an accessible name such as "Bold"

### Requirement: Preview of notes
The notes field SHALL have Write and Preview tabs. Preview SHALL show the notes exactly as the marker's details will, and Write SHALL return to editing with the text unchanged.

#### Scenario: Previewing
- **WHEN** an editor types "Serves **12 clinics**" and chooses Preview
- **THEN** "Serves" is shown with "12 clinics" in bold, as in the marker's details

#### Scenario: Back to writing
- **WHEN** an editor chooses Write after Preview
- **THEN** the notes field shows the text as typed, ready to edit

#### Scenario: Empty notes
- **WHEN** an editor chooses Preview with no notes
- **THEN** the preview says there is nothing to preview

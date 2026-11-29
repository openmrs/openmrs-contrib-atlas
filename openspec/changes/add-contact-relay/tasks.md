## 1. Shared data

- [x] 1.1 Add the optional `contact` column to `markers` and the `messages` tab (`marker_id`, `sent_at`, `username`, `result`) in `shared/src/schema.ts`. Read a missing `contact` column as off in `rows.ts`.
- [x] 1.2 Publish `contact: true` in `atlas.json` for markers whose `contact` is `yes`, leaving it out otherwise. Keep it out of the CSV, GeoJSON and feed unless they already carry every public field. Add snapshot tests that no contact address appears.
- [x] 1.3 Add message rules to `shared/src/input.ts`: name 1–100, message 10–2,000, email format and 320 limit, with the spec's error texts. Add tests.
- [x] 1.4 Give editors the `contact` action in `shared/src/permissions.ts`, and update the permission tests.

## 2. Editing

- [x] 2.1 In `service/src/edits/markers.ts`, read and write `contact` with the contact fields. Refuse to turn it on without a contact email ("a contact email is needed to receive messages"). Log `contact` in `changes` like other fields.
- [x] 2.2 In `MarkerForm.tsx`:
  - add the "Accept messages through the Atlas" checkbox beside the contact fields;
  - add "Use my email address", filling in the email from the signed-in person;
  - update the hint text.
  Add component tests for each scenario.
- [x] 2.3 Have `setup-sheet.ts` add the `contact` header and the `messages` tab, and format `messages.username` as text.

## 3. Sending

- [x] 3.1 Add `replyTo` to `Email` and send it to Mandrill as a `Reply-To` header. Add the `contact-confirm` and `contact-message` kinds. Add mailer tests, including that addresses are never logged.
- [x] 3.2 Add `contact-mail.ts` for the confirmation and relayed emails:
  - text and escaped HTML versions;
  - the subject;
  - the "how the address was confirmed" line;
  - the "turn messages off" footer;
  - no "replies are not read" line on the relayed message.
  Add tests.
- [x] 3.3 Add a `contact` purpose to `LinkSigner`, with the pending id and a 10-minute expiry. Test it, including forged and expired tokens.
- [x] 3.4 Add `service/src/contact.ts`:
  - the in-memory pending store, with its sweep and its "already sent" record;
  - the limits: per user, per hashed address, confirmation emails per address, per marker, and the hourly cap;
  - the routes `POST /api/contact/:id`, `/view` and `/send`, with optional bearer identity (401 for a bad token), the honeypot, `no-store` and a body limit.
  The routes read the recipient's contact email at send time and refuse when `contact` is off or the address is missing.
- [x] 3.5 Append to `messages` through the write queue after each send, trap or `limited` refusal, never failing the send if the append fails.
- [x] 3.6 Mount the contact routes in `app.ts` before `/api`, and serve the new `message.html` at `/message` in `site.ts` with no-referrer headers.
- [x] 3.7 Write route tests for every `contact-relay` scenario, including:
  - no address in any response;
  - the scanner opening the link;
  - expiry at 10 minutes;
  - a second send;
  - each limit;
  - a restart losing pending messages.

## 4. Web

- [x] 4.1 Add `contact` to the web marker type and a Contact button to `MarkerDetails.tsx` when it is set.
- [x] 4.2 Add `ContactDialog.tsx`, with fields for signed-in and anonymous senders, a character count, a hidden honeypot, field errors, and the sent and check-your-email states. Keep Escape and the sticky header as in the other dialogs.
- [x] 4.3 Add the `message.html` page (a Vite entry sharing the reminder page's styles): show the marker and the message, a "Send my message" button, and the expired, already-sent and invalid states.
- [x] 4.4 Add `contact_open` and `contact_sent` analytics events, with the marker id only.
- [x] 4.5 Add component tests for the dialog and the confirmation page. Add e2e tests for the Contact button, signed-in sending against a stubbed API, and the confirmation page states.
- [x] 4.6 Regenerate the dev and e2e fixtures with a marker that accepts messages.

## 5. Docs and release

- [x] 5.1 Document the contact routes, the `/message` page, the new email kinds and the `messages` tab in `service/README.md`. Add contact to "What it does" in `README.md`. Remove the contact relay from `openspec/backlog.md`.
- [ ] 5.2 (manual) Run `npm run setup:sheet` against the staging sheet to add `contact` and `messages`. It only appends columns, and leaves a tab whose columns are in another order alone, saying what to add by hand.
- [ ] 5.3 (manual) On staging, with addresses on the Mandrill allowlist:
  - turn contact on for a test marker;
  - send a message while signed in, and check the Reply-To;
  - send one anonymously and confirm it;
  - check the `messages` tab.
- [ ] 5.4 (manual) At release, run `setup:sheet` against the production sheet.

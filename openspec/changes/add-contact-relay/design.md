# Design

## Context

Each marker's private row already has `contact_name` and `contact_email`. Atlas 2.0 filled
them, and they were migrated, but nothing uses them. Only owners and admins can see or change them
in the edit form.

The snapshot is built only from the `markers` tab, so nothing private can reach a published file.
The relay has to keep that guarantee and still publish which markers accept messages.

The service already has the pieces this needs:
- in-memory `DailyLimit` and `MinuteLimit`;
- a `LinkSigner` for emailed links;
- a separate `reminder.html` page for emailed links, which has no referrer and acts only on a
  button's POST;
- a write queue for appending sheet rows;
- a Mandrill mailer that never logs addresses.

## Goals / Non-Goals

**Goals:**
- Visitors can reach implementations that opted in, without either side's address being shown.
- Anonymous senders confirm an address before anything reaches the recipient.
- Spam costs more than it's worth.
- Nothing new holds an address or a message beyond the minutes it takes to send.

**Non-Goals:**
- Storing messages.
- Moderation tools.
- CAPTCHAs.
- IP-based limits. The service sits behind a proxy, and we don't want to trust forwarded headers
  for this.
- Contact from the embed or the permalink page.

## Decisions

### `contact` is a public column on `markers`

Whether a marker accepts messages is public: the Contact button shows it. Putting it on `markers`
(`yes` or blank) keeps the snapshot built from `markers` alone.

- **The address stays where it is:** in `contact_email`, read only when a message is sent.
- **Rejected alternative:** a flag on `private` with the snapshot joining it. That would end the
  guarantee that nothing from `private` reaches `buildSnapshot`.
- **A missing column means off,** so the image can be deployed before the sheet gains the column.
- **Writes need the column.** Turning contact on for a marker in a sheet without it fails with the
  existing missing-columns error. That's acceptable for the short window before `setup:sheet`
  runs.

### Reuse `contact_email` as the relay address

The form's existing contact email becomes "the address that receives messages", with the
opt-in beside it and "Use my email address" filling it from the editor's token `email`. Owners
who already have a 2.0 address see it filled in and only need to tick the box.

`contact_name` stays as it was: a note for the owner and admins. The relayed email starts with
who wrote, as the spec's scenario shows, so a stale 2.0 name can't greet the wrong person.

### Editors gain the `contact` action

`permissions.ts` moves `contact` into the editor's list. The edit form then returns contact
fields to editors, and accepts their changes. This is what the user asked for. It does mean editors
can now see an address an owner entered.

### Routes, mounted before `/api`'s sign-in check

Like `/api/reminder`, the contact routes are mounted before `/api`:

- **`POST /api/contact/:id`** takes `{name, message, email?, website}`, where `website` is the
  honeypot.
  - With a valid bearer token, it sends as that person, using the token's `email`.
  - With an invalid or expired token, it answers 401. That way the page renews the session
    rather than silently falling back to sending anonymously.
  - With no token, it needs `email` and starts a confirmation.
- **`POST /api/contact/view`** takes `{token}` and returns the marker's name and the pending
  message, for the confirmation page.
- **`POST /api/contact/send`** takes `{token}` and delivers the pending message, once.

All three use `Cache-Control: no-store` and a 16 KB body limit.

### Pending messages live in memory for 10 minutes

A `Map<id, Pending>` holds `{markerId, name, email, message, expires, sentAt?}`.

- **Clean-up.** An expired entry is dropped by a sweep that runs when a request arrives.
- **Used links.** A sent entry is kept until it expires, so a second press says "already sent".
- **Restarts.** A restart loses pending messages. The visitor's link then says it expired and
  offers to write again, which is acceptable for a 10-minute window.
- **Never stored.** Nothing pending is written to the sheet, the data folder or logs.

The emailed link is `/message?t=<token>`. The token is signed by `LinkSigner` and carries a new
`contact` purpose, the id and an `expires` 10 minutes ahead. A forged or altered token is
`invalid`, and a late one `expired`, as for reminders.

### The confirmation page is a small entry beside `reminder.html`

`message.html` works like the reminder page: it views by POST and acts by button, with
`Referrer-Policy: no-referrer` and the same tight CSP. It shares the reminder page's styles and
loads neither the map nor analytics. The link carries a token, so it must never be sent as a
referrer. Mail scanners that open links see a button, and nothing is delivered.

### Limits, kept in memory and reset by restarts

Limits use `DailyLimit` keys:
- `user:<username>`: 10 a day;
- `confirm:<sha256(address)>`: 3 confirmation emails a day, which also caps that address's
  messages at 3;
- `marker:<id>`: 20 a day.

A `MinuteLimit` with a one-hour window caps confirmation emails at 100 an hour, under one shared
key.

Addresses are hashed so the limit maps don't hold readable addresses. The marker limit is taken
when a message is delivered, not when a confirmation is requested. A failed send gives back
every use it took, as edits do.

### The email

`Email` gains `replyTo?: string`, sent to Mandrill as a `Reply-To` header. There are two new kinds:

| Kind | Sent to | Reply-To |
|---|---|---|
| `contact-confirm` | the visitor | none: the usual "replies are not read" footer |
| `contact-message` | the contact email | the sender, with no "replies are not read" line |

- **Subject:** "Message about <marker name> from the OpenMRS Atlas".
- **Body:** both text and HTML. The HTML is escaped with `escapeHtml`, and line breaks become
  `<br>`.
- **Footer:**
  - the Atlas doesn't check what senders write;
  - the sender's address was confirmed, either by their OpenMRS ID or by an emailed link;
  - how to turn messages off: edit the site in the Atlas and untick the box.
- **Who sends it:** the email goes out before the API answers, like the other emails
  (specs/email-delivery). The staging allowlist applies to both kinds, so staging tests need
  allowlisted addresses on both sides.

### `messages` tab

The `messages` tab is appended through the write queue after each delivery attempt, trap or
marker-limit refusal. It records `marker_id`, `sent_at`, `username` (blank when anonymous) and
`result`. Like `reminders`, it's never published and holds no addresses.

A failed append is logged and doesn't fail the send, since the message has already gone.

### Web

- **`MarkerDetails`.** A Contact button shows when `marker.contact` is true.
- **`ContactDialog`.** The dialog is modelled on `ShareDialog`, with a sticky header and Escape
  to close. Its fields:
  - name, prefilled from the username when signed in;
  - email, when anonymous;
  - message, with a character count;
  - the honeypot, positioned off-screen with `tabindex=-1` and `autocomplete=off`.
- **After sending:**
  - signed in: "Message sent";
  - anonymous: "Check your email: we've sent a link to <address>. It's good for 10 minutes."
- **`MarkerForm`.** The checkbox and "Use my email address" sit by the contact fields.
- **Analytics.** `contact_open` and `contact_sent` events carry the marker id.

## Risks / Trade-offs

- **Someone can send three confirmation emails a day to any address.**
  - Mitigation: the per-address cap and the global hourly cap.
  - The email says that if they didn't ask for it, they can ignore it, and nothing is sent.
- **A spammer with an OpenMRS ID can send 10 messages a day.**
  - Mitigation: the per-marker cap, and the `messages` tab showing who sent them, so an admin
    can disable the account in Keycloak.
- **Editors seeing contact addresses** is a permission widening.
  - Mitigation: editors are chosen by the owner, and the user asked for it.
- **In-memory state** resets on restart: limits and pending messages.
  - The service is a single instance, and restarts are rare. This is already accepted for edit
    limits.
- **Mandrill reputation:** relayed mail is user-written. Mitigation: plain text, no tracking
  links, the limits, and opt-in recipients only.
- **`setup:sheet` rewrites the header rows in schema order.**
  - Run it on a sheet whose columns are in a different order, and it would mislabel them.
  - So before running it on staging and production, check that their `markers` header matches
    the schema's order up to `status`.
  - If it doesn't, add the `contact` column by hand.

## Migration Plan

1. Deploy to staging. Contact stays off everywhere, and nothing changes for visitors.
2. Run `setup:sheet` against the staging sheet (manual) after checking the header order. This adds
   the `contact` column and the `messages` tab.
3. Test on staging with allowlisted addresses:
   - turn contact on for a test marker;
   - send signed in;
   - send anonymously and confirm.
4. At release, do the same for the production sheet before or just after `goba` updates.

Rollback: turn contact off (blank the column). The extra column and tab are harmless to older
images.

## Open Questions

- Should senders get a copy of their own message? It's out of scope for now; the sender sees
  "Message sent".
- Should the number of messages a marker has received be shown to its owner in My markers?
  This is left for later.

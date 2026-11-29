# Proposal

## Why

People who find an implementation on the Atlas have no way to reach it. The contact name and email
copied from Atlas 2.0 sit unused on the private tab, because publishing them would invite spam and
expose people who never agreed to be listed. The design spec's contact relay (C7, Should) fixes
this: the Atlas delivers the message, and the implementation's address is never shown. Unless
they reply, the sender never learns it.

## What Changes

- **Opt in per marker.** The owner, an editor or an admin can turn on "Accept messages through the
  Atlas" in the edit form, and give the address that receives them. It need not be their own; a
  "Use my email address" link fills in the address on their OpenMRS ID. Contact is off by default,
  including for every marker migrated from 2.0, even those with a contact email.
- **Contact from the marker details.** A marker that accepts messages shows a Contact button in its
  details. It opens a short form: the visitor's name, and a message of up to 2,000 characters.
- **Signed-in senders.** A signed-in person's message is sent at once. Replies go to the email on
  their OpenMRS ID.
- **Visitors who aren't signed in.** They also give their email address. The Atlas emails them a
  link, good for 10 minutes. They open it and press "Send my message", and only then is the message
  delivered, with replies going to that address.
- **The message email.** It comes from the Atlas's usual sender and says which site it's about. It
  sets Reply-To to the sender, so replying reaches them directly. It says the Atlas doesn't check
  what senders write, and tells the recipient how to turn messages off.
- **Spam is kept down by:**
  - daily limits on messages per signed-in sender and per marker;
  - a limit of 3 confirmation emails a day to any one address, which also caps its messages;
  - a hidden honeypot field;
  - plain-text messages, so no markup is ever rendered.
- **Admins see the volume.** A new `messages` tab records each send, holding the marker, time,
  the sender's OpenMRS ID (if they were signed in) and the result. It never holds an email address or
  the message.
- **Editors gain contact details.** Editors can now see and change a marker's contact name and
  email, and turn contact on or off. Until now only owners and admins could.
- **Analytics.** Opening the contact form and sending a message are recorded as events, with the
  marker id and nothing from the message.

## Capabilities

### New Capabilities

- `contact-relay`: turning contact on for a marker, the Contact form, sending as a signed-in
  person or with a confirmed address, the email that's delivered, the spam limits, and the
  `messages` record.

### Modified Capabilities

- `marker-data`: Sheet structure. `markers` gains a public `contact` column, and a new private
  `messages` tab is added.
- `marker-editing`: Optional marker fields. The contact section gains the opt-in and the
  "Use my email address" link.
- `marker-ownership`: Role permissions. Editors can see and change contact details.
- `email-delivery`: One sender. A relayed message's replies go to its sender, so it doesn't say
  replies are unread.
- `map-view`: Usage analytics. Adds the contact events.

## Out of scope

- Publishing any email address or contact name, anywhere.
- Contact from the embed, the `/marker/<id>` permalink page or the site list. All of them link to
  the map, where Contact is one click away.
- Keeping messages, or a copy of them, in the Atlas. Once a message is sent, it exists only in the
  recipient's inbox.
- A copy to the sender, attachments, and threads or replies held in the Atlas.
- CAPTCHAs, IP-address limits, and blocking or reporting particular senders. If the limits and
  confirmation prove too weak, these can come later.
- Turning contact on for migrated markers in bulk. Each owner opts in.

## Impact

- **shared:**
  - `schema.ts` and `rows.ts`: the `contact` marker column and the `messages` tab;
  - `snapshot.ts`: `contact: true` on markers that accept messages;
  - `input.ts`: message limits;
  - `permissions.ts`: editors gain `contact`.
- **service:**
  - a new `contact.ts`, with the routes, the 10-minute pending store and the limits;
  - `mailer.ts`, with new email kinds and Reply-To;
  - `edits/markers.ts`, for the opt-in;
  - `app.ts`, for mounting the routes;
  - `setup-sheet.ts`, for the new column and tab.
- **web:**
  - `MarkerDetails.tsx`, for the Contact button;
  - a new `ContactDialog.tsx`;
  - `MarkerForm.tsx`, for the opt-in;
  - a confirmation page for the emailed link;
  - `analytics.ts`.
- **Sheets:**
  - The staging and production sheets need the `contact` column and `messages` tab. Running
    `setup:sheet` against each adds them (manual).
- **Email:**
  - two new kinds through Mandrill: `contact-message` and `contact-confirm`;
  - staging's allowlist still applies.

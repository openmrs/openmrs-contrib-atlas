# Proposal

## Why

When an owner offers their marker to someone, the Atlas tells the owner to "let them know", because nothing else does. The person it was offered to only finds out if they happen to open My markers within 30 days. Once they accept or decline, the owner isn't told either, unless they go and look. The backlog has carried "Email when a transfer is offered or accepted" since the first transfer work.

## What Changes

- **Offered:** the person the marker is offered to gets an email:
  - which marker, and who offered it;
  - that they can accept or decline in My markers, with a link;
  - that the offer expires in 30 days, with the date.
- **Accepted:** the previous owner gets an email saying the new owner accepted, that the new owner now owns the marker, and that they stay on as an editor.
- **Declined:** the owner gets an email saying the offer was declined and they're still the owner.
- **Each email goes only to the person who didn't act.** The person who acted sees the outcome on screen as today. Cancelled and expired offers send nothing.
- **The owner's message changes.** After offering, the owner is no longer told to "let them know". The page says the new owner will be emailed and will also find the offer in My markers.
- **The same rules as other email:**
  - addresses come from Keycloak inside the signed-in request and go no further than the mailer;
  - the email is sent, or fails and is logged, before the service answers;
  - a failure never fails the transfer;
  - staging sends only to its allowlist;
  - each email ends with the postscript for people who'd rather not click links in email.

### Out of scope

- Email when an offer is cancelled, or when it expires unanswered.
- Copying the email to admins or the notice address.
- A way to turn transfer emails off. Like claim decisions, they answer something the person asked for, or something done to their own marker. Unsubscribing from reminders doesn't stop them.
- Changes to how transfers themselves work.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `marker-ownership`:
  - "Transfer ownership": the "Offer made" scenario no longer tells the owner to let the new owner know;
  - a new requirement, "Transfer emails", for the three emails.
- `email-delivery`:
  - "Email is sent before the response" and "A way around links in email" now list transfer emails along with claim decisions.

## Impact

- **Service:**
  - `service/src/edits/people.ts`: `offer`, `accept` and `decline` return what to tell whom;
  - a new `service/src/transfer-mail.ts`, which renders and sends the emails like `claims-mail.ts`;
  - `service/src/api.ts`: the transfer routes send before answering;
  - `mailer.ts` gains the email kinds `transfer-offer`, `transfer-accepted` and `transfer-declined`.
- **Web:** `SharingControls.tsx`, the message after offering.
- **No settings, data or sheet changes.** The emails use the existing Mandrill key, sender and Keycloak account lookup.

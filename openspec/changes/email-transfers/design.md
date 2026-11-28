# Design

## Context

See proposal.md, "Why".

**Transfers** live in `service/src/edits/people.ts`:
- `offer(person, id, username)` checks the account exists through `requireAccounts`, writes a row to `pending` with `from` (always the marker's current owner, even when an admin makes the offer), `to` and `expires_at` (30 days), and returns the marker result with `offer_to`;
- `accept(person, id)` makes the recipient the owner, and the old owner an editor;
- `decline(person, id)` removes the offer and returns nothing;
- `cancelOffer` removes it too.

The API routes in `service/src/api.ts` run each through the write queue.

**Claim decisions** already do what transfers need:
- `edits/claims.ts` returns `ClaimDecision` records;
- the route calls `sendClaimDecisions(deps.notices, deps.accounts, decisions)` after the write and before answering;
- that function looks up each address with `accounts.lookup(username)` inside the request, renders a plain-text and HTML email (`renderClaimDecision`), and sends it with `mailer.send({ to, subject, text, html, kind, markers })`;
- it logs `claim-decision-no-email` or `claim-decision-failed` by marker id, never by address;
- the mailer applies the staging allowlist and the timeout, and `help.ts` supplies the "no reply" line and the postscript for people avoiding links.

## Goals / Non-Goals

**Goals:**

- Three emails, sent the way claim decisions are, with no new settings.
- Nothing about a transfer can fail because of email.

**Non-Goals:**

- Email for cancelled or expired offers, or any digest or reminder about pending offers.

## Decisions

### 1. The edits say who to tell; the API sends

`offer`, `accept` and `decline` add a `transfer` field to what they return: a `TransferNotice` with
- `kind` (`offered`, `accepted` or `declined`);
- `to`, the username to email;
- `other`, the username named in the email;
- `marker_id` and `name`;
- for an offer, `expires_at`.

`decline` returns `{ transfer }` instead of nothing.

The routes take `transfer` off before answering, so the browser never sees it, and call `sendTransferEmail(deps.notices, deps.accounts, transfer)`, like `tellClaimants`.

Keeping rendering and sending out of `edits/` matches claims, and keeps the write queue free of network waits. The queue is released before the email goes out.

**Alternative considered:** sending from inside `people.ts`. That would hold the write queue for the length of a Mandrill call, delaying everyone else's edits. Rejected.

### 2. One module for rendering and sending

A new `service/src/transfer-mail.ts` exports:
- `renderTransferEmail(notice, siteUrl)`, returning `{ subject, text, html }`;
- `sendTransferEmail(config, accounts, notice)`.

Both follow `claims-mail.ts` and reuse its `page`/`link` helpers. Those move to a small shared module if they aren't exported already.

**Subjects:**
- offered: "jdoe offered you ownership of Kampala Clinic";
- accepted: "asmith accepted ownership of Kampala Clinic";
- declined: "asmith declined ownership of Kampala Clinic".

**Links:**
- the offer links to `<site>/?panel=mine`, which signs the person in and opens My markers;
- accepted and declined link to the marker on the map, `<site>/?marker=<id>`, as claim decisions do.

The expiry date is written as "on 28 December 2026", in UTC. Every email ends with the no-reply line and the postscript.

**Logs:** `transfer-email-no-email` and `transfer-email-failed`, with `kind` and the marker id. Never the address, and never the usernames, which matches claim decisions' logs.

**Mailer kinds:** `transfer-offer`, `transfer-accepted` and `transfer-declined`, so Mandrill's tags tell them apart.

### 3. The owner's message

`SharingControls` says, while an offer is pending, "Waiting for asmith to accept. We've emailed them, and they'll also find the offer in My markers." The page can't know whether the email arrived. "We've emailed them" is true of the attempt, and the My markers half is always true.

## Risks / Trade-offs

- **An offer email to a mistyped but real account** reaches a stranger. That is already possible today with the offer in their My markers. The email names the marker and the owner's username only, with no contact details, and the owner can cancel.
- **Staging's allowlist** means test transfers between `atlas-user` and `atlas-admin` only send email if their addresses are on it. Staging checks use those accounts.
- **Slower answers to transfer actions,** by up to the mailer's timeout when Mandrill is slow. That's the same trade claim decisions already make, for the same reason: an idle container never leaves an email unsent.

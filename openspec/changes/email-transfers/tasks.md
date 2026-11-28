# Tasks

## 1. Who to tell

- [x] 1.1 In `service/src/edits/core.ts`, add `TransferNotice`: `kind` (`offered` | `accepted` | `declined`), `to`, `other`, `marker_id`, `name`, and `expires_at` for offers.
- [x] 1.2 In `service/src/edits/people.ts`, have `offer`, `accept` and `decline` return a `transfer` notice:
  - **offer:** to the recipient, `other` the owner (`offer.from`);
  - **accept:** to the previous owner, `other` the new owner;
  - **decline:** to the owner, `other` the person who declined. `decline` returns `{ transfer }`.

  `cancelOffer` returns none. Unit-level API tests check the notices, including an offer made by an admin naming the owner.

## 2. The emails

- [x] 2.1 Move `link` and `page` from `service/src/claims-mail.ts` into `service/src/help.ts` as `emailLink` and `emailPage`, and export them. (Not `html.ts`: `page` needs `help.ts`'s no-reply line, and `help.ts` imports `html.ts`.) The claim email tests are unchanged.
- [x] 2.2 Add `transfer-offer`, `transfer-accepted` and `transfer-declined` to `EmailKind` in `service/src/mailer.ts`.
- [x] 2.3 Add `service/src/transfer-mail.ts` with `renderTransferEmail(notice, siteUrl)` and `sendTransferEmail(config, accounts, notice)`, as design Decision 2 describes: the subjects, the links (`?panel=mine` for an offer, `?marker=<id>` otherwise), the expiry date in UTC, and the no-reply line and postscript. It logs `transfer-email-no-email` and `transfer-email-failed` with `kind` and the marker id only. Unit tests:
  - each kind's subject, text and HTML, with names escaped in the HTML;
  - the expiry date;
  - the postscript;
  - no address: nothing sent, and a log line with no address or usernames;
  - a mailer failure is logged and not thrown.

## 3. Sending from the routes

- [x] 3.1 In `service/src/api.ts`, the offer, accept and decline routes take `transfer` off the result, call `sendTransferEmail` after the write and before answering, and never put `transfer` in the response. API tests, with a recording mailer and fake accounts:
  - "Offer made", "Offer accepted" and "Offer declined" each send one email, to the right address, of the right kind;
  - "Offer cancelled" sends none;
  - "No email address": the transfer goes ahead and nothing is sent;
  - "Transfer accepted while Mandrill is slow": the accept succeeds once the mailer times out;
  - the response bodies have no `transfer`;
  - an offer by an admin names the owner.

## 4. The owner's message

- [x] 4.1 In `web/src/components/SharingControls.tsx`, replace "Please let them know: they will find the offer in My markers." with "We've emailed them, and they'll also find the offer in My markers." Update the e2e tests that check the old text.

## 5. Checks and staging

- [x] 5.1 Run the format check, typecheck, lint, unit tests, the e2e suite and the build.
- [ ] 5.2 Push to `main` and update `gode`.
- [ ] 5.3 (manual) On staging, with `atlas-user` and `atlas-admin` on the email allowlist, offer a marker from one to the other, then accept. Offer it back, then decline. Check that the right person receives each email, that the links work, and that the postscript is there. Cancelling an offer sends nothing.

## Workflow follow-up

- Archive with its specs synced once 5.3 passes. It ships in 4.2 with `add-world-images`.

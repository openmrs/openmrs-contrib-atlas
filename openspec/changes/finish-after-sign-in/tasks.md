# Tasks

## 1. Accept and Decline show progress

- [x] 1.1 In `web/src/components/MyMarkers.tsx`, track the offer being answered. Disable both of its buttons, and label the pressed one "Accepting…" or "Declining…" until the request finishes. Component test: both buttons are disabled and the label changes at once; a second click sends nothing. E2E "Accepting", with the stub's answer held, checks the same.

## 2. One pending action

- [x] 2.1 Add `web/src/auth/pending.ts` with `rememberPending(action)` and `takePending(kind, markerId)`, as design Decision 1 describes. Unit tests:
  - a match within 10 minutes returns the input once;
  - a second take returns nothing;
  - another kind or marker returns nothing;
  - past 10 minutes returns nothing and removes the entry;
  - storage that throws returns nothing.

## 3. Straight to sign-in, then finish

- [x] 3.1 `SharingControls` (transfer offers): on `sign-in-again` for a first attempt, save the recipient's draft, `rememberPending({ kind: "offer", … })`, and start the fresh sign-in at once. When mounted, `takePending("offer", markerId)` repeats the offer once as a resumed attempt, then scrolls "Waiting for … to accept" into view and focuses it. A resumed attempt that's refused again shows the existing prompt.
- [x] 3.2 `MarkerForm` (an admin's save): the same, with the draft's values and version. Resume after the form has loaded and the draft is restored, then scroll the saved notice into view. A 409 shows the usual conflict message with the changes kept.
- [x] 3.3 `ClaimPanel` (approve and decline): the same, with the claim id and any reason. Resume once the review is shown, then scroll the review area into view.
- [x] 3.4 E2E, with the stubbed API answering `sign-in-again` once:
  - "Offering a transfer on a long sign-in": one press of Offer ownership goes straight to sign-in, with no prompt shown first. After the return, the offer is made (exactly one more request) and "Waiting for asmith to accept" is in the viewport;
  - "Admin edits someone else's marker": the save is made after the return, and the saved notice is in view;
  - "Admin reviews a claim": the decline is made after the return, with its reason;
  - "Asked again after signing in": the stub refuses twice, and the prompt shows after the return, with no second trip to sign-in;
  - "Back too late, or something changed": with the pending entry's time pushed back 11 minutes, nothing is sent after the return and the form is filled in.

  Update the keep-me-signed-in e2e tests that expected the prompt before sign-in.

## 4. Checks and staging

- [x] 4.1 Run the format check, typecheck, lint, unit tests, the e2e suite and the build.
- [ ] 4.2 Push to `main` and update `gode`.
- [ ] 4.3 (manual) On staging:
  - accept an offer and see "Accepting…" at once;
  - as an owner signed in for more than 10 minutes, offer a transfer: one press, the password page, then "Waiting for … to accept" in view;
  - as `atlas-admin`, the same for an edit to someone else's marker and for a claim decline.

## Workflow follow-up

- Archive with its specs synced once 4.3 passes. It ships in 4.2 with `add-world-images` and `email-transfers`.

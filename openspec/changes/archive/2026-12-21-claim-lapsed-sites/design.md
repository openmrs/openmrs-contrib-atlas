# Design: claim-lapsed-sites

## Context

- **The claim code.** Claims live in `service/src/edits/claims.ts` (`Claims extends EditorBase`), which provides `claimable`, `claim`, `withdrawClaim`, `approveClaim`, `declineClaim` and `declineAll`.
  - Each decision writes `status`, `decided_by`, `decided_at` and `reason` to the claim's row in the `claims` tab, and logs to `changes`.
  - `approveClaim` and `declineClaim` require `person.admin`, and `requireRecentSignIn` applies to admin-only actions.
  - `approveClaim` refuses when the marker already has an owner.
- **The web side.** `me` returns `claimable` (marker ids), the person's own pending `claims`, and, for admins, `review` (every pending claim, with its message). The web shows the claim form, or the review list, in `ClaimPanel` under the marker details.
- **Transfers.** They live in `service/src/edits/people.ts`. An accepted offer makes the recipient the owner and the previous owner an editor. Transfer emails look up addresses with `accounts.lookup(username)` (`service/src/transfer-mail.ts`), the same lookup claim decision emails use.
- **The confirmation rule.** `needsConfirming(confirmed_at, now)` in shared is the "Needs confirming" rule: 12 months, or never.

## Goals / Non-Goals

**Goals:**
- One rule, in one place, for who may claim which marker. Both the `me` response and the claim endpoint use it.
- Owners decide claims through the same endpoints and UI as admins.

**Non-Goals:**
- New columns or tabs in the sheet.
- Changing the email templates beyond adding the owner notice and a line in the admin notice.

## Decisions

### 1. A pure `mayClaim(person, marker, priv, claims, now)` rule

`mayClaim` lives in `claims.ts` and returns either `{ ok: true }` or `{ ok: false, reason, until? }`. It is checked in this order:

1. the marker is active or closed;
2. the person isn't its owner;
3. it has no owner, or `needsConfirming(confirmed_at, now)`;
4. the person has no pending claim on it;
5. the person has no claim on it declined less than 30 days ago (`until` is the decline date plus 30 days);
6. the person has fewer than 10 pending claims.

`claimable()` (for `me`) and `claim()` (the endpoint) both use it, so the button and the endpoint can't disagree.

`me` also gains `claimAgain: [{ marker_id, until }]` for markers where the person is waiting out the 30 days, so the details can say when they may claim again.

Editors are not excluded. The code already lets them claim unowned markers, so this only brings the spec text into line.

### 2. One `canDecide(person, claim)` check: admin, or the marker's current owner

`approveClaim` and `declineClaim` call `canDecide`. A claim that is no longer pending answers 410, as today, so whoever decides first wins.

- **Recent sign-in for approving.** `requireRecentSignIn` applies to admins (as now) and to an owner approving. An owner declining doesn't need it.
- **Approving keeps the previous owner on as an editor.** It writes the private row once: `owner` becomes the claimant, and `editors` becomes the old editors, minus the claimant, plus the previous owner (if any), with duplicates removed.
- **Other claims and offers are cleared.** The other pending claims are declined with `ANOTHER_APPROVED`, and an open transfer offer is cancelled through the existing offer-clearing path (`clearOffers`). The decision, and the owner change from and to, are logged with the decider's username.
- **The "owner set in the sheet meanwhile" refusal is removed.** Approval now works on owned markers, so whoever decides sees the current owner in the details.

### 3. Accepting a transfer declines pending claims

`people.ts accept()` calls `declineAll(..., NOW_OWNED)` for the marker's pending claims. The decisions are returned with the result, as `change()` already does when an admin sets the owner, so the API sends the claimants' decline emails.

### 4. Emails

- **The owner notice.** `claims-mail.ts` gains `sendOwnerClaimNotice(accounts, notice)`. It looks up the owner with `accounts.lookup(owner)` during the claimant's request, and sends only if the account is enabled and has an email. The address is never stored or logged. A failure is logged, and the claim still stands.
- **The admin notice** gains one line when the marker has an owner: "This site is owned by <owner>, who can also decide this claim."
- **The claimant's decision email is unchanged.** It is sent from the decider's request, whether that's an owner, an admin, or a transfer recipient whose acceptance declined the claim.

### 5. `me` and the web

- **`me.review`** now includes, for a non-admin, the pending claims on markers they own, with the claimant's message. Admins still get every pending claim. Editors get none.
- **`ClaimPanel`** shows Approve and Decline when the person is an admin or the marker's owner. Approving uses the existing fresh-sign-in resume path, as admin approvals do.
- **The claim form** says the claim is "waiting for the owner or an admin" on owned markers, and "waiting for an admin" otherwise. It shows "You can claim this site again on <date>" from `claimAgain`.
- **`MyMarkers`** gains a "Claims on your sites" section, listing `review` entries for markers the person owns. It is left out when there are none, and its entries open the marker's details.

## Risks / Trade-offs

- **[Risk] Owners are pestered with claims.** → Limits of one pending claim per site and 10 per person, a 30-day wait after a decline, and only lapsed sites are open to claims.
- **[Risk] An owner who is still active but slow to confirm loses their site to a claim.** → They are emailed, and they can decline. Approval needs the owner or an admin. If it happens anyway, the previous owner stays on as an editor.
- **[Risk] A claimant whose claim is pending when the owner confirms.** → The claim stays open for a decision, as agreed. Admins and the owner can see it.
- **[Trade-off] Claim visibility now reaches owners.** Owners see claimants' OpenMRS IDs and messages for their own sites only. This is stated in "Claims stay private".

## Migration Plan

The service and web change together. There are no sheet changes. Existing pending claims, all on unowned markers, keep working.

Deploy to staging, and try a claim on a lapsed staging marker with the test accounts. Then release.

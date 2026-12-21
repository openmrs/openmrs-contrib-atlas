# Tasks

## 1. Service: who may claim, and who may decide

- [x] 1.1 Add `mayClaim()` in `service/src/edits/claims.ts` (design decision 1), and use it in `claimable()` and `claim()`. Add `claimAgain` to `me`. Verify with `api.test.ts` cases for each "Claim a site" and "Claim limits" scenario, including the 30-day wait and editors of lapsed sites.
- [x] 1.2 Add `canDecide()`, and let the marker's owner approve and decline, with recent sign-in required for an owner approving (design decision 2). Verify with tests for "Owner opens their claimed site", "Non-admin tries to approve" (an editor and a stranger), "Decided already", and the user-sign-in scenarios "Owner approves a claim on a long sign-in" and "Owner declines a claim".
- [x] 1.3 Change approval:
  - it replaces an existing owner, who becomes an editor;
  - the claimant leaves the editor list;
  - other pending claims are declined;
  - an open offer is cancelled;
  - the decider is logged.

  Verify with tests for every "Approving a claim" scenario.
- [x] 1.4 Make an accepted transfer decline the marker's pending claims with `NOW_OWNED`, and return the decisions for emailing (design decision 3). Verify with a test for "Transfer accepted".
- [x] 1.5 Extend `me.review` to non-admin owners, for their own markers only. Verify with tests for "Another person's claim" (an editor sees no claims on a marker they edit) and for an owner seeing claims on their own markers.

## 2. Service: emails

- [x] 2.1 Add the owner's claim email, and the line in the admin notice that names the owner (design decision 4). Verify with `claims-mail` tests for "Owner emailed", "Owner gone" (disabled account, no email) and "Claim on an owned site", and that the owner's address never appears in logs.
- [x] 2.2 Send the claimants' decline emails when a transfer acceptance declines their claims. Verify with an api test that each claimant is looked up and emailed once.
- [x] 2.3 Update `service/README.md` (claims routes, and who may decide). Verify by reading the diff.

## 3. Web

- [x] 3.1 In `ClaimPanel`:
  - show Approve and Decline to the marker's owner as well as admins;
  - on owned markers, word the waiting message "waiting for the owner or an admin";
  - show "You can claim this site again on <date>".

  Verify with component tests.
- [x] 3.2 Add the "Claims on your sites" section to `MyMarkers`. Verify with component tests for "A claim on my site" and "No claims".
- [x] 3.3 Add e2e tests:
  - a signed-in user claims a lapsed owned marker;
  - the owner sees it in My markers and in the details, and approves it after the fresh-sign-in step;
  - "Claim this site" is not offered on a recently confirmed owned marker.

  Verify with `npm run e2e`.

## 4. Integration

- [x] 4.1 Run `npm test`, `npm run typecheck`, `npx eslint web service shared`, Prettier and `openspec validate claim-lapsed-sites --strict`, and verify they all pass.
- [ ] 4.2 Push to `main`. When CI has passed, update staging on `gode` and check that `/health` reports the new commit.

## Workflow follow-up

- The user reviews on staging with the test accounts: a claim on a lapsed owned site, decided by its owner and by an admin.
- Archive the change with its specs synced. When archiving, update the `marker-claims` Purpose, which still says "a site with no owner", to cover lapsed owners too.
- Tag the release. Once CI has deployed it, update `goba` with the user's OK.
- Rewrite the GitHub release notes.

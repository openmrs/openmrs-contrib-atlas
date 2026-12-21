# Proposal: claim-lapsed-sites

## Why

Claims let someone ask to own a site that has no owner. As the Atlas comes back into use after years of neglect, far more sites have an owner who is no longer active than have no owner at all. Today, the only way to take over a lapsed owner's site is for that owner to offer a transfer, which an inactive owner won't do, or for an admin to edit the sheet.

Letting people claim a site whose owner hasn't kept it current would let a site's real stewards take it over. The owner still gets a say, and admins are there as the backstop when the owner has gone.

## What Changes

- **More sites can be claimed.** A signed-in person can claim an active or closed site they don't own when either:
  - it has no owner (as today); or
  - it hasn't been confirmed for 12 months or more. This is the same rule that shows "Needs confirming" and "Still current". A site never confirmed (a blank `confirmed_at`) counts as lapsed.

  Recently confirmed sites with an owner don't offer the claim button. Editors can claim like anyone else.
- **The owner is told, as well as the admins.** A claim on an owned site emails the owner and the admin notice address. The owner's address is looked up from their OpenMRS ID at the time of the claim and never stored. If their account is disabled or has no email address, only the admins are told.
- **The owner can decide, as well as admins.** The owner and admins see the pending claim, with the claimant's OpenMRS ID and message:
  - in the site's details;
  - for the owner, in a new "Claims on your sites" section of My markers.

  Either the owner or an admin can approve or decline, and the first decision wins. A decline may carry a reason of up to 500 characters. An approval carries no message.
- **Approving needs a recent sign-in,** for the owner as for admins, because it gives the site away just as offering a transfer does.
- **Approving a claim on an owned site:**
  - the claimant becomes the owner and leaves the editor list;
  - the previous owner becomes an editor;
  - `confirmed_at` restarts;
  - other pending claims are declined;
  - any open transfer offer is cancelled.

  Correspondingly, an accepted transfer declines the site's pending claims.
- **A pending claim stays open when the owner returns.** If the owner confirms or edits the site while a claim is pending, the claim stays open for a decision. The site then stops accepting new claims until it lapses again.
- **Repeat claims are limited.** Someone whose claim on a site was declined must wait 30 days before claiming that site again. The existing limits are unchanged: one pending claim per site, and 10 in all.
- **Unchanged:** the claimant's email when their claim is approved or declined, withdrawing a claim, the sign-in hint, and claims staying out of published data.

Requirement IDs served: the ownership requirements (O-series) of the Atlas 3.0 design spec.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `marker-claims`:
  - which sites can be claimed, and by whom;
  - the owner being emailed about a claim and able to decide it;
  - approval replacing an owner;
  - the 30-day wait after a decline;
  - who may see claims;
  - transfers and claims cancelling each other.
- `marker-ownership`: My markers lists claims on the person's own sites.
- `user-sign-in`: an owner approving a claim needs a recent sign-in.

## Impact

- **service:**
  - the claim rules in `service/src/edits/claims.ts`;
  - the `me` response, which gains claims on the person's own sites;
  - transfers, so an accepted transfer declines pending claims;
  - a new email to the owner in `service/src/claims-mail.ts`, reusing the account lookup that transfer emails use;
  - the API routes, whose approve/decline permission changes from admin-only to admin or owner.
- **web:**
  - `ClaimPanel`, so its approve/decline controls also show for the owner;
  - `MyMarkers`, which gains the "Claims on your sites" section;
  - the claim button, which follows the new rule.
- **No change to** the sheet, its columns, or the published data. Claims already record who decided and when.

## Out of scope

- Automatically approving a claim when an owner doesn't respond. Admins decide.
- Letting an editor take over without a claim.
- Changing how transfers, reminders or confirmation work.
- A message when approving a claim.

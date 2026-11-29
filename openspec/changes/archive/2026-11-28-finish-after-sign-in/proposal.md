# Proposal

## Why

Testing 4.2 on staging showed two rough edges in transfers:

- **Answering an offer looks broken for a moment.** In My markers, Accept and Decline give no sign anything is happening for the second or two the service takes. A second tap then shows "This offer is no longer available", because the first tap already worked.
- **A fresh sign-in leaves the job half done.** When a weighty action needs a fresh sign-in, the site asks the person to sign in again, and after signing in returns them to the top of the form. The transfer box, with its unpressed button, is off-screen at the bottom. Nothing says the transfer hasn't happened, and people can easily think it has.

keep-me-signed-in deliberately never resubmitted an action after signing in. Having seen the flow in practice, the maintainer prefers one click: the action finishes once the person has proved who they are.

## What Changes

- **Accept and Decline show progress.** While the answer is being sent, both buttons are disabled, and the one pressed reads "Accepting…" or "Declining…".
- **Weighty actions take one click.**
  - When the service answers that a fresh sign-in is needed, the site goes straight to the OpenMRS ID password page, without the "please sign in again" step first.
  - Back on the Atlas, the site finishes the action by itself and shows the result in view: the offer pending ("Waiting for asmith to accept"), the marker saved, or the claim answered.
  - This applies to every weighty action: offering a transfer, an admin's change to someone else's marker (including owner, editors and status), and approving or declining a claim.
- **It finishes only what was asked.** It resumes only in the same tab, within 10 minutes, for the same marker and the same input. Otherwise it falls back to today's prompt, keeping what was typed. If the service still asks for a fresh sign-in after signing in, it falls back to the prompt instead of sending the person round again. An admin's resumed save still stops at the usual "this marker has changed since you opened it" check.

### Out of scope

- Which actions need a fresh sign-in, and for how long one counts as recent.
- The other buttons in My markers, which already show progress.
- Resuming anything other than the weighty actions above.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `user-sign-in`: "Weighty actions need a recent sign-in" now says the site sends the person straight to sign in and finishes the action afterwards, with the cases where it falls back to asking.
- `marker-ownership`: a new requirement, "Answering an offer shows progress".

## Impact

- **Web:**
  - `MyMarkers.tsx`: the Accept and Decline buttons;
  - a small `web/src/auth/pending.ts`, which remembers an action across the sign-in in `sessionStorage` (one entry, the marker, the input, the time) and takes it back once;
  - `SharingControls.tsx`, `MarkerForm.tsx` and `ClaimPanel.tsx`: go straight to sign-in, resume after it, and fall back to their current prompts;
  - the "please sign in again" prompts stay, for the fallbacks.
- **Service:** none. The service already refuses without a recent sign-in, and accepts the action once there is one.
- **No settings or data changes.**

# Design

## Context

See proposal.md, "Why". Today, from keep-me-signed-in:

- `api()` throws an `ApiError` with `code: "sign-in-again"`, and `needsSignInAgain(err)` recognises it.
- Three places show a "For your safety, please sign in again" prompt with a **Sign in again** button. Each keeps its input in `sessionStorage` and calls a fresh sign-in (`max_age=0`):
  - **`MarkerForm`** (admin saves): saves the draft with `saveDraft({ key, values, version })` and calls `onSignIn(true)`. On return, `takeDraft` restores the form, and the person presses Save again.
  - **`SharingControls`** (transfer offers): saves `atlas.transfer-draft` `{ markerId, to }`. On return, the box is filled in, and the person presses Offer ownership again. The box is at the bottom of the edit panel, out of view.
  - **`ClaimPanel`** (claim reviews): saves `atlas.decline-draft` `{ markerId, claimId, reason }`. On return, the decline form is open with the reason, and the person presses again. An approval keeps no draft.
- `signIn(returnTo, { fresh: true })` returns to the same view, so the edit panel or marker reopens.
- **My markers:** `answer(id, verb)` posts accept or decline with no busy state, while other actions in the panel use `updating` to disable their buttons.

## Goals / Non-Goals

**Goals:**

- One press of the weighty button: the password page, then the result.
- Never do anything the person didn't press, and never loop through sign-in.
- Instant feedback on Accept and Decline.

**Non-Goals:**

- Resuming across tabs or devices, or after a long gap.
- Changing which actions need a fresh sign-in.

## Decisions

### 1. One pending action, kept in the tab

A new `web/src/auth/pending.ts`:

- `rememberPending(action)` writes `atlas.pending` to `sessionStorage`. An action is `{ kind, markerId, input, at }`:
  - `kind` is `offer`, `save`, `approve-claim` or `decline-claim`;
  - `input` is what's needed to repeat it: the recipient, the draft values and version, or the claim id and reason;
  - `at` is when it was saved (ms).
- `takePending(kind, markerId)` reads and **removes** the entry in one step. It returns `input` only when the kind and marker match and `Date.now() - at ≤ 10 min`. Otherwise it returns nothing, and a stale entry is removed all the same.

`sessionStorage` belongs to one tab and is gone when the tab closes, which gives "the same tab" for free. Taking the entry removes it, so a reload can't repeat the action.

The existing drafts (`atlas.draft`, `atlas.transfer-draft`, `atlas.decline-draft`) stay. They're what the fallback prompt fills the form from.

### 2. Straight to sign-in on the first refusal

When an action gets `sign-in-again`:
- **if it was a first attempt:** the component saves its draft as today, calls `rememberPending`, and starts the fresh sign-in at once. It doesn't show the prompt.
- **if the attempt was itself a resumed one:** it shows the existing prompt instead. That is the only way to sign in again from there, so the person never goes round in a loop.

The button shows its busy state ("Offering…", "Saving…") until the page leaves for Keycloak, so the press visibly did something.

### 3. Resuming after the return

Each component, once it has what it needs after mounting, calls `takePending(kind, markerId)`:
- **MarkerForm:** after the marker's form has loaded and the draft is restored;
- **SharingControls:** when mounted, with the recipient's draft;
- **ClaimPanel:** once the review list is shown.

When it gets an action, it repeats it once, marked as a resumed attempt. Then it scrolls the result into view (`scrollIntoView({ block: "center" })`) and moves focus to it:
- the "Waiting for asmith to accept" text;
- the saved notice;
- or the review area, once the claim is gone.

"The same input": the action repeated is exactly the one saved. For a save, the version saved with the draft goes with it. If the marker changed meanwhile, the service answers 409, and the form shows its usual conflict message with the changes kept.

**When nothing is resumed:** past 10 minutes, in another tab, or for a different marker or claim, `takePending` returns nothing. The component then shows the restored draft with the "please sign in again" prompt hidden, as today after a return. Nothing happens until the person presses the button.

### 4. Accept and Decline show progress

`MyMarkers` keeps `answering: { id, verb } | undefined`. While it's set:
- both buttons of that offer are disabled;
- the pressed one reads "Accepting…" or "Declining…";
- the other offers' buttons stay usable.

It's cleared when the request finishes, after `onChanged()`.

## Risks / Trade-offs

- **An action happens without a second click.** This was a deliberate guard in keep-me-signed-in. Now the guard is that it only happens straight after the person pressed the button, proved their password, and came back to the same tab within 10 minutes with nothing changed. Anything else falls back to asking.
- **The marker changes while they sign in.** A save meets the usual 409 and keeps the changes. An offer the owner made elsewhere meanwhile simply replaces the old one, as offers already do. A claim that someone else answered meanwhile gets its usual "no longer pending" answer.
- **sessionStorage unavailable** (some private modes): `rememberPending` fails quietly, `takePending` returns nothing, and the person gets today's flow with the prompt after returning.

⚠️ DEGRADED: single-context (the owner's rules for this session allow no subagents). The two native screens get design review only (the detector reads web markup only); the web pause got the detector too.

# Critique: today's block screen and wait screens, as a moment of craving

Targets, as on `main` (6bc283d):
- **Native block screen** (`block/BlockScreen.kt`): "Gatekeeper kept this closed", where, *Why was this blocked?*, Quick Strict (*Lock for 15 min*), *Close in 10* filling through the button. Roborazzi `7a`, `7b`, `7d`, `7f`.
- **Web profile-edit pause** (`web/src/blocking/PauseScreen.tsx`): opening or turning off a profile that's on waits 10 s. Screenshots `wait_profile_412` light and dark, embed.
- **Native Strict cooldown** (`ui/screens/Strict.kt` `CooldownScreen`): unlocking waits 15 min on a countdown you must stay on. Roborazzi `6b`.

Evidence: the before images are in `screens/before/` next to this file (Roborazzi from `ci-screenshots` for `main`, web shots from `tools/screens` at 412 px, `embed=True`, synthetic account).

## Flows first: walking through a weak moment

**11 PM, bored, alone, thumb opens Instagram on autopilot.**
1. The block screen is instant and calm. Good: no flash, no red, no shame.
2. It says *Gatekeeper kept this closed · Instagram*. The sentence is about the app, not about the person. It is a wall with a polite sign on it.
3. The thumb now has two things to do: **Lock for 15 min** (the loudest, filled button) or wait for **Close in 10**. Neither does anything for the urge itself. The urge is still at full height.
4. Ten seconds pass watching a fill move through a button. This is the exact window the *one sec* research says is worth something, and here it holds nothing: no reason, no plan, no alternative.
5. Close → home screen. Urge intact. The likeliest next move is the next app, a browser, or the profile itself (which meets the 10-second pause, flow B). The screen ends on "you were denied": by the peak-end rule that is what the person remembers.
6. Nothing is kept: the app knows *that* a block happened (block_events), never *what was going on*. A week later nobody can say "most of my blocks are boredom".

**Flow B: trying to loosen a profile.** The pause shows the profile's name and "A short pause before you change this. Take a breath." The instinct is right; the help is missing. "Take a breath" is an instruction with no pacing, and the one thing that would matter most here, the person's own reason for making this profile, is not on the screen.

**Flow C: unlocking Strict Mode.** Fifteen minutes on a countdown with the screen kept on: the most idle moment the app creates, which is exactly when the urge grows. The screen offers a huge number and *Stay locked*. It is a good, honest wait; it is also an empty one.

## Design health (Nielsen, 0-4)

| # | Heuristic | Score | Key issue (next point) |
|---|-----------|-------|------------------------|
| 1 | Visibility of system status | 3 | Countdown fill, Why and the Quick Strict note are clear. Nothing says what you did instead or learned (F5 → 4) |
| 2 | Match with the real world | 2 | The headline speaks for the app; "Take a breath" with no support (F2, F6 → 3) |
| 3 | User control and freedom | 3 | Close, Never mind and Stay locked always work. No way to *do something else* from here (F4 → 4) |
| 4 | Consistency and standards | 3 | Block and pause share the filling button; the cooldown has its own bar and display numerals (F9) |
| 5 | Error prevention | 3 | The waits themselves prevent impulsive loosening. Retrying gets the same wall (F10 → 4) |
| 6 | Recognition rather than recall | 2 | The person must recall their own reasons at their weakest moment (F1, F7 → 3) |
| 7 | Flexibility and efficiency | 2 | Bored at 11 PM and stressed at 3 PM get the same screen (F3 → 3) |
| 8 | Aesthetic and minimalist design | 3 | Calm and minimal, but about 40% of the block screen is empty space that serves nothing (F8 → 4) |
| 9 | Error recovery | 3 | *Why was this blocked?* names the profile and rule; fine |
| 10 | Help and documentation | 2 | Help exists for the block (Why), none for the urge (F1 → 3) |
| **Total** | | **26/40** | **Acceptable**: excellent as a blocker, empty as support |

**Cognitive load:** low. One checklist miss: *visual hierarchy*: the most prominent action (Quick Strict) is not the next step for most moments.

**Emotional journey:** peak of frustration at the block → a valley of dead waiting → an end on "denied". No moment of relief, no acknowledgement.

## Design specificity

Authored for this product: the filling Close button, the calm surface, the place for Quick Strict above Close, *Why* opening in place (the overlay can't host sheets). Category-interchangeable in one way that matters: the middle of the screen is the generic "blocked" wall every blocker has. Nothing on it belongs to the person.

**Deterministic scan:** `impeccable detect --json web/src/blocking/PauseScreen.tsx` → `[]` (no markup findings; the detector does not judge layout or flow). Native screens: not applicable.

## What's working
- **The wait is in the button.** "Close in 7" filling through the Close button is honest and calm: you can see exactly how long, and nothing pretends.
- **Nothing shames.** No red, no counts of slips, Never mind and Stay locked are always one tap.
- **Fixed slots.** Quick Strict's lengths open above the button and its note replaces the button, so nothing moves. That discipline is the base everything new must keep.

## Priority issues

- **[F1 · P1] The wait is empty.** Ten seconds (and fifteen minutes on Strict) with nothing for the urge. *Why it matters:* this is the moment the person most needs their calm self, and the screen gives them a progress bar. *Fix:* put the person's own anchor inside the wait: a note, a breather, something to do. No added steps; Close is never held longer. *Command:* shape.
- **[F3 · P1] One response for every state.** Boredom, stress, loneliness and habit get the same wall. *Fix:* one optional tap on how you feel, logged privately, which also picks the anchor that fits. *Command:* shape.
- **[F7 · P1] The Strict cooldown is 15 idle minutes.** *Fix:* the same anchors inside the cooldown, under the countdown; *Stay locked* stays where it is. *Command:* shape.
- **[F4 · P2] The screen ends on denial.** *Fix:* anchors that end in a step ("Open the reading app", "I'll do this") and a calm acknowledgement, with Close unchanged. *Command:* delight (within the calm rules).
- **[F5 · P2] Nothing is learned.** *Fix:* a private journal (time, what, feeling, note, what you chose) and plain insights. *Command:* shape.

## Persona red flags

- **The person at 11 PM (from PRODUCT.md *Users*):** bored, alone, on autopilot. Red flags: the louder button asks them to commit to more restriction; nothing on screen is in their own words; after Close the urge is untouched.
- **The person who set it up when calm:** they wrote reasons and plans in their head, never in the app. Red flag: there is nowhere to leave a note for later.
- **Sam (accessibility):** the countdown label isn't announced every second (good, no chatter); the headline is not marked as a heading; at 130% text the block screen still fits because the middle is empty. Anything added must keep that.
- **Casey (one hand, distracted):** all actions are in thumb reach at the bottom. Keep it that way.

## Minor observations
- **[F2 · P1→P2]** "Gatekeeper kept this closed" is the default of a setting the person can change (Settings → Block screen); leave the setting, add the human next step under it.
- **[F6 · P2]** The pause's "Take a breath" deserves an optional breathing guide, not a different sentence.
- **[F8 · P2]** The block screen's middle (≈ 40% of 915 dp) is empty; the anchor belongs there, with no new chrome.
- **[F9 · P3]** The cooldown's 88 sp numerals are the one "huge" type in the app; acceptable for a timer, left as is.
- **[F10 · P2]** Rapid retries get an identical wall: the only thing to *do* is retry. Anything that changes must not change *because* of a retry (that would reward retrying).
- **[F11 · P3]** In the harness the pause's Never mind shows a focus ring on load (programmatic focus with no prior tap). On a phone, after a tap, it doesn't. No change.
- **[F12 · P2]** Quick Strict is the filled primary on the block screen. Right for a resolute moment, loud for a fragile one. Not changed here (another session owns Quick Strict).
- **[F13 · P3]** The block screen's headline has no heading semantics for TalkBack.

## Questions to consider
- What if the block screen were where something good starts, not where something ends?
- What would your calm self want you to read at 11 PM?
- Is the countdown a punishment or a pause? What could make it worth staying for?

## All findings

| ID | P | H | Where | What | Fix |
|---|---|---|---|---|---|
| F1 | P1 | 6, 10 | Block screen, pause, cooldown | The wait holds nothing for the urge | Anchors inside the existing wait |
| F2 | P2 | 2 | Block screen headline | Speaks for the app | Keep the setting; add a human next step under it |
| F3 | P1 | 7 | Block screen | Same response for every feeling | One optional feeling tap that tailors and logs |
| F4 | P2 | 3, 8 | Block screen end | Ends on denial | Anchors that end in a step; calm acknowledgement |
| F5 | P2 | 1 | Whole flow | Nothing learned | Private journal and insights |
| F6 | P2 | 2 | Web pause | "Take a breath" without support | Optional breathing guide |
| F7 | P1 | 6 | Strict cooldown | 15 idle minutes | Anchors under the countdown |
| F8 | P2 | 8 | Block screen middle | Empty 40% | Anchor card there, no new chrome |
| F9 | P3 | 4 | Cooldown | 88 sp numerals | Leave |
| F10 | P2 | 5 | Repeated blocks | Same wall on every retry | Continuity per episode, never rotate on retry |
| F11 | P3 | 4 | Web pause | Focus ring on load in harness | Check on device |
| F12 | P2 | 8 | Block screen | Quick Strict is the loudest action | Owner's call (other session) |
| F13 | P3 | a11y | Block screen | Headline not a heading | Mark as heading in the anchor work's own text |

Questions skipped: the owner's process allows one question round, at the start of shape (step 5).

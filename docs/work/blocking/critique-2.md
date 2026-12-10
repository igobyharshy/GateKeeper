⚠️ DEGRADED: single-context (the owner's rule for this repo: no subagents)

# Blocking on phones, critique round 2

**Scope:** the phone screens at 412 px, light and dark (Step 1 shots, 24 in all):
- the Blocking page, top and bottom, also locked;
- the Strict Mode device list;
- Computers and browsers (off and locked);
- a phone seen in a browser (off and locked);
- a profile;
- the YouTube channels sheet, at rest and with three selected;
- the 10-second pause.

**Method:** I judged flows first, then copy, then visuals, with the Strict Mode flow weighted most.

**Deterministic scan:** `impeccable detect --json` on `web/src/blocking/`, `strict.tsx`, `BlockingPhone.tsx`, `RuleEditor.tsx` and `ProfileEditor.tsx` found 0 issues. The detector does not judge layout, so every finding below comes from the screens and the source.

The owner's eight items are marked **O1–O8**. New findings are marked **N1…**. All of them are in one ranked list at the end.

## Design health

| # | Heuristic | Score | Key issue → findings that earn the next point |
|---|---|---|---|
| 1 | Visibility of system status | 2 | The Strict card hides each device's state; "on" and "locked" read as the same thing; selected rules show no tick. O1, N2, O4 → 3 |
| 2 | Match with the real world | 2 | "Cooldown" vs "Wait", "2 computers, one Strict Mode", "no way out". O2, N6, N7 → 3 |
| 3 | User control and freedom | 2 | The phone page in a browser is a dead end, and the pause can't be turned off. O2, O6 → 3 |
| 4 | Consistency and standards | 2 | Adult rows indent with no icon, unlock options don't line up, and the add field and the search field look different. O7, O2, N12 → 3 |
| 5 | Error prevention | 3 | Locked controls are dimmed but don't say why. N4 → 4 |
| 6 | Recognition over recall | 2 | The selection actions are bare icons, and a list of locks shows even when Strict is off. O4, N3 → 3 |
| 7 | Flexibility and efficiency | 2 | Long-press starts text selection, and you can't opt out of the pause. O5, O6 → 3 |
| 8 | Aesthetic and minimalist | 2 | Dead space in the card, an empty phone page, ✕ lists that read like errors, the loud dark card. O1, O2, N9 → 3 |
| 9 | Error recovery | 3 | Undo toasts are good. Removing a rule while locked fails late. N4 → 4 |
| 10 | Help and documentation | 2 | A new user is never told what Strict Mode is before being asked to choose an unlock method. N1 → 3 |
| **Total** | | **22/40** | **Acceptable**: real improvements needed |

**Cognitive load:** 3 failures (moderate).
- **Single focus:** the Computers page puts the action, the consequences, 5 methods, 6 chips and a schedule on one screen.
- **Minimal choices:** 5 unlock methods plus 6 wait chips are visible at once.
- **Progressive disclosure:** the settings for every method stay visible while it's locked.

## Design specificity

The Blocking page and the profile now feel authored: profile rows, the profile header and the pause are this product. The Strict Mode flow does not. It is a stack of generic cards:
- a hero with a small tonal button;
- a ✕ list;
- a radio list;
- a switch.

It could be the settings page of any app. Strict Mode is the product's promise ("keeps your blocks in place"), yet it has the least design of anything in the flow.

## What works

- **The pause screen.** It is calm, it says why, the countdown is honest, and it has a big "Never mind" in thumb reach. Keep it exactly as it is (O6 says so too).
- **Profile rows and the profile header.** One line of truth per profile ("23 rules · 30 min a day · Every day"), the switch in the same place, and a summary that reads like a sentence.
- **Undo instead of confirm.** Removals and archive use undo toasts, which keeps friction low without losing data.

## Ranked findings

Ranking is flows → copy → visuals within each severity.

### P0: blocks the task

**1. O1: the Strict card on the Blocking page shows one ambiguous "Turn on".**
- **Problem:** Strict is per device, but the card offers a single "Turn on" pinned bottom-right with dead space beside it. It also doesn't say that the computers are already on. You can't tell where Strict stands, and the button doesn't say what it turns on.
- **Fix:** a status card with one line per device group (this phone, computers and browsers, other phones), each showing On / Locked / Off. The whole card leads to the device list, with no button. When nothing is on, the card invites calmly in one sentence.

**2. O2a: the phone page in a browser is a dead end.**
- **Problem:** it reads "Strict Mode is off. Change it on that phone.", then shows a list of what it *would* block and nothing else. It doesn't show the unlock method, why it can't be changed here, or what to do next.
- **Fix:**
  - show the state, the method and what it guards;
  - one plain line on why it can only change on that phone;
  - a next step: open Gatekeeper on that phone, or go back to Computers and browsers.

### P1: major difficulty or confusion

**3. O2b: on Computers and browsers, "Turn on" comes before choosing how you unlock.**
- **Problem:** people commit, then discover the terms.
- **Fix:** put "How you unlock" (and its wait) first, then the Turn on action at the bottom of the flow, full width in thumb reach. While it's on, the bottom action becomes "Unlock".

**4. N1: no first-timer explanation of Strict Mode.**
- **Problem:** the device list opens straight into rows labelled "On/Off". Nothing says what Strict Mode does.
- **Fix:** one calm line at the top of the list: "Strict Mode keeps your blocks from being turned off on a whim. You set how you unlock."

**5. N2: "On" and "Locked" are used as if they were the same thing.**
- **Problem:** the hero says "Strict Mode is on", the list says "While it's locked…", and the button says "Unlock". Unlocked-for-15-minutes is a real third state with no name or time shown.
- **Fix:** three named states everywhere: **Off**, **Locked**, and **Unlocked until 9:45 pm**. The card, the list chips and the page heroes all use the same words.

**6. O4a + O4b: selection mode shows no tick, and the bar floats over the sheet.**
- **Problem:** selected rows only change tint, and the contextual bar overlaps the middle of the sheet.
- **Fix:**
  - a leading check circle on every row in selection mode, filled when selected, plus the tint;
  - the bar replaces the sheet's header in place.

**7. O4c: the selection actions are bare icons.**
- **Problem:** select all, move and delete are indistinguishable glyphs.
- **Fix:** a labelled action row (icon plus word): "Select all", "Move", "Delete".

**8. O5: long-press on a rule starts the browser's text selection and callout.**
- **Problem:** the root cause is in `app.css`: `.rule-line .v { user-select: text }` re-enables selection on the text child, so the `.rule-line.touch` rule on the row is undone.
- **Fix:** turn off selection and the callout on the row *and* its children in touch lists. Inputs stay selectable.

**9. N3: lists of what Strict blocks are shown as ✕ errors, even when it's off.**
- **Problem:** red-flag styling plus "you can't" makes it read as punishment, which breaks the product's "no guilt" rule.
- **Fix:** a calm summary, "While locked: profiles stay on, devices stay signed in…", with neutral bullets or a short sentence list, shown under a quiet heading.

**10. N4: locked controls are dimmed without saying why.**
- **Problem:** in the locked state the unlock methods and "Only at certain hours" grey out with no line explaining them. The same happens to Safe search and Reddit on the Blocking page: only the first adult row says "Strict Mode keeps this on".
- **Fix:**
  - one line above a locked group ("Locked: unlock to change these");
  - the adult group's note moved to the group, not one row.

**11. O2c / N5: the unlock options are not aligned and are cut off at the bottom.**
- **Problem:** the selected option is a tinted pill with a trailing check, and the others are bare rows. The Wait chips wrap 4 + 2, and the last row is cut off above the nav.
- **Fix:**
  - every option the same 56 dp row, with a leading icon and a trailing radio, selected or not;
  - the wait choice as one row of 4 sensible values, revealed under the chosen method;
  - bottom padding that clears the nav.

**12. O6: there is no way to turn off the 10-second pause.**
- **Fix:** a switch on the Blocking page. On by default; turning it off goes through the same pause; locked while Strict is locked.

**13. O8: the New profile button covers the last rows.**
- **Fix:** reserve bottom space equal to the FAB's height plus margin, so the last row always scrolls clear.

### P2: annoyance, has a workaround

**14. N6: copy is wordy, legalistic or harsh.**

| Where | Now | Direction |
|---|---|---|
| Computers hero | "For your computers and browsers. Each phone has its own." | "Applies to every computer and browser you're signed in on." |
| Lock list | "Turn off, change or delete profiles (adding new ones is fine)" | "Profiles stay on. You can still add new ones." |
| Timer method | "Locked until a set time, no way out" | "Stays locked until a time you pick" |
| Wait note | "Once you're through, you choose: unlock for 15 or 30 minutes (then it locks again by itself), or turn Strict Mode off." | "After the wait, unlock for a while or turn it off." |
| Device list sub | "2 computers, one Strict Mode" | "2 computers · shared setting" |

**15. N7: "Cooldown" vs "Wait" naming.**
- **Problem:** the method is "Cooldown" but its setting is labelled "Wait".
- **Fix:** call the method **Wait** everywhere: "Wait 15 minutes".

**16. O3: the rule rows' gutters.**
- **Problem:** the ✕ hugs the right border (4 px of padding) and the text sits 12 px from the left.
- **Fix:** 16 dp on both sides inside rows, balanced against the sheet's 16 dp gutter.

**17. N8: rule rows and their ✕ are below Material and WCAG minimums.**
- **Problem:** `.rule-line` has `min-height: 34px` and the remove button is 28 × 28 px.
- **Fix:** on touch, rows at least 48 dp and the remove button a 44 px target (the icon can stay 18 px).

**18. O7: the adult group's extra rows have an empty icon slot.**
- **Problem:** Safe search and Reddit indent with nothing in the slot.
- **Fix:** give each row a real icon (search, forum). The Hide distractions tiles and the profile rows already have icons; confirm they stay aligned.

**19. N9: the dark-mode Strict card is a saturated purple slab.**
- **Problem:** it is the loudest thing on the page, which goes against "stand out but calm".
- **Fix:** use the tonal surface-container-high with a primary accent icon, not a filled primary-container block.

**20. N10: in selection mode the sheet still shows the add field and the search.**
- **Problem:** the add field invites typing during a bulk action.
- **Fix:** hide the add row while selecting. Keep the search, which helps you find rules to select.

**21. N11: the phone page's title is only the device name.**
- **Problem:** "Pixel 9a" loses the context; you no longer know you're in Strict Mode.
- **Fix:** title "Pixel 9a", with the hero starting "Strict Mode on this phone…". Or show "Strict Mode" as the title, with the device in the hero. Pick one and apply it to both device pages.

### P3: polish

**22. N12: the add field and the search field look different.**
- **Problem:** in the rules sheet one input is outlined and the other is filled and borderless.
- **Fix:** acceptable as filled search vs outlined input, but align their heights at 48 dp.

**23. N13: the profile header repeats the schedule row.**
- **Problem:** "30 min a day · Every day" appears both under the title and on the Schedule row.
- **Note:** deliberate in round 1 as a summary. Leave it, flagged.

**24. N14: a rule row can look highlighted at rest.**
- **Problem:** in the at-rest shot, one row showed a grey highlight (a focus background left behind after tapping).
- **Fix:** show the focus background only on `:focus-visible` from the keyboard, which is already the case, so check that touch focus doesn't trigger it. Investigate during the build.

**25. N15: the "Off/On" chips in the device list are 20 px pills with 11 px text.**
- **Fix:** replace them with the row's sub-line state ("Locked · Wait 15 min"), with a lock or shield icon as the lead.

## Persona red flags

**Jordan (first-timer).**
- Opens Strict Mode and sees "This phone Off / Computers On" with no idea what it does (N1).
- On the Computers page they are asked to pick between "Cooldown", "PIN", "Typing test", "Timer" and "A partner" with no default reason given (O2b).
- The ✕ list reads as threats (N3).

**Casey (one-handed, distracted).**
- "Turn on" sits at the top of the page, away from the thumb (O2b).
- Long-pressing a channel pops the system's Copy/Share menu (O5).
- The selection actions are tiny unlabelled icons at the top (O4c).
- The ✕ buttons are 28 px (N8).

**Sam (accessibility).**
- Selected state is conveyed by tint alone (O4a).
- Dimmed locked controls give no text reason (N4).
- The 28 px targets fail WCAG 2.5.8 at the AA spacing exception only where there are no neighbours, and these rows have neighbours on every side (N8).

**The owner as a user (from PRODUCT.md: wants friction against impulse, not shame).**
- The ✕ list and the "no way out" copy feel like shame (N3, N6).
- He can't tell from the Blocking page whether his computers are covered (O1).

## Questions

- What if the Blocking card *is* the device list in miniature: three lines, no buttons?
- Does the Computers page need all five methods visible while locked, or only the chosen one and how to unlock?
- Should "Unlocked until 9:45 pm" be the most visible state, since it is the one that ends by itself?

Questions skipped: the owner's process for this round goes straight from critique to shape and build.

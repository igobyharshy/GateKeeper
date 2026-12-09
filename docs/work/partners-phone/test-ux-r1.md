# UX test, round 1: Partners on the phone

Branch `claude/funny-pascal-7xidsl`, 2026-12-09. Tester: ux-tester. Not duplicated here: F1-01 to F1-11 in `test-functional-r1.md` (ask slot reuse, 40 px buttons, resize leak, dead Undo, ...). Where one of those matters to the experience it is cross-referenced, not re-reported.

## 1. Verdict: **FAIL**

0 blockers, 4 majors, 8 minors, 2 polish. The page is calm, short and clearly better than the old one: the empty page, adding by link, joining by code, answering an ask and changing what someone sees each take few steps and read well. The gate fails on four things: the person page lost what made the prototype worth approving (the live "Their days" card), so seeing a partner's day got longer than before; "Send link" does not send anywhere inside the Android app; a snackbar covers the Add menu's third choice; and the "what they see" copy does not mention that partners are still told about blocks.

How tested: build of the branch, `vite preview :4173`, Chrome, 412 x 915, Android embed (`embed=android`) and mobile web, light and dark, touch emulation, against the stateful fake backend in `tools/screens/qa_partners/` (so real Supabase, real share sheet, WebView, TalkBack and the keyboard are not covered, see section 6). Screenshots: `docs/work/partners-phone/shots-ux/`.

## 2. Flow walkthroughs (412 px)

Ideal = fewest taps for the same result, with nothing to read that is not needed.

| Flow | Persona | Steps taken | Ideal | Friction |
| --- | --- | --- | --- | --- |
| Add a partner by link, empty account | New user | Open Partners, tap "Share my days", (code is ready) Send link. **3 taps**, 0 decisions (level defaults to Categories) | 3 | None. The three ways are on the page, no "empty then add" hop (`shots-ux/a01-empty.png`, `a02-share.png`). In the Android app Send link only copies (U2). |
| Add a partner by link, with people already | Expert | FAB, "Share my days", Send link. **3 taps** | 3 | Add menu opens above the FAB, good. Its third item is unreachable while a snackbar shows (U3). |
| Join with a code | New user | FAB, "I have a code or link", type 8 chars (auto-checks), Accept. **4 taps + typing** | 4 | Keyboard opens at once, no Continue. Wrong code says what to do, in the field. Good. Accept sits mid-screen (U5). |
| Join from a link | Expert | Open link, Accept. **2 taps** | 2 | Fine. |
| Change what someone sees | Daily | Row, tap a level. **2 taps**, no Save, no toast | 2 | Silent auto-save is right; the radio is the feedback. Radios are not arrow-key navigable (U7). |
| Answer an ask | Daily | Tap Allow or Not now on the list. **1 tap** | 1 | Best case. Snackbar says the outcome. The next ask takes the same slot (F1-01). |
| Read a block | Daily | Blocks show as a line on the list (unseen), full list on the person page. **1 to 2 taps** | 1 | Good that the list row carries it. Nothing says partners are told about blocks (U4). |
| See a partner's day | Daily, partner I see | Row, then "Open their days". **2 taps** (was 1: the old row opened their dashboard) | 1 to 2 | The middle screen shows one sentence (U1). |
| Stop sharing, undo | Daily | Row, "Stop sharing my days", Undo in the snackbar. **3 taps**, no confirm | 3 | As designed. Person page closes at once. 8 s Undo (U12). |
| Offline on open | All | Error card "Couldn't load your partners", Try again, no FAB | 1 | Clear, input never lost. Good (`d05` run). |
| Link creation fails | All | In the sheet: "Couldn't make your link" and Try again | 1 | Message repeats itself (U10). |
| Partner viewing at a restricted level | Owner of the data | Share sheet or person page level picker | n/a | Level copy is clear but does not cover blocks (U4). |
| Keyboard only | Expert | Tab, Enter, arrows | n/a | List order is logical, menu has arrows and returns focus, sheet focus goes to the title, Esc closes and returns focus to the FAB. Radios and FAB order: U7, U14. |
| Screen reader (inferred from roles, not TalkBack) | New | Roles and names read | n/a | Ask buttons are named per person, the code is spelled out, the snackbar is the one polite live region, the code result is `aria-live`. Good. |

## 3. Owner rules

| Rule | Result | Evidence |
| --- | --- | --- |
| Each device designed for itself (phone sheets, 44 px, edge bars) | **Fail on 44 px** (F1-02, already open); sheets open at the bottom, Add menu above the FAB, person page by push: pass | `shots-ux/a02`, `c03` |
| No needless steps, no Save, new things open ready | Pass for add and join (link made as the sheet opens). **Fail** for seeing a partner's day: one more step than before (U1) | `b02-sam.png` |
| Controls never move | Pass (skeleton rows match, sheet height fixed, FAB only after load). Join page buttons jump 4 px (F1-09) | |
| Filled icon on the active nav item | Pass (Partners filled on the list; nav hidden on sub-pages as designed) | `a01-empty.png` |
| Don't over-explain; no owner data as examples | Pass for strings and fixtures. One place under-explains (U4, U11) | `copy.ts` |
| One app everywhere, Strict Mode per device | n/a here | |
| Partners see what the owner chooses | **Fail in spirit**: block notices reach partners at every level and there is neither a switch nor a line saying so (U4) | `a02-share.png` |
| Usage trustworthy | n/a (no numbers shown) | |
| Block pages say why and let you go back | n/a | |
| Names say what things are, no jargon, no "invite" | Pass, with "Strict Mode unlocks" unexplained once (U11) | |
| Calm, never shaming | Pass. "Something was blocked", "Not now", "Not opened yet", "Undo" are neutral | |
| No hidden gestures | Mostly pass. Ask and Waiting sheets have no close button, only scrim, Back or swipe (U9) | `a04-waiting.png` |

## 4. Findings

### U1 The person page lost the live "Their days" card; seeing a partner's day now costs an extra step for nothing
- Severity: major
- Surface: web-phone, android-embed
- Where: `web/src/pages/partners/PersonPage.tsx` (the `pp-day-card`), `copy.ts` `person.sharesWhat` / `open`
- Steps:
  1. Have a partner whose days you see.
  2. Compare the prototype (`docs/work/partners/a/44-their-day.png`, `40-person-shares-me.png`: today's total, stars, rating bar) with `shots-ux/b02-sam.png` (the line "Shares all their days with you" and a text link "Open their days").
  3. Count taps to a partner's day: old page 1 (row opens the dashboard, `docs/work/partners/current/flows.md` item 8), now 2 (row, then the small text link).
- Expected: the approved concept: the person page opens on how their day is going, with the card opening the full dashboard. At minimum, no extra step that returns no information.
- Actual: the first section on that page repeats what the list row already says, in a card whose only content is a small link. For the most common daily use ("how is Sam doing?") the answer is now one tap further away and the middle screen gives nothing back. It also leaves the page with two "what they see" ideas (their sharing level, my sharing level) and no picture of either person's day.
- Evidence: `shots-ux/b02-sam.png`, `b03-alex.png`; prototype `docs/work/partners/a/44-their-day.png`.
- Rule broken: owner rule "no needless steps"; the approved concept in `docs/work/partners/README.md` ("a Their days card that opens their day"); design.md open question 1 had a default but the card as shipped is not what the owner approved on screen.
- Fix direction: make this its own follow-up task, not a quiet default: show a small live summary (today total, stars, rating bar) with a fixed-height skeleton and a quiet failure state, or, until then, let the row tap for a person I see open the dashboard directly and move the person page behind a second control. If the static card stays, make the whole card the target with a chevron and say something new (for example today's total), not the level again.

### U2 In the Android app "Send link" cannot send: it copies, and both buttons end up doing the same thing
- Severity: major
- Surface: android-embed
- Where: `web/src/pages/partners/send.ts` (`GatekeeperAndroid.share` is looked up), `app/.../ui/screens/Dashboard.kt` `Bridge` (no `share` method exists), `Sheets.tsx` `SendButtons`
- Steps:
  1. In the Android app, Partners, Share my days.
  2. Tap Send link.
- Expected: the system share sheet opens, the person picks WhatsApp or Messages.
- Actual: the WebView has no `navigator.share` and the bridge has no `share`, so the link plus a sentence is put on the clipboard, a "Link copied" snackbar shows and the sheet closes. The user must leave the app, open a chat and paste. Copy and Send link do (almost) the same thing, with two labels, two styles and different clipboard text (Send copies a sentence and the link, Copy only the link).
- Evidence: `grep JavascriptInterface app/src/main/.../Dashboard.kt` shows `setSession`, `setTheme`, `open`, `info`, `syncNow`, no share; `send.ts` fallback order; run in Chrome without `navigator.share`: toast "Link copied".
- Rule broken: names say what things are; no needless steps (the primary action of the main flow on the main surface); heuristic "match between system and real world".
- Fix direction: ship the native share bridge in the same release as this page (Android CI task). Until it exists, on a device with neither bridge nor `navigator.share` show one button, "Copy link", so there is no second button that lies. Keep the snackbar. Owner should verify on the device (section 6).

### U3 A snackbar sits on top of the Add menu and covers "I have a code or link"
- Severity: major
- Surface: web-phone, android-embed
- Where: `web/src/pages/partners/controls.tsx` `PopMenu` (opens above the FAB, z-index below the snackbar); snackbar `z-index: 90`, `bottom` just above the FAB area
- Steps:
  1. Allow an ask, or Stop sharing, or Copy a link (any action with a snackbar).
  2. While it shows (4 s, or 8 s for Undo), tap Add partner.
  3. Tap the third item.
- Expected: all three choices are visible and tappable.
- Actual: the menu spans y 511 to 727; the snackbar spans y 827 to 875 in the embed layout and overlaps the bottom of the menu in the screenshot; the third item's centre point resolves to the snackbar (`elementFromPoint` returns `.msg`). The tap lands on the snackbar, not on the choice. After "Stop sharing" the Undo snackbar blocks this for 8 seconds.
- Evidence: `docs/work/partners-phone/shots-ux/c03-menu-with-toast.png` ("I have a code or link" cut off by "Alex has 15 minutes off Strict Mode").
- Rule broken: Material 3 snackbar rule (do not cover the FAB menu or its options); "things must be reachable"; WCAG 2.4.11 spirit (focus/target obscured by other content).
- Fix direction: dismiss the snackbar when the menu opens, or place the menu above the snackbar's top edge, or lift the snackbar's z-order below the menu scrim. The same overlap hides the code you just copied in the Waiting and Share sheets (U8).

### U4 What partners can see about blocks is not said anywhere, and the levels' wording makes it sound like nothing
- Severity: major
- Surface: web-phone, android-embed
- Where: `copy.ts` `levels` ("Score only: My daily score and stars", "Categories: ... no app names"), `link.includes`, `person.includes`; no block-notice switch (migration M2 not applied)
- Steps:
  1. Share my days, pick "Score only" (or Categories).
  2. Read what the sheet says they will see.
  3. On the partner's phone a block still arrives as "Something was blocked" (design 4.3), and on the sharer side nothing tells the owner this.
- Expected: the owner chooses what a partner sees and can tell what that is. Either a control (M2) or one plain line where they choose.
- Actual: three levels each describe a day summary; the fourth thing partners receive, a note every time something is blocked, is in none of them. A new user who picks "Score only" believes they are sharing a score.
- Evidence: `shots-ux/a02-share.png`; `copy.ts`; `docs/work/partners-phone/design.md` 2.3 and 4.3.
- Rule broken: owner rule "Partners see what the owner chooses (levels + switches)"; "Names say what things are"; PRODUCT.md "Partners see only what the owner chose".
- Fix direction: while the switch is hidden, add one calm line in the share sheet, the incoming "Share my days" page and the person page, in the place of or next to the Strict Mode line: for example "They're also told when Gatekeeper blocks something, as vaguely as your choice allows." The owner decides whether M2 comes before the page ships.

### U5 On the join page, Accept and Not now sit under the text in the upper half of the screen
- Severity: minor
- Surface: web-phone, android-embed
- Where: `JoinPhone.tsx` (`pp-bottom-actions`), design 4.5 says "bottom actions ... in a fixed bar"
- Steps: open `/join/CODE` at 412 x 915.
- Expected: the primary action within thumb reach at the bottom (design 4.5).
- Actual: the two buttons float at about one third of the screen height, 40 px tall (`shots-ux/d01-join-give.png`, `d03-join-ask.png`). It matches the prototype but not the design text.
- Rule broken: owner rule phone-first thumb reach; design 4.5.
- Fix direction: pin the bar to the bottom edge (it is always rendered, so no jump).

### U6 No way from a person's page to add the other direction
- Severity: minor
- Surface: web-phone
- Where: `PersonPage.tsx` (a person who only sees me has no "ask to see theirs"; one I only see has no "share mine")
- Steps: open Priya (sees me only, `shots-ux` run `e03`).
- Expected: the page that holds "everything between you" offers the missing half.
- Actual: only "What they see" and Stop. To see them back the user must go to the list, FAB, "Ask to see their days" and send a new link, and the result then merges back into one person by name.
- Rule broken: person page promise in `docs/work/partners/README.md` ("one page that holds everything between you").
- Fix direction: a quiet row at the end of the page ("Ask to see their days" / "Share my days") that creates the link for that person. Fine as a backlog item if not done now.

### U7 Level radios are three separate tab stops and arrow keys do nothing
- Severity: minor
- Surface: web-phone, android-embed (keyboard, switch access)
- Where: `controls.tsx` `LevelPicker`
- Steps: Tab to "All my days", press ArrowDown.
- Expected: roving tabindex; arrows move and select inside a `role=radiogroup` (WAI-ARIA).
- Actual: focus stays; every radio needs its own Tab and Space.
- Evidence: Playwright run: `arrow in radio -> All my days`.
- Rule broken: WCAG 2.1.1 passes (still operable), ARIA authoring practice for radio groups, criterion 42 intent.
- Fix direction: one tab stop for the group, arrows move and select.

### U8 The "Link copied" snackbar covers the code you just copied
- Severity: minor
- Surface: web-phone, android-embed
- Where: Waiting sheet and Share sheet; snackbar over the sheet
- Evidence: `shots-ux/a04-waiting.png` (toast across the code box).
- Rule broken: feedback should not hide what it refers to.
- Fix direction: snackbar above the sheet's own buttons, or a short inline "Copied" state on the Copy button itself (also helps screen readers).

### U9 Ask and Waiting sheets have no close button, the Share sheet has one
- Severity: minor
- Surface: web-phone, android-embed
- Where: `Sheets.tsx` (`full close` only on the Share sheet)
- Steps: open Ask to see their days or a waiting link: no X; only scrim, Back or swipe.
- Expected: one pattern across sibling sheets; no reliance on a gesture (owner dislikes hidden gestures).
- Evidence: `shots-ux/a04-waiting.png` against `a02-share.png`.
- Fix direction: same close affordance on all four sheets, or a Done button after Copy.

### U10 Link creation error says the same thing twice and leaves a dimmed picker
- Severity: minor
- Surface: web-phone
- Where: `controls.tsx` `LinkBox` error, `copy.ts` `errors.makeLinkTitle` / `makeLink`
- Evidence: `shots-ux/d06-make-fail.png`: "Couldn't make your link" then "Couldn't make a link. Check your connection and try again."
- Fix direction: title "Couldn't make your link", line "Check your connection and try again." Also consider hiding the disabled level picker while it is in error.

### U11 "They can also allow your Strict Mode unlocks." carries a real permission in small grey text
- Severity: minor
- Surface: web-phone
- Where: `copy.ts` `link.includes`, `person.includes`, `incoming.shareIncludes`
- Expected: a consent that cannot be switched off is stated clearly where the user decides, in plain words for someone new to Strict Mode.
- Actual: body-m muted text under the levels; "unlocks" is not explained and a new user may not know it is part of the deal.
- Fix direction: keep it short but plainer ("They can also approve your requests to turn Strict Mode off for a while."), at normal text colour.

### U12 After Stop, the UI says it is done but the partner still sees for 8 seconds
- Severity: minor
- Surface: web-phone, android-embed
- Where: `defer.ts` / `useStopLater`
- Expected: "Sam no longer sees your days" is true when it is said, or the line says it is pending.
- Actual: the call is delayed for Undo; if the app is killed in between it is flushed on hide (F1-04 covers a dead Undo). A person stopping in a bad moment may not want an 8 s window.
- Fix direction: acceptable as designed; either shorten to about 5 s or word the snackbar for the in-between state ("Stopping sharing with Sam", then Undo). Owner's call.

### U13 Person page is long for a person with several asks, and the unlimited-unlock ask looks the same as a 15-minute one
- Severity: polish
- Surface: web-phone
- Where: `PersonPage.tsx`, `shots-ux/b03-alex.png`: two ask cards, identical outlined Not now / Allow, 12 px apart, the second says "turn Strict Mode off, no end time".
- Fix direction: no change needed to the gate; consider giving the open-ended ask its own wording line ("until you turn it back on") so it is read before the tap.

### U14 Tab order puts the FAB after the nav bar; list row sub-line "shares theirs" does not say what
- Severity: polish
- Surface: web-phone
- Where: DOM order of `Fab` vs bottom nav; `copy.ts` `row.both`
- Fix direction: focus order: rows, FAB, nav. Copy: "Sees your categories · you see theirs" or keep, if the owner likes it short.

## 5. What is genuinely good

- The empty page, the Add menu above the FAB, the code field that checks itself and the "Not opened yet" section make the first ten minutes short and unscary; copy is calm, plain and consistent ("Share my days", "Ask to see their days", never "invite").
- Answering an ask from the list in one tap with an outcome snackbar, auto-saved levels, Undo instead of confirm dialogs, honest error cards and dark mode all hold up.

## 6. Needs checking on a real device

1. Android app: Send link (U2), Copy text in the clipboard, keyboard on the code field, Back from sheets, menu and person page, the snackbar over the menu on a real display (U3).
2. A real partner at "Score only" and "Categories": what the block line reads on their phone and whether the sharer-side copy matches (U4). Also confirm `share_list` returns a real `scope` for the rows I see: the static card prints "Shares all their days with you" whenever the scope is missing (the fake returns none).
3. TalkBack: radio group, Allow / Not now names, code read letter by letter, the snackbar announcement.
4. 200% text size, reduced motion, 360 px width (not shot here).
5. Real two-device accept in both directions and what the sharer sees once someone accepts.

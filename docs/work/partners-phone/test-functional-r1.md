# Functional test, round 1: Partners on the phone

Branch `claude/funny-pascal-7xidsl`, Date 2026-12-09. Tester: functionality-tester.

## 1. Verdict: **FAIL** (2 majors, 6 minors, 3 polish, 0 blockers)

The page works end to end against a faked Supabase (every flow in the brief was driven in Chrome, 360 and 412 px, Android embed, light and dark). The data model, Undo timing, link lifecycle, code entry, Back handling and the desktop page are solid. Two things stop the gate: every button on the page is 40 px tall (the design asks 44 px, criterion 36), and a second tap on the list's ask card can approve a different, unread request.

Not verifiable here (all RPCs are faked; no device): see section 5.

How it was tested: a stateful fake backend (`tools/screens/qa_partners/h.py`) that records every RPC and answers `share_list`, `share_invite`, `share_set_scope`, `share_end`, `share_peek`, `share_accept`, `strict_asks`, `strict_answer`, `partner_blocks`, with per-call failures (server message or network abort). 25 browser scripts (`tools/screens/qa_partners/t*.py`) plus unit tests. Desktop compared against a build of `main` (worktree, not modified).

## 2. Acceptance criteria

Pass = observed in the browser or in a unit test. "Not testable" = needs device or real backend.

| # | Result | Evidence |
| --- | --- | --- |
| 1 | pass | Empty list: hello block, three ways, no FAB, no Save text (t2) |
| 2 | pass | Code and link on screen 0.04 s after open (+ animation); level default Categories; sheet box 91.5/823.5 unchanged after level and parts (t2) |
| 3 | pass | `share_set_scope` sent with the pending row id and the chosen scope (t2); the accepter-side effect is server-side (not testable) |
| 4 | pass | No `navigator.share`: link copied, "Link copied", sheet closes, row under "Not opened yet" (t3 A). Share resolves: sheet closes; AbortError: sheet stays, nothing kept; NotAllowedError: copies (t3 B). Row text says "Sent 6 h ago" only because my fake link was dated earlier |
| 5 | pass | Back/Escape/scrim on an unsent sheet -> `share_end`; list has no link after reload (t2, t11, t17). Close while the link is still being made -> `share_end` after it arrives (t17). Exception: F1-03 |
| 6 | pass | Ask sheet: `share_invite('ask', null)`, no level (t2) |
| 7 | pass | Auto-check at 8 characters; no check at 7; pasted link, trailing slash, query, lower case, spaces, dashes, real Ctrl+V all parse to the code (t4) |
| 8 | pass | Accept -> `share_accept(code, null)`, replace to `/partners`, "You can now see Robin's days", row "Shares their days with you" (t5) |
| 9 | pass | Ask link: Categories checked by default; chosen level sent in `share_accept` (t5) |
| 10 | pass | One row "Sees your categories · shares theirs" (t8) |
| 11 | pass | Allow -> `strict_answer(id, true)`, toast "Alex has 15 minutes off Strict Mode"; Not now -> "Alex's Strict Mode stays on" (t9). See F1-01 |
| 12 | pass | Person page order: header, asks, Their days, Blocked recently, What they see, stop rows (t8) |
| 13 | pass | Their days opens `/partners/:id`; Back -> person page; Back -> list with `scrollTop` 700 restored (t16) |
| 14 | pass | Level and part taps save as tapped (`share_set_scope` on the seesMe id); apps off clears titles and addresses; custom shows "Some parts" (t8, t20) |
| 15 | pass | Stop sharing / Stop seeing leave the page, update the row, snackbar with Undo; merged person keeps the other direction (t10) |
| 16 | pass | Undo: zero `share_end` after 9 s; no Undo: exactly one `share_end` at 8.0 s then reload; hidden page: immediate, once, `pagehide` adds none (t10). Side effect: F1-04 |
| 17 | pass | Cancel link: fold, Undo (0 ends), or one end at 8 s (t11) |
| 18 | pass | Wrong code: text plus error colour in the field; typing again clears it; a new 8th character checks again (t4) |
| 19 | pass | Own code in the field and `/join/MYCODE`: own state with Copy / Send link; Copy toast works (t4, t5). See F1-06 |
| 20 | pass | Dead link: "This link doesn't work any more", Back to Partners (t5) |
| 21 | pass | Offline list: error card, `role=alert`, no FAB, Try again shows skeleton then list, still failing shows the card again (t12, t23). Snackbars with preserved state: create, copy, scope (snaps back), answer, stop (row returns), cancel (row returns), accept, check code (t3, t5, t9, t10, t17) |
| 22 | pass | "Too many open invites. Cancel some first." shown inside the sheet; buttons disabled (t3 E) |
| 23 | pass | "Already answered or too old" -> "That request has ended." (t9). The card stays gone only because the fake server also stops returning it |
| 24 | pass | "You already see them" / "You already share with them" shown, page and buttons kept (t5) |
| 25 | pass | "Sign in first", "Not found", network abort never shown for accept, peek, invite, answer; unit-tested for strings, objects, null (t3, t4, t5, t9, qa unit tests) |
| 26 | pass | Same name twice stays separate rows; unique name merges (t1, unit tests). Limitation F1-08 |
| 27 | pass | 90-char name and 60 "Z": row ellipsis, no horizontal scroll at 360 px, person name two lines, title bar ellipsis (t12, shots) |
| 28 | pass | 12 blocks: 5 shown + "7 more"; expanding moves only content below (heading tops 192/220/320 unchanged; last 780 -> 1258) (t16) |
| 29 | pass | Masked block: "Something was blocked", no device when null (t13) |
| 30 | pass | Ended share: toast "That partner is no longer in your list", replace to `/partners` (not-found id, t10). Live disappearance on poll covered by code reading only |
| 31 | pass | Refresh on `/partners/p/:id`: skeleton for 1.5 s, then the page; the list is never shown; bad id -> list + toast (t10, t23) |
| 32 | pass | Two taps 60, 150, 300 ms apart: one `share_invite`; slow create + immediate close: one create, one end (t17). A zero-gap double click closes the sheet because the second click hits the scrim; link removed, nothing leaks |
| 33 | pass | "ends in 1 day" (unit tests, edges) |
| 34 | pass | Dot stays while a block is unseen; clears after opening that person's page; ask-only dot clears after answering; persists across reload (t13). See F1-05 |
| 35 | pass | No Save text or button in any state |
| 36 | **FAIL** | F1-02: buttons are 40 px |
| 37 | pass with F1-09 | Skeleton rows 72 px = real row height; FAB only after load; sheet height constant; snackbar `position: fixed`, rows do not move. An ask card is taller than a plain row (data dependent) |
| 38 | pass (code) | `TOP_LEVEL`/`match` regex untouched; nav hidden on all four routes; active label "Partners" on all four. Icon fill not visually re-checked |
| 39 | pass | Menu above FAB, sheets from the bottom, person page by route push, no confirm dialogs |
| 40 | pass | Copy read in full: no "invite", "Enter a code", "You see", "See you"; no owner data |
| 41 | pass | No "Are you sure" anywhere |
| 42 | pass | `radiogroup` + `aria-checked`; "Pick each part" `aria-expanded`; 6 named `role=switch`; menu `role=menu`, arrows, Home/End, wrap, Tab and Esc close, focus back to FAB on Esc/Tab (t19). Scrim click: F1-10 |
| 43 | pass | Visual code `aria-hidden`, spaced screen-reader copy; result `aria-live=polite`; error card `role=alert`; skeletons `aria-busy` |
| 44 | pass | "Allow Alex's 15 minutes", "Not now, Alex", "Allow Alex to turn Strict Mode off" |
| 45 | not testable here | Contrast not measured (UI QA). Dark list/menu/sheet look right (screenshot) |
| 46 | partly | Back closes sheet or menu first everywhere (t11); reduced-motion CSS block present (code); not run with the media feature on |
| 47 | not testable here | 200% text size needs the device setting |
| 48 | pass | Real Ctrl+V into the code field works |
| 49 | pass | 1280 px: `/partners` (many, none), `/join` (give, ask, dead): pixel-identical to `main` except a 1/255 sub-pixel difference in 5 rows of one card (baseline main vs main is 0, so it is real but invisible); `/partners/p/x` redirects to `/partners` (t14) |
| 50 | pass with F1-03 | 860 px phone, 861 px desktop; person page redirects when widened (t15) |
| 51 | partly | No `navigator.share` -> copies; clipboard failure -> "Couldn't copy" and sheet stays; haptic never throws with no bridge (no page errors in 25 scripts). Keyboard, real Back, WebView: device |
| 52 | pass | `npm run build` passes; `partners.test.ts` 16/16; my additions 10 pass, 2 known-bug markers |

## 3. Findings

### F1-01 A second tap on the list's ask card approves the next ask the user has not read
- Severity: major (it is a Strict Mode approval; could be argued a blocker under "bypasses Strict Mode")
- Surface: web-phone, android-embed
- Where: `web/src/pages/partners/PartnersPhone.tsx` `PersonRow` (shows `asks[0]`), `data.ts` `useAnswerAsk`
- Steps:
  1. Someone you see has two open asks: "15 minutes" and "turn Strict Mode off, no end time".
  2. On `/partners` tap Allow on the tonal card (it shows the first ask).
  3. Tap the same spot again 250 ms to 400 ms later (double tap, bounce, impatient tap).
- Expected: the second tap does nothing, or the new ask needs its own deliberate tap.
- Actual: after the 180 ms fold the card re-renders with the second ask in the same place and the same Allow button. Calls recorded: `strict_answer(a1, true)` then `strict_answer(a2, true)`. At 100 ms gap only a1 is answered (the card is still folding).
- Evidence: `tools/screens/qa_partners/t24.py` output: `gap 250 [{a1,True},{a2,True}]`, `gap 400` same.
- Rule broken: owner rule "partners see what the owner chooses" / Strict Mode must not be unlocked by accident; criterion 11 intent (an answer is a deliberate act).
- Fix direction: after an answer, keep the slot inert for a moment (disable the buttons of the next ask for about 600 ms) or show the next ask only after the card has folded and a short delay; the person page shows all asks as separate cards and does not have the problem.

### F1-02 Every button on the page is 40 px, below the 44 px target
- Severity: major
- Surface: web-phone, android-embed
- Where: `.btn` height `--btn-h` (40 px, kit-wide, `phone.css:94`); `.pp-row.one` "Cancel link" row; snackbar Undo
- Steps: open each screen at 360 px and measure (`t7.py`).
- Expected: every tappable target at least 44 px (criterion 36, owner rule).
- Actual: Not now 87x40, Allow 69x40 (list and person page), Copy 84x40 and Send link 110x40 (share, ask, waiting sheet), Accept 77x40 and Not now (join), "N more" 69x40, Try again (error card, `Btn`), "Cancel link" row 296x40, snackbar Undo 57x40. Rows, radios, switch rows, FAB, menu items, top-bar back pass.
- Evidence: `t7.py` output (list of elements under 44 px per screen).
- Rule broken: acceptance criterion 36; owner rule "44 px minimum targets".
- Fix direction: give these buttons a 44 px hit area on the phone (taller `.btn` for this page, or an invisible extension of the hit area) and make the Cancel link row 44+. Consider fixing the kit so other pages gain too; the snackbar Undo belongs to the existing snackbar.

### F1-03 Resizing across 860 px with the Share sheet open leaves a link behind
- Severity: minor
- Surface: web-phone (tablet rotate, Windows window resize)
- Where: `Sheets.tsx` `useDraftLink` (`discard` runs only from the sheet's close handler, not on unmount)
- Steps: 412 px, Add partner, Share my days (link made), widen the window to 1280 px.
- Expected: unsent link removed (criterion 5, 50).
- Actual: the page switches to the desktop one, `share_end` is never called, desktop shows "Invite sent / Waiting for them to accept" with the code.
- Evidence: `t15.py`: `invites 1 ends 0 shares [s1 active, n101 pending]`.
- Rule broken: criteria 5 and 50 ("creates no link").
- Fix direction: also discard when the sheet unmounts without having been sent (cleanup effect), keeping the in-flight guard.

### F1-04 Undo silently stops working after the app is hidden for a moment
- Severity: minor
- Surface: android-embed, web-phone
- Where: `defer.ts` `flushWhenHidden`; the snackbar in `useStopLater`
- Steps: Stop sharing (snackbar with Undo for 8 s), hide and show the app within 8 s (app switch), tap Undo.
- Expected: either Undo still works, or the Undo button is gone/explains.
- Actual: the end was sent at once (by design, privacy first), the snackbar still shows Undo, tapping it does nothing and says nothing; the person stays removed.
- Evidence: `t22.py`: toast still shows Undo, `ends 1`; after the tap `toast ['']`, list unchanged, `ends 1`.
- Rule broken: honest UI; criterion 16 keeps the flush but not the dead button.
- Fix direction: when a pending end is flushed, dismiss the snackbar (or replace it with the plain message) so Undo is never offered after the call has gone out.

### F1-05 An ask that matches nobody keeps the nav dot on with nothing to answer
- Severity: minor (suspected in the real world; reproduced with a name mismatch)
- Surface: web-phone
- Where: `model.ts` `buildPeople` (asks attach by name only; unmatched are dropped), `App.tsx` dot uses all asks
- Steps: `strict_asks().theirs` has `who: "Someone Else"`, nobody in `share_list` with that name (e.g. a name edited between the two calls, or a name only differing by more than case/space).
- Expected: the ask is visible somewhere, or the dot is off.
- Actual: dot on, the list shows no ask.
- Evidence: `t13.py` "orphan ask: dot 1 | Partners | A | Alex | Shares their days with you".
- Rule broken: criterion 34 (dot only for something you can act on).
- Fix direction: fall back to showing unmatched asks on the list (a card at the top) or ignore them in the dot; the optional M1 migration fixes it at the source.

### F1-06 Own link opened with a slow list shows no Copy/Send, then the buttons pop in
- Severity: minor
- Surface: web-phone
- Where: `JoinPhone.tsx` `OwnLink` (uses `waiting` from `usePartnerData`)
- Steps: open `/join/<my code>` while `share_list` takes 1.5 s.
- Expected: no jump (criterion 37); Copy and Send link present from the start.
- Actual: first only "Back to Partners", the two buttons appear later and push the layout. If the link is not in the list at all (for example older than 14 days) the buttons never appear, but the text still says to send it.
- Evidence: `t5b.py` "own w/ slow list" before/after text.
- Rule broken: criteria 19 and 37.
- Fix direction: build the buttons from the code alone (the message kind is only needed for the wording), or reserve their space until the list has loaded.

### F1-07 "Yesterday" is 20 to 40 hours, not the day before
- Severity: minor
- Surface: web-phone (shared helper `when`)
- Where: `model.ts` `when` (`minutes < 60 * 40` returns "Yesterday")
- Steps: now 00:30 on the 30th, event at 20:00 on the 28th (28.5 h earlier).
- Expected: "Sat" (or a date); it was two days ago.
- Actual: "Yesterday". Links and asks use this text ("Sent yesterday", "5 min ago", block lines).
- Evidence: unit test `F1-07` in `web/test/partners.qa.test.ts` (prints KNOWN BUG).
- Rule broken: usage must be trustworthy; plain, correct wording.
- Fix direction: compare calendar days in the user's time zone. Also a weekday name for links 8 to 14 days old ("Sent on Fri") is ambiguous; use a date.

### F1-08 Two different people with no name are shown as one person
- Severity: minor
- Surface: web-phone
- Where: `model.ts` `nameOf` ("Someone" fallback) and `buildPeople`
- Steps: one share where an unnamed person sees you and one where you see another unnamed person.
- Expected: not merged ("never a wrong merge", design 2.2).
- Actual: one "Someone" row with both directions; the two directions still have their own ids so stop actions hit the right share, but the page says they are the same person.
- Evidence: unit test `F1-08` (KNOWN BUG).
- Rule broken: design 2.2 "never a wrong merge".
- Fix direction: do not merge on the fallback name.

### F1-09 The join page's buttons move 4 px when the link has loaded
- Severity: polish
- Surface: web-phone
- Where: `JoinPhone.tsx` loading branch vs loaded branch (skeleton vs real text heights)
- Evidence: `t5b.py`: actions bar `y: 272` while loading, `y: 276` loaded (360 px).
- Rule broken: criterion 37.
- Fix direction: give the skeleton the exact height of the loaded block.

### F1-10 Closing the Add menu by tapping outside does not return focus to the FAB
- Severity: polish (suspected: observed once with a pointer)
- Surface: web-phone
- Where: `controls.tsx` `PopMenu` focus restore
- Evidence: `t19.py`: Escape and Tab return focus to "Add partner"; a scrim click leaves focus on the page title.
- Rule broken: criterion 42.
- Fix direction: restore focus to the FAB whatever closed the menu.

### F1-11 After "Not now" (or Accept) from a link opened via the code sheet, Back shows the same list again
- Severity: polish
- Surface: web-phone
- Where: `JoinPhone.tsx` `toList` (`navigate('/partners', {replace: true})`)
- Steps: list -> I have a code -> code found (pushes `/join/CODE`) -> Not now -> Back.
- Expected: Back leaves the list (or Not now is a Back).
- Actual: one extra step: history is `/partners`, `/partners`.
- Evidence: `t11.py` ("Not now ... then Back -> /partners").
- Fix direction: when the join page was reached from the list, "Not now" should go Back; keep replace for direct links.

## 4. Tests added and run

Added (committed with this report):
- `web/test/partners.qa.test.ts`: 10 passing cases (code parsing around a link, error mapping for any value shape, same-name rules in both directions, no share id lost or duplicated, ask goes to the first same name, days-left edges, pending rows that are not mine, `deferEnd` duplicate and failure behaviour) and 2 "known bug" cases for F1-07 and F1-08 (print `KNOWN BUG`, do not fail the run, print `FIXED` when they pass).
- `tools/screens/qa_partners/`: the fake backend (`h.py`) and the 25 browser scripts used above (`README.md` explains).

Run results:
- `cd web && npm run build`: pass (tsc strict, vite; only the chunk-size warning).
- `partners.test.ts`: 16/16 pass.
- `partners.qa.test.ts`: 10 pass, 2 known bugs (exit 0).
- `shared/test/*.test.ts` (adult, breakdown, overlap, stats, transfer): all pass.
- Extension and desktop tests not run (untouched by this branch).
- Browser scripts: no page errors in any run.

## 5. On-device checks for the owner

1. Send link in the Android app: "Link copied" snackbar, and the pasted text opens `/join/CODE` (no native share bridge yet).
2. Keyboard opens at once on "I have a code or link"; paste of a link works; the keyboard does not hide the field or the message.
3. Back from every sheet, the Add menu, the person page, their days and a join link (also after tapping Not now): no double pops, no exit from the app too early.
4. A real two-device accept in both directions: the chosen level is what the other person sees; "Stop sharing" really stops after 8 s and at once when the app is closed.
5. Strict Mode asks: two asks from one person on the list, double tap Allow (F1-01 must not approve the second).
6. TalkBack: levels, code read letter by letter, Allow/Not now names, error card.
7. 200% font size (criterion 47), reduced-motion setting, dark mode contrast, haptics (tick, confirm) once the app exposes the bridge.
8. App switch during the 8 s Undo window (F1-04).

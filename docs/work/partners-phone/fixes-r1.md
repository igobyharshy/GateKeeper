# Fixes, round 1

Sources: `test-functional-r1.md` (F1-…), `test-ux-r1.md` (U…), `test-visual-r1.md` (V…).
Gate: **fails**. 0 blockers. 6 majors (F1-01, F1-02, U1, U2, U3, U4), which share 5 root causes.

Items marked **design** go to `ux-designer` first, who updates `design.md`. Everything else goes straight to the engineer.

## Majors

### R1 Second tap on Allow approves the next ask unread (F1-01)
- Severity: major (bordering on blocker: it can allow "turn Strict Mode off, no end time" without being read)
- Fix: after an answer, ignore taps on that card position until the next ask has been visible and settled (at least 600 ms). Alternatively, show the next ask from the same person only after the fold finishes and under a new key, so a tap in flight cannot land on it. Add a test that replays the double tap and expects exactly one `strict_answer`.

### R2 Buttons are 40 px, below the 44 px target (F1-02, V2)
- Severity: major
- Fix: on the phone Partners surfaces (list, person page, sheets, /join on the phone), every button and tappable row is at least 44 px tall, including Cancel link, the snackbar Undo and "N more". Scope it to these screens through a token override such as `--btn-h` on the phone Partners root. Don't change the kit globally in this feature, because desktop must not change. Log "kit buttons are 40 px on phones" in `docs/backlog.md` as an app-wide item.

### R3 Snackbar covers the Add menu (U3), and the "Link copied" snackbar covers the code (U8)
- Severity: major (U3), minor (U8)
- Fix: opening the Add menu or any sheet dismisses or lifts the current snackbar so nothing overlaps tappable content. The "copied" feedback must not cover the code that was just copied. See R5 for where copy feedback goes.

### R4 Their days card: one useless extra step (U1) — **design**
- Severity: major
- Direction for the designer: seeing a partner's day must take one tap from the list, as it does today. For example, a person who only shares with you opens their dashboard straight from the list row, and the person page's Their days card shows something real.
  - The cheapest real content: today's screen time and the stars from a data source that already exists, if one is reachable without new RPCs. If none is, make the whole card one big tap target that opens the dashboard, with no filler sentence.
  - Decide which, with the data check written into `design.md`.

### R5 "Send link" can't send in the Android app (U2) — **design**
- Severity: major
- Facts: the Android WebView has no `navigator.share`, and `Dashboard.kt`'s `Bridge` has no `share` method.
- Direction for the designer: in this release, no button may claim to do something it can't. Where no share is available (`navigator.share` missing and no `GatekeeperAndroid.share`), show one button, "Copy link", plus feedback that doesn't cover the code. Where share exists, keep Send link + Copy.
- A native share bridge is an `app/` change. Put it in the backlog as a follow-up; it isn't part of this release.

### R6 Block notices aren't disclosed anywhere (U4), and the Strict permission is in small grey text (U11) — **design**
- Severity: major (U4), minor (U11)
- Facts: blocks reach every partner at every level today. The server masks the app name unless Apps is on, and the device unless Devices is on. The owner chose no migration, so there's no switch.
- Direction for the designer: say it plainly at the point of choice, and on the person page. One sentence with normal-weight body text, covering both what a partner can do (allow unlocks) and what they're told (that something was blocked, with names only at "All my days"). Make the level descriptions honest, e.g. "Score only" must not suggest nothing else is shared. Copy only; no new controls.

## Minors (fix in this round)

- **R7 Undo after the stop has gone through (F1-04):** once the pending call has run, the snackbar's Undo is removed, or a new snackbar says it's done.
- **R8 Unsent link left behind on resize (F1-03):** discard the draft link on unmount too, not only from the close handler.
- **R9 Nav dot with nothing to answer (F1-05):** an ask that matches nobody by name still gets a card, under the asker's name from the ask itself. Alternatively it doesn't count toward the dot. The designer picks; showing the card is preferred.
- **R10 Own link on /join with a slow list (F1-06, F1-09, V1):** reserve the button row's space from the start, so nothing pops in or moves. If the link isn't in the list, still offer Copy (the code is known from the URL). The same applies to the code sheet's own-link state: reserve the space, no 48 px jump.
- **R11 "Yesterday" and "Sent on Fri" (F1-07):** use calendar days ("Yesterday" means the previous calendar day). Anything older than 6 days gets a date ("Nov 28").
- **R12 Unnamed people merged (F1-08):** never merge rows whose name is empty or a placeholder.
- **R13 Join page buttons (U5):** put Accept / Not now in the bottom action area, as design 4.5 says.
- **R14 Level radios keyboard (U7):** a real radio group, with one tab stop and arrow keys to move.
- **R15 Close X on every sheet (U9, V6):** the same title row and ✕ on the Share, Ask, Code and Waiting sheets, or on none. Pick one rule and apply it everywhere; recommended: on all of them.
- **R16 Link error repeats itself (U10):** say it once; the picker isn't dimmed after a failure.
- **R17 Loading shapes (V3):** skeletons match the loaded layout (avatar and two-line rows on the list; person and join pages with their title in place).
- **R18 Back after join (F1-11):** no duplicate `/partners` history entry.
- **R19 Focus after closing the menu (F1-10):** focus returns to the FAB.
- **R20 Unlimited ask looks like a timed one (U13):** the "no end time" ask is visibly different, e.g. its own icon and the words first. Keep it calm.

## Backlog (not this round)

- U6: adding the other direction from a person's page. This is a product addition; log it.
- U12: a stop showing as done during the 8 s Undo window. This is the standard Undo pattern; log it under migration M3 (`share_restore`).
- U14: tab order of the FAB versus the nav bar, and "shares theirs" wording (polish). Fix only if trivial.
- V4 orphan words, V5 name shown twice (same as the prototype, M3 pattern), V7 icon weight, V8 max-width at 600 px: polish. Fix V7 and V8 if cheap.
- App-wide: kit `--btn-h` is 40 px on phones; Android native share bridge.

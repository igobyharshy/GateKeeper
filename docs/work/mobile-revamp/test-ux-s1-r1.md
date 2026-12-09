# UX test, S1 Shell and foundations, round 1

Commit da1cf88, preview :4173 (dev :5173 for gkToast and console). Phones 412x915 and 360x780, DPR 2, touch, insets 32/24. Screenshots: /home/claude/shots/s1-r1-ux/. Scripts: /tmp/ux/t1-t12.py.

## 1. Verdict: FAIL (2 S1 majors)

Counts: blocker 0, major 2 (both S1), minor 5 (4 S1, 1 later), polish 2. Later-slice observations are listed separately and do not count.

## 2. Walkthroughs
- New user / daily user, phone: 4 tabs, one tap each, correct filled icon + pill on every tab (light, dark, 412, 360). Titles: "Blocking · Gatekeeper" etc. Tab switch resets scroll to 0. Sub-pages (profile, Hide on YouTube, General, Categories, Strict, partner day) have no nav bar and a back arrow; Back from a deep link lands on the logical parent with the right tab. Taps to reach Categories: Settings, Categories = 2 (audit: hidden under Settings, 3+).
- Top bar: exactly one per page, no brand bar, sticky, turns surface-container after scroll (verified on Today, Hide on YouTube, Categories 360). Profile cannot scroll in the fixture, so criterion 4 on the profile is unproven (Hide page passes).
- Sheets (Today > app): focus on title, Tab never leaves (30 presses), root inert, Esc/system Back/scrim tap/handle drag all close, history entry cleaned up, focus returns to the row on Esc and Back.
- Snackbar: fixed at 16 px sides, 8 px above nav at sab 24 and 48, bottom 16+sab without nav, over a sheet, role=status polite, 4 s / 8 s with action, Undo hit 57x40 (+hit area ok).
- Keyboard: focus ring 2 px primary everywhere; after nav Enter, focus goes to the h1 and title updates.
- Touch: tapping timeline blocks leaves no tooltip. (hover: hover) false in touch; no un-gated :hover in any CSS.
- Contrast sweep (contrast.js, every text node) 24 pages x light/dark/360: 0 below AA.
- Desktop 1280 (Today, Blocking, Settings, Partners): no visible regression.

## 3. Owner rules
- Each device designed for itself: pass for the shell (S1), content still desktop-derived (S2+).
- No Save buttons: pass. Controls never move: FAIL under latency (UX-S1-02). Filled active icon: pass. Don't over-explain: n/a. One app everywhere: pass. Names/jargon: Bad/Good, "Twitter", "at the same time" remain (S2/S5, not S1).

## 4. Findings

### UX-S1-01 FAB covers the last Hide-distractions switch at end of scroll
- Severity: major. Surface: web-phone. S1 defect (Fab + bottom padding).
- Where: Blocking, 412x915 and 360x780 light/dark. Evidence: blocking_bottom_412x915.png; last switch box 328-380 x 735-767, FAB 340-396 x 739-795, scroll already at max.
- Steps: open Blocking, scroll to bottom. Expected: last row fully reachable (88 px bottom padding, design 2.2 Fab). Actual: only 44 px clearance, the Twitter switch is under the FAB and cannot be toggled by thumb (only a 12 px sliver).
- Rule: design Fab spec; targets; owner rule "no small/blocked targets". Fix direction: bottom padding of every page with a FAB must be FAB height + 16 + 16 so the last row clears it.

### UX-S1-02 Empty states flash while loading; layout jumps (Skeleton not adopted)
- Severity: major. S1 defect (criterion V13 and Skeleton spec; builder measured only instant fixtures).
- Where: Blocking, Settings > Devices, Categories with 1.8 s API latency. Evidence: load_blocking_a/b.png, cs_loading.png. CLS 0.055 (Blocking), 0.235 (Devices), 0.189 (Categories) vs limit 0.01.
- Steps: open page on a slow connection. Expected: skeleton rows of the final size, nothing moves. Actual: "Nothing blocked yet" with New profile button, "Nothing connected yet", and hide tiles showing "Nothing hidden" with switches OFF, then everything jumps; the off switches look tappable and wrong.
- Rule: owner "controls never move", design 2.2 Skeleton, UX-30. Fix direction: show Skeleton (last known count) until the first response on every loading list/page; never render Empty before data arrives; re-measure CLS with delayed fetch.

### UX-S1-03 Snackbar covers the FAB
- Severity: minor, S1. Blocking, snack 755-803 over FAB 739-795 (snack_blocking_sab24.png). Fix direction: lift the FAB above an open snackbar (M3) or place snackbar above it.

### UX-S1-04 Chip hit area is 40, not 48
- Severity: minor, S1. Blocking, "SafeSearch everywhere" / "No NSFW on Reddit" (opt-chip) hit 40 px tall (vis 32), design 8 requires 44+/48. Fix: move opt-chip onto kit Chip phone sizing.

### UX-S1-05 Closing a sheet by tapping the scrim drops focus to the body
- Severity: minor, S1. Opener.focus() is overridden by the browser's mousedown default. Keyboard/switch users with a pointer lose their place. Fix: restore focus after the scrim event finishes (or close on click, not mousedown).

### UX-S1-06 System Back walks through every visited tab
- Severity: minor, S1 (useBack/NavLink pushes). Dashboard > Blocking > Partners > Settings > Dashboard gives history idx 4; Back goes through all of them. Android convention: Back from a non-home tab goes to Dashboard, then exits. Fix: tab switches replace the entry (or Back from a tab goes to Dashboard).

### UX-S1-07 Segmented "Off" 43 px wide hit on Notifications
- Severity: polish, S1. Fix: min-width 48.

### UX-S1-08 Criterion 4 not provable on a profile in the fixture
- Severity: polish (test gap). Profile page does not overflow; add content or a smaller viewport for the check.

### Later-slice items seen (not S1 failures)
- S2: two stacked sheets still happen (app sheet > category step), dev console error fires as designed; summary bucket buttons hit 24 px (UX-12/17); timeline blocks 2-6 px wide, week rows 34 px, month cells 37 px at 360 (S3); toast copy still uses arrows and no real flow offers Undo yet (UX-26/41, S2/S4/S5); "13 more" 32 px.
- S4: profile rows double tab stops (row and switch), "Twitter".
- S5: Partners "Invite sent" row wraps into a narrow column; kebab menus in rows; Categories "Bad/Good/Okay".
- S1 explicitly deferred by the build: dashboard date row and controls under the bar.

## 5. Good
Top bar, 4-tab nav, sheet focus/back handling, and the touch tooltip fix are solid and consistent across 412/360, light/dark. Contrast sweep is clean.

## 6. Check on a real device
Real --sat/--sab with gesture vs 3-button nav and cutouts; Android system Back with the sheet history entry and tab history (UX-S1-06); sticky hover; keyboard over sheet fields; FAB over the last row (UX-S1-01) in the WebView.

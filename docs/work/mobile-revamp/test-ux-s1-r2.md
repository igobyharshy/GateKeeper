# UX test, S1 Shell and foundations, round 2 (final)

Commit de04492, preview :4173 (dev :5173 for gkToast and /dev/kit). Phones 412x915 and 360x780, DPR 2, touch, insets 32/24 (and --sab 48). Shots: /home/claude/shots/s1-r2-ux/. Scripts: /tmp/ux/r2_*.py. `phonecheck.py`: 91/91 passed.

## 1. Verdict: PASS (0 S1 blockers, 0 S1 majors)

Counts: blocker 0, major 0, minor 2 (new/remaining S1), polish 0. All 8 round 1 findings fixed (UX-S1-02 fixed for every loaded-before case; a first-ever visit still moves on two pages, see UX-S1-10).

## 2. Round 1 findings

| ID | Status | Evidence |
|---|---|---|
| UX-S1-01 FAB covers last Hide switch | Fixed | Blocking and Partners, 412/360, light/dark, --sab 24 and 48 (12 configs, scrolled to max): nothing tappable overlaps the FAB; gap FAB top to last control 36 px on Blocking (last switch 671-703 vs FAB 739), 32-36 px Partners at 360. fab_blocking_360_dark_sab24.png. |
| UX-S1-02 empty flash / CLS | Fixed (warm); see UX-S1-10 for cold | 1.8 s fetch delay, 18 pages x 412/360 (Today, Blocking, Partners, Settings + 8 sections, Devices, Categories, Profile, Hide, Strict, Join, Week, Month). Warm (list sizes remembered): CLS 0.000 everywhere, no `.empty` visible before the answer. Cold (empty localStorage): Blocking 0.000 (skeleton cards, no "Nothing blocked yet", no off switches: load_cold_blocking_412_1.2s.png), all others 0.000 except Devices 0.257 (412) / 0.354 (360) and Categories 0.057 / 0.054. |
| UX-S1-03 Snackbar covers FAB | Fixed | Snackbar with Undo (57x40, hit ok) sits exactly 8 px above the FAB, no overlap, FAB top and bottom of scroll, Blocking and Partners, 412/360, sab 24/48, light/dark (24 configs). snack2_blocking_412_light_sab24_0.png. |
| UX-S1-04 chip hit 40 | Fixed | Real elementFromPoint probe: SafeSearch / No NSFW chips are 32 visible, 8 px extra up and down = 48 hit. |
| UX-S1-05 scrim tap loses focus | Fixed | Touch tap and mouse click on the scrim, Esc, system Back: focus returns to the `.wl-row` that opened the sheet in all four; dialog closed. Sheet second view: phonecheck "focus on title, then opening row; height stays" passes. |
| UX-S1-06 Back walks every tab | Fixed | Tab taps now `replace`: Dashboard, Blocking, Partners, Settings, Blocking, Dashboard, Settings leaves history idx 0, length 2. Back from a tab exits the app (it does not go to Dashboard first; accepted by the round 1 fix direction, verify on device). Settings > Categories > Back lands on Settings with the Settings tab active. |
| UX-S1-07 seg hit areas | Fixed | Notifications segments measure 48 x 48 (Off was 43 wide). Other `.seg` pages have no segmented control on phone in the fixture. |
| UX-S1-08 profile scroll not provable | Fixed | `check_scrolled_real` (360x420, no filler): bar stays at top 0 and turns surface-container, back and switch present. Passes in phonecheck. |
| Merged V-03 confirm stacking | Fixed | 360: Turn off instead / Cancel / Remove stacked full width 264 px, 48 px pitch; 412 single row. confirm_*_360_*.png. |

## 3. S1 regression pass (412 and 360, light and dark, 23 pages)

- One top bar per page: 23/23, bar 96 px (incl. inset), no brand bar, no horizontal scroll, no page errors.
- Nav: 4 tabs on the 8 top-level routes only, none on sub-pages; one active, filled icon + pill (light/dark, 412/360, also Day/Week/Month/Range). Tab targets all >= 48 x 48. Titles "<page> · Gatekeeper".
- Sheets: unchanged from round 1 (focus on title, trap, Esc/Back/scrim/handle, history clean); focus restore now fixed.
- Contrast sweep (contrast.js, every text node) 24 pages x light/dark/360: 0 below AA.
- Targets: phonecheck target sweep (seg, chips, switches, ibtn, nav, rows, buttons) passes at 412 and 360.
- Desktop 1280 (Today, Blocking, Settings, Partners): unchanged, sidebar layout intact (desk_sheet.png).

## 4. Owner rules
- Controls never move: pass for returning use; first ever visit moves on Devices and Categories (UX-S1-10, minor).
- No Save buttons, filled active icon, one app everywhere: pass. Each device for itself, don't over-explain, names: S1 shell passes; content wording is S2-S5.

## 5. Findings

### UX-S1-09 Dashboard tab has no aria-current on Day, Week, Month, Range
- Severity: minor. Surface: web-phone, android-embed. S1 (NavBar).
- Where: App.tsx NavBar; /day/*, /week, /month/*, /range/*, any width/theme.
- Steps: open /week on a phone, read the nav. Expected: Dashboard `aria-current="page"` like on `/`. Actual: filled icon and pill are right (`class="on"`), but `aria-current` is absent, so TalkBack does not announce the current tab on those four routes.
- Rule: WCAG 4.1.2 / 1.3.1 (state not only visual). Fix direction: set aria-current on the link from `on`, not from NavLink's own active state (which is false on those routes), or make the Dashboard NavLink active for them. Found now; the code was unchanged since round 1.

### UX-S1-10 First-ever visit still shifts on Settings > Devices and Categories
- Severity: minor (first visit only; list sizes are remembered after that). Surface: web-phone. S1.
- Where: Devices 412/360 CLS 0.257/0.354 (load_cold_set-devices_412_1.2s.png vs _5s.png); Categories 0.057/0.054 (load_cold_categories_412_1.2s.png).
- Steps: empty localStorage, 1.8 s API latency, open Settings > Devices. Expected: nothing moves. Actual: "Your devices" card shows only its title (no skeleton rows), then grows about 330 px (5 devices) and pushes the whole "Add a device" list down; Categories shows a tall chart skeleton, then the "Test" card moves up.
- Rule: owner "controls never move", UX-30 (budget 0.01). Fix direction: give the Devices card a default skeleton of ~3 rows when no count is stored and put "Add a device" first or in a fixed region; size the Categories chart skeleton to the loaded chart. Blocking, Partners, Settings, Today etc. are already 0.000 cold.

## 6. Good
FAB, snackbar and last row now stack cleanly at every inset; skeletons replaced every empty flash on the main flows; tab and sheet focus/Back behaviour feel native.

## 7. Check on a real device
Android system Back from a non-home tab (exits straight away; some owners expect Dashboard first), Back with an open sheet, real --sat/--sab with 3-button nav, FAB and snackbar with the keyboard open, a real slow first sign-in on Devices and Categories.

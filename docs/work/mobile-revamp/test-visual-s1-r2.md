# Visual QA, Slice S1, round 2 (final)

Branch mobile-revamp, commit de04492. Shots, JSON and scripts: `/home/claude/shots/s1-r2-visual/` (scripts in `scripts/`). Desktop base: worktree of 2e61402 (removed afterwards).

## 1. Verdict: FAIL (2 S1 majors, 5 minors, 1 polish)

All six round 1 findings are fixed except S1-V05, which is only partly fixed (minor). The two UX majors are fixed for Blocking, Settings > Devices and Categories, but the same "wrong state before data" flash remains on the Strict page and on the Hide-on-site pages. Both are small fixes (same Skeleton pattern).

## 2. Round 1 findings

| ID | Result | Evidence |
| --- | --- | --- |
| S1-V01 seg hit 46 -> 48 | fixed | Today, Notifications, 412/360: every `.seg` button 38 px box, hit 48 (`seg.py`); Off segment 48x48; opt-chips 32 visual, hit 48. |
| S1-V02 focus on view change | fixed | Kit gallery sheet (only place with a second view): title gets focus on step, Back returns focus to the opener row (`gal.py`). Product Today app sheet and Partners Invite sheet: scrim tap and Esc return focus to the opener row / FAB at 412 and 360 (`scrim.py`, `scrim2.py`). Dev-only: in `/dev/kit` the Sheet button does not get focus back (body); product sheets are fine, so not counted. |
| S1-V03 Confirm stacking at 360 | fixed | 360: three 264x40 buttons stacked at x=48 (alt, Cancel, destructive last). 412: one row 125+67+75, fits (`gal_confirm_*.png`). |
| S1-V04 sheet height between views | fixed | Gallery: main 286, step 286, back 286; second view natural 114 < first 146, body min-height 150 px holds it. |
| S1-V05 AppMark letter size | partly fixed | Marks >= 32 px use 14. Today "Where your time went" letter marks are 30 px and still compute 13/24/500 (not a ramp role). See R2-V04. |
| S1-V06 share-item radius | fixed | `.share-item` radius 12 px (= `--r-md`) on Partners, 412/360. |

## 3. UX tester majors, re-verified

| Item | Result | Evidence |
| --- | --- | --- |
| Blocking bottom padding 88 px / FAB covers last switch | fixed | `.main` padding-bottom 88 px. Scrolled to the end, last row bottom to FAB top = 16 px (412 and 360, --sab 24 and 48, light and dark); `elementFromPoint` at the last switch is not the FAB. Partners the same. `fab_*.png`. |
| Snackbar above FAB | fixed | With nav + FAB (Blocking, Partners, 412/360, sab 24/48): snackbar x=16, width viewport-32, 8 px above the FAB, no overlap (`snackfab_*.png`). |
| Skeletons match loaded height, no jump (fetch delayed 1.8 s) | partly | Blocking: section headings at identical y early and late (198/376/584, `pair_blocking_412.png`). Settings > Devices, Categories, Settings list, Phone, Partners: same height, no empty-state text before the answer. Not fixed: Strict, Hide-on-site, Profile editor (R2-V01..V03). Note: the harness CLS is 0 on pages where the skeleton DOM is replaced wholesale; I compared heights and positions instead. |

## 4. Findings

### R2-V01 Strict page shows "Strict Mode is off / Turn on" before devices load, then swaps to the device list
- Severity: major
- Surface: web-phone, android-embed
- Where: `/blocking/strict`, 412 and 360, light and dark; `web/src/strict.tsx` (rows are empty until devices load, so the single-row branch renders the Computers pane)
- Steps: 1. Delay all fetches by 1.8 s. 2. Open Blocking > Strict Mode.
- Expected: skeleton of the list height, then the list. Actual: for 1.8 s a full Computers pane ("Strict Mode is off", Turn on button, unlock-method radios) at 1076 px, then it is replaced by a 2-row list (915 px). Wrong state shown and actionable, page height changes by 161 px.
- Evidence: `late_warm_strict_412_early.png` / `_late.png`, `pair_strict_412.png`; same at 360 (1124 -> 780). phonecheck `latecls` misses it because the DOM is replaced (CLS 0).
- Rule broken: owner rule "controls never move / nothing jumps when data loads"; fix item 2 (covers Strict); Strict must not claim "off" before it knows.
- Fix direction: show the list Skeleton (2 rows) until `store.loaded`; only then pick list vs single pane.

### R2-V02 Hide-on-site pages show "Nothing hidden yet" with every switch off before data, then real states
- Severity: major
- Surface: web-phone, android-embed
- Where: `/blocking/hide/youtube` (and the other Hide pages), 412/360
- Steps: delay fetches 1.8 s; open Hide on YouTube.
- Expected: skeleton or disabled placeholders. Actual: "Nothing hidden yet", all switches off (tappable), then "6 of 26 hidden", switches on, sub-rows re-laid out (height 1866 -> 1874, 1882 -> 1906 at 360).
- Evidence: `late_warm_hide-youtube_412_early.png`, `sheet_late_412_0.png`.
- Rule broken: fix item 2; owner rule "controls never move".
- Fix direction: skeleton for the groups until settings are loaded (same `store.loaded` gate); no empty copy before the first answer.

### R2-V03 Profile editor shows a plain "Loading..." line, then the whole page appears
- Severity: minor
- Where: `/blocking/browser/<id>`, 412/360. Actual: small text at top-left while loading, full page after (`sheet_late_412_0.png`, first pair). Expected: kit Skeleton like other pages. Fix direction: Skeleton sized to the section list.

### R2-V04 AppMark letters on 30 px marks still 13/24/500
- Severity: minor (round 1 S1-V05 partly open)
- Where: Today > Where your time went, letter marks "E", "F" (30x30) at 412/360. The `.big` rule applies only at size >= 32 (`AppMark.tsx`, `phone.css:133`); 30 * 0.42 rounds to 13 and line-height is 24.
- Fix direction: use the label role (14, or label-m 12) for every letter mark on phones, or make these marks 32.

### R2-V05 Settings list shows wrong counts and default time before data
- Severity: minor
- Where: Settings, 412/360. "Devices: 0 devices", "Categories: 0 categories", "Day starts 12:00 AM" for 1.8 s, then "5 devices", "8 categories", "4:00 AM". No height change. Fix direction: blank/skeleton sub-lines until loaded.

### R2-V06 Brand-new install: skeletons use default sizes and still jump
- Severity: minor
- Where: first visit with nothing remembered, delayed fetch. Settings > Devices CLS 0.257 (942 -> 1268 px), Categories CLS 0.057; Blocking bottom 64 px shorter early (938 vs 1002), Hide-on-site 8-24 px. Warm visits are 0. Dev already documented this. Fix direction: default counts from what the store already knows, or accept and note (S5 rebuilds Devices).

### R2-V07 Strict list state chip text 12/20/500 (not a ramp role)
- Severity: polish. `.sd-state` on `/blocking/strict`; ramp label-m is 12/16. Moves to ListRow in S4.

### R2-V08 Strict banner on Blocking has padding 12/16 (cards are 16)
- Severity: polish (carried; S4 rebuilds it). `button.lock-banner.strict-card`, x=16, pad 12/16/12/16.

### Carried over to S2/S3/S5 (not S1 failures)
- Dashboard targets under 44: stat cells 24 px tall, timeline blocks 3-5 px wide, week/range rows 34 px, month cells 37x68 at 360, "13 more" 32 px (S2/S3).
- Partners at 360: the "Invite sent" row wraps one word per line next to the code and X (S5).
- Partner day and Today show empty skeleton boxes unrelated to final layout (S2/S5).
- Join (`/join/ABC123`): the harness has no answer for the invite lookup, so it stays on the skeleton; the loaded Join state was not visually verified.

## 5. Regression of S1 visual criteria (412 and 360, light and dark, 23 pages each, `sweep.json`)
- Top bar: 1 per page, 96 = 32 + 64, title 22/28/400 on all pages: pass. No brand bar anywhere.
- Nav: 4 items, height 80 + sab (104 at sab 24), indicator 64x32, labels 12/16/500, filled icon on the active item on all 4 top-level pages in light and dark: pass.
- Font census: weights only 400 and 500 on every page; no text under 11 px; no clipped text; no horizontal scroll (document or `.main`) on any page.
- Cards: left edge x=16 and padding 16 everywhere except intentional `.card.flush` list cards (0), `strict-devs` (4), `lock-banner` (12/16, R2-V08), share-item (0, inner rows).
- Targets: nothing under 44 outside the S2/S3 dashboard items above; switches 52x32 with 48 hit; segments and chips 48 hit; nav items 90-103 x 80.
- Contrast: 0 text elements under 4.5:1 (3:1 large) on all 23 pages, light and dark, 412. Disabled switch (Hide on YouTube sub-row) is 38 % opacity, border 4.1:1 on the card; disabled is exempt from WCAG and reads as disabled.
- CLS: see section 3.
- Desktop 1280/1440 vs base 2e61402, 18 pages x 2 widths x light/dark (72 files): 16 differ by 0.025-0.04 % of pixels, all small regions (legend/faint text at y 234-244 on day/week/today, plus week rows), the known faint-text colour change. Month dark and 1440 differ in height because the base build itself flips between 900 and 1860 px between runs (base: 3 x 1860, 1 x 900). Otherwise identical.

## 6. Contact sheets
- `/home/claude/shots/s1-r2-visual/sheet_pages_360.png`, `sheet_pages_360_dark.png` (10 pages)
- `/home/claude/shots/s1-r2-visual/sheet_late_412_0.png`, `sheet_late_412_1.png` (early vs late per page)
- `/home/claude/shots/s1-r2-visual/pair_blocking_412.png`, `pair_strict_412.png`

## 7. Coverage
| Screen group | 412 | 360 | light | dark | states |
| --- | --- | --- | --- | --- | --- |
| 23 pages (sweep) | yes | yes | yes | yes | default |
| Blocking, Partners bottom (FAB) | yes | yes | yes | yes | sab 24 and 48 |
| Snackbar + FAB | yes | yes | yes (sab 24) | yes (sab 48) | Blocking, Partners |
| Sheet / confirm | yes | yes | yes | yes | gallery + Today sheet |
| Delayed fetch, 13 pages | yes | yes | yes | - | warm and fresh |
| Desktop 1280/1440 | - | - | yes | yes | 18 pages vs base |
Not captured: other accents, reduced motion, hover/focus on desktop (unchanged vs base).

## 8. Needs a real device
- Android system Back with the tab-replace history; --sab on 3-button and gesture navigation; the FAB clearance with real insets.
- Focus return with TalkBack for sheets; touch feel of 48 px segments and chips.
- Real network latency on Strict and Hide pages (R2-V01/V02) to judge how visible the flash is.

⚠️ DEGRADED: single-context (the owner's rules for this round forbid subagents, so Assessment A ran first and the detector second, in one context)

# Phone Dashboard: critique (round 2)

Scope: phone, 412 px, Android WebView mode (`embed=True`), synthetic account (normal and worst case), light and dark.
Screens: Day, a past day, Week, Month, the span menu, the device menu, the hero card, the timeline (fit and pinched),
an app's detail. Evidence: `docs/work/dashboard-r2/before/` (taken with `tools/screens/r2.py`; worst case with
`GK_FX=worst`). The owner's findings F-001 … F-009 are the main concerns; every row below says which one it serves.
IDs here are `R2-…` so they never clash with the owner's `F-…`.

Severity: P0 blocking, P1 major, P2 minor, P3 polish. Per area: flows first, then visuals.

## Design Health Score

| # | Heuristic | Score | Key issue (and what earns the next point) |
|---|-----------|-------|-------------------------------------------|
| 1 | Visibility of system status | 3 | The zoom bar never says "this is now"; the fit button is invisible until you zoom (H-3, T-1 → 4) |
| 2 | Match system / real world | 2 | "in all", "a day" without "on average", a palette icon for "rating" (H-5, H-6, A-2 → 3) |
| 3 | User control and freedom | 3 | Getting back to "now" after zooming takes two gestures (T-1 → 4) |
| 4 | Consistency and standards | 2 | Span menu and device menu are dropdowns that open over the hero; the app detail is a short sheet unlike the rest (H-4, D-1 → 3) |
| 5 | Error prevention | 3 | Device dropdown rows wrap and overlap the hero (H-4 → 4) |
| 6 | Recognition rather than recall | 2 | Devices in the hero legend are icons with no names (B-1 → 3) |
| 7 | Flexibility and efficiency | 2 | No "jump to now" on the timeline; an app has no history beyond the period (T-1, D-2 → 3) |
| 8 | Aesthetic and minimalist design | 2 | Three header rows, a duplicated date, a wrapping legend (H-1, H-2, B-1 → 3) |
| 9 | Error recovery | 3 | Load error still has no retry (carried from round 1) |
| 10 | Help and documentation | 3 | Stars explained by aria-label only (round 1 C6) |
| **Total** | | **25/40** | **Acceptable** (62%) |

## Design specificity verdict

The lanes-per-device timeline, the Well spent / Neutral / Wasted split and "at the same time, counted once" are this
product and nobody else's. What drags it down is the chrome around them: three rows of header before the first number,
generic dropdowns, and an app detail that is a short info card rather than the place where this product's strengths
(ratings, the per-app timeline, overlaps resolved, titles and pages) come together.

Deterministic scan: `impeccable detect --json` over `Dashboard.tsx`, `Timeline.tsx`, `Where.tsx`, `DeviceMenu.tsx`,
`PeriodList.tsx`: **0 findings**. The detector reads markup patterns only; it does not judge layout, wrapping or
motion, so this is not "clean". The browser overlay was not run: the page needs the faked Supabase from
`tools/screens`, which the overlay server cannot provide; the screenshots stand in for it.

## A. Header and controls (F-001, F-006, F-003, F-005, F-007)

| ID | Sev | Finding | Owner |
|----|-----|---------|-------|
| H-1 | P1 | **Three rows before the hero.** Top bar title (64 px) + date line (40 px with margins) + control row (48 px) = 152 px before any number; on a 915 px screen the hero starts at 212 px and the timeline is below the fold. The space to the right of the title is empty. | F-001 |
| H-2 | P1 | **The date says the same thing twice on past days.** "Wed, Nov 25" in the bar and "November 25, 2026" under it; on Week "Last 7 days" + "Nov 24 – Nov 30" is fine, but "Nov 10 – Nov 16" + "2026" is a whole row for a year. | F-001 |
| H-3 | P1 | **The Today chip sits after the date text,** so its x position depends on the date's length ("Wed, Nov 25" vs "Wednesday, December 30"). It keeps its space (C7 holds) but it is not in a fixed slot; on the longest date it would wrap at 130 % text. | F-006 |
| H-4 | P1 | **The device menu is a narrow dropdown** (220 px): "Living room computer with a really long name" is cut, times sit tight, and the list opens over the hero, hiding the numbers you are choosing between. With 10 devices it runs off the bottom (`before/device-menu_412_worst.png`). | F-007 |
| H-5 | P2 | **"in all"** under the hero ("73h 40m in all") and in the week rows says nothing about which period; "a day" reads like a goal, not an average. | F-005 |
| H-6 | P2 | **The span menu is a dropdown too, at the far left,** while the device menu is in the middle: two choosers, two shapes, neither a sheet. | F-007 |
| H-7 | P2 | **The device chip's width follows the selection** ("All" vs "Computer 2"): the arrows next to it shift when you pick a device. | F-007 |
| A-1 | P2 | **The Rating chip's icon is the paint palette,** the same glyph as Settings → Appearance; it says "colours", not "worth". | F-003 |
| A-2 | P2 | **The Rating chip is an unlabeled toggle:** on means "colour by rating", off means "colour by app", but "Apps" is never named, so the off state has no word. | F-003 |
| A-3 | P3 | **The ‹ › pair has a filled background pill** while the span and device menus have their own pills: three pills of different widths in one row read as a toolbar of equals. | — |

## B. Hero card (F-008)

| ID | Sev | Finding | Owner |
|----|-----|---------|-------|
| B-1 | P1 | **Ratings and devices share one wrapping legend.** Devices are an icon and a time with no name and no colour link to anything, so they read as more ratings. With 10 devices the legend wraps to three lines and times break mid-value ("7h / 2m", `before/hero_412_worst.png`). | F-008 |
| B-2 | P1 | **The card's height depends on the data** (156 px with 2 devices, 262 px with 10), so the timeline moves down on busy days: controls move. | F-008 |
| B-3 | P2 | **"50m at the same time" is an orphan line** under the legend; it is about devices but sits apart from them. | F-008 |
| B-4 | P2 | **The swap link "73h 40m in all"** is a third line of the number block, in primary colour, competing with the trend line. | F-005 |
| B-5 | P3 | **A focus outline on the "Today" title** after navigation (owner saw it on the phone): the page moves focus to the heading for screen readers, and `:focus-visible` paints it in the WebView after a programmatic focus. | F-008 note |

## C. Timeline (F-004)

| ID | Sev | Finding | Owner |
|----|-----|---------|-------|
| T-1 | P1 | **No way to look at "now" in one tap.** Seeing the last hour on a phone takes a pinch and a pan; the fit button only appears once zoomed and only goes the other way (whole day). | F-004 |
| T-2 | P2 | **The fit button's place is empty most of the time** (it is `visibility: hidden` while fitted): a 44 px dead zone at the left of the zoom bar that looks like a missing icon. | F-004 |
| T-3 | P3 | **The rating/app colour switch lives on the card head,** far from the lanes it colours; fine on Day, cramped next to tabs on Week. | F-003 |

## D. App detail (F-009)

| ID | Sev | Finding | Owner |
|----|-----|---------|-------|
| D-1 | P1 | **It is a short info card in a sheet,** not the app's page: time, a share of the period, a category pill, Block, background choice, titles. No history, no pattern, no sessions; the sheet's height changes with the number of titles. | F-009 |
| D-2 | P1 | **No "is this usual?"** Nothing compares today with your own past, so the number has no meaning on its own. | F-009 |
| D-3 | P1 | **The app's own timeline is missing:** the dashboard knows exactly when the app was used (pieces resolved by `shared/overlap.ts`) but the sheet never shows it. | F-009 |
| D-4 | P2 | **"14% of the day"** is a share of tracked time, not of the day; it reads as 14 % of 24 h. | F-009 |
| D-5 | P2 | **Per-device time is pills** that wrap with long names; a bar per device reads faster. | F-009 |
| D-6 | P2 | **The rating is only colour text** ("Good" in green): rating colours colour text here, against the design rules. | F-009 |
| D-7 | P2 | **Limits are invisible:** whether a profile limits or blocks this app, and how much is left, is not shown. | F-009 |
| D-8 | P3 | **"Count in the background" is a three-way segmented control without context** sitting between the head and the titles; it is a computer-only setting in a phone sheet. Keep, but move to the end. | F-009 |

## What's working

1. The lanes-per-device timeline with "at the same time" counted once: honest and specific to this product.
2. Pinch and pan are now smooth (round 1 C5 fix holds in `before/timeline-zoomed_412.png`).
3. Stable skeletons and the held Today chip (C7) mean almost nothing jumps on load.

## Persona red flags

- **Casey (one-handed, distracted):** the device and span menus open at the top, far from the thumb, and close on an outside tap only; checking "the last hour" needs two fingers.
- **Sam (screen reader):** hero devices announce as "7h 2m" with no device name; the Rating chip says "Rating, pressed" with no "colour by".
- **Riley (stress tester):** 10 devices: the legend wraps three lines, the dropdown runs off screen, long names cut with no way to read them in full.
- **The owner in a weak moment:** the app detail shows minutes and a block button but no sense of whether today is unusual; it can't help decide.

## Questions to consider

- What if the header were one row: the period as the title, and every control in a single fixed row under it?
- What if the app detail led with "when you usually use it" rather than with minutes?

Run notes: target `web/src/pages/Dashboard.tsx` (+ `activity/*`); single context (owner's no-subagent rule); detector 0 findings over 5 files; browser overlay not run (needs the faked backend; the screenshots stand in); snapshot not persisted under `.impeccable/` (the owner asked for this file instead).
Questions skipped: the owner's brief already sets the next steps; open questions go into the one question at the shape step.

## Self-critique after building (step 6)

Scores out of 10 for each touched screen, at 412 px, light and dark, normal and worst-case data.

| Screen | Round 1 | Round 2 | What changed in round 2 |
|---|---|---|---|
| Header, today and past day | 8.5 | 9 | The jump-back chip says "Today" on Day, Week and Month (as in Google Calendar), so its slot is the same width everywhere. Nothing moves between pages (layout check: 0 moves). |
| Device sheet | 9 | 9 | none |
| Period sheet | 9 | 9 | none |
| Zoom toggle | 8.5 | 9 | The zoom thumb's handle no longer takes taps from the button: more room between them, and the button sits on top. Hit area 46 × 48 or more everywhere. |
| Hero 1, two sections | 9 | 9 | none |
| Hero 2, switch in the card | 8 | 8.5 | none; the switch hides one half by design, which is its weakness |
| Hero 3, number tiles | 8.5 | 9 | The devices line is two lines (names, then "at the same time"), so nothing is cut with 10 devices. |
| App detail 1, calm | 8.5 | 9 | none |
| App detail 2, switch | 8 | 8.5 | The chart area no longer clips the zoom button's touch area. |
| App detail 3, cards | 8.5 | 9 | none |

Round 2 stops here, as asked. What is left is in `docs/backlog.md` under "Phone dashboard round 2".

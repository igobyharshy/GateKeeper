# Mobile Dashboard and Timeline: critique (round 1)

⚠️ DEGRADED: single-context (the owner's rules for this round forbid subagents, so Assessment A and the
detector ran in one context, A first).

Scope: phone, 412 px, Android app mode (`?embed=android`), synthetic account, light and dark. Files:
`web/src/pages/Dashboard.tsx`, `web/src/activity/{Timeline,Where,Blocked}.tsx`, `web/src/styles/{v2,phone,app}.css`.
Evidence: `tools/screens/dash_flows.py` (every flow state, light and dark), `tools/screens/pinch_perf.py`
(measured pinch). Flow names (F1…) refer to `flows.md`.

## Design Health Score

| # | Heuristic | Score | Key issue (and what earns the next point) |
|---|-----------|-------|-------------------------------------------|
| 1 | Visibility of system status | 2 | Stars change silently; pinch-out stalls with no feedback (C1, C5 → 3) |
| 2 | Match system / real world | 3 | "Last 7 days" vs dates for the same week; level names that label the person (C14 → 4) |
| 3 | User control and freedom | 2 | No visible "fit" after zooming (double-tap only); can't get from a week to its days as a list (C3, C9 → 3) |
| 4 | Consistency and standards | 2 | Sort/search move between modes; Today chip appears/disappears; three different list rows for periods (C2, C7, C8 → 3) |
| 5 | Error prevention | 3 | 2 px timeline blocks are easy to mis-tap (C10 → 4) |
| 6 | Recognition rather than recall | 2 | Stars and level explained only in hover tooltips that never show on touch (C6 → 3) |
| 7 | Flexibility and efficiency | 2 | No list of weeks / days; pinch is slow (C3, C4, C5 → 3) |
| 8 | Aesthetic and minimalist design | 3 | "No data" rows, wrapped card headers, inconsistent paddings (C11, C12, C13 → 4) |
| 9 | Error recovery | 3 | Load error is a plain notice with no retry (C18 → 4) |
| 10 | Help and documentation | 2 | Nothing explains stars on a phone (C6 → 3) |
| **Total** | | **24/40** | **Acceptable** (60%) |

## Design specificity verdict

The dashboard is clearly *this* product: a lane per machine, the Well spent / Neutral / Wasted split, stars that come
only from ratings, "at the same time" counted once. Nothing here could be lifted into another app unchanged. What is
generic is the *feeling*: it is a well-made report. Every number informs; none of them respond. For a product whose
promise is "reward living well", the page never once notices that you did.

Deterministic scan: `impeccable detect --json` over the four source files returned **0 findings**. The detector
reads markup patterns only; it does not judge layout, spacing or motion, so this is not "clean". The browser overlay
was not run: the page needs the faked Supabase from `tools/screens` to render anything, which the overlay server
cannot provide; the screenshots and measurements below stand in for it.

## Ranked findings

Severity: P0 blocking, P1 major, P2 minor, P3 polish. **Fix** = built in step 5. **Opp** = a feature, written up in
`opportunities.md` and not built.

### C1 · P1 · Good behaviour gets no response (owner's item 1) — F1, F2 · Opp + one prototype
The stars are 22 px outline/filled glyphs in the Hero's corner. Earning a third star, finishing a 4-star day, a week
better than the last: all render exactly like a bad day with different numbers. There is no moment, no motion, no
haptic, no words. Stars "only inform".
**Fix (this round):** one calm reward prototype: when a finished day's stars are first shown, they fill one by one
with a short count-up (600–900 ms total, transform/opacity only, once per day, never for today-so-far, never on bad
days; reduced motion shows the end state) and a soft `milestone` haptic through the bridge. The bridge has no
`haptic` yet (native work, noted). Everything else (day sealed, streaks, recap…) is in `opportunities.md`.

### C2 · P1 · The sort control is misaligned and moves (owner's item 2) — F14, F15
The card header (`.card-head`) wraps on phones (`app.css:411`), and `.card-head .seg + .where-tools { margin-left: 4px }`
cancels the `margin-left: auto`, so sort and search sit on a second row, 4 px in from the left, their glyphs
~12 px right of the title's left edge and on no shared line with the list rows. Then:
- turning "Latest first" on adds a "Latest first" note under the icons, pushing the list down 20 px;
- opening search hides Apps/Categories, so the sort icon jumps to the right end of row 1;
- Categories hides both icons (the header shrinks by a row).
**Fix:** one stable tools row on phones: title + Apps/Categories on row 1; row 2 is a full-width bar with a labelled
sort button on the left (icon + "Most time" / "Latest", 48 px, aligned to the list's left edge) and search on the right
(aligned to the time column). The row keeps its height in every mode (Categories shows it disabled-free but sort
hidden with its space kept); the "Latest first" note goes (the button says it).

### C3 · P1 · Week "list" is the wrong thing (owner's item 3) — F6, F7
In Week, the only list is a separate "Weeks" card under the strips, and the period card itself can only show the
current week as strips. There is no way to see weeks as a list, open one, and get its days as a list.
**Fix:** a Timeline / List switch inside the period card (phone). In **Week + List**: a list of weeks (newest first:
range, stars, a day on average, total, top categories). Tapping a week opens it **as a list of its 7 days**, one row
per day; a header "← All weeks" returns. Tapping a day opens that day. The separate "Weeks" card goes on phones
(it would duplicate the list). Month gets the same pattern (months → a month's days) for consistency.

### C4 · P1 · No day-by-day list (owner's item 4) — F7
**Fix:** the day list above: each row is one day: weekday + date, stars, total time, and a strip of the categories
it went to (top-level categories in their own colours, widths by time) with the top three named under it. A day
with nothing tracked shows a quiet "Nothing tracked" row (kept, so the week always has 7 rows).

### C5 · P1 · Pinch-out is laggy, and often doesn't zoom out at all (owner's item 5) — F8, F9
Measured with `tools/screens/pinch_perf.py` (412 px, touch, 4× CPU throttle standing in for a mid-range phone,
60 finger moves, median of 3 runs):

| Gesture | Mean frame | p95 frame | Frames > 16.7 ms | Script | Layout | Style | Result |
|---|---|---|---|---|---|---|---|
| Pinch in (both fingers on the lanes) | 20.3 ms | 33.4 ms | 59 / 211 | 1551 ms | 132 ms (60×) | 343 ms | zooms in |
| Pinch out (both fingers on the lanes) | 20.7 ms | 49.9 ms | 80 / 209 | 1765 ms | 149 ms (60×) | 356 ms | zooms out |
| Pinch out, 2nd finger a little below the lanes | 18.2 ms | 16.8 ms | 91 / 179 | 1010 ms | 100 ms (57×) | 254 ms | **does not zoom out**: pans instead |

Causes, from the measurement and the code:
1. **Every finger move re-renders the whole timeline in React** (`setWin` → `Timeline` → every lane → every block
   as a `<button>`, plus the zoom bar's faint copy of every block). ~26–29 ms of script per move at 4× (≈7 ms on a
   fast phone, before style and layout), so a third to a half of frames miss 60 fps; zooming *out* is worst because
   the visible-window filter (`blocks.filter(b => b.end > vFrom && b.start < vTo)`) lets more blocks back in each frame,
   so React creates and mounts new buttons mid-gesture.
2. **Every block's `left`/`width` is recomputed in JS and written inline**, so each move restyles and re-lays out
   every block and every grid line (60 layouts and 60 style recalcs per 60 moves).
3. **The second finger only counts if it lands on the lanes.** Listeners sit on `.tl2-lanes` (two rows, ~90 px tall).
   Zooming out starts with fingers apart, so the second finger often lands on the axis, the zoom bar or the card
   padding: it is never seen, the gesture becomes a one-finger pan, and the view slides instead of widening. This is
   what "laggy pinch-out" feels like in the hand: it stutters, then doesn't respond.
**Fix:** blocks and grid lines positioned by CSS variables (`--s`, `--d` per block in minutes; `--v0`, `--k` on the
timeline), lanes memoised so a view change re-renders only the axis labels and the zoom thumb; all blocks rendered
once (no per-frame filter); moves coalesced to one per animation frame; once one finger is on the lanes, a second
finger anywhere on the screen joins the pinch. Target: no frames over budget from script; pinch-out widens with a
finger off the lanes.

### C6 · P1 · Stars and level can't be understood on a phone — F2, F3
`data-tip` tooltips are skipped for touch (`TooltipLayer` ignores `pointerType === 'touch'`). On a phone the stars
have no explanation, the level chip ("Habitual") has none, the Well spent/Neutral/Wasted buttons say "Click to see".
**Fix (copy only, this round):** the hero legend's tooltip copy says "Tap"; the stars get an `aria-label` that says
how many and what they come from. A proper "what the stars mean" sheet is a feature (Opp).

### C7 · P2 · Controls move: the "Today" chip — F4
On any other day a "Today"/"Last 7 days"/"This month" chip appears in the sub line next to the date. On today it
vanishes, so the line's content shifts by ~80 px between days. **Fix:** keep the chip's space (`visibility: hidden`
on the current period) so the sub line never reflows.

### C8 · P2 · Three different period rows — F6, F12
Week strips (`.wk-row`), calendar cells (`.mcell`) and the Weeks list (`.plist-row`) each show "a period with time and
a split" in a different layout, and the plist row on phones stacks into four lines (range, level, time, bar).
**Fix:** one row component (`PeriodRow`) used for weeks, months and days in the new lists.

### C9 · P2 · No visible way back to the whole day after zooming — F8
Fit is a double-tap on the zoom thumb (hidden gesture); the − / + buttons are `visibility: hidden` on phones.
**Fix:** a "Fit" text button appears at the zoom bar's left (in the space the hidden buttons already reserve, so
nothing moves) while zoomed.

### C10 · P2 · Zoom-bar handles and timeline blocks are tiny targets — F8, F10
Handles are 16 px circles on an 18 px bar; blocks at full-day zoom can be 2 px wide. **Fix:** the handles get a
44 px invisible hit area (`::before`); the bar's own hit area grows to 44 px with the same 18 px visual.
Blocks stay small (they are data), but taps keep opening the item's sheet, which says what it is (acceptable).

### C11 · P2 · "No data" rows pad the lists — F6
The Weeks list shows 8 weeks and the Months list 6 months, including periods before the account had any data:
"Oct 13 – Oct 19 · — · No data", three times. **Fix:** periods before the first tracked day aren't listed.

### C12 · P2 · Spacing and padding drift (owner's item 6)
- Card headers: the Timeline card's header is 32 px tall with a 40 px segmented control (`.card-head .seg` 32 px
  on desktop, 40 px on phone), so the title's baseline floats; Where's header wraps to two rows.
- Card padding: Hero, Timeline, Where and Blocked all use `--card-pad` (16) but `.where-list` overrides it on phones
  with `14px 8px 8px 12px` from `v2.css` (the list sits 4 px left of every other card's content) and `.wl-row`
  adds 8 px more, so app icons start at 28 px from the card edge while the Hero's numbers start at 16.
- Gaps: the page uses the shell's 24 px section gap, but inside cards gaps are 6, 8, 12, 14 and 16 px.
- Week strips: day labels sit 6 px in from the card content (`padding-left: 6px`), the totals 2 px in from the right.
- The sub line under the top bar has 24 px min-height plus the bar's 64, then the control row: the date and
  controls take 140 px before any data.
**Fix:** one inner grid: content starts at the card padding (16) everywhere, list rows bleed their state layer to
8 px but align their content to 16, card headers are 48 px tall with the title on the centre line, gaps inside cards
are 8 (related) / 16 (groups).

### C13 · P2 · Month calendar wraps times — F6
At 412 px each cell is ~48 px wide; "11h 26m" wraps to two lines, so cells read "11h / 26m". **Fix:** on phones show
hours to one decimal-free short form that fits ("11h") with the full time in the cell's label; the List view gives
the exact numbers.

### C14 · P2 · Level names label the person — F3
"Addicted", "Obsessed", "Dependent" are verdicts about the person, shown as a chip with a trophy. That is the shame
the product promises never to use. **Opp** (needs the owner's call on names; not changed this round).

### C15 · P2 · Blocked reads as failure — F16
Every row has an error-red block icon; the card is last on a long page. A block is the rule working. **Opp** ("a block
is a win") — this round only changes the icon colour from error to on-surface-variant so it stops alarming.

### C16 · P3 · Selected row hides empty stars in dark — F6
In the Months/Weeks list, the selected row (`secondary-container`) makes the empty star outlines near-invisible in dark.
**Fix:** empty stars use `--outline` on selected rows (gone with the new rows anyway).

### C17 · P3 · Trend arrow colour carries meaning alone — F1
"↘ 22 %" is green when time went down, but the colour isn't explained and the arrow isn't labelled for screen readers.
**Keep** (green-down is the product's convention; `Trend` has a title). Noted only.

### C18 · P3 · Load error without retry
"Couldn't load your usage: …" has no action. **Keep this round** (not on the reward/timeline path); noted.

### C19 · P3 · Motion
Nothing on the dashboard animates except state layers, which is right for a page seen many times a day. The two
exceptions that would earn motion: the reward moment (C1) and the list ↔ timeline switch (a 150 ms cross-fade, opacity
only, none with reduced motion). Pinch must never animate (it follows the fingers).

## Overall: spacing, padding, alignment, hierarchy, copy, motion
- **Hierarchy:** the Hero leads with the total (44 px) and puts how well it went (stars) in the corner at 22 px. For a
  product about living well, that's upside down, but swapping it is a redesign (Opp: "How the day went first").
- **Alignment:** three left edges inside cards (16, 20, 28 px). Fixed by C12.
- **Copy:** mostly plain. "No data" vs "Nothing tracked" for the same thing; "Last 7 days" vs dates for the same
  week; "Click to see what’s in it" on a phone. Fixed where touched.
- **Motion:** correctly quiet; no response where a response is the whole point (C1).

## What's working
1. The lane-per-machine timeline with "at the same time" counted once: honest and specific.
2. "Where your time went" opens in a sheet right where you tapped, with real content (channels, titles).
3. Stable skeletons; the page doesn't jump when data arrives (except C7).

## Persona red flags
- **Casey (one-handed, distracted):** pinch-out with one thumb and a finger off the lanes pans instead of zooming;
  the zoom handles are 16 px; the span menu and arrows are at the top.
- **Sam (screen reader):** stars announce "2 of 5 stars" with no meaning; timeline blocks are buttons with good labels.
- **The owner in a weak moment (from PRODUCT.md):** sees "Addicted"/"Habitual" next to a trophy and red block icons;
  a good day looks identical to a bad one.

## Questions to consider
- Should the Hero lead with how the day went (stars) and put the total second?
- Should the level ladder be renamed (e.g. by what you *do* well), or dropped for something earned?

Run notes: target `web/src/pages/Dashboard.tsx` (+ Timeline, Where, Blocked); single context (owner's no-subagent
rule); detector: 0 findings over 4 files; browser overlay not run (needs the faked backend); no snapshot persisted
(the owner asked for this file instead); questions skipped: the owner's brief already sets what happens next.

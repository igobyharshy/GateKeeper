# Phone Dashboard, round 2: critique

⚠️ DEGRADED: single-context (the owner's rules for this round forbid subagents, so Assessment A ran first and the
detector second, in one context).

Scope: phone, 412 px, Android WebView mode (`embed=True`, insets 32/24), light and dark, Build 39 code on `main`
(126e4eb). Normal case (`tools/screens/fixture.json`) and worst case (`fixture_worst.json`: 10 devices, 7 rating
steps, a 66-character app name, a 49-character device name, an empty day 29 Nov, a phone-only day 28 Nov).
Evidence: `docs/work/dashboard-r2/before/` (56 phone shots, `tools/screens/r2_shots.py`), `before-desktop/` (1280 px).
The owner's findings are referred to as F-001…F-009; this critique's own findings are H (header and controls),
D (device menu), E (hero), T (timeline), P (app detail). Severity P0 blocking … P3 polish.

## Design Health Score

| # | Heuristic | Score | Key issue (and what earns the next point) |
|---|-----------|-------|-------------------------------------------|
| 1 | Visibility of system status | 3 | The Rating chip doesn't say what the timeline is coloured by when off (T2 → 4) |
| 2 | Match system / real world | 2 | "in all", "% of the day" (it's of the screen time), a paint palette for "worth" (H8, P5, T2 → 3) |
| 3 | User control and freedom | 2 | Android Back leaves the page while the device or span menu is open; zoom can't return to now (D2, T1 → 3) |
| 4 | Consistency and standards | 2 | Two dropdowns of different widths and sides; a sheet over a sheet with Save; rating colours on text (D1, P7, P2 → 3) |
| 5 | Error prevention | 3 | Ten identical phone icons in the lanes invite the wrong reading (T3 → 4) |
| 6 | Recognition rather than recall | 2 | Device times in the hero have no names; lanes have no names (E1, T3 → 3) |
| 7 | Flexibility and efficiency | 2 | Three rows before the hero; nothing in the app sheet beyond today (H1, P1 → 3) |
| 8 | Aesthetic and minimalist design | 2 | Date said twice; legend wraps for ever; orphan "at the same time" line (H2, E2, E3 → 3) |
| 9 | Error recovery | 3 | Empty day and failed load are plain but honest |
| 10 | Help and documentation | 2 | Stars, levels and "at the same time" are still explained only in hover tips |
| **Total** | | **23/40** | **Acceptable (58 %)** |

## Design specificity verdict

**Assessment A.** The page is still unmistakably Gatekeeper: lanes per machine, the Well spent / Neutral / Wasted split,
stars that come from ratings, "at the same time" counted once. What breaks the authored feel is the frame around
it: three stacked header rows with a hole on the right, two generic dropdowns, and a hero whose legend is a
flex-wrap of everything. With one device it looks composed; with ten it looks like an overflow bug. The app detail
is a generic "stats + pills + list" sheet that uses none of the things only this product has (ratings, the
per-app timeline, overlaps resolved, limits and blocks).

**Deterministic scan.** `impeccable detect --json` over `pages/Dashboard.tsx`, `activity/{Timeline,Where,DeviceMenu,
PeriodList,Reward}.tsx`: **0 findings** (exit 0). The detector reads markup patterns only; it does not judge layout,
wrapping or motion, so this is not "clean". Browser overlay not run (the page needs the faked Supabase of
`tools/screens`); the 56 screenshots stand in for it. The detector and the review agree there is no token or markup
slop; every finding below is layout, flow or copy.

## Ranked findings

Flows first, then visuals, inside each area. At most 12 per area.

### Area A · Header and controls (Day, Week, Month)

| ID | Sev | Finding | Fix |
|---|---|---|---|
| H1 | P1 | **Three rows before the hero** (F-001). Top bar 64 + date line 24 + control row 48 + gaps: the hero starts 212 px down at 412 px wide (116 px of it under the bar), and the title row is empty right of "Today". | One header: title in the top bar, the period controls in the bar's toolbar row; no separate date line. Hero rises ≈ 40 px. |
| H2 | P1 | **The date is said twice** (F-001). Past day: "Thu, Nov 26" + "November 26, 2026". Month: "This month" + "November 2026". Week: "Last 7 days" + "Nov 24 – Nov 30" is the only pair that adds something. | The title names the period once, fully: "Today", "Yesterday", "Thursday, November 26"; "Last 7 days · Nov 24 – 30"; "November 2026". The year only when it isn't this year. |
| H3 | P1 | **"Today" chip in the middle of a line** (F-006). It sits after the date text, so its x depends on the date's length ("November 3" vs "November 26"); C7 kept the line from reflowing but not the chip from sliding between days. | A fixed slot at the far right of the control row, the same in Day, Week, Month; reserved (hidden) on the current period. |
| H4 | P2 | **Related controls are split**: "Today" (jump to now) is on row 2 left, ‹ › on row 3 right. | Put "Today" next to ‹ › so the period's three moves sit together under the thumb. |
| H5 | P2 | **Back after a period change shows a focus ring on the title** (F-008 note). `TopBar` focuses the `h1` after navigation; the `View` is keyed by period, so the tapped ‹ unmounts and Chrome treats the programmatic focus as keyboard focus → `:focus-visible` ring on a heading that can't be operated. | Keep the focus move (screen readers need it), drop the visible ring on the non-interactive heading (2.4.7 applies to operable components). |
| H6 | P2 | **Span menu is a 200 px dropdown on the left**, device menu a 220 px dropdown on the right: two patterns for one kind of choice, both over the hero (F-007). | Same pattern for both (see D1). |
| H7 | P2 | **"Custom range" opens a sheet from a dropdown**: two layers for one choice. | Keep (it needs dates); make it the last row of the span sheet. |
| H8 | P2 | **"in all"** (F-005) in the hero ("73h 40m in all"), its label, and `PeriodList` notes ("…in all"). Unclear which period; "a day" next to it is fine but could read as "on one day". | Name the period: "this week", "in the last 7 days", "this month", "in November", "in this period"; "a day on average". |
| H9 | P3 | At 130 % text the control row's three groups need 412 px; the long title (e.g. "Wednesday, December 30") has no room to share with anything. | Title alone on its row (it is), controls never share a row with text. |

### Area B · Device menu

| ID | Sev | Finding | Fix |
|---|---|---|---|
| D1 | P1 | **Too narrow** (F-007): 220 px, so a 14-character name wraps and its time breaks over two lines ("3h / 15m"); the 49-character name wraps 3 lines; with 10 devices the list scrolls inside a 360 px box. | A bottom sheet: 56 px rows, icon, full name (2 lines max), time right-aligned, tabular, `nowrap`, check on the selected row, "All devices" first. |
| D2 | P1 | **Back leaves the page** while the device or span menu is open (neither uses `useBackCloses`); only an outside tap or Esc closes them. | Sheets via the kit `Dialog` (Back closes). |
| D3 | P1 | **Opens over the hero**, down from the top of the screen: the thumb has to travel to the top, then read a list drawn over the numbers it's choosing between. | Sheet from the bottom edge, over a scrim. |
| D4 | P2 | **The chip changes width** with the selection ("All" → "Phone 2" → a long name), and a long name would push the row. | Fixed chip width: icon + "All"/short name, ellipsis, same box. |
| D5 | P2 | Selected row only tinted, no check: on the Midnight and Mono accents the tint is close to the menu surface. | Check mark at the trailing edge, tint kept. |
| D6 | P3 | Times have no proportion: picking "the phone that ate my evening" means reading ten numbers. | A thin proportion bar per row (the sheet's earned addition; see shape.md). |

### Area C · Hero card

| ID | Sev | Finding | Fix |
|---|---|---|---|
| E1 | P1 | **Devices read as ratings** (F-008): Well spent / Neutral / Wasted and "💻 6h 34m 📱 1h 58m" flow in one wrapping legend; devices have no name and no colour link. | Separate the two: ratings legend under the bar; devices as their own group (variations). |
| E2 | P1 | **Height depends on the data** (F-008): 10 devices add two rows, and a value breaks inside itself ("6h / 34m"); the timeline under it moves between days (controls never move). | Fixed height: top 3 devices + "+N more" (opens the device sheet). |
| E3 | P2 | **"28m at the same time"** is an orphan line that belongs to the devices. | Move it into the device group. |
| E4 | P2 | **Week/Month sub line wraps**: "a day → same / vs the 7 days before" on two lines at 412 px. | Shorter: "a day on average · ↘ 14 % vs the 7 days before" with the trend on its own line only when needed; fixed two-line block. |
| E5 | P2 | **The swap link** "73h 40m in all ⇅": jargon, and the reorder icon reads as "sort". | "73h 40m this week" (F-005); keep the tap-to-swap, accessible name says what it shows. |
| E6 | P2 | **Trend missing → "· so far" starts with a dot** when yesterday is empty (worst case). | Join the parts with separators only between present parts. |
| E7 | P2 | Level names ("Habitual", "Dependent") label the person (C14, still open, owner's call). | Out of scope; stays in backlog. |
| E8 | P3 | Stars are 22 px outline glyphs: the day's verdict is the smallest thing in the card. | Keep this round (C1/D1 in opportunities.md). |

### Area D · Timeline

| ID | Sev | Finding | Fix |
|---|---|---|---|
| T1 | P1 | **No way to get to "now"** (F-004): the only button fits the whole day; after a pinch, finding the current minute is a pan. | Two-step toggle: centre on the latest activity (1 h window) ↔ whole day; icon shows the next step. |
| T2 | P2 | **The Rating chip** (F-003) uses the paint palette (= Appearance in Settings) and is a one-word on/off toggle: off doesn't say "coloured by app". | A labelled two-option control, "Apps · Rating", with an icon that means worth (see shape.md). |
| T3 | P2 | **Lanes have no names on phones** (`.who span { display: none }`): with Phone, Phone 2, Phone 3, Tablet the lanes are four identical icons. | Out of this round's scope (not in the owner's list); noted in backlog. |
| T4 | P2 | **Empty 48 px slot** at the zoom bar's left while not zoomed (the held fit button). | With T1 the button is always live (it always has a next step), so the slot is never dead. |
| T5 | P3 | The zoom bar's held button jumps in with no motion while the view snaps on tap; with T1 the change should animate (reduced motion: jump). | Animate the view with the same easing as pinch frames. |

### Area E · App detail (sheet from "Where your time went" and the timeline)

| ID | Sev | Finding | Fix |
|---|---|---|---|
| P1 | P1 | **Only today's numbers** (F-009): time, % share, category, Block, device pills, titles. No when (no per-app timeline), no history (7/30 days), no sessions, no limit. "Is this app a problem for me?" can't be answered here. | A full-height sheet built on what only Gatekeeper has (variations). |
| P2 | P1 | **Rating colours colour text**: the cat pill writes "Good" in green, "Bad" in orange (`.worth` style colour). Breaks the product rule. | Dot carries the colour; the word stays on-surface-variant. |
| P3 | P1 | **A sheet over a sheet with Save**: tapping the category pill opens `SortDialog` (Cancel / Save) on top of the item sheet; the kit itself logs it as an error on phones. | Rate in place (the pill opens the seven steps inline in the same sheet; auto-save). |
| P4 | P2 | **"14 % of the day"** is the share of the tracked time, not of the day. | "14 % of your screen time today". |
| P5 | P2 | **"Count in the background: Off / Visible / Running"** (PC apps) sits above the content: a technical setting before the answer. | Move it down to the settings part of the sheet (with limit and block). |
| P6 | P2 | **Devices as pills** that wrap: not comparable at a glance. | Bars, one per device. |
| P7 | P2 | **Half-height sheet** over a list: the titles list scrolls in a small window. | Full height (90 dvh), one scrolling page. |
| P8 | P3 | Block is a dropdown inside the sheet; fine on its own, but it sits next to the category pill as if equal. | Group with the limit (actions together). |

## What's working
1. The lane-per-machine timeline with overlaps resolved, now fast to pinch (round 1).
2. "Where your time went" opens the item right where you tapped, with real content (titles, pages, channels).
3. The skeletons hold their boxes; the page doesn't jump when data loads (the hero's own height is the exception, E2).

## Persona red flags
- **Casey (one-handed, distracted, phone):** device and span menus at the top of the screen, opening downwards over the hero; Back exits the page instead of closing them; the Today chip is on a different row from ‹ ›.
- **Sam (screen reader):** the Rating chip announces "Rating, toggle button, not pressed" with no hint of what "not pressed" colours by; the hero's device times are icons + numbers with no names; the swap link says "in all".
- **Alex (power user):** to see whether an app is a habit, leaves the sheet and steps through days one by one.
- **The owner in a weak moment (PRODUCT.md):** opens an app's sheet to understand a slip and gets "14 % of the day" and a coloured "Bad"; nothing says when it usually happens.

## Questions to consider
- Should the period's verdict (stars) lead the hero instead of the total? (Not this round; variation 3 tests a tile layout.)
- Does a partner need the app sheet's history at all, or only today's?

Run notes: target `web/src/pages/Dashboard.tsx` + `activity/*`; single context (owner's no-subagent rule); detector 0
findings over 6 files; browser overlay not run (needs the faked backend), screenshots used instead; no snapshot
persisted (the owner asked for this file); questions deferred to the one `AskUserQuestion` call at the start of shape
(owner's process).

# Dashboard: phone vs desktop delta

Inventory from the harness (`tools/screens/mobile.py` 412/360 light and dark, `tools/screens/sweep.py` 900/1280/1440/1920
light and dark; synthetic account). Both sides share `Dashboard.tsx`, `Hero`, `Timeline`, `Where`, `BlockedCard`,
`Reward`; the phone branches on `useNarrow()` (≤ 860 px). The owner's rule for this sweep: the PC app exists and is
updated, not rebuilt; desktop-only features stay (hover-to-locate, the Block menu, "Count in the background", the
Weeks/Months list, the − / + zoom and wheel zoom, the custom range popover) and may only be improved.

Verdicts: **Port** (desktop lacks it; build a desktop form), **Already there**, **Does not apply** (with why),
**Desktop opportunity** (only where it earns its place), **Fix** (design-language or logic inconsistency).

| # | Topic | Phone has (or decided) | Desktop has | Verdict |
| --- | --- | --- | --- | --- |
| 1 | App detail: numbers | Total "today", "Most Saturdays: 32m by this time" (≥ 3 same weekdays), tiles Average session · Longest session · Peak hours (F-009) | Name, "1h 8m · 14% of the day" only | **Port**: usual line under the head, three tiles in the right pane |
| 2 | App detail: limit | Limit meter "Limit 1h a day · 42m left" → its profile; "Blocked by X"; "Add a limit for X"; "Blocked N times in the last 7 days" | Block menu (add to a profile / new profile) | **Port** the limit row and block count; keep the Block menu (desktop feature) |
| 3 | App detail: history | One chart card: Today · 7 days · 30 days · Pattern; a tapped bar shows that day, Open goes there | Nothing | **Port** 7 days · 30 days · Pattern; hover shows the day, click opens it (pointer form of the phone's tap + Open) |
| 4 | App detail: "Today" tab (the app's own timeline) | Yes, a phone sheet covers the page's timeline | The page's timeline already dims everything but the picked app, in view beside the pane | **Does not apply**: on the PC the real timeline is already filtered to the app |
| 5 | App detail: devices | "Devices" section with bars when > 1 | Device pills in the meta row | **Already there** (desktop form) |
| 6 | App detail: inside, background | Inside list; "Count in the background" for Windows apps | Same, plus hover-to-locate on the timeline | **Already there** |
| 7 | Changing an app's category | Tap the category chip: the sheet turns into the list (how its category is rated, every category, New category); auto-save; Back returns | A pop-up dialog with **Cancel / Save** | **Port**: the pane turns into the category step in place, auto-save, Back / Esc returns. Removes a Save button and a pop-up for a core flow |
| 8 | Rating word colour | Category chip: dot coloured, word "Good" in plain text (rating colours never colour text) | Word in the rating colour (detail pill, category detail line, sort list) | **Fix** |
| 9 | "Today" chip | Says "Today" in Day, Week and Month (owner's answer, r2); aria-label says where it goes | "Last 7 days" / "This month" / "Today" | **Fix**: "Today" everywhere, same aria-label |
| 10 | Zoom to now | One button: now (1 h around the last activity) ↔ whole day, animated (F-004) | − / + and wheel only; the button is hidden | **Port**: the same button beside − / + |
| 11 | Colour by rating | One filter chip "Rating" with the thumbs icon (no room for two options at 360 px) | Apps · Rating segmented control | **Already there** (desktop has the room; same meaning, same word) |
| 12 | Period controls | Period sheet Day/Week/Month/Custom range; device sheet with share bars, busiest first | Segmented Day/Week/Month/Custom; device dropdown, in device order, no share bars | **Port** the order (busiest first) and share bars into the dropdown; segmented stays (desktop form) |
| 13 | Period header | Title names the period once; grey dates on the current period | Title + sub line + chip | **Already there**; at 900 px the sub line wraps ("Monday, November / 30") and pushes the controls: **Fix** |
| 14 | Hero | Same component: total, trend, stars, split, legend, devices, "at the same time", swap total ↔ a day | Same | **Already there** |
| 15 | Hero copy (F-005) | "a day on average", "in the last 7 days", "this month", "in October"; no "in all" | Same strings (shared `totalWord`) | **Already there** |
| 16 | Week | Tabs Timeline · Days; Days list with stars and rating strip | Day by day strips (every day visible) + Weeks list | **Already there** (desktop shows both at once) |
| 17 | Month | Tabs Calendar · Weeks · Days | Calendar + Months list | **Does not apply**: the calendar's rows are the weeks and its cells the days, all visible at once on a PC |
| 18 | Where: order | A labelled button "Most time" / "Latest first" | Icon button, a "Latest first" note, tooltip says "tap" | **Fix** copy: same words as the phone; no "tap" on a PC |
| 19 | Where: search, Apps/Categories, filter chip from a rating cell | Same | Same | **Already there** |
| 20 | Category detail | Sheet with the category's apps | Right pane, Edit → Categories | **Already there** (rating word colour: row 8) |
| 21 | Reward moment (sealed stars) | `SealedStars` the first time a finished 3+ star day is seen | Same component | **Already there** |
| 22 | Blocked card | Same component | Same | **Already there** |
| 23 | Empty, no devices, error | "Nothing yet today" / "Nothing tracked" / "No devices yet" + Get Gatekeeper | Same | **Already there** |
| 24 | Loading | Skeletons at the hero's height | Two skeleton blocks (156, 220) | **Already there**; check nothing moves (verify) |
| 25 | Partner's days | Top bar "Sam's day", Back, "Shares: …" | Breadcrumb bar Partners › Sam, "Shares: …" | **Already there** (desktop form) |
| 26 | Narrow window (900–1000 px) | n/a | 272 px sidebar leaves 628 px; the right pane drops **below** a long list, far from the click | **Desktop opportunity**: a navigation rail under 1100 px (M3 rail: icon over label, filled when active), and the pane stays beside the list while the card is ≥ 720 px wide (container query) |
| 27 | Keyboard | n/a | Every control is a button; no shortcuts | **Desktop opportunity**: ← / → for the period before / after, T for today, shown in the arrows' tooltips; Esc leaves the category step |
| 28 | Haptics, pinch and swipe on the timeline, the navigation bar, page slide motion, bottom sheets as such, 48 px hit areas | Phone | — | **Does not apply**: touch-only or phone shell; the PC has wheel zoom, the zoom bar, hover and 32 px+ pointer targets |
| 29 | Strict lock on category changes | Tries, the database refuses, toast "Strict Mode is locked. Unlock it to change categories." (`useStrict`) | Same idea with `useLock` | **Fix**: one action hook for both (the phone's `useSheetActions`), `useLock` for the words |

Logic and rules compared: ratings, stars, worth split, overlaps and sessions come from `shared/` and `activity/appData.ts`
on both sides (one code path). The usual-weekday rule (median of ≥ 3 same weekdays of the last 5 weeks, by this time
of day for today) and the session rule (pieces < 90 s apart on one device) are the phone's, reused, not re-derived.

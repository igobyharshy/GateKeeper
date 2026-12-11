# Mobile Dashboard and Timeline: user flows (round 1)

Phone only (412 px, the Android WebView in embed mode). Read from the code on `main` at 28c4ec2
(`web/src/pages/Dashboard.tsx`, `web/src/activity/{Timeline,Where,Blocked,DeviceMenu}.tsx`) and from
screenshots of the synthetic account (`tools/screens`).

## What exists today (map)

- **Routes**: `/` (today), `/day/:key`, `/week[/:last-day]` (the 7 days ending on a date), `/month[/:yyyy-mm]`,
  `/range/:from/:to` (up to 92 days). A partner's view is the same page under `/partners/:id/...`.
- **Android host**: the app shows the web dashboard in a WebView (`app/.../ui/screens/Dashboard.kt`) with
  `?embed=android`. Bridge `GatekeeperAndroid`: `setSession`, `setTheme`, `open`, `info`, `syncNow`.
  **No `haptic` method**: `web/src/ui/haptic.ts` calls `GatekeeperAndroid.haptic(kind)` but does nothing today.
  The WebView disables page zoom, so the timeline's pinch is the page's own gesture.
- **Page, top to bottom (phone)**: top bar (period name), sub line (date + "Today" jump chip), control row
  (Day/Week/Month/Custom menu, device menu, back/forward arrows), Hero card (total, trend, stars, level,
  Well spent / Neutral / Wasted split, per-device time, "at the same time"), the period card (Timeline /
  Day by day / Calendar), on week and month a "Weeks" / "Months" list card, "Where your time went"
  (Apps / Categories, sort, search; tap opens a sheet), "Blocked" (only when something was blocked).

## Flows that start on or pass through the Dashboard

Each: **goal** · **steps today** · **what gets in the way**.

### F1. Open the app and see how today is going
- Goal: in one glance, "am I OK today?"
- Steps: open app → Dashboard tab (default) → read Hero: total, trend vs yesterday, stars, split.
- In the way: the Hero answers "how much" first and "how well" second (stars are small, top right, no label);
  the trend arrow uses green for "down" without saying whether that's good; "so far" is faint; a day with
  stars rising gives no response at all (the stars only inform); the level chip shows only on week/month.

### F2. Check stars (what they mean, why this many)
- Goal: understand the stars and what would earn another.
- Steps: none on a phone. The explanation is a `data-tip` (hover tooltip) on `.hero-score`: never shown on touch.
- In the way: no way to learn what the stars are from the phone; nothing says how far the next star is.

### F3. Tap a star level / level name
- Goal: see what "Habitual" means and how to move up.
- Steps: none; the level chip is not a button and its tooltip never shows on touch.
- In the way: dead end. Level names ("Addicted", "Obsessed") read as labels on the person, close to shame.

### F4. Change day (back / forward / today)
- Steps: arrows in the control row (‹ ›), or "Today" chip in the sub line when not on today.
- In the way: the "Today" chip appears and disappears in the sub line (controls move); the arrows sit on the
  far right, away from the thumb's natural left-to-right reading of the title; no swipe (fine: no hidden gestures).

### F5. Change span (Day / Week / Month / Custom)
- Steps: tap the span menu → menu opens under it → pick.
- In the way: the menu is a dropdown, fine; "Custom range" opens a sheet with two date inputs and Apply (the
  only Apply-style button on the page; acceptable because it commits a range, not a setting).

### F6. Change week / month
- Steps: Week span → arrows (7 days back/forward) or tap a row in the "Weeks" card below the strips.
- In the way: the Weeks card is a separate card far below; past weeks with no data show as "No data" rows;
  the newest week is called "Last 7 days" in one place and "Nov 24 – Nov 30" in another.

### F7. Switch views inside the period card
- Steps: Day: Timeline, Apps / Rating colour toggle. Week: Day by day strips (Apps / Rating). Month: Calendar.
- In the way: **no list view anywhere**. A week can only be read as strips; a month only as a calendar. The
  owner wants (a) a list of weeks, and opening a week to give a list of its days, and (b) a day-by-day list with
  stars, total and categories, toggled from inside the timeline card.

### F8. Zoom the timeline (pinch in / out, zoom bar)
- Steps: pinch on the lanes; or drag the zoom bar's handles; or the − / + buttons (desktop only show).
- In the way: **pinch-out is laggy** (measured in critique.md); the zoom bar handles are 16 px visuals with no
  enlarged hit area; there is no visible "fit" button on phone (double-tap the thumb = hidden gesture).

### F9. Pan the timeline
- Steps: swipe sideways on the lanes (a vertical swipe scrolls the page).
- In the way: same per-move React re-render as pinch, so panning also stutters on long days.

### F10. Open an app from the timeline
- Steps: tap a block → the app opens in a sheet (via `Where`'s selected state).
- In the way: blocks can be 2 px wide at full-day zoom: the target is far below 44 px; on phones a mis-tap opens the
  wrong app.

### F11. Open an app from "Where your time went"
- Steps: scroll → tap row → sheet with details (category, block, titles / channels).
- In the way: rows are fine (48 px); first 12 then "N more".

### F12. Open a day (from week strips, month calendar, weeks list)
- Steps: tap a day's strip row / calendar cell → `/day/:key`.
- In the way: going back returns to the week but the week's list position is lost (re-mount); calendar cells wrap
  "11h 26m" onto two lines at 412 px.

### F13. Search
- Steps: search icon in "Where your time went" → field opens → type → matching items with total time.
- In the way: works; the field replaces the header tools row (no jump of the list).

### F14. Sort
- Steps: sort icon → toggles Most time / Latest first; a "Latest first" note appears.
- In the way: **the sort and search icons sit on their own row, indented, under the title and Apps / Categories**
  (the header wraps), not aligned with the list or the title; the sort icon gives no hint of the current order
  until a note appears (which pushes the list down: controls move).

### F15. Apps / Categories in "Where your time went"
- Steps: segmented control in the card header.
- In the way: it wraps the header onto two lines; the categories tree has 48 px toggles but nested indents shrink names.

### F16. See Blocked
- Steps: scroll to the bottom → "Blocked" card (only when something was blocked).
- In the way: shown in error red as if each block were a failure; it is the last thing on a long page; a block is a
  win (the rule worked) and nothing says so.

### F17. Pick a device
- Steps: device menu (All / each computer or phone).
- In the way: fine. The chosen device does not carry over when changing day (state resets on remount).

### F18. Open a partner's view
- Steps: Partners tab → a person → their days → same dashboard under `/partners/:id`, read-only, with a Back bar.
- In the way: the partner title line ("Sam's day" + period in the sub line) duplicates the period; masking hides
  sections silently (fine, server-side).

### F19. Custom range
- Steps: span menu → Custom range → sheet → chips (14 / 30 / 90 days) or dates → Apply.
- In the way: up to 14 days shows strips, longer a calendar; no list.

## Flows that are missing but should exist

| # | Flow | Goal | Why it matters |
|---|------|------|----------------|
| M1 | **List of weeks → a week's days → a day** | See my weeks overall, then the days inside one | Owner's item 3; today the only "list" is the Weeks card and a week only shows strips |
| M2 | **Day-by-day list with stars, total and categories**, toggled inside the timeline card | Compare days at a glance | Owner's item 4 |
| M3 | **Learn what the stars mean on a phone** | Understand the score without a hover tooltip | Every star explanation is a tooltip today |
| M4 | **Feel a good day** (a calm, earned moment when a day is sealed with stars) | Reward living well | Owner's item 1; nothing responds to good behaviour |
| M5 | **See a block as a win** | Reframe blocks as the rule working | Blocked card is red, at the bottom |
| M6 | **Weekly recap** (last week, one card, on Monday) | Reflect without digging | Needs a week summary; no notification pull |
| M7 | **Fit the timeline to the day** with a visible control on phone | Undo a zoom | Double-tap on the zoom thumb is a hidden gesture |
| M8 | **Compare two weeks/days** side by side | See progress | Only the trend % exists |
| M9 | **Goals** ("under 2 h wasted") | Aim, not just measure | Needs data model (see opportunities.md) |

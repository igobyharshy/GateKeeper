# Dashboard (desktop): shape

Discovery: one question round at the start of the job (the owner's answers): **the app detail goes in the existing
right pane**; **desktop-only features stay and may only be improved**; no demo mode. Everything else is inferred from
the phone's decisions (`docs/work/dashboard-r2/shape.md`) and marked as such. One design per screen.

## Job and audience
One person at their PC, often mid-task, glancing at "how is today going, and is this app a problem?". Operate mode:
precision and restraint, patterns they already know. The phone answered these questions in a sheet; the PC answers them
in the panes it already has, side by side with the timeline that shows *when*.

## Layout (unchanged topology, richer content)
Header (title, date line, Today chip | period segmented, devices, ‹ ›) → Hero → Timeline / Day by day / Calendar →
Weeks / Months list → **Where your time went: list | detail pane** → Blocked. Nothing is added above the fold; the
new content lives in the pane, which has the room.

### The app pane (rows 1–8 of the delta), top to bottom
1. **Head** (kept): app mark 44, name, "1h 8m · 14% of the day", Open site (sites).
2. **Usual line** (new, Day only): "Most Saturdays: 32m by this time" (the phone's words and rule), body-m, under the head.
3. **Meta row** (kept): category pill (dot + name › name + worth word in plain text, **chevron**: it changes in place),
   Block menu, device pills.
4. **Tiles** (new): Average session · Longest session · Peak hours, three equal filled tiles (the phone's `.ad-tiles`,
   desktop density: label-m over title-m numbers).
5. **Limit row** (new): the phone's Limit (meter + "From X" → profile; "Blocked by X" → profile; "Add a limit for X"),
   and "Blocked N times in the last 7 days". Hidden when none applies (as on the phone).
6. **History card** (new): a segmented "7 days · 30 days · Pattern" over one chart of fixed height. Bars: hover shows the
   day's card ("Sat, Nov 28 · 32m · 3 sessions"), click opens that day; the selected period's day is marked. Thirty bars
   are each a button too (8 px+ wide at 520 px; pointer, not finger). Pattern: 24 hourly bars and "Mostly 11 PM – 2 AM".
   No "Today" tab: the page's own timeline sits right above, already narrowed to the picked app.
7. **Count in the background** (kept), then **Inside** (kept, with hover-to-locate).

Partner's pane: head, usual, tiles, history, inside (what their scope allows); no category change, Block, limit or
background (read-only, as on the phone).

### Changing the category (row 7): in place, auto-save
Click the pill → the pane's body becomes the phone's category step: a header row "← Category" (Back, Esc), then "How
<category> is rated" (the seven-step picker, saves on click), then every category as a radio list (click = move, toast
"<app> → <category>", back to the app), "Not sorted" when it is, and "New category" → name field + rating picker
(picking the rating creates it and moves the app). No dialog, no Save, no Cancel. Focus goes to the step's header and
returns to the pill on Back. Strict locked: the database refuses; the toast says "Strict Mode is locked. Unlock it to
change categories." (the phone's words; one action hook).

## Smaller ports and fixes
- **Today chip**: "Today" in Day, Week and Month; aria-label "Today: the last 7 days" / "Today: this month" (phone).
- **Zoom to now**: the phone's button in the zoom bar's gutter, before − and +; same icon logic (clock = go to now,
  fit = whole day), same names, same 300 ms ease, reduced motion = instant.
- **Device dropdown**: busiest first after "All devices", a 2 px share bar under each name (the phone's PickRow content,
  menu density). Fixed button width is not needed on a PC (the segmented control sits left of it, nothing to its right moves).
- **Rating word colour**: never on text; the dot carries the colour.
- **Copy**: "Order: most time first" / "Order: latest first" (tooltips and names, no "tap"); the rating cell tip
  "Show only what was well spent" style → keep the existing "From your category ratings" line without "Click".

## Desktop opportunities (earn their place)
- **Navigation rail under 1100 px** (app-wide, built now because every area verifies at 900 px): 80 px rail, icon over
  label (label-m), the active item's icon filled inside the indicator pill, Strict Mode as an icon with its state in the
  tooltip, Settings at the bottom. Above 1100 px the 272 px sidebar is unchanged.
- **The pane stays beside the list** while the card is ≥ 720 px wide (container query), so a click changes what is next
  to it; below that it stacks as today.
- **Keyboard**: ← / → step the period, T goes to today, when focus is not in a field; the arrow buttons' tooltips say so.
  Esc leaves the category step.

## States and ranges
Normal (2 machines + browser), worst (`fixture_worst.py`: 10 machines, 49-character device names, 66-character app
names). App with < 3 same weekdays: no usual line. App with one session: tiles still three. No limit: no row. Loading:
the pane keeps the head and shows one skeleton at the new content's height (no jump when it lands). Empty day: the
page's "Nothing tracked" (unchanged). Dark, 12 accents, reduced motion.

## Constraints
Tokens and kit only; reuse `AppSheet` pieces (export them, don't copy); new desktop CSS in `styles/desktop.css` inside
`@media (min-width: 861px)` so phones can't change. 32 px minimum pointer targets, visible hover and focus.

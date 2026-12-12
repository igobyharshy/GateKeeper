# Phone Dashboard, round 2: shaped plan

From `critique.md` (this folder) and the owner's findings F-001…F-009. Phone only (`max-width: 860px`); the
desktop layouts stay byte-for-byte the same in what they render. Web only. Visual world: the incumbent plain
Material 3 (tokens.css, kit.tsx); this is refinement, not a new world.

Owner's answers (one AskUserQuestion at the start): **2-row header with a short date and a right-hand slot**;
**the jump-back chip says "Today" in Day, Week and Month**. Defaults kept: the "now" zoom window is 1 hour, the app
detail is a full-height sheet, first version = items 1–8, no "hide from stats".

Mode: Operate. Precision and restraint; patterns the person already knows win.

---

## Group A · Header and controls (built directly, one commit per finding)

**Job.** In one glance from the top: which period am I looking at, and how do I get to another one, with the
thumb, without anything moving.

### F-001 + F-006 · Header in two rows
- **Row 1 = the top app bar**: the title names the period once (left), and a **fixed slot at the far right** of the
  same row holds either the **"Today" chip** (any other period) or, on the current period, **the date in grey**
  (body-m, on-surface-variant), so the date stays visible on today without a row of its own.
  - Titles: Day "Today" / "Yesterday" / "Wed, Dec 30" (", 2025" only for another year). Week "Last 7 days" /
    "Nov 10 – 16". Month "This month" / "October" (year only if not this year). Custom "Nov 1 – 14".
  - Grey date on the current period: Day "Mon, Nov 30", Week "Nov 24 – 30", Month "November". Never repeats the title.
  - Measured (Roboto 22 px): "Wed, Dec 30, 2025" is 180 px, 234 px at 130 %; with the 73 px chip that's ≤ 344 px,
    inside a 360 px phone. The full weekday form needs 327 px alone, which is why the title is short.
- **Row 2 = the control row**, unchanged in order: `Day ▾` left, `▣ All ▾` and `‹ ›` right.
- The `dash-sub` line goes on phones. The hero rises by the line plus its gap (≈ 36 px).
- The chip slot has a fixed minimum width (the chip's), right-aligned; the title truncates before it would ever
  touch it. Stepping back to the current period swaps chip ↔ grey date in place: nothing else moves.
- Partner view: row 1 is "Sam's day" with Back (unchanged); the slot sits at the right of the partner line.
- Desktop keeps its title + sub line + chip exactly.
- **H5 (focus ring)**: the top bar's heading keeps receiving focus after navigation (screen readers), but a
  non-interactive heading draws no ring (`.tb-title:focus-visible` outline removed; the title *button* variant keeps
  its own ring). Done with F-008's commit note, as the owner raised it there.

### F-003 · Colour by rating
- **Decision: keep one M3 filter chip, with a new icon**: `MdOutlineThumbsUpDown` ("worth": up or down), label
  "Rating". On = tonal with a check (M3 filter chip), off = outlined with the thumbs icon. Accessible name
  "Colour by rating", `aria-pressed`.
- Why not a two-option "Apps | Rating" control: measured, it needs 126 px (147 px at 130 %); the month card's tab row
  (Calendar · Weeks · Days, 208 px) plus it is 334 px against 308 px available at 360 px, so it would need a row of its
  own in week/month cards (needless height) or differ between Day and Month (inconsistent). The chip fits every
  card head at 360 px and 130 %, and the timeline's colours show the state the moment it's tapped.
- Why thumbs: says "worth" without stars (the stars sit above) or faces (no shaming), and is not the palette used by
  Appearance in Settings.

### F-004 · The zoom bar's button: now ↔ whole day
- One button at the zoom bar's left (phones only; computers keep − / +). Two steps:
  1. From any state that isn't "centred on now": animate to a **1-hour window** (`NOW_WINDOW = 60 min`, one
     constant) centred on the latest activity: today = now; a past day = the end of its last activity.
  2. While centred on now: the whole day (today's behaviour: fit what happened).
  3. Pinch or pan away → the next tap centres on now again.
- Icon = what the next tap does: `schedule` (a clock: "go to now") or `fit` (whole day). Accessible name changes
  with it: "Zoom to now" / "Zoom to the last activity" (past day) / "Show the whole day".
- The button is always live, so the zoom bar's left slot is never a dead 48 px (T4). 28 px visual, 48 px hit area.
- Motion: the view eases between windows in 300 ms with `--ease` (transform-free: the same per-frame `place()` the
  pinch uses). Reduced motion: the end state at once. An animation in flight stops the moment a finger lands.

### F-005 · Name the period instead of "in all"
- Hero swap and its label: Week "in the last 7 days" (current) / "in these 7 days" (a past 7-day period: "this
  week" would read as the current one); Month "this month" / "in October"; custom "in this period".
- The hero's per-day line says **"a day on average"** (the headline, where the precision matters). List rows keep
  "a day" (their width is fixed and the row is labelled).
- `PeriodList` notes: calendar weeks "this week" / "that week", a cut week "in these N days", months "this month" /
  "in October". No total anywhere says "all".

### F-007 · Device filter (and Day/Week/Month) as bottom sheets
- `All ▾` opens a **bottom sheet "Devices"**: "All devices" first, then each computer or phone, most time first.
  Rows 56 px: device icon, full name (up to 2 lines, then ellipsis), the time right-aligned, tabular, `nowrap`, a
  check on the selected row. Under each device's name a **2 px proportion bar** (its share of the period) — the one
  addition: with 10 devices it finds "the one that ate the evening" without reading ten numbers, and costs no
  height. Tap = choose and close. Back, scrim or drag closes.
- The closed chip has **one fixed width** (icon + "All" or the device's short name, ellipsis inside), so choosing
  never changes its size.
- `Day ▾` opens the same kind of sheet "Period": Day, Week, Month, Custom range, 56 px rows with icon and check.
  Custom range becomes the sheet's second view (Back returns to the list), not a second sheet.
- Computers keep their dropdowns.

---

## Group B · Hero card (F-008): three variations

**Job.** "How is today going?" in one look: how much, how well, and — when there's more than one device — where.
**Rule for all three:** the card's height is fixed whatever the data (1 device or 10, trend or none, day or week);
devices show the top 3 and "+N more", which opens the F-007 device sheet. Ratings legend and devices are never in
one flow. "at the same time" belongs to the devices. Rating colours never colour text.

1. **Two sections** — total, trend, stars; the split bar; the three rating cells on one row; a hairline; **"By
   device"** with three rows (icon, name, a thin proportion bar, time) and a footer line "+N more · 28m at the same
   time". The most explicit; the tallest (fixed at the 3-row height).
2. **A switch inside the card** — a small segmented control **Rating | Devices** under the number; the bar and legend
   swap in place at one fixed height. Devices view: the bar split by device (top 3 + others), legend top 3, then
   "+N more · at the same time". Categories doesn't earn a third segment: "Where your time went" already has it.
   Shortest card; one tap to see devices (it remembers the choice).
3. **Number tiles** — three equal columns, Well spent / Neutral / Wasted: value large (title-l), label small with
   its colour dot; the split bar above them. Devices become **one tappable line**: icons and times of the top 3,
   "+N" and a chevron, opening the device sheet (which also says "at the same time"). Calm and scannable.
   (Considered as a 4th: "verdict first" — stars large with one sentence. Not built: it changes what the most-seen
   card leads with, which is the owner's open question, not this finding.)

Each also carries the focus fix (H5) because it ships on the same page.

---

## Group C · App detail (F-009): three variations

**Job.** "Is this app a problem for me, and when?" — and do something about it (rate, limit, block) in place.
Built on what only Gatekeeper has: ratings and stars, the per-app timeline with overlaps resolved, titles and
pages, the per-device split, profiles, limits and blocks. No global averages, no ads counter, no smoothed lines,
no floating button, no "hide from stats".

**Content (items 1–8), definitions:**
1. Header: icon, name, category pill (colour dot + category + worth word, word not coloured). Tapping the pill opens
   the seven rating steps **inline in the same sheet** (auto-save; no second sheet, no Save).
2. Today: time in the period; "**20m more than a usual Saturday**" only with ≥ 3 earlier same weekdays tracked in
   the last 5 weeks (usual = their median); then sessions, average session, longest, first and last used.
   **Session** = a run of this app on one device whose pieces (after `shared/overlap.ts` resolves overlaps) are less
   than 90 s apart — the same rule the timeline uses to join blocks — so a session is exactly one timeline block.
3. This app's timeline for the day: the dashboard's `Timeline` with only this app's pieces (same lanes, zoom, now).
4. Last 7 / 30 days: one bar per day, today included; tap a bar → that day's dashboard.
5. **When you usually use it** (signature): 24 hourly bars, minutes per hour averaged over the last 30 days, and
   one line naming the busiest 3-hour stretch ("Mostly 11 PM – 2 AM"). Hours start at the day-start minute.
6. Inside the app: the existing titles / pages breakdown, unchanged.
7. By device: one bar per device.
8. Limit, inline: "Limit 1h a day · 42m left" with a meter; tap → the profile it comes from. None → "Add a limit".
   "Blocked 3 times this week" when there are blocks. A clean empty row slot is left for the future "floating
   timer" toggle (not rendered).
Partner view: what their scope allows (no titles without `titles`, no app names without `apps`; no rate, limit or
block actions — read-only).

**Three structures** (differ in structure and emphasis, not colour):
1. **One calm page** — a full-height sheet, everything in the order above, sections with small headers, no cards
   inside the sheet. Reads top to bottom like a report on one app.
2. **Compact top + one switch** — header and a dense today row (time, vs usual, sessions…) fixed at the top; under it
   a segmented **Today · 7 days · 30 days · Pattern** that swaps one chart area of fixed height (timeline / day bars /
   day bars / 24 h pattern); then inside, devices, limit. The shortest page; the chart is the focus.
3. **Cards, limit and pattern first** — action and habit before numbers: a Limit card (with blocks) first, the
   Pattern card second, then Today (time, usual, sessions, timeline), History, Inside, Devices. For someone who opens
   an app's sheet because they want to rein it in.

Items 9 (related apps) and 10 ("what if" in the rating flow) are not in the first version.

---

## States and ranges (every touched screen)
- Normal: 2–3 machines, 7 rated categories, a few hours a day. Worst: 10 machines, a 49-character device name, a
  66-character app name, an empty day, a phone-only day, 7 rating steps.
- Empty day: the page's "Nothing tracked" stays; the hero isn't drawn (unchanged).
- Loading: the skeletons keep the new heights (the hero's skeleton matches its fixed height).
- 130 % text, 360 / 412 / 600 px, light and dark, reduced motion.

## Constraints
- Tokens and kit only; no raw colours, sizes or one-off spacing. 44 px minimum targets (48 where the kit says).
- Variations live in hidden dev routes (`/dev/hero/1…3`, `/dev/app/1…3`) built on Vercel preview deployments and
  the dev server only, never in production (`import.meta.env.DEV || VITE_VERCEL_ENV === 'preview'`, as `f0dfa2b`).
  They render the real Dashboard with a fake lens (generic devices: "Computer", "Phone", "Phone 2"…), so the
  variation sits in its true context; `?fx=worst` switches to the worst case.
- No migrations; everything derived client-side from `usage_events` through `shared/overlap.ts`.

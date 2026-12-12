# Phone Dashboard round 2: shaped plan

From `critique.md` and the owner's findings F-001 … F-009. Phone only (≤ 860 px); desktop layouts stay as they are.
Defaults assumed (the owner's brief; no questions were needed, everything else could be inferred): the "now" zoom
window is 1 hour, the app detail is a full-height sheet, first version = items 1–8, no "hide from stats".

Mode: Operate. Inside the established world (plain Material 3, `tokens.css`, `kit.tsx`): ambition shows as precision
and calm, not as new visual language.

## Group A: header and controls (build directly)

**Job:** see which period you're on and change it with the thumb, without the page moving.

- **F-001 + F-006 · Header in two rows, not three.** Row 1 is the top bar: the period as the title ("Today",
  "Wed, Nov 25", "Last 7 days", "November") and, at its far right, the jump-back chip ("Today" / "Last 7 days" /
  "This month") in the bar's actions slot. The slot is always there; on the current period the chip is hidden but
  keeps its width (C7 holds). Row 2 is the control row: span · device · ‹ ›. The date line under the title goes: on
  a day the title is the date, on a week the timeline rows carry the dates, on a month the title is the month. A day
  in another year gets the year in the title ("Wed, Dec 30, 2025"), so no information is lost.
  Width check: longest title "Wed, Dec 30, 2025" + chip at 360 px and 130 % text fits on one line (verified in step 7).
- **F-003 · Rating chip.** Keep one filter chip (a "Colour by: Apps | Rating" segmented control does not fit next to
  three tabs at 360 px, and naming the default would be over-explaining). Icon: `MdOutlineThumbsUpDown`, which says
  "worth" (up or down), is not the palette of Appearance, and is neither the stars above nor a face.
  Accessible name: "Colour by rating", pressed or not.
- **F-004 · Zoom button, two steps.** Always visible at the zoom bar's left (no more hidden slot): from any view
  that is not centred on the latest activity, a tap animates to a 1 h window (`NOW_WINDOW`, one constant) centred on
  now (today) or on the end of the last activity (a past day); from there, a tap animates to the whole day (the
  current fit). Pinch or pan moves you off "now", so the next tap centres again. Icon shows the next tap:
  `MdOutlineMyLocation` ("Zoom to now" / "Zoom to the last activity"), `MdOutlineFitScreen` ("Show the whole day").
  Motion: 300 ms, the `--ease` curve, through the same view state pinch uses (lanes aren't re-rendered); reduced
  motion jumps. Phones only (desktop keeps − / + and its fit).
- **F-005 · Period words.** Hero swap: "this week" / "in the last 7 days" / "this month" / "in November" /
  "in this period"; the number's label "a day on average". Week rows in lists: "in the week"; month rows "in the
  month". Accessible names follow. "all" never names a total.
- **F-007 · Device and span choosers as bottom sheets.** Two matching sheets (kit `Dialog`, Back closes): rows
  ≥ 56 px. Devices: "All devices" first, then each device with its icon, full name (wraps to two lines, never cut),
  right-aligned time (tabular, `nowrap`), a thin proportion bar under the name, a check on the selected row.
  Chosen over a plain list: with 10 devices the bars show the shape at a glance without reading ten numbers.
  Span: Day / Week / Month / Custom range, same row anatomy (icon, name, check); Custom range replaces the sheet's
  content with the range step (one sheet at a time, `view`). Closed chips have a fixed width (the longest label),
  so picking a device never moves the arrows.
- **F-008 note · Focus ring on the title.** The top bar focuses its heading after navigation (for screen readers);
  the heading isn't a control, so it draws no ring.

## Group B: hero card, three variations (`/dev/hero/1…3`)

**Job:** in one glance, how much and how well; devices are a separate question. Rule for all: fixed height whatever
the data; top 3 devices and "+N more", which opens the F-007 device sheet; "at the same time" sits with the devices.

1. **Two sections.** Number, trend and stars; the rating bar with its legend (Well spent / Neutral / Wasted);
   a divider; "By device" with a small bar per device (name, bar, time) for the top 3, "+N more"; "at the same
   time" as the section's last line.
2. **A switch inside the card.** Under the number, a small segmented control "Rating | Devices" swaps the bar
   and legend in place, at one height. Categories left out: it would duplicate "Where your time went" just below.
3. **Number tiles.** Three equal columns (Well spent, Neutral, Wasted: value large, label small, a colour dot),
   then one tappable devices line ("3 devices · 50m at the same time ›") that opens the sheet.

A fourth idea was considered (stars and a sentence first, the total second: round 1's D1) and not built: it
changes what the card is about, which is beyond F-008's brief.

## Group C: app detail, three variations (`/dev/app/1…3`)

**Job:** "is this app taking more of me than usual, and when?" then act (rate, limit, block) in place.
Built on what only Gatekeeper has: ratings, the per-app timeline, overlaps resolved, titles and pages, the
per-device split, profiles and limits.

Content (items 1–8 of the brief): header (icon, name, category pill with its worth, tap rates in place); time and
"vs your usual <weekday>" (only with 3+ weeks of data), sessions, average and longest session, first and last
used; the app's timeline for the day (the dashboard's `Timeline`, filtered); last 7 / 30 days as bars (a bar opens
that day); when you usually use it (24 h over 30 days, "mostly 11 PM – 1 AM"); inside the app (the existing
titles / pages breakdown); by device as bars; the limit row ("Limit 1 h a day · 42 m left", progress, or "Add a
limit"; "Blocked N times this week"). A clean empty row is kept for the later "floating timer" toggle.

Definitions (all client-side, from `usage_events` through `shared/overlap.ts`):
- **Session**: a run of the app's resolved pieces (overlaps already counted once) with gaps under 90 s, the same
  rule the timeline uses to draw one block.
- **Usual**: the average of the same weekday over the past weeks that have data (needs 3 or more).
- **Pattern**: minutes per hour of day over the last 30 days, the busiest 2-hour stretch named.

Variations (structure and emphasis, not colour):
1. **One calm page.** Everything in the order above, each section a quiet heading and its content.
2. **Compact top + switch.** Header and hero, then a segmented "Today · 7 days · 30 days · Pattern" that swaps one
   chart area of fixed height; below it the inside-the-app list, devices and limit.
3. **Cards, limit and pattern first.** The limit card and the pattern card lead (what you can act on, and the
   signature idea), then today's numbers and timeline, history, inside the app, devices.

Partner view: the sheet shows only what the scope allows (no titles without `titles`, no per-device bars without
`devices`, no limit row and no rating action read-only).

## Constraints

Tokens and kit only; 44 px targets (48 where the kit says); rating colours never colour text; no Save buttons, no
hidden gestures; reduced motion respected; nothing on desktop changes. Dev pages: Vercel preview and dev server only,
never production (the `/dev/blocking` mechanism), fake generic data, normal and worst case on each page.

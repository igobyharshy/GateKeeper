# Desktop review: five rounds of critique → shape → polish

Scope: the Windows app and the dashboard at desktop widths (861 px and up, mouse and keyboard), the browser
extension popup, the browser block page and the Windows block, check and timer windows. Phones are out of
scope and must not change. Skills used: `impeccable` (critique, audit, shape, polish, layout, typeset,
visualize, craft floor, detector) and Leonxlnx `taste-skill` 2.6 (its *Dashboard* and *Interaction* rules:
start inside the task, pair answers with evidence, keep controls by results, restore focus and position,
keep native keys, no badges, eyebrows or card trios).

Method note: `⚠️ DEGRADED: single-context`. Impeccable wants its two assessments in isolated sub-agents; the
project's CLAUDE.md forbids sub-agents unless the owner asks, so Assessment A (design review) ran first in
this context and the detector (Assessment B: `impeccable detect` on the sources plus `detect --cdp` on the
live pages, fixture account) ran after it. Questions skipped: the owner fixed the scope (five rounds, all
flows) and is away.

---

## Round 1 critique: the whole desktop, before any change

Screens looked at (1440 × 900, light, synthetic account): Today, Day, Week, Month, Blocking, Profile editor
(behind the 10-second pause), Hide on YouTube, Strict Mode, Partners, Categories, every Settings section,
Login; extension popup (4 states) and block page (closed and lengths open, light and dark); Windows block,
check, pause and timer windows.

### Design specificity verdict

The product is specific (ratings, the timeline, partners), but the *desktop shell* is not: it is the
phone's Material 3 at phone density with more width. 56 px pill nav items, 40 px pill buttons with
checkmarks in every segmented control, 52 × 32 switches, tinted 16 px-radius blobs for every group, a
title that scrolls away with its controls, no keyboard model, no hover detail on any chart, and a title
bar that is the stock Windows frame above a lavender page. Nothing in it says "PC app".

### Heuristics (Nielsen, 0–4)

| # | Heuristic | Score | Key issue → next point |
|---|---|---|---|
| 1 | Visibility of system status | 3 | Sync and Strict state live only in the sidebar foot; the page header scrolls away (F4) |
| 2 | Match with the real world | 3 | "tap a profile" in a desktop popup (F21); phone verbs on PC |
| 3 | User control and freedom | 3 | No Back/Forward keys in the app window, no Esc out of sub-pages (F7) |
| 4 | Consistency and standards | 2 | Windows conventions absent: title bar, context menus, shortcuts, hover tooltips (F1, F6, F7, F8) |
| 5 | Error prevention | 3 | Fine: pause gate, cooldowns |
| 6 | Recognition rather than recall | 2 | Charts give no values on hover; the 7-day bars have no axis (F11, F12) |
| 7 | Flexibility and efficiency | 1 | No shortcuts at all, no search/jump, every edit is a page change (F7, F9, F15) |
| 8 | Aesthetic and minimalist design | 2 | Phone padding and pill sizes waste a third of the window (F2, F3, F5) |
| 9 | Error recovery | 3 | Snackbars with Undo exist |
| 10 | Help and documentation | 2 | No shortcut reference; tooltips are rare (F7) |
| **Total** | | **24/40** | **Acceptable, not desktop** |

### Findings

| ID | P | H | Where | What | Fix |
|---|---|---|---|---|---|
| F1 | P1 | 4 | Windows app frame | Stock title bar over a tinted app; the sidebar doesn't reach the top; wasted 32 px | Hidden title bar with the system caption buttons as an overlay coloured from the theme; the sidebar and header run to the top; a drag strip |
| F2 | P1 | 8 | Sidebar | 280 px drawer with 56 px pill items, 32 px logo, a 56 px Strict card: phone drawer | 240 px sidebar, 36 px items, 8 px radius, 18 px icons, compact Strict and health rows |
| F3 | P1 | 8 | Every control | 40 px pill buttons, 40 px segmented buttons with checkmarks, 52 × 32 switches, 40 px icon buttons | Desktop density (M3 density −2/−3 on fine pointers): 32 px buttons and segmented (no check), 36 × 20 switches, 32 px icon buttons, 36 px fields |
| F4 | P1 | 1 | Page header | Title and period controls scroll away; 64 px tall | A sticky 56 px toolbar per page with a hairline when scrolled |
| F5 | P2 | 8 | Cards | Every group is a tinted, 16-radius blob; nested blobs (detector: nested-cards on Categories) | Panes on the page surface with a 1 px outline-variant border, radius 12 outer / 8 inner, no nested tints |
| F6 | P2 | 4 | Lists | No hover state on many rows, kebab menus only, no right-click | Hover layer on every row; context menu = the row's kebab menu |
| F7 | P1 | 7 | Whole app | No keyboard model: no Ctrl+K, no page shortcuts, no ← → for periods, no `?` | Shortcuts: Ctrl+K jump/search, Ctrl+1–4 pages, Alt+← / → history, [ ] periods, D/W/M, `/` search, `?` reference |
| F8 | P2 | 4 | Tooltips | Icon buttons have tooltips without their shortcut | Tooltips name the action and its key |
| F9 | P1 | 7 | Blocking | Profile list → full-page editor → back: phone navigation | List + detail panes: the list stays, the editor edits inline on the right |
| F10 | P2 | 8 | Dashboard hero | 56 px number and a giant rating bar dominate; legend chips scattered | Tighter hero row: number, change, stars; bar and legend in one row |
| F11 | P1 | 6 | App pane, 7/30-day bars | No y-axis, no gridlines, no values, no average | Hour gridlines with labels, the average as a dashed line, value on hover and focus, today marked |
| F12 | P2 | 6 | Timeline, Day-by-day | Segments give no name/time on hover | Hover card: app, from–to, minutes |
| F13 | P2 | 8 | Week "Weeks" list | Rows 56 px tall, stars and bars float with huge gaps | A dense table: week, rating, average, bar, total, aligned columns |
| F14 | P2 | 4 | Scrollbars, selection, focus | Browser defaults | Themed thin scrollbars, selection colour, 2 px focus ring on desktop |
| F15 | P2 | 7 | Settings | List + detail exists but rows are 64 px two-line phone rows | 40 px single-line rows with the value right-aligned |
| F16 | P2 | 8 | Strict page | Phone layout; tiny 11 px text (detector) | Desktop form layout: label column + control column |
| F17 | P3 | 4 | Headings | h1 → h3 skips (detector: Strict, Settings) | Correct heading levels |
| F18 | P1 | 4 | Browser block page | A phone column centred in a 1100 px tab; three tinted pills; 56 px buttons | Desktop block page: left-aligned panel, a definition list (Profile / Matched / When), 36 px buttons, Esc and Alt+← go back |
| F19 | P1 | 4 | Windows block window | Phone screen in a 440 px window: 48 px type, 80 px buttons, huge icon tile | Compact dialog: 20 px title, definition list, 36 px buttons, Enter/Esc |
| F20 | P2 | 4 | Extension popup | 56 px rows, pill buttons, "tap a profile", rounded blob groups | Menu-density rows (40 px), compact footer with icon buttons, "click" wording, hover states |
| F21 | P3 | 2 | Extension popup | "tap" on a mouse device | "Block from this page" + a plain hint |
| F22 | P2 | 7 | Profile editor | Behind a full-screen pause page with an ✕ in the corner | The pause sits in the editor pane, not over the whole window |

Detector (Assessment B): sources: 6 findings, all false or accepted (Roboto is the brief; two M3 spring
check animations; a 3 px tab indicator on the phone's tabs). Live pages (`--cdp`, 1440 px): side-tab on the
segmented controls' dividers (false positive), `tiny-text` 11 px on Strict (true, F16), skipped headings on
Strict and Settings (true, F17), nested cards on Categories (true, F5).

Persona red flags: **Alex (power user)** cannot do anything without the mouse; every profile edit is a page
change and back. **Sam (in a weak moment)** on a block page sees a phone screen with a giant shield, and the
Go back button isn't on Esc. **Partner** fine (unchanged in this round).

### Shape: the desktop brief (applies to every later round)

1. **Job:** one person at a PC, mouse and keyboard, often with the app beside other windows. Operate mode.
2. **Direction:** Material 3 kept (Roboto, the colour roles, the accents, tonal surfaces), at **desktop
   density** like Google's own desktop apps: the M3 density scale −2/−3 for fine pointers, 8–12 px radii,
   hairline-bordered panes instead of tinted blobs, a sticky toolbar per page, list + detail panes.
3. **Interaction:** every action reachable by keyboard; hover reveals detail and secondary actions; right
   click = the row's menu; tooltips carry shortcuts; Esc closes or goes up; nothing opens far from the click.
4. **Charts:** axes and gridlines where values are read, a hover/focus readout on every mark, today marked,
   averages drawn, tabular numerals.
5. **Boundaries:** phones and the Android WebView don't change (everything sits behind
   `min-width: 861px`, density behind `pointer: fine`); no Save buttons; controls never move; no new
   pop-ups for core flows.

(F7 is a little too harsh: the dashboard already had ← → and T. Nothing else had a key.)

### Shaped and built in round 1

The window: sidebar and toolbar on the frame, the page's work on one white sheet, list and detail as two
panes that scroll on their own (Blocking, Partners, Categories, Settings), a 48 px toolbar that never moves.
Desktop sizes (32 px controls, 13 px text, 6 px corners, hairlines instead of tinted blobs). Ctrl+K, Alt+1–4,
D W M C, `?`, arrow keys in lists, right-click menus, tooltips that name their key. In the Windows app: no
separate title bar, Windows' own three buttons over the toolbar, the window opens where it was left.

---

## Round 2 critique: the dashboard and its graphs

Looked at: Today, a past day, Week, Month, Custom, a partner's day, at 900, 1440 and 2560 px, light and dark.

| ID | P | H | Where | What | Fix |
|---|---|---|---|---|---|
| D1 | P1 | 8 | Whole page | Still a stack of tinted cards you scroll; at 1440 × 900 a day shows 7 apps, a week shows none | One window: a summary strip, one chart, the list and its pane filling the rest; only the list and the pane scroll |
| D2 | P1 | 8 | Summary | 160 px tall for one number | 92 px strip: number, change and total; rating split with its legend; stars |
| D3 | P1 | 6 | 7- and 30-day bars | No axis, no values, no average (F11) | One column chart everywhere: round hour lines, dashed average with its name and number at the end, a card per column, ← → between columns |
| D4 | P1 | 6 | Week, Month | A month could only be read as a calendar; how long each day was had no chart | "Days": a stacked column a day by rating or by app; the calendar and the other weeks or months are one click beside it |
| D5 | P1 | 7 | List | 49 px rows, 12 apps then "more", search hidden behind an icon | 30 px rows, every app, search always there (`/`), right-click menu, latest first as a column |
| D6 | P1 | 4 | App pane | The phone's sheet in a pane: pills, tiles, cards in a card, category as a second screen | Header with real menus (category, Block), facts in one line, chart beside what's inside it when there's room |
| D7 | P2 | 7 | Timeline | Zoom only by touch-style knobs or a hidden wheel; blocks say nothing until hovered | Drag across it to look closer, + − 0, a hairline with the time, icons and names in blocks that have room |
| D8 | P2 | 1 | Blocked | A card at the very bottom of a scrolling page, gone when empty | The list's third tab, with each time it happened |
| D9 | P1 | 4 | Colour | The dark theme's app colours fail colour-blind separation (ΔE 2.5) and two purples read as one | New dark set, checked: adjacent ΔE 11 or more, 3:1 on the sheet; light set nudged the same way |
| D10 | P2 | 4 | Weeks, Months | 56 px rows with huge gaps, no column heads | A table with heads, right-aligned numbers, bars on one scale |

Score before: 27/40 (the frame helped consistency and efficiency; the page inside it didn't).

### Shaped and built in round 2

All ten. What's drawn is remembered per span; the pane keeps its chart (7 days, 30 days, by hour) while you
go through the list; pointing at an app dims everything else in every chart. New: `activity/Columns.tsx`,
`activity/DeskPanes.tsx`, `styles/pc-dash.css`.

---

## Round 3 critique: Blocking, profiles, Strict Mode, unlocking

Looked at: the Blocking list, every part of a profile, a new profile, the pause, Strict Mode in each state and with
each unlock method, a phone's Strict Mode, the unlock dialogs, all four Hide distractions sites. Light and dark.

| ID | P | H | Where | What | Fix |
|---|---|---|---|---|---|
| B1 | P0 | 8 | Strict Mode | Five blocks of text and controls glued together: round 1 took the cards away and left no spacing | A form: label column, control column, hairlines between rows |
| B2 | P1 | 4 | Strict Mode | Devices are two 60 px tinted cards inside a tinted card, a phone's list | Tabs on the pane's head, 36 px, each with its state |
| B3 | P1 | 7 | Unlock method | 850 px wide list rows with a check at the far right; the choice's own setting appears two screens away from it | Radio rows, 32 px; the setting sits on the row it belongs to and never moves the others |
| B4 | P1 | 6 | Schedules (profile and Strict) | 40 px round day buttons with one letter ("T", "T"), hours only as two numbers | Mon to Sun as one control; a 24-hour bar that shows the hours and can be dragged |
| B5 | P1 | 4 | Schedule and limits | Switches and steppers 400 px away from their labels | Same form; the switch sits beside its words |
| B6 | P1 | 7 | Numbers | Only − and +, 5 at a time | Type a number, arrow keys step it, − and + still there |
| B7 | P1 | 8 | Hide on YouTube | 26 switches at 45 px a row, the switch 170 px from its words, scrolls | Tick boxes in front of the words, 28 px a row, every choice on one screen |
| B8 | P2 | 8 | Blocking list | Adult rows wrap to three lines | One short line each |
| B9 | P2 | 6 | Rules | Bare text; "Tap to edit" on a computer; Delete and right-click do nothing | Site icons, right-click menu, Delete, Ctrl+A without picking first, "Click to edit" |
| B10 | P2 | 4 | Keywords on phones | A tinted phone card in the middle of a desktop form | Rows on the sheet |
| B11 | P2 | 8 | Unlock | A 220 px dial in a dialog | A line of text, a big clock and a thin bar |
| B12 | P2 | 4 | Headings | Page title, then level three headings | One level at a time |

Score before: 25/40.

### Shaped and built in round 3

All twelve. New: `blocking/DeskForm.tsx` (form rows, days, the 24-hour bar, radio and tick rows), `blocking/StrictDesk.tsx`,
`styles/pc-block.css`, `tools/screens/desktop_block_forms.py` (34 checks). Also fixed on the way: with Strict Mode locked, a
scroll limit could be cleared by typing 0; narrow windows (900 px) cut off the days and the extension notice.

---

## Round 4 critique: Settings, Categories, Partners, signing in, menus and dialogs

Looked at: all nine Settings sections (This computer with the Windows bridge stubbed), a category, a new one, Not
sorted, Where would this go, a partner, a partner who asks, the three ways to add one, a waiting link, a link someone
else opens, an empty list, a failed load, sign in and create account. Light and dark.

| ID | P | H | Where | What | Fix |
|---|---|---|---|---|---|
| S1 | P1 | 8 | Settings | Nine pages, four of them hold one control ("Your day", "Blocking", "Notifications", "Account"): a phone's drill-down with the list left open | One page that scrolls, every setting on it; the list on the left jumps to a section and shows where you are |
| S2 | P1 | 4 | Settings rows | Switches and segmented buttons 850 px from their words, an icon in front of every line, headings in three styles | The same form as Blocking: label column, control column, switch beside its words |
| S3 | P1 | 8 | Devices | Five 56 px rows, then four download cards that don't line up | 32 px rows with name, kind and last sync in columns; downloads as four rows with a Download button |
| S4 | P2 | 8 | Appearance | Three 160 px theme buttons, twelve colours wrapped over two rows with a caption each | One segmented control; twelve dots in one row, the name in the tooltip |
| S5 | P1 | 4 | Categories | No heading on the pane, the name in a phone's floating-label field, move and delete as loose icons | Name edited in the pane's head, ⋮ and right-click for the rest, form rows below |
| S6 | P1 | 3 | Categories | An Android back arrow in front of the title | "Settings › Categories" |
| S7 | P2 | 6 | Categories | What a category sits inside is hidden behind an unlabelled icon | A row of its own, "Inside", with a list |
| S8 | P1 | 4 | Partners | The list's edge stops half way down the window; the pane has no head; "Their days" is a 600 px wide list row | The same list and pane as everywhere; name, since when and "Their days" in the head |
| S9 | P1 | 6 | What they see | The six parts sit behind "Pick each part", so you can't see what a level contains | Levels as radio rows, the six parts always in sight as tick boxes |
| S10 | P2 | 8 | Links | A 112 px box with a centred code, a phone's share card | The code, its address and Copy on one line |
| S11 | P2 | 4 | Signing in | A tinted 28 px corner card in the middle of an empty tinted page | A compact panel on the sheet, 32 px fields, Enter signs in |
| S12 | P2 | 7 | Settings | No keyboard way through | ↑ ↓ in the section list, Ctrl+K finds each setting |

Score before: 26/40.

### Shaped and built in round 4

All twelve. New: `settings/SettingsDesk.tsx`, `styles/pc-pages.css`, `tools/screens/desktop_categories.py` (20 checks). Bugs
found and fixed on the way: "This computer" opened an empty, crashed page when the Windows app's window was dragged
narrow; "Not synced for 9 days" had to be read to be noticed (now in the error colour here too); typing "theme" in
Ctrl+K found nothing; with Strict Mode on, Categories said "You can add, not remove" while nothing could be changed.

---

## Round 5 critique: the extension, the block page, the Windows app's own windows

Looked at: the popup (nothing open, a profile open, Strict Mode locked, signed out, sites not allowed), the block page for
a profile, a limit, a quick block and adult content, the flow timer on a page and its menu; on Windows the block window,
the pause, the check, the timer. Light and dark.

| ID | P | H | Where | What | Fix |
|---|---|---|---|---|---|
| X1 | P1 | 8 | Popup | A phone screen 360 px wide: 56 px rows, 40 px icon circles, four things on it before it scrolls | 30 px rows, one line each, 16 px icons; everything in one look |
| X2 | P1 | 4 | Popup | "tap a profile"; two 48 px buttons and a second row for things you rarely need | "Block from this page" and a list; Dashboard and Sync in the header, account in a thin footer |
| X3 | P2 | 6 | Popup | "Block youtube.com for now" and Strict Mode are each a heading, a button row and a line | One line each: what it does on the left, its buttons on the right |
| X4 | P1 | 8 | Block page | The phone's block screen in the middle of a monitor: 96 px badge, 56 px pills, label under the value | A left-aligned panel: heading, Profile / Matched / When as a small table, 32 px buttons |
| X5 | P1 | 7 | Block page | No key does anything | Esc goes back (or closes the tab), and the button says so |
| X6 | P2 | 4 | Block page | "Close tab" has a back arrow | A cross |
| X7 | P1 | 4 | Windows: block | 440 × 640 phone screen in a window, stacked full-width pills | A dialog as Windows draws them: icon and text, the reasons as a table, buttons in a strip along the bottom; as tall as what's in it |
| X8 | P1 | 4 | Windows: pause, check | Same: 400 × 420 with a round X in a corner that already has one | The same dialog, 170 to 200 px tall, Cancel and Continue |
| X9 | P2 | 8 | Flow timer | 36 px pill and a menu with 48 px rows over a page or game | 28 px pill, 30 px menu rows |

Score before: 24/40.

### Shaped and built in round 5

All nine. New: `styles/pc-tokens.css` (the computer's sizes, now shared by the dashboard, the extension and the Windows
windows) and `styles/pc-small.css` (their buttons, menus and the reasons table). The extension applies both only with a
mouse, so Firefox on Android keeps the phone's popup and block page. The Windows block window's lengths are Windows' own
menu; each window tells the app how tall it is before it shows, so it never opens at one size and jumps to another (checked in
Electron on Linux: 480 × 269, 400 × 163, 340 × 185).

## Last full review

Every screen again, light and dark, at 900, 1100, 1440, 1920 and 2560 px, with the detector on the sources (no finding in
new code; the five it lists were there before and are the phone's).

| ID | P | H | Where | What | Fix |
|---|---|---|---|---|---|
| F1 | P1 | 4 | Dashboard | "All devices" came in only when the times had loaded, so Day / Week / Month / Custom jumped 110 px sideways on every new period | The button is there from the start |
| F2 | P1 | 8 | The 10-second pause | Still the phone's: centred words over three stacked full-width buttons | The same dialog as the Windows app's: words top left, Lock for 15 min on the left, Continue and Never mind on the right |
| F3 | P2 | 4 | Partners | Add partner was the only filled button in a title bar | Tonal, like New profile and New category |
| F4 | P2 | 8 | Categories | The arrow that folds a category answered clicks on 20 px only | The row's whole height |
| F5 | P2 | 8 | Popup | A long site name took four lines | "Block this site for now", the name on the line below |
| F6 | P2 | 4 | Profile editor | "Your phone is locked…" stuck to the pane's left edge | In line with the icons under it, over a hairline |
| F7 | P2 | 4 | Phones | Two things had leaked in: a tooltip on the pause's ✕ and extra space over the sign-in title | Both back as they were; all 62 phone page shots now equal the old ones pixel for pixel. One thing is new on phones too: F1's device button no longer pops in |

| Heuristic | Before round 1 | Now |
|---|---|---|
| 1 Visibility of status | 3 | 4 |
| 2 Match with the real world | 3 | 4 |
| 3 Control and freedom | 3 | 4 |
| 4 Consistency and standards | 2 | 4 |
| 5 Error prevention | 3 | 3 |
| 6 Recognition over recall | 2 | 4 |
| 7 Flexibility and efficiency | 1 | 4 |
| 8 Aesthetic and minimalist | 2 | 3 |
| 9 Recovering from errors | 3 | 3 |
| 10 Help | 2 | 3 |
| **Total** | **24/40** | **36/40** |

What's left, and why: the Windows app's title bar, its snapping and its windows' look on Windows itself, and the popup in a
real browser toolbar, can only be judged on the owner's PC. Strict Mode still appears both at the bottom of the sidebar (its
state, on every page) and at the top of Blocking (its settings). It was there before; the one in the sidebar is kept because it shows the lock on every page.

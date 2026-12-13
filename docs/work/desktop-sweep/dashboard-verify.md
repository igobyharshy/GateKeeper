# Dashboard (desktop): verification

All checks were run on the final build of this area (commit after `0f2c0f8`), preview server, synthetic account
(`fixture.json`, worst case `fixture_worst.json`), fake Supabase. Shots are in `shots/dashboard/`.

## Commands and results

| Check | Command | Result |
| --- | --- | --- |
| Build | `cd web && npm run build` | ✓ built (tsc strict + vite) |
| Shared tests | `npx esbuild shared/test/<t>.test.ts … && node` for all 6 | adult, breakdown, overlap, profiles, stats, transfer: all passed |
| Flows (real interaction) | `python3 tools/screens/desktop_dash_flows.py OUT` | 31 checks, **0 failed** |
| Phone unchanged | `mobile.py` before (main) and after, `diff.py` | **68 identical**; 1 diff: `profile-editor_412_dark_embed` 2 × 112 px, the pause screen's "Continue in 9" countdown fill. It's timing: the same build shot twice gives identical files, and that page has no change. Not a regression |
| Contrast, light + dark × 12 accents | `python3 tools/screens/desktop_contrast.py / /week /month/2026-11` | **0 low-contrast texts** (before: 24, trend % and hour labels in light) |
| Nothing moves on load | `python3 tools/screens/cls.py …` | CLS 0.002 (/), 0.002 (/week), 0.002 (/month), 0.011 (/day), 0.004 (/ at 900) |
| Widths | `sweep.py` 900 / 1280 / 1440 / 1920, light and dark; worst at 900 / 1440 | Shots in `shots/dashboard/` |

## Summary table

| Item (delta row) | Verdict | Evidence |
| --- | --- | --- |
| 1 App pane: usual weekday, tiles | Ported | flows "pane shows the usual weekday", "three tiles"; `today_1280.png` |
| 2 App pane: limit, block count | Ported (limit row; "Add a limit" left to the Block menu) | code `Where.tsx` `Limit add={false}`; the fixture has no limit on the picked app, so the row is correctly absent in the shots |
| 3 App pane: 7 / 30 days / Pattern | Ported (hover = day card, click = open) | flows "seven bars", "hovering a bar shows its day", "30 bars", "24 hours", "clicking a bar opens that day"; `pane-bar-hover.png` |
| 4 "Today" tab | Does not apply (the page's timeline is beside it, filtered to the app) | `today_1280.png` |
| 5, 6 Devices, inside, background | Already there | `today_1280.png`, `worst_today_900.png` |
| 7 Category in place, auto-save, no Save | Ported | flows "opens in the pane (no dialog)", "no Save button anywhere", "saves at once", "toast names the move", "Esc returns", "focus back on the chip", "New category", "Back"; `pane-category.png` |
| 8 Rating word not coloured | Fixed | flows "category chip has no coloured word"; contrast run |
| 9 "Today" chip | Fixed | flows "the jump-back chip says Today"; `empty-day_1440.png` |
| 10 Zoom to now | Ported | flows "zoom-to-now button shows", "Show the whole day", "and back again" |
| 11 Colour by rating | Already there | `today_1280.png` |
| 12 Device dropdown busiest first + share bars | Ported | flows "device menu…"; `device-menu.png` |
| 13 Header at 900 px | Fixed | flows "900 px: the date line is one line"; `today_900.png` |
| 14–16, 19–25 Hero, copy, week, where, category detail, reward, blocked, empty, loading, partner | Already there | `week_1440.png`, `month_1440_dark.png`, `partner-day_1440_dark.png`, `empty-day_1440.png`, CLS |
| 17 Month tabs | Does not apply (calendar rows are the weeks, cells the days) | `month_1440_dark.png` |
| 18 Order copy | Fixed ("Order: most time first") | code `Where.tsx` |
| 26 Narrow window: rail, pane beside the list | Desktop opportunity, built | flows "900 px: navigation rail", "the pane is beside the list"; `today_900.png`, `worst_today_900.png` |
| 27 Keyboard ← / → / T | Desktop opportunity, built | flows "← goes to the 7 days before", "→ comes back", "T goes to today" |
| 28 Touch-only phone parts | Does not apply (reasons in the delta) | — |
| 29 One action hook for category writes | Fixed (`useSheetActions` shared; Strict lock: the database refuses, same toast as the phone) | code `AppSheet.tsx` / `Where.tsx` |

## Rules

- **Strict lock**: the only protected action on the dashboard is moving or rating a category. It's the phone's code
  path (`useSheetActions`): the database refuses while the computers are locked and the toast says so. The harness
  can't make the fake database refuse, so this is checked in code, not in a run.
- **No Save buttons**: the dashboard's only one (the category dialog) is gone; flows check there is none.
- **Ratings and stars**: unchanged code (`shared/stats`, `appData.ts`); the same numbers as the phone (the pane reuses
  the phone's `useAppData`).
- **Pointer targets**: smallest new control is the 28 px zoom button (the existing − / + size); the bars are ≥ 12 px
  wide and 120 px tall; pick rows 40 px. Keyboard: every new control is a button; focus is visible
  (`:focus-visible` outlines in `desktop.css`); Esc leaves the category step; no trap.

## Not checkable here (owner, on the PC)

The Windows app window resizing between 900 and 1100 px (the rail switch), and a real category move under a locked
Strict Mode (the toast).

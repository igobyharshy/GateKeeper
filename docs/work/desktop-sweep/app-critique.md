# Whole desktop app: critique + audit (after the four areas)

⚠️ DEGRADED: single-context (no sub-agents). Assessment A inline from the full sweep (21 pages × 900/1280/1440/1920 × light/dark = 216 shots, plus 2560) and a new interactive audit (`tools/screens/desktop_app_audit.py`). Assessment B: `impeccable detect` on the changed files: `[]`.

Mode: Operate. Ranked. Only what's still wrong is listed; what passed is in the second table.

## Findings

| # | P | Finding | Where | Fix |
| --- | --- | --- | --- | --- |
| 1 | P2 | **Pointer targets under 32 px**: the compact Seg buttons in card headers are 28 tall (Apps / Rating, Apps / Categories, 7 days / 30 days / Pattern) | Dashboard, Week/Month/Range, partner days | Hit area to 32 without growing the look (as the switches and chips already do) |
| 2 | P2 | **Rating legend buttons are 22 tall** (Well spent / Neutral / Wasted filter the list) | Day/period summary | Same: hit area to 32 |
| 3 | P3 | **Colour swatches are 28 × 28** | Category editor | Same: hit area to 32 |
| 4 | P3 | The **Settings** item in the sidebar doesn't say it's the current page to screen readers (`aria-current`); Dashboard, Blocking and Partners do | Sidebar | Add it |

Not findings (checked, intended): the Partners pane keeps room for the longest level note, so the Stop rows sit a little lower than the note needs; that's what keeps them from moving when the level changes. Timeline blocks are small by nature; the list beside them gives the same items as full rows. Switches (40 × 24) and chips already answer over 32 px.

## What passed

| Area | Result |
| --- | --- |
| Nav | One active item per page, filled icon, the right section for every route (8 pages); rail in 861–1100 |
| Top bar / headers | Same `page-head` on every page; back arrow + title on sub-pages; actions top-right |
| Keyboard | First Tab shows the focus ring on every page; 25 Tabs move through visible controls only (8 pages) |
| Esc | Profile ⋮ menu, Add partner, device menu, Confirm questions, the app picker, the pause screen |
| Hover | State layer on rows, buttons, nav, cards |
| Dialogs vs panes | Core flows in panes or in place (app detail, profile editor, person, ways to add a partner, devices, categories); dialogs only for questions (Remove…?, Sign out?) and the app picker |
| Empty / loading / error | Skeletons sized as the content; empty states say what to do; save errors in the phone's banner with Try again; toasts with Undo after anything destructive |
| Widths | No sideways scroll on 8 pages at 900, 1100, 1280, 1920, 2560; content 1080 centred from 1920 up |
| Light / dark / accents | Contrast AA on every page checked in each area (192 combinations on Settings alone, 0 low) |
| Motion | Reduced motion respected app-wide (`base.css`) |
| Scrollbars | System scrollbars, dark in dark mode (`color-scheme`) |
| Tokens | No raw colours in `desktop.css`; detector clean |

Scores (before polish): navigation 9, consistency 9, keyboard 9, targets 7.5, states 9, resizing 9, a11y semantics 8.5.

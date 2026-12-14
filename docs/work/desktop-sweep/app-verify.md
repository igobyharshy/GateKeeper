# Whole desktop app: polish + verify

One polish round on `app-critique.md` (4 findings), then stop.

| # | Fix | Evidence |
| --- | --- | --- |
| 1 | Card-header Segs: hit area 28 → 32 (look unchanged) | `desktop_app_audit.py`: a point 2 px above and below lands on the button |
| 2 | Rating legend: hit area 22 → 32 | Same check, 5 px |
| 3 | Colour swatches: hit area 28 → 32 | Same check, 2 px |
| 4 | Settings in the sidebar: `aria-current="page"` | Same script |

Scores after: navigation 9, consistency 9, keyboard 9, targets 9, states 9, resizing 9, a11y semantics 9.

| Check | Result |
| --- | --- |
| `desktop_app_audit.py` | **ALL PASS**: active nav + filled icon on 8 pages, focus ring on the first Tab, 25 Tabs through visible controls, Esc closes the ⋮ / Add partner / device menus, hover on list rows, the 4 fixes, no sideways scroll on 8 pages × 900/1100/1280/1920/2560 |
| Full sweep | 216 shots (21 pages × 4 widths × light/dark) + 2560; only page error: the known harness-only join peek (backlog) |
| Phone | `mobile.py` Settings + Categories (18 shots, light/dark, embed) vs before the Settings area: **18 identical**. All app-wide CSS is inside `desktop.css`'s `min-width: 861px` block |
| Build | `npm run build` ✓ |

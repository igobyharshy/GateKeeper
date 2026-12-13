# Blocking (desktop): self-critique and polish

Two rounds at most, as the process asks; scores on the owner's 10-point scale.

## Round 1 (after the build)

| Screen | Score | Under 9 because | Fix |
| --- | --- | --- | --- |
| Blocking page, 1280 / 1440 / 1920, light and dark | 9 | – | – |
| Blocking page, locked | 9 | – | – |
| Blocking page, archived group open | 9 | – | – |
| The pause on a PC | 9 | – | – |
| Profile editor | 8.5 | "Schedule and limits" said "Every day · all day · 30 min a day, then block…" (cut off, and not the header's words) | `whenLine()` there too: "30 min a day · Every day" |
| New profile (draft) | 9 | – | – |
| Strict Mode, on / unlocked / locked | 9 | – | – |
| Strict device list | 8.5 | "Computers and browsers" row's line "Home PC, Firefox · one Strict Mo…" was cut off | Just the names; the status already says it covers them all |
| Hide distractions page | 9 | – | – |
| Pointer targets | 8 | Switches (40 × 24) and Strict's wait chips (28 tall) are under 32 px | A transparent `::before` widens them to 32+ without changing the drawing (the phone's own technique), desktop only |

## Round 2 (after the fixes)

| Screen | Score | Under 9 because | Fix |
| --- | --- | --- | --- |
| Blocking page, worst data (6 devices), 900 px | 6 → 9 | The Strict card's cells shrank to "P…" | Cells in a grid of 232 px columns that wraps; "2 more phones" after the fourth |
| Everything else, rechecked at 900 / 1280 / 1440 / 1920, dark, empty, locked | 9 | – | – |

Stopped after round 2.

## Left for the backlog

- Multi-select on the PC list (the phone's long-press selection). The ⋮ per row covers one profile at a time; a checkbox column would earn its place only with many profiles.
- The phone's hide page still says "Hide on Twitter" (phone UI is out of scope for this sweep; the PC says X).

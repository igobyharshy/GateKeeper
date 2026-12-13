# Dashboard (desktop): self-critique and polish

As the owner would rate it (out of 10), against his rules. Single context (no sub-agents, owner's rule).

## Round 1 (after commit 0f2c0f8)

| Screen | Score | Found | Fixed |
| --- | --- | --- | --- |
| App pane (light) | 8.5 | The 7 / 30 days / Pattern switch used the phone's outlined segmented control; every other desktop card uses the compact one | Compact control, as in card heads |
| App pane (dark) | 7 | Tiles and the chart card were the pane's own colour (surface-container) and vanished | One step up (surface-high); the switch follows the card-head dark rules |
| Category step | 9 | — | — |
| Narrow window, 900 px | 8 | "Where your time went" wrapped over four lines in the list column | Title on one line; Apps · Categories and the tools wrap under it |
| Hero, worst case (9 devices) | 7.5 | Nine icon + time pairs with no names; a row of noise | Top three (names on hover) and "+6" (the rest on hover): the phone's r2 rule |
| Hero, no comparison | 8.5 | "· so far" started its line with a dot (backlog E6) | Plain "so far" when nothing precedes it (computers) |
| Contrast, light, 12 accents | 8 | Trend % in rating green (4.2:1, and a rating colour on text); hour labels in outline grey (4.1:1) | The phone's rule: words in on-surface-variant, the arrow keeps its colour; labels on-surface-variant. `desktop_contrast.py`: 0 low |
| Today, Week, Month, Range | 9 | — | — |

## Round 2 (polish, after the fixes above)

Rechecked 900 / 1280 / 1440 / 1920, dark, worst case, empty day, partner's day: nothing under 9. Stopped.

Left for the backlog (not under 9, but worth noting): the hero's "+N" isn't a button that opens the device menu
(the phone's sheet does); on a PC the menu sits right above it, so it stays a hover target.

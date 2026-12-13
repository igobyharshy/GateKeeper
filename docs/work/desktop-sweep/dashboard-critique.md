# Dashboard (desktop): critique

⚠️ DEGRADED: single-context (the owner's rules forbid sub-agents). Assessment A was done inline from the delta,
the code and the harness shots (900 / 1280 / 1440 px, light and dark). Assessment B: `impeccable detect --json` over
`Dashboard.tsx`, `Where.tsx`, `AppSheet.tsx`, `v2.css` returned no findings (`[]`).

Brief: `dashboard-delta.md`. Mode: Operate. Flows first, then visuals. Ranked, most harmful first.

| # | P | Finding | Why it matters (owner's rules) |
| --- | --- | --- | --- |
| 1 | P1 | Changing an app's category opens a **pop-up with Cancel / Save** (`SortDialog`) | Two hard rules at once: no Save buttons, no pop-ups for core flows on a PC. The phone does it in place with auto-save |
| 2 | P1 | The app pane answers only "how long": no usual-day comparison, no sessions, no peak hours, no limit, no history, no pattern | The phone's F-009 work answers "is this app a problem for me, and when?" and lets you act in place; the PC, with three times the room, shows the least |
| 3 | P1 | **Rating colours colour text**: "Development **Good**" in green in the pane, the category line in the category pane, the sort list | Explicit owner rule; the phone fixed it (word in plain on-surface-variant, colour only on the dot) |
| 4 | P1 | At 900–1000 px the right pane drops **below a 12-row list**: clicking an app changes something ~700 px away, off screen | "Things opening far from where you tapped"; the 272 px sidebar is what eats the width |
| 5 | P2 | The jump-back chip says "Last 7 days" / "This month" on the PC, "Today" on the phone | Owner chose "Today" in every span (r2); one app, one word |
| 6 | P2 | No way back to "now" on the timeline except zooming out step by step; the phone has one button for now ↔ whole day | Same decision should hold on both (F-004); a PC user also wants "what am I doing now" |
| 7 | P2 | Device dropdown lists machines in device order with no share; the phone lists busiest first with a share bar | Finding "the one that ate the evening" is the job; same data, different answer |
| 8 | P2 | At 900 px the date line under the title wraps ("Monday, November / 30") and pushes the period controls down | "Controls never move"; the sub line should never wrap |
| 9 | P2 | Copy: tooltips say "tap" ("Most time first (tap for latest)", "Click to see what's in it" vs the phone's plain labels) | Names say what things are; a PC is clicked, and the phone's words are the reference |
| 10 | P3 | No keyboard shortcut to step periods; arrows are 32 px icon buttons | Keyboard-first desktop; shortcuts as extras with the visible arrows kept |
| 11 | P3 | Strict lock: the pane's category flow uses its own write code and wording, not the phone's | One rule, one code path: the phone's `useSheetActions` |
| 12 | P3 | Dark mode, 1440: fine; spacing rhythm and type scale consistent with the rest of the desktop | Nothing to fix (recorded so the verify pass can check it again) |

Scores (owner's 10-point scale, before): Today 7.5, Week 8, Month 8, Range 8, app pane 5.5, category flow 4, narrow window 6.

Questions skipped: the owner answered the job's questions once at the start (app detail in the existing right pane;
desktop-only features stay and may only be improved).

# Plan (director)

Route: feature pipeline, UX-led; the loop ends only when `ux-tester` passes (owner override of the 3-round cap; hard stop at 6 rounds to report back).

| # | Work item | Agent | Output | Depends on |
|---|---|---|---|---|
| 1a | Experience audit of every phone screen and flow (web embed + native Android code) | ux-tester | audit-ux.md | baseline shots |
| 1b | Visual audit of every phone screen (360/412, light/dark) | ui-qa-inspector | audit-visual.md | baseline shots |
| 2 | Research + revamp design: prioritized changes, flows, states, acceptance criteria | ux-designer | design.md | 1a, 1b |
| 3 | Build in slices (one engineer at a time; shared CSS) | fullstack-engineer | build.md, commits | 2 |
| 4 | Verify each round: ux-tester (gate owner) + ui-qa-inspector, functional regression at the end | testers | test-*-r<n>.md | 3 |
| 5 | Fix loop until ux-tester PASS | engineer ↔ testers | fixes-r<n>.md | 4 |

Skipped: system-auditor (code audit is not the goal; testers read code where needed). functionality-tester runs once on the final build for regressions (owner tests on device).
Baseline screenshots: `tools/screens/mobile.py` → /home/claude/shots/baseline (412 + 360, light + dark at 412, embed).

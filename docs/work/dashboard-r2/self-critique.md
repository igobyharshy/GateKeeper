# Phone Dashboard, round 2: self-critique and polish

Two rounds, as allowed. Each round looked at the shots in `after/` (412 px, light and dark, normal and worst case),
then at 360 px, 600 px and 130% text. Scores are as the owner would rate (out of 10).

## Round 1 (fixes in commit 139a550 and the commits after it)

| Part | Score | What was fixed |
| --- | --- | --- |
| Header (F-001, F-006) | 9 | Nothing |
| Device and period sheets (F-007) | 9 | The device chip shrank on Custom range and the day arrows moved on an empty day: the period chip now pushes the rest right, with no spacer. The quick-range chips' 48 px touch areas overlapped at 360 px: rows spaced apart |
| Zoom (F-004) | 9 | At the day's start the zoom bar's left handle took half of the zoom button's touch area: the button now sits above the bar |
| Copy (F-005) | 9 | Nothing |
| Rating chip (F-003) | 9 | Nothing |
| Hero variations (F-008) | 8.5–9 | "Well spent" wrapped in tiles at 130%: labels no longer wrap, cells wrap instead. Variation 3's device line overlapped at 130%: it now measures what fits and shows "+N". The swap line was a 44 px target: now 48 px |
| App detail variations (F-009) | 8.5 | The 7-day bars were 35 px wide at 360 px: they now use the full width (47 px). The 30-day bars were 10 px: the strip is now scrubbed, with a 48 px Open button. An empty "Inside" section showed: hidden. Variation 3's cards blended into the sheet: they now have a container background. Accessible names: the 7-day bars are a named group; the category pill says what it changes |

## Round 2 (dark, 600 px, worst case)

Nothing new at 9 or above. Stopped. The leftovers are in `docs/backlog.md` under "Dashboard (phone), round 2".

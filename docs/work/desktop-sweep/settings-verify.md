# Settings (desktop): verify

| Check | Result |
| --- | --- |
| Real interaction: `desktop_settings_flows.py` | **49 PASS, 0 failed**: groups/lines, Tab + Enter, day start saves, device opens in place, name saves as typed, Remove asks + Esc closes + deletes after the question, Runs on, Private tabs, Running, remove + Undo, picker + Esc, notification words + save, Before changes, account name saves, Sign out asks + Esc, save-error banner, category auto-save, new category once named (editor stays), no sideways scroll at 900/1280/1440/1920 |
| No Save buttons | Checked on Your day, Devices, Account, the category editor |
| Phone unchanged | `settings_flows.py` (44 phone states) old build vs new: **43 identical, 1 with a 2 px strip under the threshold** (0 pixels differ by more than 16: loading shimmer). The 2 flows that fail (rule-dup, regex-bad) fail the same way on the old build (harness selector) |
| Contrast (AA) | `desktop_contrast.py` on 8 Settings pages × light/dark × 12 accents: **192 OK, 0 low** |
| Layout shift | general 0.0000, devices 0.0107 (first visit; backlog), tracking 0.0000, account 0.0000 |
| Build | `npm run build` ✓ (tsc strict) |
| Shared tests | 6/6 ok |
| Detector | `impeccable detect` on Settings.tsx, Categories.tsx, useCategoryDraft.ts: `[]` |
| Screenshots | `shots/settings/` (900/1280/1440/1920, light/dark) |

Harness note: `settings_flows.py` called the harness's `INIT` with the old 6 arguments; fixed to the current 9.

Not checkable here: the Windows app's "Sign out on this computer?" wording (needs `window.GatekeeperDesktop`), real saves against Supabase.

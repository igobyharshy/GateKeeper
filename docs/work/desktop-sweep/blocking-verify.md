# Blocking (desktop): verification

Build: branch `desktop-sweep`, after the Blocking commits. Harness: `tools/screens` (fake Supabase, synthetic account, clock fixed at 30 Nov 2026 21:30 IST), `vite preview` on :4173.

## Commands and results

| Check | Command | Result |
| --- | --- | --- |
| Type check and build | `cd web && npx tsc --noEmit -p . && npm run build` | ✓ built, no errors |
| Shared tests | `npx esbuild shared/test/<name>.test.ts --bundle --platform=node --outfile=/tmp/t.cjs && node /tmp/t.cjs` (×6) | adult, breakdown, overlap, profiles, stats, transfer: all pass |
| Interaction (Playwright, desktop) | `python3 tools/screens/desktop_blocking_flows.py OUT` | **66 PASS, 0 FAIL** |
| Dashboard flows still pass (kit target change) | `python3 tools/screens/desktop_dash_flows.py OUT` | 0 failed |
| Phone pages unchanged | `mobile.py` (blocking, profile, hide, strict, settings pages, 412 + 360, light + dark) vs the baseline from `main` → `diff.py` | **42 / 42 identical** |
| Phone interactions unchanged | `blocking_flows.py --after` (52 states: selection, the pause, archive, delete, adult, hide, Strict) against a build of the commit before Blocking and this build → `diff.py` | 51 identical, 1 at 0.0000 % (anti-aliasing on the reduced-motion pause). The script's 6 stale selectors fail the same way on both builds |
| Contrast (WCAG AA) | `desktop_contrast.py /blocking /blocking/browser/new /blocking/hide/youtube /blocking/strict` | 96 runs (4 pages × light/dark × 12 accents): **0 low-contrast texts** |
| Layout shift on load | `cls.py /blocking /blocking/hide/youtube /blocking/strict /blocking/browser/new` (+ `/blocking --width=900`) | 0.0000 / 0.0001 / 0.0000 / 0.0007 / 0.0000 |
| Design detector | `impeccable detect --json` on the changed files | `[]` |

## Summary

| Item (delta #) | Verdict | Evidence |
| --- | --- | --- |
| 1 Pause before turning a profile off | Ported (shared `pauseNeeded`, `PauseScreen`) | flows §2; `shots/blocking/pause_1280.png` |
| 2 Undo after off, archive, delete; plain error words | Ported (`useProfileActions`, `saveError`) | flows §2, §3, §8 |
| 3 Archive, Duplicate, Delete; Archived group | Ported as a visible ⋮ per row; folded group opens in place | flows §3, §6; `row-menu.png`, `archived_1280.png`, `delete-confirm_1280.png` |
| 4 Row line `profileLine` | Ported | flows §1 |
| 5 Lock beside a locked switch | Ported | flows §7; `locked_1280.png` |
| 6 Strict card in the shared words | Ported, cells per device | flows §1, §7; `blocking_1280.png`, `worst_blocking_900.png` |
| 7 Adult content: three explained rows, pause before off | Ported | flows §1, §4, §7 |
| 8 X, not Twitter (PC) | Ported | flows §1, §12 |
| 9 "Choose what to hide" | Ported | code (`DistractionCards`) |
| 10 Hide cards per app | Does not apply (phone apps) | delta |
| 11 Skeleton while loading | Ported | flows §14 (observer: skeleton seen, empty state never) |
| 12 Empty line | Ported | `empty_1280.png` |
| 14 Pause on opening a protecting profile | Ported | flows §2 (Enter), §9, §10 (new profile: none), §7 (locked: none) |
| 15 Archive / Restore in the editor | Ported | flows §9 |
| 16 Delete in the editor (was dead) | Fixed | flows §9 |
| 17 Header line `whenLine` | Ported | flows §9; `profile-editor_1440_dark.png` |
| 19 New profile is a draft, made on | Ported | flows §11; `new-profile-made_1280.png` |
| 20–22 Rules, moving, devices, YouTube categories | Already there | unchanged code paths |
| 23–24 Hide page title and skeleton | Ported | flows §12; `hide-youtube_1280.png` |
| 25–30 Strict: words, what stays, Lock now, locked fold, Turn on waits, list words | Ported | flows §13; `strict_900.png`, `strict-locked_1280.png` |
| 31–32 Turn-on confirm, partner unlock | Already there | unchanged (`UnlockFlow`, `PartnerPick`) |
| 33 Quick Strict | Does not apply (Android bridge) | delta |
| 34 Lock hook on protected controls | Already there, verified | flows §7 (switches, menus, adult rows, editor) |
| No Save buttons | ✓ | flows §1 |
| 32 px pointer targets | ✓ (switch and chip hit areas widened on desktop) | flows §15 (4 pages, real hit-testing) |
| Keyboard: Tab order, Enter opens, Esc closes the pause, the confirm and menus; focus starts on "Never mind" | ✓ | flows §2, §3, §5 |
| Light / dark, 900 / 1280 / 1440 / 1920, worst, empty, locked | ✓ | `sweep.py` + shots in `shots/blocking/` |

## On a real PC (can't run here)

- Windows app and Chrome: switch a protecting profile off → the 10-second pause covers the window; Esc leaves; Continue after 10 s; Undo in the toast.
- Strict Mode locked on the PC: the row menu's Archive and Delete are greyed with the reason on hover; the database still refuses a turn-off made any other way.
- New profile → type a name, add one site → the profile appears in the list, on.

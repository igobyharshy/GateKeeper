# Partners (desktop): verify

Branch `desktop-sweep`. Build: `cd web && npm run build` ✓ (tsc strict + vite). Everything below ran on the preview build (`vite preview --port 4173`) with the harness's fake Supabase and made-up people.

## What changed on the PC

- `/partners`: the phone's people (`usePartnerData`) as a list, the one you pick in a pane beside it. Rows, asks (Not now / Allow, 600 ms settle), block lines, Not opened yet, loading rows, the error card and the empty page are the phone's own components and words (`partners/copy.ts`).
- The pane: the person (`PersonContent` with `pane`: since, Their days, Blocked recently, What they see of yours with the level picker and the sentence, Stop sharing / Stop seeing with Undo), or a way to add someone (the phone's `ShareSheet` / `AskSheet` / `CodeSheet` / `WaitingSheet`, given a pane `frame` instead of a sheet), never a dialog. Esc or ✕ closes a way and goes back to the person.
- **Add partner** in the page head opens the phone's menu of three ways (arrows, Esc, focus returns to the button). Hidden on the empty page, where the three ways are the list and the pane says hello.
- `/partners/p/:id` selects that person on a PC; **Back** from their days returns to them (`Dashboard.tsx` crumb).
- `/join/:code`: `JoinPhone` on both; on a PC centred at 560 px under a "← Partners › Partner link" crumb, buttons under the content.
- Sidebar dot: the phone's `usePartnersNeedYou` (asks, and unseen blocks of people on the list); opening a person marks their blocks seen.
- Removed: the two share lists, Invite and Enter a code dialogs, `ScopeEditor`, `JoinDesktop`, `PartnerAsks` / `PartnerBlocks` (only the old page used them).

## Evidence

| Check | Command | Result |
| --- | --- | --- |
| Interaction (63 checks: list, picking, saving a level, Allow once on a double click, Not now, Stop + Undo, Add partner menu + keyboard, link made at once and removed if unsent, Copy, code wrong / own / good, waiting link + Cancel, empty, error, loading never shows the empty page, `/partners/p/:id`, Back from days, unknown person, join + accept with the level, 32 px targets, Tab order list → pane, focus visible, no page errors, 900 px two columns) | `python3 tools/screens/desktop_partners_flows.py OUT` | **63 PASS, 0 failed** |
| Phone unchanged | `partners.py` (all 38 flows, light + dark, 412 embed) before vs after | 67 identical; 3 loading shots differ only in skeleton shimmer (0 px over threshold); `03-list-many` differed on two button outlines vs the earlier baseline, and the **old build re-shot now is pixel-identical to the new build** (the baseline was a run-timing artefact) |
| Other desktop areas | `desktop_dash_flows.py`, `desktop_blocking_flows.py` | 0 failed, all pass |
| Contrast, light + dark, all 12 accents | `desktop_contrast.py /partners /partners/p/s2 /join/ABC123` | 0 low |
| Layout shift on load | `cls.py /partners /partners/p/s2 /join/ABC123` | 0.0000 / 0.0000 / 0.0002 |
| Shared tests | `shared/test/*.test.ts` | 6/6 pass |
| Detector | `impeccable detect --json` on the changed files | `[]` |
| Tokens only | `desktop.css` Partners block | tokens and `var(--…)` only; 72 px Days width and 400/300 px columns are layout sizes like the editor's 320 |

Screenshots (`shots/partners/`): list at 900, 1280 dark, 1440, 1920 dark; many people at 1920; long names 1440 dark; empty, error, loading, a name-only ask at 1280; Share my days with parts open, a waiting link, a wrong code; join (they ask / they share) 1440 dark.

## Summary

| Delta row | Verdict | Done |
| --- | --- | --- |
| 1–10 list (people, lines, blocks on rows, asks, Days, links, loading, error, empty) | Port | ✓ |
| 11–15 adding someone (three ways, link at once, level picker + sentence, code box, code checks itself) | Port, in the pane | ✓ |
| 16–17 a person, blocks seen per person | Port, as the pane | ✓ |
| 18 join | Port | ✓ |
| 19 motion | rows fold on cancel ✓; sheet slide and haptics don't apply | ✓ |
| 20–21 44 px buttons, list scroll | Don't apply | — |
| 22 Back from their days to that person | Desktop opportunity | ✓ |
| 23 arrow keys between people | Not taken (Tab order, like Blocking) | — |

## Check on a PC

Windows app and Chrome: open Partners with at least one partner; pick people (pane follows); Add partner → Share my days (link appears, Copy works, close it and see it gone from Not opened yet if not copied); a partner's ask: Allow once; Stop sharing → Undo; open their days and press Partners in the crumb; a `/join/…` link from a phone; dark mode; resize from 900 to full width.

# Build: Partners on the phone (variation A on real data)

Branch `claude/funny-pascal-7xidsl`. No database changes, no migrations. Desktop component bodies untouched (only renamed and wrapped).

## Files

New, `web/src/pages/partners/`:
- `model.ts` pure logic: `buildPeople` (merge by unique name, asks/blocks attach, order), `buildWaiting`, `daysLeft`, `when`, `parseCode`, `friendlyError`, `peekFailure`, `askEnded`.
- `defer.ts` `deferEnd` (delayed `share_end`, Undo, flush on hide/pagehide), `usePendingEnds`, `latestWins` (serialised saves), `UNDO_MS`.
- `data.ts` `usePartnerData` (shares + asks + blocks as people, cached last list, pending/answered filters), `useAnswerAsk`, `useScopeSaver`, `useStopLater`, `useFold`, `refreshShares`.
- `copy.ts` the one copy object (`A`), from `copyA.ts` with the design's changes.
- `controls.tsx` `Avatar`, `LevelPicker`, `LinkBox`, `PopMenu` (Back closes), `Hello`, `LoadError`, `SkeletonRows`.
- `send.ts` Android bridge, `navigator.share`, then copy.
- `Sheets.tsx` Share, Ask, Code, Waiting sheets.
- `PartnersPhone.tsx` list. `PersonPage.tsx` person. `JoinPhone.tsx` incoming link.

Changed:
- `web/src/pages/Partners.tsx`: `PartnersPage`/`JoinPage` now branch on `useNarrow()`; old bodies renamed `PartnersDesktop`/`JoinDesktop`.
- `web/src/App.tsx`: route `/partners/p/:id`, `depth()` counts it as 1, prototype route removed.
- `web/src/asks.tsx`: per-person seen (`gk.partnerBlocksSeenBy`), `markBlocksSeen`, `useUnseenBlocksOf`, exported `groupBlocks`; `useUnseenBlocks` uses the new rule (desktop card still writes the global value).
- `web/src/ui/kit.tsx`: `useBackCloses` exported. `web/src/ui/haptic.ts` moved from the prototype.
- `web/src/styles/partners-phone.css` (new, imported in `main.tsx`), tokens only (documented exception: 32/40 px code size).
- `web/test/partners.test.ts` unit tests.
- Removed: `web/src/dev/partners/`, `tools/screens/protos.py`. `tools/screens/partners.py` rewritten for the new page. `docs/backlog.md` created. `docs/work/partners/README.md` pointer updated.

## Acceptance criteria

Met by construction and, where noted, by screenshots (`shots/`, 412 px light, Android embed) or unit tests:
1 (shot 01), 2 (11; level taps use `share_set_scope` on the pending row; height fixed by `full`), 3, 4, 5 (`discard()` ends unsent links; also if creation finishes after closing), 6 (13), 7 (auto check at 8 chars, pasted link parsed; tested), 8, 9, 10 (03, 40), 11, 12 (40), 13 (route push; scroll restored after the shell's reset), 14, 15, 16 (defer tests: Undo sends no `share_end`, flush on hide), 17, 18 (21), 19 (22, 32), 20 (33), 21 (05, 34; snackbars per action in `copy.ts`), 22 (14), 23, 24, 25 (`friendlyError`, tested), 26 (tested), 27 (44), 28, 29, 30 (45), 31, 32 (in-flight guard), 33 (tested), 34 (dot keeps its rule; per-person seen), 35 to 41, 42 to 48 (written to spec; see not verified), 49 (desktop bodies unchanged; person route redirects on wide screens), 52 (tests).

Not met or changed:
- None skipped. Deviations: the share sheet's level picker is inert (dimmed) while the link is being made, so a tap can never race the creation request. Their-days card is static as designed. The block-notice switch is not built (M2 not applied).

## Verified

- `cd web && npm run build` passes (tsc strict + vite).
- Tests: `npx esbuild web/test/partners.test.ts --bundle --platform=node --format=esm --outfile=/tmp/t.mjs --define:import.meta.env.DEV=false && node /tmp/t.mjs`: 16/16 pass.
- Screenshot harness (`python3 tools/screens/partners.py docs/work/partners-phone/shots`): 29 states, no page errors. I looked at the contact sheet only; dark mode, 360 px and 200% text were not shot.

## Not verified

- Real Supabase (all RPCs faked), a real two-device accept, Android WebView (Send link copy, keyboard, Back from sheets), TalkBack, 360 px and dark screenshots, measured 44 px targets, desktop pixel comparison at 1280 px, reduced-motion.
- Interactive flows (Undo timing in the UI, stop/cancel, allow/not now, level saving) were checked through unit tests of the helpers, not clicked through in a browser.
- Known limits: asks attach by name (two people with one name: first gets it); `share_end` Undo is a delayed call.

## Round 1 fixes

Branch `claude/funny-pascal-7xidsl`. No migration, no `app/` change, desktop component bodies untouched. Verification: `tools/screens/qa_partners/t_r1.py` (74 checks, one per statement below; R1 is `t24.py`), unit tests in `web/test/partners.qa.test.ts` and `partners.test.ts`, and the re-shot `shots/` (412 px, light, Android embed; new: 07, 16, 17, 24, 46, 50 to 52).

| Item | What changed | How verified |
| --- | --- | --- |
| R1 double tap on Allow | `data.ts`: every answer starts a 600 ms "settling" beat (`useAnswerSettling`); all ask action rows are `inert` during it (list card, person page card). | `t24.py`: gaps 100/250/400/550 ms give exactly one `strict_answer`; a deliberate second tap later answers the second ask. |
| R2 44 px targets | `.pp-root` (display: contents), `.pp-page` and `.pp-sheet` set `--btn-h: 44px`; the snackbar gets it while a Partners screen is open. Kit and desktop untouched. Rows: the row's button now carries the padding, so "Cancel link" and other rows are fully tappable. | `t_r1`: no button under 44 px on list, person, share, waiting sheet, join, snackbar Undo. |
| R3 snackbar over menu | The Add menu hides the snackbar in CSS while open (Undo stays alive, comes back); opening a sheet dismisses it. "Copied" no longer uses a snackbar (R5). | `t_r1`: menu items tappable with a toast pending; toast returns after Escape; sheet open clears it. |
| R4 Days | Person rows (and ask cards) of people I see get a **Days** button (72 x 64, divider, "Open Sam's days") that opens `/partners/<id>`; the person page "Their days" card is one 56 px target (icon, text, chevron), no sentence. Data check in design 9.1: no source for today's totals, so M4 is in the backlog. | `t_r1`: Days present only for `iSee`, same row height, one tap to the dashboard; card 56 px with only "Their days". |
| R5 Copy | `send.ts` `canShare()` (navigator.share or `GatekeeperAndroid.share`). No share: one "Copy link" button. Copy copies the link only, keeps the sheet open, button shows Copied (check icon, same width), `role=status` "Link copied", failure caption in the code box (`role=alert`, 4 s). Clipboard falls back to `execCommand`. A refused share falls back to Copy. Same on Share, Ask, Waiting, Code (own) and /join own link. | `t_r1`: all of 9.2, with and without `navigator.share`, with an Android bridge, with clipboard blocked. |
| R6 disclosure | `copy.ts` `disclosure.mine/theirs(scope)` with the apps/devices suffix, shown in normal text in the Share sheet, Ask sheet, both /join cases and the person page; level descriptions as designed; height reserved (4 lines, measured). Old `includes` strings removed. | `t_r1`: text per level and custom, constant height, colour equals title colour. Not verified: the claim that partners really see that at each level (needs a second account). |
| R7 Undo after the end ran | `deferEnd` gets an `onStart` hook; `useStopLater` dismisses exactly its own snackbar (`toast` now returns an id, `dismissToast(id?)`). | Unit test + `t_r1` (hide/show app: no Undo button, one `share_end`). |
| R8 draft link on unmount | `useDraftLink` discards on unmount too; `discard` is idempotent. Scope saves ignore a discarded link. | `t_r1`: widening with the sheet open ends the link once; closing ends it once. |
| R9 orphan asks | `buildPeople` makes a name-only person (`nameOnly`, id `ask:<id>`, "Someone" when empty) for an ask nobody matches; the card has no page and no Days; keyed by ask id. Phone nav dot now uses the same data (`usePartnersNeedYou` in `data.ts`, `useUnseenBlockCount` in `asks.tsx`); desktop sidebar keeps the old rule. | Unit tests; `t_r1`: cards first, answer folds them, dot shows and clears; a block of an unlisted share does not light it. |
| R10 slow list / own link | `OwnLink` and the code sheet build Copy from the code alone; the code sheet reserves the message (2 lines) and result slot. | `t_r1`: buttons present at 0.5 s and not moved after the list arrives; unlisted own link still copies; field and sheet fixed across empty/wrong/own at 360 and 412. |
| R11 dates | `when` uses calendar days: Yesterday = previous day, weekday within 6 days, else "Nov 28". | Unit tests (F1-07 flipped to FIXED). |
| R12 unnamed people | Blank names never merge or receive asks. | Unit tests (F1-08 flipped to FIXED). |
| R13 join buttons | Accept / Not now in a bar fixed to the bottom edge (always rendered). | `t_r1`: bar at the bottom, full width. |
| R14 radios | Roving tab stop, arrows move and select, wrap. | `t_r1`. |
| R15 close X | `close` on all four sheets plus a Partners-only CSS override; 44 x 44. | `t_r1` per sheet; unsent Share/Ask links end. |
| R16 link error | Title plus one line; picker hidden (not dimmed) after a failure. | `t_r1`, shot 14. |
| R17 loading shapes | List rows with avatar and two bars; person and join skeletons with their parts; person top bar has a placeholder title. | Shots 50 to 52 (looked at). |
| R18 Back after join | Reached from the code sheet: Not now / Accept go back (`nav(-1)`); direct links still replace. | `t_r1` history checks. |
| R19 focus | Menu returns focus to the FAB however it closes (scrim mousedown no longer steals it). | `t_r1` (scrim and Escape). |
| R20 open-ended ask | Own icon (lock open vs timer) and "No end time: asks to turn Strict Mode off". | `t_r1`; shots 06, 07, 46. |

Backlog items logged in `docs/backlog.md`. Not fixed: U6, U12, U14, V4, V5, V7, V8 (backlog, as instructed).

Not verified: real Supabase, Android WebView (no `share`, `lh` unit in the 4-line reservation needs WebView 109+), TalkBack, dark mode and 360 px screenshots, the desktop 1280 pixel comparison (desktop files untouched; `t14.py` not re-run).
Side effect: the phone nav bar now loads the share list (cached, one extra `share_list` per top-level page visit and per minute) to compute the dot.

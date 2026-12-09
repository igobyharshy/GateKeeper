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

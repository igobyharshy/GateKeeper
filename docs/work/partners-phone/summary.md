# Partners on the phone: shipped

Date 2026-12-10. Branch `claude/funny-pascal-7xidsl`, fast-forwarded to `main`.

## What changed

The phone Partners page is rebuilt from prototype Variation A (the owner's choice), on real data. Desktop is unchanged.

- One list of people: what they asked, what they were blocked on, and what they see of yours, on one row each. A "Days" button opens their days.
- A person page (`/partners/p/:id`): their asks, their days, recent blocks, and what they see of yours, saved as you tap.
- Add menu: share my days, ask to see theirs, or enter a code. "Copy link" in the Android app, where there is no share sheet.
- Undo on Stop sharing and Cancel link (the end waits 8 s and is sent at once if the page is hidden).
- A partner's days: the list title names them ("Where Sam's time went"), and the phone title says "days" on week and month.

No database changes (M1 to M3 stay in the backlog).

## Testing

Round 1: functional, visual and UX testing, 20 fixes (R1 to R20, see `fixes-r1.md`).
Round 2 (scripts in `tools/screens/qa_partners/t_r2*.py`, unit tests in `web/test/partners*.test.ts`):

| Suite | Result |
| --- | --- |
| A: answers, stops, double taps, keyboard repeats, offline | 18 / 18 (after fixing a repeated Enter on Allow that answered twice) |
| B: nav dot on every tab, snackbars on other pages, `share_list` traffic | 18 / 18 |
| C: desktop 1280 and 861 against `main` | identical (one case differs by 38 anti-aliased pixels of 1 level) |
| D: open/close, resize across 860 px, Back, long names, offline | 33 / 33 |
| E: R1 fixes, copy failures, accept attacks | 53 / 53 |
| Unit tests | 16 + 18 + 22 pass |
| Android CI (`build`) | green |

## Check on a real phone

Not testable here: Copy link in the Android WebView, the keyboard over the code field, the system Back button, TalkBack, a real two-device invite and accept, 200% text, reduced motion.

## Backlog

See `docs/backlog.md`: M1 to M4 (database), an Android share bridge, 44 px buttons and a close button kit-wide, a live "their days" card, and smaller items.

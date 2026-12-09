# Visual QA, round 1: Partners on the phone

Date: 2026-12-09. Branch `claude/funny-pascal-7xidsl` (dd00291). Method: Playwright against `vite preview` of the branch build (synthetic data, fixed clock), plus a build of `main` on :4174 for the desktop comparison. DOM measurements (tap targets, overflow, contrast, sheet heights, bottom insets). Screenshots in `qa-visual-r1/` (`<flow>_<width>[_dark][_embed].png`).

## 1. Verdict: **PASS** (0 blocker, 0 major, 3 minor, 5 polish)

The page is a faithful, clean build of the approved prototype. Tokens only (no raw colours or sizes in `partners-phone.css`, one documented exception: the 32/40 px code size). No horizontal overflow or off-screen element at 360, 412 or 600 in any state. Contrast is at least 5.8:1 for every text (light, dark and amber accent). Bottom insets are respected in Android embed mode. FAB keeps 16 px clearance from the last row when scrolled to the end. Desktop is pixel-identical to `main`.

Functional issues are in `test-functional-r1.md` and are not repeated here.

## 2. Coverage

Widths 360 and 412 and 600, light and dark. Plain mobile web captured at 360 and 600 (light, dark at 360); Android embed (insets sab 24 px, sat 32 px) at 412 (light, dark) and 600 (light). Amber accent at 412 light and dark. Extra 360x640 short-phone pass in embed.

| Screen / state | 360 | 412 | 600 | Notes |
| --- | --- | --- | --- | --- |
| List: none, one, many (asks, blocks, waiting), waiting only, error, long names | ✅ L/D | ✅ L/D embed | ✅ L, embed | `01`-`06` |
| List: loading skeleton | ✅ | ✅ | — | `54b-list-loading` |
| List: 20 people + 4 waiting, scrolled to end (FAB clearance) | ✅ | ✅ | — | `56`, `61` |
| List: keyboard focus ring | — | ✅ | — | `57` |
| Add menu | ✅ L/D | ✅ | ✅ | `10`, `73s` |
| Share sheet, parts open, ask sheet, link error, empty page then share | ✅ L/D | ✅ L/D | ✅ | `11`-`15`, `70s`, `71s` |
| Code sheet: empty, wrong, own, found | ✅ L/D | ✅ | ✅ | `20`-`22`, `58`, `75s` |
| Waiting sheet | ✅ L/D | ✅ | ✅ | `23` |
| Snackbars: Undo (stop), cancel link, copied, accepted, allow | — | ✅ L/D | — | `51`-`55` |
| /join: they share, they ask, own, dead, offline, long name, loading | ✅ L/D | ✅ L/D | ✅ | `30`-`35`, `53b`, `74s` |
| Person: both, sees me only, I see only, parts, long name, not found, many blocks, loading | ✅ L/D | ✅ L/D | ✅ | `40`-`45`, `59`, `60`, `52b` |
| Partner dashboard (existing) | ✅ | ✅ | ✅ | `70` (unchanged, out of scope) |
| Desktop 861, 1280, 1440, light and dark: list many/none, /join give/dead, partner dashboard | pixel diff vs `main` | | | identical; see V-note below |

Not captured: 200% text size, reduced-motion, real keyboard open over a sheet, real Android WebView (see section 5).

## 3. Findings

### V1 Code sheet grows 48 px and the field jumps when the code is your own link
- Severity: minor
- Surface: web-phone, android-embed
- Where: "I have a code or link" sheet, 412 embed light/dark (also 360)
- Steps: 1. Partners with one waiting link. 2. Add partner, "I have a code or link". 3. Type your own code.
- Expected: the field stays where it is while you type (owner rule "controls never move").
- Actual: sheet is 226 px tall empty or wrong code, 274 px once the own-link result shows Copy and Send link; the input moves from y=803 to y=755 (48 px up). A wrong code adds no height at 412, but at 360 the error wraps to two lines and adds about 13 px.
- Evidence: `qa-visual-r1/20-code-empty_412_embed.png`, `22-code-own_412_embed.png`, `21-code-wrong_360.png`, `22-code-own_360.png`; measured `inputTop` 803 / 803 / 803 / 755.
- Rule broken: owner rule "Controls never move"; layout shift on state change.
- Fix direction: reserve the result area's height (the larger of own-link and error) from the start, or show the own-link actions without growing the sheet; keep error to one line or reserve two.

### V2 "Cancel link" row is 40 px tall to tap
- Severity: minor
- Surface: web-phone
- Where: waiting sheet (`pp-row-main`), 360/412/600
- Steps: tap the waiting link row, look at "Cancel link".
- Expected: 44 px minimum tap target (CLAUDE.md phone rule).
- Actual: the button inside the row measures 40 px high (348 x 40 at 412); the 8 px row padding above and below is not tappable. All other rows, radios, switch rows and buttons measure 44 px or more, or 48 px through the `.btn::before` hit area.
- Evidence: `qa-visual-r1/23-waiting-sheet_412_embed.png`; DOM audit.
- Rule broken: 44 px targets; `--row-1` is 56 px.
- Fix direction: make the whole `.pp-row.one` (56 px) the target, as the other rows do (`align-self: stretch`, zero vertical padding on the button).

### V3 Loading states do not match the loaded layout
- Severity: minor
- Surface: web-phone, android-embed
- Where: `/partners/p/:id` and `/join/:code` while loading, 360 and 412
- Steps: open either with a slow network.
- Expected: placeholders that keep the final structure, and a stable top bar.
- Actual: (a) person page top bar shows only the back arrow, then the name pops in; (b) person skeleton is head plus two big blocks, loaded page has head, ask card, Their days card, rows, so content below shifts; (c) join skeleton is head plus two thin bars, loaded page has two-line title, text, three level rows, buttons; (d) list skeleton rows are blank slabs with no avatar or name shapes (`pp-skel-name` exists in the CSS but the list rows show none).
- Evidence: `qa-visual-r1/52b-person-loading_412_embed.png`, `53b-join-loading_412_embed.png`, `54b-list-loading_412_embed.png` vs `40-person-both_412_embed.png`, `31-join-they-ask_412_embed.png`.
- Rule broken: owner rule "nothing jumps when data loads"; design 4.1 (skeleton rows same height as person rows).
- Fix direction: avatar circle and name bar inside each list skeleton row; keep the top bar title area occupied (placeholder or cached name); size join skeleton blocks to the loaded sections.

### V4 Single orphan word in key headings at 360
- Severity: polish
- Surface: web-phone
- Where: hello title "Partners help you stay on / track" (360 light/dark); "This link doesn't work any / more" (360, join dead)
- Evidence: `qa-visual-r1/01-list-none_360.png`, `33-join-dead_360.png`; one line at 412 (matches prototype).
- Rule broken: no orphans in key headings.
- Fix direction: balanced wrapping on `.pp-hello-title` and the join message heading (`text-wrap: balance`).

### V5 Person's name appears twice at the top
- Severity: polish
- Surface: web-phone
- Where: person page, all widths. Top bar "Sam" and, 16 px below, the large "Sam".
- Evidence: `qa-visual-r1/40-person-both_412_embed.png`, `44-person-long-name_600.png`. The prototype did the same, so this is fidelity-correct, but it is duplicated text and at 600 the long name is cut in both places.
- Rule broken: dislike "duplicated" content.
- Fix direction: leave the top bar title empty or generic, or drop the large name; ask the designer.

### V6 Close X on the Share sheet only
- Severity: polish
- Surface: web-phone
- Where: Share my days has an X; Ask to see their days, code, waiting sheets do not (same handle and title style).
- Evidence: `qa-visual-r1/11-share-sheet_412_embed.png` vs `13-ask-sheet_412_embed.png`, `23-waiting-sheet_412_embed.png`. The prototype shows the same.
- Rule broken: consistency of sheet chrome.
- Fix direction: decide a rule (full-height sheets get X, short ones do not) and note it in the design, or give all four the same.

### V7 "Ask to see their days" icon is heavier than its neighbours
- Severity: polish
- Surface: web-phone
- Where: empty-state rows and Add menu: share and key icons are outlined, "group" is a filled glyph that looks smaller.
- Evidence: `qa-visual-r1/01-list-none_360.png`, `10-add-menu_412_embed.png`. Same as prototype.
- Rule broken: one icon set, consistent weight.
- Fix direction: use an outlined people icon of the same optical size.

### V8 Wide phones (600 px) stretch rows and sheets to full width
- Severity: polish
- Surface: web-phone
- Where: 600 px list, sheets, join page. Rows are 570 px wide, the code box is 560 px, the level rows span the sheet.
- Evidence: `qa-visual-r1/contact-c1.png`.
- Rule broken: line length / sensible max-width on wide phones and small tablets.
- Fix direction: optional content max-width (about 480 px, centred) for the page body and sheets; low priority.

## 4. Checked and fine (no finding)

- **Desktop identical:** 1280, 1440 and 861 px, light and dark: `/partners` (many, none), `/join/:code` (give, dead) and the partner dashboard are pixel-identical to `main` (only a 2 x 5 px anti-aliasing difference on one card corner at 1280 light, an entry animation frame). 860 px and below is the phone layout. On a wide window `/partners/p/:id` redirects to the list, where `main` renders a broken partner dashboard (expected, as designed).
- **Tokens:** only `var(--...)` colours, spacing and type; list gaps 2 px follow the grouped-list pattern; letter-spacing literals match the type tokens.
- **Spacing:** same row padding (8/16), card padding (`--card-pad`), section label inset (4 px) and gaps everywhere on the page; sections have more space between than inside.
- **Contrast** (computed, 412 embed): lowest text 5.84:1 ("Open their days", light), tonal card 7.19:1 dark, buttons 6.28 to 7.71:1, secondary text 7.2 to 10.9:1. Amber accent checked visually (light and dark), tonal card, FAB and radios are legible.
- **Tap targets:** rows, radios, switch rows, menu items, FAB, all buttons (40 px plus 48 px hit area from `.btn::before`) pass; only V2.
- **Insets (embed):** content ends 48 px above the bottom (sab 24 px) on person and join pages; sheet buttons clear the gesture bar; bars reach the edges.
- **FAB:** 16 px clearance below the last row when scrolled to the end; menu opens above the FAB, right-aligned, within 320 px or screen width minus 32 px at 360.
- **Truncation:** long names ellipsize in rows, top bar and sheets; person name clamps to two lines; no clipping mid-glyph.
- **Dark mode:** surfaces, tonal card, snackbar (inverse), sheets, dividers and skeletons all use tokens; nothing pure black/white.
- **Fidelity to the approved prototype:** layout, copy, rows, tonal ask card, sheets, code box, level rows, snackbars match `docs/work/partners/a/*.png`. Sanctioned deviations from the design: no live numbers in "Their days" (static card), no "Tell them when something is blocked" switch (M2 not applied), 8-character codes, level picker dimmed while the link is made.

## 5. Contact sheets (most useful)

- `qa-visual-r1/contact-a1.png` list states 360 light/dark; `contact-a2.png` add menu and share/ask sheets 360; `contact-a3.png` code sheets and /join 360; `contact-a4.png` person pages 360.
- `contact-b1.png` list and sheets 412 embed; `contact-b2.png` snackbars, 20 people, focus, person parts 412 embed.
- `contact-c1.png` 600 px; `contact-d1.png` amber accent; `contact-e1.png` loading states and joins (V3); `contact-f1.png` 360x640 short phone.
- V1: `20-code-empty_412_embed.png`, `22-code-own_412_embed.png`. V3: `52b`, `53b`, `54b`.

## 6. Check on a real device (owner)

- Android WebView: sheet entry spring, FAB collapse on scroll, Add menu position, snackbar above the gesture bar, status bar overlap on the top bar (sat 32 px was emulated).
- Keyboard over the code sheet and the Share sheet: does the field stay visible, and does the sheet resize with the keyboard (V1 gets worse when the keyboard shrinks the viewport).
- A small phone (360 x 640) with the Share sheet and "Pick each part": body scroll between title and buttons feels right (shot `71s-share-parts_360_embed.png` looks fine).
- 200% font size and TalkBack reading order (not capturable here).
- Press feedback (scale 0.98, 100 ms) and the row fold when cancelling a link, motion not visible in stills.

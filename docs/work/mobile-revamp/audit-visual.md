# Visual audit: phone experience (mobile revamp input)

Auditor: ui-qa-inspector · Date: 2026-12-09 · Branch: `mobile-revamp` (967b7a6) · Scope: Android app = web app in the WebView at 360/412 px, plus the native Android screens (Roborazzi).

## 1. Verdict: **FAIL**

| Severity | Count |
| --- | --- |
| blocker | 1 |
| major | 25 |
| minor | 11 |
| polish | 3 |

The phone app has no shared rhythm. Card padding comes in 9 different values. There are 6 list-row systems, 2 segmented-button styles, 4 section-header styles, 6 chip shapes and 4 leading-icon sizes. The type ramp is the compact desktop one, so text is a step smaller than Material. Two headers are stacked on every page. Most findings come from 6 missing system pieces (section 6). Fixing those pieces will clear most of the list.

### How this was rendered (read before reusing the numbers)

- Every screenshot and measurement here uses my own harness, `/tmp/va/h.py`, in the **current app mode**. The bridge has `syncNow`, `open()` returns true only for `/phone/*`, `--sat: 32px` and `--sab: 24px` are set (also `--sab: 48px` for 3-button navigation), and the viewports are true 412×915 and 360×780 at DPR 2 with `is_mobile` and `has_touch`. The old legacy-embed baseline was not used for any finding.
- The director's corrected `tools/screens/shoot.py` still differs from the real app in 2 ways:
  - (a) It never sets `--sat`/`--sab`, so the top bar and nav insets render at 0.
  - (b) `open()` returns `true` for **every** path. In the real app (`Nav.kt` opener) it is true only for `/phone/*`. So every `openPath()` navigation is swallowed in the harness: the Back buttons on the profile editor and Strict page, and the post-import jump.
- Fake-backend gaps were not reported as product issues. Partners and Join were rendered with `share_list` and `share_peek` mocked; the partner dashboard (`share_view`) was not mocked.

## 2. Coverage matrix

Legend: ✅ captured and reviewed · — not captured. Phone widths are the scope; tablet and desktop were not part of this phone audit.

| Screen | 412 L | 412 D | 360 L | Full page | Open states / other |
| --- | --- | --- | --- | --- | --- |
| Today | ✅ | ✅ | ✅ | ✅ | span menu, device menu, app sheet (L/D), sort, search, Categories tab, legend filter, timeline tap, focus, accents teal and mono-dark, empty, long names |
| Day / Week / Month / Range | ✅ | ✅ | ✅ | ✅ | week row tap, month cell tap, custom range sheet, empty |
| Blocking | ✅ | ✅ | ✅ | ✅ | toast, focus, amber accent, empty, 9 long-named profiles |
| Profile editor | ✅ | ✅ | ✅ | ✅ | Websites (L/D), Keywords, Channels, Advanced, Block something else, Schedule (L/D), Never block, ⋮ menu, rose-dark accent, long name |
| New profile | ✅ | ✅ | ✅ | — | auto-focused title |
| Hide YouTube / Instagram | ✅ | ✅ | ✅ | ✅ | — |
| Strict list / Computers | ✅ | ✅ | ✅ | ✅ | PC detail, Turn off → snackbar (sab 24/48), empty |
| Partners / Join | ✅ | ✅ | ✅ | — | with mocked shares, Invite sheet, Enter-code sheet |
| Categories | ✅ | ✅ | ✅ | ✅ | New category, edit category, long names |
| Settings + 8 sub-pages | ✅ | ✅ | ✅ | ✅ | device edit sheet, Add a PC app sheet, empty devices |
| Login | ✅ | ✅ | ✅ | — | — |
| Native Android (Roborazzi, CI 967b7a6) | ✅ | ✅ | — | — | welcome, checklist, browsers, strict off/on/teal, unlock method, advanced, turn-on dialog, unlock sheet, cooldown, block screen, block-screen settings |
| Hover | n/a on phone | | | | sticky-hover check only (V-25) |
| Loading | CLS + position sampling at 150/300/600/1200/2500 ms on 9 pages (V-24) | | | | |
| Error | — (the fake backend returns no errors; not reachable without fixture edits) | | | | |

All shots are in `/home/claude/shots/audit-visual/`:
- `vp_*`: viewport-only
- `full_*`: whole page
- `st_*`: open states
- `acc_*`: accents
- `long_*`: long content
- `empty_*`: empty states
- `pt_*`: partners
- `native/`: Roborazzi
- `cs_*`: contact sheets
- `tile_*`: long pages in columns

Raw measurements are in `/tmp/va/meas_360.json`.

Global measurements (360×780, light, all pages):
- `.main` padding is `4px 10px 24px`, with a 12 px gap between content blocks.
- The top bar is 88 px tall (56 + 32 inset) with padding `32px 8px 0 12px`.
- The bottom nav is 96 px tall (72 + 24 inset).
- No page scrolls horizontally at 360, including with long content.

## 3. Findings (sorted by severity)

### V-01 "Where your time went" controls move when you search, filter or sort
- Severity: blocker
- Surface: web-phone, android-embed
- Where: Today, Day, Week, Month and Range · `.where-list > .card-head` (`activity/Where.tsx`, `v2.css:586-591`) · 412 and 360
- Steps:
  1. Open Today and scroll to "Where your time went".
  2. Tap Search.
  3. Close it, then tap "Wasted" in the hero legend.
  4. Tap Sort.
- Expected: the title, the Apps/Categories switch, Sort and Search stay where they are; the search field and the filter chip get reserved space.
- Actual:
  - Search: the Apps/Categories switch disappears, and Sort jumps from the left (x=26) to the far right (x≈384) of the header.
  - Legend filter: a "Wasted ✕" chip is inserted after the title and pushes the switch, Sort and Search down to a second row.
  - Sort: a "Latest first" line appears under the tools and every row moves down 24 px.
  - Even at rest, Sort and Search sit alone on a second line, 4 px further in than the title (x=26 vs 22).
- Evidence: `st_search_412.png`, `st_legend-filter_412.png`, `st_sort_412.png`, sheet `cs_st_inline1.png`
- Rule broken: owner rule "Controls never move"
- Fix direction: one fixed toolbar row: title (ellipsis) + switch + Sort + Search, always in the same slots. Search expands in place over that row (M3 search bar). The filter and sort state show as a chip in a reserved second line that is always present.

### V-02 Two stacked headers on every page; sub-pages have no top app bar
- Severity: major
- Surface: web-phone, android-embed
- Where: `App.tsx` `MobileTop` + every `.page-head.v2` · all pages
- Steps: open any page at 360×780.
- Expected: one M3 small top app bar per screen. It carries the page title, Back on sub-pages and the page actions. Content starts right under it.
- Actual:
  - A "Gatekeeper" brand bar (88 px with inset) sits on every page.
  - Under it, the page draws its own title block. On Today that block is 104 px (title 28, date 24, controls 44) plus a 12 px gap. The first data (the hero) starts at **y=208**.
  - With the 96 px bottom nav, **39 % of a 780 px screen is chrome before any content.**
  - On sub-pages (Strict, Settings › General, Categories, the profile editor) the back arrow sits in the page body under the brand bar, so the title starts at x=66 on sub-pages and x=10 on top pages.
  - The brand bar never changes.
- Evidence: `crop_header_stack_360.png`, `cs_vp_today.png`, `cs_vp_strict.png`, `cs_vp_set-general.png`
- Rule broken: owner rule "Phone = phone app … never a squeezed copy"; M3 top app bar; owner dislike "too much padding"
- Fix direction: replace `MobileTop` + `.page-head` with one kit `TopBar` (title 22/28, Back on sub-pages, up to 2 actions). Drop the brand bar after sign-in. Put the Today/Day controls in a sticky toolbar under the bar.

### V-03 Card padding has 9 different values on phones
- Severity: major
- Surface: web-phone
- Where: measured at 360 with `getComputedStyle` (padding top/right/bottom/left):

  | Card | Padding |
  | --- | --- |
  | `.hero` | 18 |
  | `section.card.pad` (Timeline, Weeks, Calendar) | 16 (`v2.css:219`) |
  | `.card.pad` (Devices download, Categories Test) | 14 (`--card-px`) |
  | `.set-card` | 12 (`v2.css:379`) |
  | `.hide-group` | 16/8/8/8 |
  | `.adult-card` | 14/16/14/12 |
  | `.hide-tile` | 14/14/14/12 |
  | `.lock-banner` (Strict Mode row) | 12/10/12/16 |
  | `.where-list` | 14/8/8/12 |
  | `.strict-devs` | 4 |

- Steps: open Today, Blocking and Settings › General and compare the inner edges.
- Expected: one card padding token on phones (16) used everywhere.
- Actual: as above. `tokens.css:3` says "one padding … everywhere (phones: see mobile.css)", but `mobile.css` does not exist, and the token is overridden in 8 places.
- Evidence: `/tmp/va/meas_360.json` (cards), `cs_vp_today.png`, `cs_vp_blocking.png`
- Rule broken: CLAUDE.md "No … one-off spacing"; the tokens' own comment
- Fix direction: `--card-pad: 16px` on phones; delete the per-component overrides; cards in a list use a list component (V-06), not their own padding.

### V-04 Inner left and right edges don't line up between neighbouring cards
- Severity: major
- Surface: web-phone
- Where: Today and Blocking at 360
- Steps: compare the first text or icon x position in each card.
- Expected: one content edge, x=26 with a 10 px gutter and 16 px card padding (or x=32 with a 16 px gutter).
- Actual:
  - Today: the hero number is at x=28, "Timeline" at x=26, "Where your time went" at x=22, the first app icon at x=30.
  - Blocking: text starts at x=62 in the Strict row, 72 in profile rows, 70 in the adult and hide cards.
  - Blocking switches end at 334 in the profile and adult rows and 336 in the hide tiles.
  - Section labels are at x=14 while cards start at x=10.
- Evidence: `cs_vp_today.png`, `cs_vp_blocking.png` (DOM measurements in /tmp/va)
- Rule broken: alignment; same component, same metrics
- Fix direction: comes free with V-03 and V-06 (one padding, one row component, one leading-slot width).

### V-05 Page gutter is 10 px, matching nothing else
- Severity: major
- Surface: web-phone, android-native
- Where: `v2.css:375` (`.main { padding: 4px 10px 24px }`); `app.css:43` (top bar `padding-left: 12px`)
- Steps: open any page.
- Expected: one 16 px phone margin (M3 compact), the same as the native screens.
- Actual:
  - Cards are at x=10, the brand logo at x=12, section labels at x=14.
  - The native Strict, Setup and Browsers screens use a 16 dp margin (measured on Roborazzi: 48 px at 3×).
  - Opening This phone › Strict from the web jumps the content edge by 6 px.
- Evidence: `cs_vp_settings.png`, `native/5a_strict_off_light.png`
- Rule broken: M3 layout margins; consistency between web and native
- Fix direction: a `--gutter` token (16) used by `.main`, the top bar and sheets.

### V-06 Six list-row systems; row heights 48–69 px, leading icons in 4 sizes
- Severity: major
- Surface: web-phone
- Where:
  - `.rows > .r`: 50/52/54/64 px, 3 paddings (Blocking, profile editor, Settings, This phone)
  - `.set-row`: 48–69, separated by dividers
  - `.sd-row`: 68 (Strict)
  - `.wl-row`: 48
  - `.cat-node`: 52
  - `.rule-line`: a white table with a border
  - `.share-main` (Partners)
  - `.notify-row`
  - `.plist-row`: 76/92

  Leading containers: a bare 24 px icon (This phone, Tracking, Strict banner), `appmark` 30 r8 (dashboard), `lead-icon` 36 r10 (Blocking, Settings), `sd-ic` 40 r12 (Strict).
- Steps: compare Settings, This phone, Strict and Blocking.
- Expected: one M3 list item (one-line 56, two-line 72), one leading slot (40 container or a 24 icon, not both), grouped lists styled the same way.
- Actual: on the same Blocking page, Profiles is a joined group (2 px gaps, 4 px inner radii) while Hide distractions is separate cards (8 px gaps, 12 px radii). Settings uses joined boxed-icon rows; its This phone sub-page uses bare icons with no gaps.
- Evidence: `cs_problems_consistency.png`, `cs_vp_set-phone.png`, `cs_vp_strict.png`
- Rule broken: consistency; M3 lists
- Fix direction: a kit `ListRow` (leading, headline, supporting, trailing) + `ListGroup` (one grouped style); move every row type onto it.

### V-07 The phone uses the compact desktop type ramp; off-scale sizes, 10 px text, synthetic weights
- Severity: major
- Surface: web-phone
- Where: `tokens.css:142` ("one size step down"); leaf-text census over all pages at 360
- Steps: count font sizes.
- Expected: M3 phone roles: list headline and body 16/24, supporting text 14/20, labels 12–14/16–20; nothing under 11 px.
- Actual:
  - 2,503 text leaves are at 14/20, so list headlines are a step smaller than Material.
  - Off-scale sizes: 18/24 (44 uses: brand, strict hero, detail heads), 11/16, 13/20, 12/18, 12/20, and 10/14 (30 uses: month-cell totals, week-bar values, day7).
  - Weights 600 (bottom-nav active label, accent names), 700 and 900 (Appearance), while only Roboto 400/500/700 are loaded, so 600 renders as 700.
- Evidence: font census in `/tmp/va/meas_360.json`; `full_month_360.png`
- Rule broken: CLAUDE.md "Only sizes/weights from the type scale"; M3 type scale; legibility
- Fix direction: a phone ramp under `@media (max-width: 860px)` that remaps the roles (`t-bl` → 16/24, `t-bm` → 14/20 …); minimum 11 px; weights 400 and 500 only.

### V-08 Two segmented-button styles; the dashboard one isn't Material and is 28 px tall
- Severity: major
- Surface: web-phone
- Where: `v2.css:51-57` (`.card-head .seg`) vs `base.css:157` (`.seg`)
- Steps: compare Timeline "Apps | Rating" with Settings › Notifications and the Invite sheet.
- Expected: one M3 segmented button (outlined, 40 px, check on the selected segment), used everywhere.
- Actual: the dashboard uses an iOS-style grey track with a white raised thumb. It is 32 px tall with 28 px segments (58×28 and 65×28). Notifications, Invite and Login use the M3 outlined style at 40 px. The two styles appear on the same flows.
- Evidence: `cs_vp_today.png` vs `cs_vp_set-notifications.png`, `cs_st_misc.png`
- Rule broken: M3; 44 px targets
- Fix direction: delete the `.card-head .seg` and `.page-head.v2 .seg` overrides; one kit `Seg` at 40 px visual with a 48 px target.

### V-09 Switches are 40×24; on hide pages the switch is the only tap target
- Severity: major
- Surface: web-phone
- Where: `base.css:88`; Hide YouTube (28 switches), Hide Instagram (18), Tracking, the profile editor header, the adult card, schedule sheet toggles
- Steps: open Blocking › YouTube and tap a row label.
- Expected: an M3 switch (52×32 visual, 48 target), with the whole row as the target.
- Actual: the switch is 40×24. `.hide-group .rows.flat > .r` is a plain `div` (no role, cursor `auto`), so the label does nothing and the target is 40×24.
- Evidence: `cs_vp_hide-youtube.png`; DOM check
- Rule broken: owner rule "44 px minimum targets"; WCAG 2.5.8
- Fix direction: kit `Switch` at the M3 size; `ListRow` with a trailing switch makes the whole row toggle it.

### V-10 The snackbar sits on top of the bottom nav
- Severity: major
- Surface: web-phone, android-embed
- Where: `base.css:139` (`.snackbar { bottom: 84px }`)
- Steps: Strict › Computers and browsers › Turn off.
- Expected: the snackbar sits 8–16 px above the nav, whatever the inset.
- Actual:
  - Gesture navigation (`--sab` 24): the nav top is at y=819 and the snackbar spans 787–831, a **12 px overlap**.
  - 3-button navigation (`--sab` 48): the nav top is at 795, a **36 px overlap** that covers the "Blocking" label and indicator.
  - The snackbar is a 55 px pill ("Saved"), not a full-width phone snackbar.
- Evidence: `cs_snackbar.png` (`st_snackbar_sab24_412.png`, `st_snackbar_sab48_412.png`)
- Rule broken: content hidden behind the bars; M3 snackbar
- Fix direction: `bottom: calc(72px + var(--sab) + 8px)`, left and right 16 px; better, a kit snackbar that knows the nav height.

### V-11 Empty-state buttons get a 32 px grey icon (1.4:1 on purple)
- Severity: major
- Surface: web-phone
- Where: `base.css:149` (`.empty .icon` also matches icons inside buttons) · Today, Week and Month with no devices ("Get Gatekeeper"), Blocking with no profiles ("New profile")
- Steps: open the app with a new account.
- Expected: an 18 px icon in `--on-primary` (or `--on-secondary-container`).
- Actual: the icon is 32 px in `--outline` (#79747e) on `--primary` (#6750a4): **1.43:1**. It is oversized and muddy on the first screen a new user sees.
- Evidence: `crop_empty_button_360.png`, `cs_empty.png`
- Rule broken: WCAG 1.4.11 (3:1); "Only token colours … correct pairs"
- Fix direction: scope the rule to `.empty > .icon`.

### V-12 Rule rows in profile sheets: text sits 10 px below its checkbox and ✕
- Severity: major
- Surface: web-phone
- Where: `app.css:250`, `v2.css:408` (`.rule-line` phone grid; the empty `.k` row) · Websites, Keywords, YouTube channels, Advanced rules and Never block sheets; category rules
- Steps: profile editor › Websites.
- Expected: checkbox, value and ✕ share one centre line.
- Actual (measured): row 53 px; checkbox and ✕ centred at y=795; the value centred at y=805. Every rule line is 10 px off. The list is also a bordered white "table" (`--surface-lowest` with an `--outline-variant` border), unlike any other list. YouTube handles use Roboto Mono.
- Evidence: `crop_rule_lines_412.png`, `cs_st_profile.png`
- Rule broken: alignment; one list style; one font
- Fix direction: collapse the empty key row on phones; render the list with `ListRow` (leading checkbox, trailing remove); handles in the body font with `--on-surface-variant`.

### V-13 Save buttons and doubled titles in the category editor; Save in the device sheet
- Severity: major
- Surface: web-phone
- Where: Settings › Categories › New category or any category; Settings › Devices › ✎
- Steps: open a category; open the device rename sheet.
- Expected: edits save automatically, with no Save button; the title shown once.
- Actual: a filled "✓ Save" button sits in the category card header, and the device sheet ends "Remove · Cancel · Save". "Social media" (and "New category") appears both as the page title and as the card title.
- Evidence: `st_cat-open_412.png`, `st_new-cat_412.png`, `st_device-edit_412.png` (`cs_st_inline2.png`, `cs_st_misc.png`)
- Rule broken: owner rule "no Save buttons (auto-save)"
- Fix direction: auto-save on blur or change (as the profile editor does); remove the card title; the device sheet keeps only Remove.

### V-14 Text below 4.5:1 (light), and disabled text in dark
- Severity: major
- Surface: web-phone
- Where: automated sweep of every text leaf against its composited background (both themes)
- Steps: n/a (sweep)
- Expected: ≥ 4.5:1 for text under 18.66 px.
- Actual:
  - `--outline` used as a text colour (`.c-faint`, timeline and week axis ticks, "· so far", "28m at the same time"): **4.13** on `--surface-low`.
  - Categories rating labels as 12 px text: Bad #e8710a **2.80**, Okay **3.01**, Neutral **3.14**, Good **4.19**. The trend "22 %" (#2e8540) is **4.19**.
  - Week › Weeks rows at `opacity: 0.55`: **3.74**.
  - Dark "No data": **2.56**.
- Evidence: contrast script `/tmp/va/contrast.js`; `cs_vp_categories.png`
- Rule broken: WCAG 1.4.3
- Fix direction: text uses `--on-surface-variant`, never `--outline`; rating colours appear only as dots or chips with `--on-*` text, or get a text-safe tone; "no data" rows use `--on-surface-variant` without opacity.

### V-15 The active destination jumps between the bottom nav and a "selected" gear in the top bar
- Severity: major
- Surface: web-phone
- Where: `App.tsx:76` (`MobileTop` `IBtn kind="selected"`)
- Steps: tap the Settings gear; open Settings › Categories.
- Expected: one nav system. Either Settings is a fourth bottom destination with a filled icon, or the top-bar action never shows a selected state and the bottom nav keeps the last destination active.
- Actual: on Settings, its sub-pages and Categories, **no bottom-nav item is active**. The top-bar gear becomes filled inside a 48 px secondary-container circle, which M3 top-bar actions never show.
- Evidence: `cs_vp_settings.png`, `cs_vp_categories.png`
- Rule broken: owner rule "filled icon for the active nav item"; no duplicated navigation
- Fix direction: make Settings a bottom-nav destination ("You" or "Settings"), or keep the gear a plain action and keep the nav state.

### V-16 The profile title input clips mid-glyph
- Severity: major
- Surface: web-phone
- Where: `.title-input` in the profile editor head · 360
- Steps: open "YouTube rabbit holes" at 360.
- Expected: an ellipsis in display mode (a full field only while editing), or the title wraps to 2 lines.
- Actual: "YouTube rabbit h" is cut through a letter (input scrollWidth 208 > 164); with a long name, "Late-night doom".
- Evidence: `crop_title_clip_360.png`, `long_editor_360.png`
- Rule broken: "truncation with ellipsis … never clipped mid-glyph"
- Fix direction: show a title text with ellipsis that becomes the field on tap; or move the name into the top app bar title (V-02) with Rename in ⋮.

### V-17 Header actions sit in 3 places, and 40 px buttons have 16 px corners
- Severity: major
- Surface: web-phone
- Where:
  - Placement:
    - Blocking: "New profile" beside the title (`.one-line`).
    - Partners: "Enter a code" + "Invite" on a second line, left-aligned.
    - Categories: "New category" under the title.
  - Shape: `base.css:32` (`.btn` radius 16) + `v2.css:524` (`.btn { min-height: 40px }` on phones).
- Steps: compare Blocking, Partners and Categories; look at any tonal button.
- Expected: one placement (top-bar action, or an FAB for the primary create action on phones) and fully rounded 40 px buttons (radius 20).
- Actual: three placements. The 40 px buttons (New profile, Invite, Download APK, Add a PC app, Sign out, Turn off) have 16 px corners, so they look slightly squared beside the 20 px-radius `.btn.big` on Login and the 22 px-radius chips.
- Evidence: `cs_vp_blocking.png`, `cs_vp_partners.png`, `cs_vp_categories.png`
- Rule broken: consistency; M3 common buttons
- Fix direction: `--btn-h: 40px` and `--btn-r: 20px` on phones; header actions go into the `TopBar` (V-02); create actions use an M3 FAB.

### V-18 The day-navigation pill is 36 px beside 44 px buttons, and its arrows overflow it
- Severity: major
- Surface: web-phone
- Where: `v2.css:35` (`.daynav { height: 36px }`) + `v2.css:520` (`.dash-bar .daynav .ibtn { 44px }`)
- Steps: look at the Today control row.
- Expected: all three controls share one height and one top edge.
- Actual: the "Day" and "All" buttons are 44 px with their top at 152; the ‹ › pill is 36 px with its top at 156, so its 44 px arrow buttons stick out 4 px above and below the grey pill. The row looks uneven.
- Evidence: `cs_vp_today.png`; measurements in this report
- Rule broken: alignment; consistent heights
- Fix direction: a 40 px pill with 40 px arrows (and a 48 px hit area via padding), or a single height token for the toolbar.

### V-19 Partners rows put their trailing controls in opposite orders
- Severity: major
- Surface: web-phone
- Where: Partners (mocked data) · 412 and 360
- Steps: open Partners with one "You see" and one "See you" partner and a pending invite.
- Expected: the same trailing slot order on every row (chevron last), with the overflow (⋮) in one fixed spot.
- Actual:
  - "You see" row: ⋮ then ›.
  - "See you" row: › then ⋮.
  - Invite row: › in the middle, then the code button and ✕; its text squeezes to 3 lines ("Waiting for them / to accept · Sees / everything") in about 92 px.
- Evidence: `cs_partners.png` (`pt_partners_412.png`, `pt_partners_412_dark.png`)
- Rule broken: consistency; controls in the same place
- Fix direction: `ListRow` with a single trailing slot (a chevron, since the row opens details); move ⋮ actions into the detail sheet; the invite code goes in the supporting line or the sheet.

### V-20 App detail sheet rows truncate because a bar column is kept on phones
- Severity: major
- Surface: web-phone
- Where: `.bd-row` grid (`app.css:459`, `v2.css:157`) inside `.sheet-detail`
- Steps: Today › tap youtube.com.
- Expected: names readable; bars under the name (as in the main list) or dropped.
- Actual: at 412 the name column is about 110 px: "Channel not reco…", "@AsmonTV · 1 vid…"; worse at 360.
- Evidence: `st_app-sheet_412.png`, `st_app-sheet_412_dark.png` (`cs_st_dash.png`)
- Rule broken: avoid needless truncation; designed for phones
- Fix direction: on phones, use the `wl-row` layout (bar under the text, time trailing).

### V-21 Four section-header styles, and a duplicated "Account" header
- Severity: major
- Surface: web-phone
- Where:
  - `.sec-label` 14/20 500 outside cards at x=14 (Blocking, profile editor, Devices "Add a device").
  - `.card-head .t-tm` 14/20 inside cards (Today, Settings "Your day", "Theme").
  - `.hide-group h2.t-ts` 13/18 inside cards (Hide pages).
  - Sheet sub-labels: "Days and hours" 13/18 500, "On your phone, look for them in" 12/16, "What they see" 12/16.
- Steps: compare Blocking, Settings › General, Hide YouTube and the sheets.
- Expected: one M3 list subheader (title-small 14/20 500, `--on-surface-variant` or `--primary`), always placed the same way relative to its group.
- Actual: as above. Settings › Account shows the page title "Account" and then a card titled "Account".
- Evidence: `cs_vp_hide-youtube.png`, `cs_vp_set-account.png`, `cs_st_profile.png`
- Rule broken: consistency; "Don't over-explain"
- Fix direction: a kit `SectionHeader` used by `ListGroup`.

### V-22 Tap targets under 44 px
- Severity: major
- Surface: web-phone
- Where (measured at 360):

  | Control | Size (px) |
  | --- | --- |
  | Hero legend filters ("Well spent", "Neutral", "Wasted") | 138×22, 120×22, 122×22 |
  | Card switches (V-08) | 58×28, 65×28 |
  | "Today" jump chip | 52×24 |
  | "13 more" | 61×32 |
  | Week › Day-by-day rows | 308×34 |
  | Timeline blocks | 2–6 wide |
  | Category colour swatches | 28×28 |
  | Schedule day circles (at 360) | 42×42 |
  | Rating chips, "Video Bad", "Block" in the app sheet | 32 high |
  | Small fields ("Your name", "Search PC apps", Categories Test) | 30 high |
  | Category rule selects | 32–34 high |
  | Text and tonal buttons | 38–40 high |

- Steps: n/a (DOM sweep, `/tmp/va/measure.js`)
- Expected: ≥ 44×44 (owner rule).
- Actual: as above.
- Evidence: `/tmp/va/meas_360.json` (`small`), `cs_st_profile.png`, `cs_st_inline2.png`
- Rule broken: owner rule "44 px minimum targets"; WCAG 2.5.8
- Fix direction: component-level fixes through tokens (`--target: 48px`, `--field-h: 48px`, chip height 40 with a 48 px hit area); the timeline needs a tap-to-inspect gesture instead of tapping 2 px blocks.

### V-23 Mixed field heights in one form; placeholders clip
- Severity: major
- Surface: web-phone
- Where: category editor (Name 46, "Inside" select 34, rule selects 32, value field 36, Add 40); Websites, Keywords and Never-block sheets (field 46 beside a 40 Add); Schedule sheet
- Steps: open New category; open Websites.
- Expected: one field height (48 or 56); the Add button matches the field.
- Actual: as above. Placeholders clip mid-glyph: "Site or page, like reddit.com or youtube.com" and "Network name (any network when e".
- Evidence: `st_new-cat_412.png`, `st_websites_412.png`, `st_schedule_360.png`
- Rule broken: consistency; no clipped text
- Fix direction: `--field-h` token; shorter placeholders ("reddit.com or a page").

### V-24 Layout shift on load
- Severity: major
- Surface: web-phone
- Where: CLS measured with PerformanceObserver at 412:

  | Page | CLS | What moves |
  | --- | --- | --- |
  | Strict › Computers | **0.178** | settings card 488→436; buttons move as the state loads |
  | Settings › Devices | **0.175** | the "Add a device" cards drop 268→538 when the device list arrives |
  | Categories | **0.124** | the Test card drops 307→784 |
  | Blocking | **0.032** | the hide tiles insert |
  | Today, Settings, profile editor, Partners | ≈0 | — |

- Steps: open each page cold.
- Expected: skeletons sized like the content, or content first.
- Actual: as above.
- Evidence: script output (see section 5); `cs_vp_set-devices.png`
- Rule broken: owner rule "nothing jumps when data loads"
- Fix direction: skeleton rows with fixed heights per list (one kit `Skeleton` list); reserve the Strict state area.

### V-25 Hover styles stick after a tap in the WebView
- Severity: minor
- Surface: android-embed
- Where: 35 `:hover` rules (app.css 16, v2.css 13, base.css 6); none inside `@media (hover: hover)`
- Steps: tap a row, then scroll.
- Expected: no hover tint on touch.
- Actual: the tint stays on whatever ends up under the last touch point (seen on the "Music" row after scrolling).
- Evidence: `st_cats-tab_412.png`
- Rule broken: touch conventions
- Fix direction: wrap hover in `@media (hover: hover)`; pressed state through `:active` or `.state`.

### V-26 The device menu breaks with long names
- Severity: minor
- Surface: web-phone
- Where: `v2.css:47` (`.pop-wrap > .menu { min-width: 220px }`, which ends up fixed at 220)
- Steps: give devices long names; Today › All.
- Expected: one-line names with ellipsis, or a sheet on phones.
- Actual: names wrap to 3 lines, times wrap ("6h / 34m"), and rows touch with no vertical padding.
- Evidence: `long_device-menu_360.png` (`cs_long.png`)
- Rule broken: truncation; M3 menus
- Fix direction: an ellipsis on the label and a no-wrap time; or a sheet on phones.

### V-27 Tooltips can show on touch and run off the screen
- Severity: minor
- Surface: web-phone
- Where: `kit.tsx` `TooltipLayer` (`.tooltip { white-space: nowrap }`)
- Steps: tap a month cell (the tooltip showed for "28m at the same time" after the navigation).
- Expected: no hover tooltips on touch; or wrapping within the screen.
- Actual: "On more than one device at the same time. Counted once in the t…" is cut at the right edge at 360.
- Evidence: `st_month-cell_360.png`
- Rule broken: no off-screen content
- Fix direction: skip tooltips on `pointerType === 'touch'`; `max-width: calc(100vw - 16px)` with wrapping.

### V-28 The sign-in screen ignores dark mode and the insets
- Severity: minor
- Surface: android-embed
- Where: `Login.tsx` / `.signin-card` (`app.css:437`)
- Steps: dark theme → sign out.
- Expected: the app's theme (or the system theme) and a top padding based on `--sat`.
- Actual: always light, a white flash in a dark app. The top padding is a fixed 48 px.
- Evidence: `cs_vp_login.png`
- Rule broken: dark mode; insets respected
- Fix direction: apply `gk-theme`/`prefers-color-scheme` before the session; `padding-top: calc(var(--sat) + 24px)`.

### V-29 Undefined tokens, raw colours and inline styles
- Severity: minor
- Surface: web-phone
- Where:
  - Undefined: `--surface-container-high` (`v2.css:644`: the ask-row hover never shows), `--surface-container-low` (`v2.css:467`, falls back), `--field-bg`.
  - Raw colours: `#fff` (`app.css:218,225`), `#1c1b1f` (`app.css:227`), `#f4b400` (`app.css:413`, while `--star` exists), `rgba(0,0,0,.18/.12)` and `rgb(0 0 0 / .12)` shadows (`app.css:359,375`, `v2.css:55,302`), `--tl-other: #c9c4cf`.
  - Raw colours in TSX: `NEW_COLORS` (`activity/Where.tsx:353`, 10 hex values).
  - `style={{…}}` blocks: 81+ (Where.tsx 23, Dashboard 17, Categories 15, strict 11, Timeline 10, Settings 8, Partners 7, kit 5).
  - `tokens.css:3` points to a `mobile.css` that doesn't exist.
- Steps: grep.
- Expected: token-only components.
- Actual: as above.
- Evidence: grep output (section 5)
- Rule broken: CLAUDE.md "No raw colours, sizes or one-off spacing in components"
- Fix direction: see section 6.

### V-30 No spacing scale
- Severity: minor (root cause of V-03 to V-06)
- Surface: web-phone
- Where: all CSS
- Steps: grep.
- Expected: `--space-1…8` (4/8/12/16/24/32) and a radius scale.
- Actual:
  - 123 distinct `padding` declarations.
  - 25 `gap` values, including 1, 3, 5, 7, 14 and 18.
  - 30 `border-radius` values (1–24 px, 999 px, 50 %).
  - 19 `!important`.
- Evidence: grep output (section 5)
- Rule broken: tokens
- Fix direction: section 6.

### V-31 Bottom-nav metrics below M3
- Severity: minor
- Surface: web-phone
- Where: `app.css:45-49`
- Steps: measure.
- Expected: M3 navigation bar: 80 px, indicator 64×32, label 12/16 500.
- Actual: 72 px; indicator 56×30; active label weight 600 (rendered as 700).
- Evidence: `cs_vp_today.png`
- Rule broken: M3
- Fix direction: tokens `--nav-h: 80px`, `--nav-ind: 64x32`.

### V-32 Sheets close in two ways; title rows differ in height
- Severity: minor
- Surface: web-phone
- Where: `kit.tsx` Dialog
- Steps: open the Websites, Schedule, app, custom-range and Count-in-background sheets (✕ in the title) vs the Invite, Enter-code and Device sheets (a Cancel button).
- Expected: one pattern (drag handle + scrim tap; ✕ only on full-height sheets).
- Actual: both patterns. Title row heights 48 / 32 / 28 (Channels). Sheet surface is `--surface-high` (#ece6f0), while M3 bottom sheets use surface-container-low.
- Evidence: `cs_st_profile.png`, `cs_st_misc.png`
- Rule broken: consistency
- Fix direction: in `Dialog`, `close` defaults on phones; a fixed title-row height.

### V-33 Six chip shapes; chips orphaned on a second row
- Severity: minor
- Surface: web-phone
- Where:

  | Chip | Radius | Height |
  | --- | --- | --- |
  | `opt-chip` / `mini-chip` / allowance / Wait | 8 | 40 |
  | rating and `worth-steps` | 16 | 32 |
  | `level-chip` | 13 | 26 |
  | `filter-chip` | 14 | 28 |
  | `sd-state` | 999 | 24 |
  | `now-chip` | 12 | 24 |

- Steps: compare Blocking, Category, Strict and Today.
- Expected: M3 assist, filter and input chips (8 px radius, 32 visual, 48 target) and one status badge style.
- Actual: as above. "No NSFW on Reddit" sits alone at 360; the "Wait" chips wrap; 2 colour swatches are left on a second row.
- Evidence: `cs_vp_blocking.png`, `st_strict-pc_412.png`, `st_new-cat_412.png`
- Rule broken: consistency
- Fix direction: kit `Chip` variants; horizontal scroll rows or full-width segmented choices on phones.

### V-34 The hero and device rows reflow between 412 and 360
- Severity: polish
- Surface: web-phone
- Where: `.hero-legend`, `.hero-sub`, Settings › Devices
- Steps: compare Week at 412 and 360.
- Expected: the same structure at both widths.
- Actual: at 360 the device totals drop to a third line, "vs the 7 days before" wraps, and "Synced just / now" wraps.
- Evidence: `cs_vp_week.png`, `cs_vp_set-devices.png`
- Rule broken: rhythm
- Fix direction: put the device totals on their own row at every width; shorter supporting text.

### V-35 Focus rings clipped in segmented controls; every timeline block is a tab stop
- Severity: minor
- Surface: web-phone
- Where: `.seg { overflow: hidden }`; `.tl2-lane .blk` buttons
- Steps: Tab through Today.
- Expected: the full 2 px ring; one stop for the timeline.
- Actual: the ring is cut by `.seg`; tabbing walks through hundreds of 2–6 px blocks.
- Evidence: `st_focus_today_412.png`
- Rule broken: WCAG 2.4.7, 2.4.3
- Fix direction: an inset ring inside segments; a roving tabindex in the timeline.

### V-36 Empty Blocking shows "New profile" twice
- Severity: major
- Surface: web-phone
- Where: `pages/Profiles.tsx:53`
- Steps: a new account → Blocking.
- Expected: one create action, no "empty → add" card.
- Actual: "New profile" in the header and again in an empty card, which also has the 32 px icon bug (V-11).
- Evidence: `empty_blocking_360.png`
- Rule broken: owner rules "No needless steps / no empty state → add hops"; no duplicated actions
- Fix direction: drop the empty card's button; a short line under "Profiles" instead.

### V-37 Native screens and web screens look like two apps
- Severity: major
- Surface: android-native, android-embed
- Where: Roborazzi `native/*.png` vs web
- Steps: Blocking › Strict Mode › This phone (opens native).
- Expected: the same top bar, margins, row heights and type.
- Actual:
  - Native: a 16 dp margin, an M3 top app bar with the page title, no bottom nav, 56 dp rows.
  - Web: a 10 px gutter, the brand bar + an in-page title, 52–68 px rows.
  - The same "Strict Mode" title appears in two different header styles one tap apart. The native Strict-on screen dims a disabled row's text but not its chevron (`5f_strict_on`).
- Evidence: `cs_native_1.png`, `cs_native_2.png` vs `cs_vp_strict.png`
- Rule broken: "One app everywhere"; consistency
- Fix direction: align the web phone shell to the native shell's metrics (V-02, V-05, V-06); dim trailing icons on disabled native rows.

### V-38 The dashboard header has 3 heights at 360
- Severity: polish
- Surface: web-phone
- Where: `.page-head.v2`
- Steps: compare Today (page head 104 px), Day (with the "Today" chip) and Partners (76 px, actions wrap).
- Expected: one head height per page type.
- Actual: varies by page.
- Evidence: `cs_vp_day.png`, `cs_vp_partners.png`
- Rule broken: rhythm
- Fix direction: comes with V-02.

### V-39 The Strict device tile and status pill are off-system
- Severity: polish
- Surface: web-phone
- Where: `v2.css:550-555`
- Steps: Strict Mode.
- Expected: the `ListRow` leading slot and a kit badge.
- Actual: `sd-ic` is 40 r12 (others 36 r10); `sd-state` is a pill with 12/20 text; the Strict hero title is 18/24 (off-scale).
- Evidence: `cs_vp_strict.png`, `st_strict-pc_412.png`
- Rule broken: consistency
- Fix direction: V-06 and V-33.

### V-40 The Day page's "Today" jump chip is a 24 px target inside the subtitle
- Severity: minor
- Surface: web-phone
- Where: `Dashboard.tsx:155` (`.now-chip`)
- Steps: open any past day.
- Expected: a 44 px target in the toolbar, as an action.
- Actual: 52×24, inline with the date text.
- Evidence: `st_week-row_412.png`, `st_month-cell_360.png`
- Rule broken: owner rule on 44 px targets
- Fix direction: a "Today" action in the top bar or toolbar.

## 4. Contact sheets (most important problems)

All under `/home/claude/shots/audit-visual/`:

| Problem | Contact sheet |
| --- | --- |
| Controls moving (V-01) | `cs_st_inline1.png` |
| Stacked headers and chrome share (V-02, V-18) | `cs_vp_today.png`, `crop_header_stack_360.png` |
| List, row and header inconsistency (V-04, V-06, V-19, V-21) | `cs_problems_consistency.png` |
| Rule-row misalignment, empty-state icon, clipped title (V-11, V-12, V-16) | `cs_problems_details.png` |
| Snackbar over the nav (V-10) | `cs_snackbar.png` |
| Save buttons, field heights, chips (V-13, V-23, V-33) | `cs_st_inline2.png`, `cs_st_misc.png` |
| Sheets (V-20, V-32) | `cs_st_dash.png`, `cs_st_profile.png` |
| Long content and empty states (V-26, V-36) | `cs_long.png`, `cs_empty.png` |
| Accents (no accent-specific defects found) | `cs_accents.png` |
| Native screens (V-37) | `cs_native_1.png`, `cs_native_2.png` |
| Per-page light/dark/360 sheets | `cs_vp_<page>.png` (23 pages) |

## 5. Evidence notes

Layout-shift output (412, CLS):
- `/` 0
- `/week` 0
- `/blocking` 0.0317
- profile editor 0
- `/blocking/strict` 0.178
- `/settings` 0
- `/settings/devices` 0.1751
- `/categories` 0.1241
- `/partners` 0.0001

Grep counts:
- 123 distinct `padding:` declarations; 25 `gap:` values; 30 `border-radius:` values; 19 `!important`.
- `style={{` per file: Where 23, Dashboard 17, Categories 15, strict 11, Timeline 10, Settings 8, Partners 7, apps 6, kit 5.

What checked out (no findings):
- No horizontal overflow at 360 on any page, including with long names.
- Bottom sheets respect `--sab` (padding-bottom 16 + inset).
- Accents (teal, amber, mono-dark, rose-dark) apply consistently.
- Focus rings are visible outside segmented controls.
- Today and the profile editor have no load shift.

## 6. System-level fixes

Each change fixes many findings at once. Listed in the order I'd build them.

| # | Token / kit change | Resolves |
| --- | --- | --- |
| S1 | **Spacing, radius and size scales** in `tokens.css`, added to `tokens.css` and applied by `.main`, the top bar and sheets:<br>• spacing `--space-1…8` (4/8/12/16/20/24/32)<br>• radius `--r-xs 4 / sm 8 / md 12 / lg 16 / xl 28 / full`<br>• `--gutter: 16px` (phone)<br>• `--card-pad: 16px`<br>• `--target: 48px`<br>• `--field-h: 48px`<br>• `--btn-h: 40px; --btn-r: 20px`<br>• `--nav-h: 80px`<br>Delete the per-component phone overrides in `v2.css` (lines 373–392, 508–539) and the dead `mobile.css` reference. | V-03, V-04, V-05, V-17, V-18, V-22 (part), V-23, V-29, V-30, V-31, V-38 |
| S2 | **Phone type ramp**: under `max-width: 860px`, remap the role classes to M3 phone sizes (body-large 16/24 for list headlines, body-medium 14/20 for supporting text, title-large 22/28 for page titles, labels 12–14); minimum 11 px; only weights 400/500; remove raw `font:` shorthands from components (78 uses) in favour of role classes. | V-07, V-14 (part), V-39 |
| S3 | **Kit `TopBar`** (an M3 small top app bar: Back on sub-pages, title with ellipsis, 1–2 actions, `--sat` padding) replacing `MobileTop` + `.page-head` on phones, with an optional sticky toolbar slot under it (dashboard span/device/day controls, Where-card tools). Settings becomes a bottom-nav destination or a plain action. | V-01, V-02, V-15, V-16, V-17, V-18, V-37, V-38, V-40 |
| S4 | **Kit `ListRow` + `ListGroup` + `SectionHeader`**: one-line 56 / two-line 72; a leading slot (24 icon, or a 40 container r12); trailing slot (chevron, switch, text, ⋮) in fixed order; the whole row is the target; one grouped style (2 px gaps, 12 px outer radius, 4 px inner); the subheader at the gutter. Move `.rows > .r`, `.set-row`, `.sd-row`, `.share-main`, `.cat-node`, `.rule-line`, `.hide-tile`, `.notify-row` and This-phone rows onto it. | V-04, V-06, V-09 (row target), V-12, V-19, V-20, V-21, V-34, V-35 (part), V-39 |
| S5 | **M3 control set in the kit**: `Switch` 52×32, `Seg` (one outlined style, 40 visual / 48 target, delete the `.card-head .seg` and `.page-head.v2 .seg` overrides), `Chip` (assist, filter, input: 8 px radius, 32 visual, 48 target) + `Badge` for status, `Btn` with `--btn-r`, `Field` with `--field-h` (no `.sm` on phones), `Select` at the same height. | V-08, V-09, V-17, V-22, V-23, V-33, V-35 |
| S6 | **Kit feedback and surfaces**: `Snackbar` placed above `--nav-h + --sab`, full width on phones; `Dialog` on phones = one close pattern, fixed title row, surface-container-low; `Empty` with icon styles scoped (`.empty > .icon`) and no duplicate create button; `Skeleton` list rows at the real row heights; tooltips off for touch; hover rules wrapped in `@media (hover: hover)`. | V-10, V-11, V-24, V-25, V-26, V-27, V-32, V-36 |
| S7 | **Colour roles for text**: text never uses `--outline` or raw rating colours (dot + `--on-surface-variant` text, or text-safe rating tones); no opacity on text; define or replace the missing tokens (`--surface-container-high`/`-low`, `--field-bg`); move the hard-coded colours into tokens. | V-14, V-29 |
| S8 | **Auto-save in the category editor and device sheet** (component, not token). | V-13 |

## 7. What needs checking on a real device

1. **Insets on the owner's phone.** The real `--sat`/`--sab` values: gesture vs 3-button navigation, and a display cutout. I used 32/24 and 32/48. Confirm the snackbar overlap (V-10) and that the top bar clears the status bar.
2. **Sticky hover after taps** in the Android WebView (V-25), and whether tooltips ever appear on long-press (V-27).
3. **Keyboard.** The New-profile title auto-focus brings up the keyboard. Check that the sheets with fields (Websites, Keywords, Schedule "Only on Wi-Fi", New category) stay above the keyboard (`imePadding` is on the native Box; the sheet's 92vh `max-height` was not tested with a keyboard open).
4. **Web → native hops.** Web Strict list → native "This phone" Strict → back: check the header style jump and the 6 px margin jump (V-37), and that the native top bar shows a Back arrow (the Roborazzi `5a_strict_off` render has none).
5. **Font rendering.** The 600 weight (bottom-nav active label, Appearance) on the device's Roboto: synthesized or snapped to 700.
6. **Sign out in dark mode.** Check for a white flash on the login page (V-28).
7. **Real data at 360 px** (if the owner has a 360-dp device): long app titles in the app sheet (V-20) and long device names in the device menu (V-26).
8. **Layout shift on a real network** (V-24). The fake backend answers instantly, so real-world shift will be larger.

Harness notes for the director (not product findings):
- `tools/screens/shoot.py` still sets no `--sat`/`--sab`.
- Its `open()` returns `true` for all paths, so the in-page Back on the profile editor and the Strict page does nothing in the harness. The real app returns true only for `/phone/*`.
- `share_view` is not mocked, so the partner dashboard stays a skeleton.
- `fixture.json` was regenerated during this audit (device names changed from the first shots to "Home PC"/"Pixel 9a"); early `vp_set-devices`/`vp_strict` shots show the older names.
- The app-mode helper used here is `/tmp/va/h.py` (`ctx(..., sat, sab, accent, dark, fx)`), with the measurement scripts `/tmp/va/measure.js`, `/tmp/va/contrast.js` and `/tmp/va/states.py`.

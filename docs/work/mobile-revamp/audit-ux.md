# Mobile experience audit (UX): Gatekeeper phone app

Date: 2026-12-09 · Auditor: ux-tester · Branch: `mobile-revamp` · Scope: the Android app as a phone user meets it (web app in the WebView at 360–412 px, plus the native Compose screens)

## 1. Verdict: **FAIL**

Counts: **7 blockers, 18 majors, 13 minors, 5 polish** (43 findings).

Overall I'd rate it **about 6/10 against the owner's 9/10 bar**. The basics are solid: auto-save almost everywhere, sheets close with system Back, edge-to-edge bars, dark mode, and 360 px holds up. Where it falls short is the overall design. Many pieces were built for a computer and then fitted onto a phone. That shows up as hover tooltips, 3 px timeline targets, PC-only settings in phone sheets, two stacked headers, and a dropdown inside a bottom sheet. There are also five different words and scales for "how good was my time", and Strict Mode is two different apps depending on which row you tap.

### Read this first: the baseline screenshots don't show what users see

`/home/claude/shots/baseline/*_embed.png` were shot with a fake `window.GatekeeperAndroid` that has no `syncNow`. `App.tsx:116` treats that as a pre-Build-26 app and adds `.embed`, which **hides the web top bar and bottom navigation** (`app.css:54`). The current Android app does define `syncNow` (`app/.../ui/screens/Dashboard.kt:280`), so real users get the web app's own `m-top` + `m-nav`.

All screenshots in this report were taken with a bridge that matches the current app (`syncNow`, `open`, `info`, insets `--sat: 24px`, `--sab: 16px`). The harness is in `/home/claude/shots/audit-ux/scripts/h.py`. **`tools/screens/shoot.py` / `mobile.py` need the same fix before the verification rounds**, or the gate will judge a layout nobody uses (finding UX-38).

Fake-backend limits I accounted for: unknown RPCs return `null`, and PATCH/POST return 204 without persisting. So Partners, Join, the partner dashboard and the result of a toggle were faked or judged from code. I don't report those empty states as product bugs.

---

## 2. Flow walkthroughs

Phone viewport is 412×915 (and 360×780), device scale 2, touch, `?embed=android`, current bridge. Screenshots are in `/home/claude/shots/audit-ux/`. In this section the screenshots are named by file only, and all of them live in that folder.

### 2.1 Daily user: the six common tasks (tap count)

| Task | Steps today | Taps / decisions | Ideal | Friction |
|---|---|---|---|---|
| **Check today's time** | Open app → hero card | 0 | 0 | Good. The total is visible at y≈200 under the brand bar, the title, the date and three controls (`v_today_412.png`). |
| **See what an app was** (list) | Scroll about one screen to "Where your time went" → tap the row → sheet | 1 tap + 1 scroll | 1 tap, no scroll | The first app row sits at y≈790 of 915, so the top apps are below the fold (`f_today_where_scrolled.png`). The sheet then gives prime space to a PC-only "Count in the background" control (`f_item_sheet.png`). |
| **See what an app was** (timeline) | Tap a block | 1 tap on a 2–4 px target | 1 tap | All 64 blocks are under 24 px wide, median 3 px. A desktop hover tooltip stays stuck over the opened sheet (`f_timeline_tap.png`). |
| **Change an app's category** | Scroll → tap item → tap category pill → second sheet stacked on the first → pick → **Save** | 4 taps + scroll, 2 sheets | 3 taps, auto-apply with Undo | Save button (owner rule). The 7-step scale ("Brain rot…Great") differs from the dashboard's "Well spent/Wasted" (`f_sort_dialog.png`). |
| **Block a site/app** from the dashboard | Scroll → tap item → Block → pick profile | 3 taps + scroll | 2–3 | Good idea, but it's a desktop dropdown inside a sheet. The toast looks like a tooltip and has no Undo (`f_item_block_menu.png`, `j_block_toast.png`). |
| **Block a site** from Blocking | Blocking → profile → Websites → field → type → Add → ✕ | 6 taps + typing | 3 (tab → profile → one smart "Add" field) | Every type of rule (site, keyword, channel, Reddit, app, section, advanced) has its own row and sheet. A new profile opens on a list of 7 types (`g_profile_empty.png`). |
| **New profile** | Blocking → New profile (name focused) → pick a type → sheet → type → Add → close | 5–6 taps | 3 | The new profile is ON and reads "Always blocked · every day" while it blocks nothing. |
| **Start Strict Mode on this phone** | Blocking → Strict Mode → This phone → (native screen) Turn on → confirm | 5 taps | 3 | You change apps visually halfway through: the native screen has different chrome, no bottom nav and Expressive shapes. The "Computers" row stays in the web app with a different layout and a different set of methods. |
| **Invite a partner** | Partners → Invite → (direction + level) → Create link → Copy → leave app → paste | 4 taps + app switch | 3 (Invite → defaults → Android share sheet) | Copy-only, no `navigator.share`. "Create link" is an extra step (`h_invite_sheet.png`, `h_invite_made.png`). |
| **Change period to Week** | "Day ▾" → Week | 2 | 1 | Day/Week/Month is the dashboard's main switch, but it's hidden in a dropdown (`f_span_menu.png`). |
| **Custom range** | "Day ▾" → Custom range → preset chip (or two native date fields + Apply) | 3 | 2–3 | OK (`f_range_sheet.png`). |
| **Theme** | ⚙ → Appearance → Dark | 3 | 3 | Fine. Applies instantly (`i_theme_dark_switch.png`). |

### 2.2 New user (first run, from code: `Onboarding.kt`, `Nav.kt`, `Login.tsx`)

1. Native welcome screen ("Get started"): M3 Expressive 12-sided cookie shape.
2. Native permission checklist. Continue stays disabled until every *Required* permission (Accessibility…) is on, and there's a "restricted settings" detour for sideloaded apps. **The user hasn't seen any value or created an account yet.**
3. Then the WebView loads and shows the **web sign-in** (`i_login_412.png`), which looks like another product: different header and type scale, no back, no "Forgot password", no password visibility toggle. "Create account" sends a confirmation email whose link goes to `location.origin`, which opens in the phone's browser, not the app.
4. After sign-in: Dashboard. A new account with no data gets an empty "No devices yet". In the phone app the phone itself is the device, so this should say "Counting starts now".

Steps before any value: at least 6, plus system Settings detours. Ideal: welcome → sign in → the one critical permission with a reason → dashboard.

### 2.3 Partner viewer (restricted level)

The partner dashboard is the same `DashboardPage` with a "Partners › S Sam · Shares: categories" bar (`Dashboard.tsx:141`). I couldn't render it with data because of the fake RPCs (`h_partner_view.png` is a skeleton), so this is from code. `scope` hides apps, titles and timeline correctly in `Where`/`Timeline`, and categories fall back to rating buckets. The partner bar scrolls away with the content, so deep in the page you can't tell you're looking at someone else's day (part of UX-08). Masking is server-side per CLAUDE.md, which I couldn't verify here.

### 2.4 Keyboard / screen-reader user

- Opening a sheet doesn't move focus into it. Tab moves on to controls behind the scrim, and focus isn't returned on close (verified: focus stays on the row while the sheet is open; after 12 Tabs it's on "8 more" behind the sheet).
- Route changes don't move focus, and `document.title` is always "Gatekeeper".
- The timeline zoom handles are `role="slider"` with `tabIndex=-1` and no keyboard support.
- Snackbars are mounted already filled in, inside a `role=status` that is created at the same moment, so announcements aren't reliable.
- Faint text (`--outline`) is 4.13:1 on cards.

Details are in UX-16, UX-17 and UX-21.

### 2.5 Device fit summary

- **Phone (412/360):** works, and nothing breaks at 360 (`n_*_360.png`). The profile title truncates ("YouTube rabbit h…", `n_profile_360.png`) and the item sheet is cramped.
- **Dark:** solid (`d_*_412_dark.png`).
- **Embed:** edge-to-edge bars with insets are correct, system Back closes sheets (verified, including two stacked sheets), JS `confirm()` maps to a native dialog, and there's an offline pane.
- **Not native-feeling:** brand bar on every screen; titles and back arrows scroll away; hover tooltips; desktop dropdowns in sheets; no share sheet; no haptics; no transitions between pages.

---

## 3. Owner-rules checklist

| Rule | Result | Evidence |
|---|---|---|
| Each device designed for itself (phone: sheets where you tapped, 44 px, edge bars, phone-first choices) | **FAIL** | PC-only "Count in the background" in every PC app sheet (`f_item_sheet.png`). Settings › Tracking "Add a PC app" (`v_set-tracking_412.png`). 26 YouTube "hide" switches of which 3 work on a phone (`g_hide_youtube_full.png`). 3 px timeline targets, 16 px zoom handles, 22–28 px segmented buttons and legend cells. Hover tooltips. Edge bars: pass. |
| No needless steps; new things open ready; no "empty → add"; **no Save buttons** | **FAIL** | Save in the category sheet (`Where.tsx:410`, `f_sort_dialog.png`), the category editor (`Categories.tsx:237`, `i_category_editor_full.png`) and the device sheet (`Settings.tsx:243`, `i_device_edit.png`). "Done" in native Unlock length (`Strict.kt:242`). New profile → pick one of 7 types → sheet → field. Invite → Create link → Copy. |
| Controls never move | **PASS (with notes)** | Period arrows and span menu stay put. The device menu pops in after data loads, and the hero's % changes 24% → 22% during load (`l_load_700.png` vs `l_load_1500.png`). |
| Filled icon for the active nav item | **PASS** | Bottom nav uses filled icons plus an indicator. The Settings gear goes filled and tonal on settings pages. On settings and categories pages no bottom item is active (UX-19). |
| Don't over-explain; design for a new user; no owner data in UI | **PARTIAL** | Long copy in Tracking ("Each reel, Short, video and post in Instagram, YouTube…"), Strict "While it's locked… you can't" (5 lines), Advanced rules intro. Meanwhile the things that *need* explaining (stars, levels, "at the same time") are hover-only. No owner data in UI; names in the screenshots come from the synthetic fixture. |
| One app everywhere; Strict Mode per device from one list of devices | **PARTIAL** | One list exists (`v_strict_412.png`). But "This phone" opens a native Compose screen with different chrome, methods (Charger vs Typing test) and features (no schedule), while "Computers" stays in the web app (UX-10). |
| Partners see what the owner chooses (levels + switches) | **PASS** (UI) | Level segment plus per-part switches, saved as you switch (`h_partner_scope_sheet.png`). Server-side masking not verifiable here. |
| Usage must be trustworthy | **PASS (with notes)** | Overlaps are counted once and labelled. Values revise after first paint (UX-30). "28m at the same time" is unexplained on touch (UX-07). |
| Block pages say why (profile + rule) and let you go back; never offer to edit the profile | **FAIL** | Profile and matched rule are hidden behind "Why was this blocked?" and can be switched off entirely (Block screen setting "Show 'Why was this blocked?'"). Close is disabled for a countdown (`BlockScreen.kt`). Not offering to edit: pass. |
| Names say what things are; no jargon | **FAIL** | "You see / See you", "Brain rot / Meh", "Addicted…Habitual…Champion", "Advanced rules: Anything contains", "Count only active time", "Twitter" next to "X", "→" in toasts (UX-11, UX-27). |
| Aim for 9/10 | **FAIL** | About 6/10 today. |

---

## 4. Findings (sorted by severity)

### UX-01 Removing a device deletes its whole history in one tap
- Severity: blocker
- Surface: web-phone, android-embed
- Where: `web/src/pages/Settings.tsx:237`. Settings › Devices › ✎ › Remove. 412 light.
- Steps:
  1. Settings
  2. Devices
  3. ✎ on any device
  4. Remove
- Expected: a confirmation that names what will be lost ("Remove Pixel 9a and its 3 months of history?"), or an Undo.
- Actual: deleted immediately. The only warning is a small grey line, and Remove sits right next to Cancel.
- Evidence: `i_device_edit.png`; code calls `supabase.from('devices').delete()` directly in `onClick`.
- Rule broken: data loss; "destructive actions are confirmed or undoable" (CLAUDE.md severity: data loss = blocker).
- Fix direction: put Remove behind a confirmation dialog that names the device and the history, with the destructive button in error colour. Better still, a soft delete with an Undo snackbar.

### UX-02 Save buttons on the "change a category" flow and two other sheets
- Severity: blocker
- Surface: web-phone, android-embed
- Where: `Where.tsx:410` (category sheet from an app), `Categories.tsx:237` (category editor), `Settings.tsx:243` (device sheet), `Strict.kt:242` (native "Unlock length" → Done)
- Steps:
  1. Dashboard
  2. Tap an app
  3. Tap its category pill
  4. Pick a category
  5. Tap Save
- Expected: tapping a category applies it, the sheet closes, and a snackbar says "Figma → Design · Undo". The editor and device name save on blur, like the profile editor already does.
- Actual: a second sheet stacks on the first; pick, then Save. The category editor has a Save button and a toast "Saved".
- Evidence: `f_sort_dialog.png`, `i_category_editor_full.png`, `i_device_edit.png`.
- Rule broken: owner rule "no Save buttons (auto-save)" on a main flow.
- Fix direction: apply on pick with Undo. Auto-save the category editor field by field, as `ProfileEditor` already does. Rename the device on blur. Unlock length chips apply instantly, so close the sheet on pick.

### UX-03 Block screen doesn't say why by default and holds the user before they can go back
- Severity: blocker
- Surface: android-native
- Where: `app/.../block/BlockScreen.kt`, `ui/screens/InsightsSettings.kt` (Block screen settings)
- Steps:
  1. Trigger any block on the phone
- Expected (owner rule): the block page shows which profile and which rule matched, and lets you go back.
- Actual:
  - Only `reason.where` is shown. Profile and matched rule are hidden behind "Why was this blocked?"
  - That button can be turned off entirely ("Show 'Why was this blocked?'"), which leaves no reason at all.
  - The only exit is "Close", disabled for 5 s by default ("Close in 5").
  - The headline is user-editable, defaulting to "Gatekeeper kept this closed".
- Evidence: code (`showWhy && reason != null`; `enabled = left == 0`). Native screen; needs a real device check.
- Rule broken: owner rule "Block pages say why (profile + matched rule) and let you go back".
- Fix direction: always show the profile name and matched rule as two plain lines under the headline. Remove the option to hide them. Label the exit "Go back". If the countdown stays as deliberate friction, show it as a visible progress ring with the button already labelled "Go back".

### UX-04 Timeline blocks are 2–4 px tap targets; zoom handles are 16 px
- Severity: blocker
- Surface: web-phone, android-embed
- Where: `activity/Timeline.tsx:248`, `v2.css:94` (`min-width: 2px`), `.zh` 16×16 (`v2.css:325`). Today, 412 px.
- Steps:
  1. Today
  2. Try to tap a block on the phone lane
- Expected: targets of at least 44 px (owner) and at least 24 px (WCAG 2.5.8). Tapping near a block picks the nearest one.
- Actual: all 64 blocks are under 24 px wide, median 3 px. Playwright couldn't tap block #10 because its neighbour covers it. The +/− zoom buttons are hidden on phones (`v2.css:211`), so zooming means pinching (a hidden gesture) or dragging 16 px handles.
- Evidence: `f_timeline_tap.png`; measured widths printed by `scripts/s3.py`.
- Rule broken: owner rule "44 px minimum targets" on the main screen; WCAG 2.5.8; owner dislikes hidden gestures.
- Fix direction: on phones, make the lane one hit area. A tap picks the nearest block within ±22 px and shows its label in a fixed strip above the lanes. Optionally press-and-drag to scrub. Make the zoom handles 44 px hit areas, keep visible +/− (or "Fit / 1 h / 4 h") buttons, and remove the stuck tooltip (UX-06).

### UX-05 PC-only settings fill the phone's main flows
- Severity: blocker
- Surface: web-phone, android-embed
- Where:
  - The item sheet's `BackgroundChoice` (`Where.tsx:231`)
  - Settings › Tracking "Count in the background · Add a PC app" (`Settings.tsx:283+`)
  - Blocking › Hide distractions › YouTube: 26 switches, of which 3 apply on a phone (`Distractions.tsx` `ON_PHONE`)
- Steps:
  1. Today
  2. Tap Visual Studio Code
- Expected: a phone shows the phone's choices first. PC-only options are hidden on the phone or collapsed under "On your computers".
- Actual: "Count in the background: Off / Visible / Running" (Windows window states) sits second in the sheet. The Hide YouTube page is a 3,400 px list of browser-extension switches, with the phone-relevant ones marked only by a 14 px glyph.
- Evidence: `f_item_sheet.png`, `v_set-tracking_412.png`, `g_hide_youtube_full.png`.
- Rule broken: owner rule "Each device designed for itself… phone-first choices".
- Fix direction:
  - In the phone app, drop `BackgroundChoice` from the sheet (keep it on desktop).
  - In Tracking, group the PC part under "Computers", collapsed.
  - In Hide distractions on a phone, show "Works on this phone" first and put "In browsers on your computers (n)" in a collapsed group.

### UX-06 Login has no password reset (dead end) and sign-up confirms in the wrong app
- Severity: blocker
- Surface: web-phone, android-embed
- Where: `web/src/pages/Login.tsx` (no `resetPasswordForEmail` anywhere in `web/src`)
- Steps:
  1. Fresh install
  2. Sign in
  3. Forget the password
- Expected: "Forgot password?" emails a reset link that opens the app (or a code).
- Actual: there's no path. Sign-up's confirmation link goes to `location.origin`, so it opens in the browser, and the user then has to go back to the app and sign in again. The Sign in button stays disabled below 6 characters with no explanation, and there's no show-password toggle or `autocomplete` attributes for password managers.
- Evidence: `i_login_412.png`; code.
- Rule broken: no dead ends; errors say how to fix; new-user path.
- Fix direction: add "Forgot password?" (reset email with an app deep link), a show-password toggle, `autocomplete="email"` / `current-password` / `new-password`, and an inline "At least 6 characters" hint. Consider Google sign-in on Android.

### UX-07 Explanations live in hover tooltips that a phone can't show
- Severity: blocker
- Surface: web-phone, android-embed
- Where: `data-tip` on the stars (`Dashboard.tsx:333`), "at the same time" (`:362`), the level chip "Habitual" (`:190`), the legend cells ("Click to see what's in it", `:353`), the phone glyph tag (`ProfileEditor.tsx` `PhoneTag`), the background-mode options and the "Counted in the background" lane. `TooltipLayer` is pointer-hover only.
- Steps:
  1. Today
  2. Wonder what 2 stars, "Habitual" or "28m at the same time" mean
  3. Long-press, then tap; nothing explains them
- Expected: anything that needs explaining is reachable by tap: a small info sheet, inline text, or long-press with a visible hint.
- Actual: the only explanations are hover tooltips. The legend tip even says "Click".
- Evidence: `v_today_412.png`, `v_week_412.png`; code.
- Rule broken: "no hover-only features" (device fit, phone); owner rule "Names say what things are".
- Fix direction: make the stars and level tappable, opening a small "How your day is rated" sheet. Rename "28m at the same time" to "28m on two devices at once (counted once)". Turn the phone glyph into a text chip "Phone".

### UX-08 Two headers, and the page header scrolls away
- Severity: major
- Surface: web-phone, android-embed
- Where: `App.tsx:68` (`MobileTop` brand bar on every page) plus each page's `.page-head` inside the scrolling `.main`
- Steps:
  1. Open Blocking › YouTube (Hide distractions)
  2. Scroll down
- Expected (M3 phone): one top app bar per screen with the title and, on sub-pages, the back arrow. It stays (or collapses to small) while scrolling.
- Actual:
  - About 56 px "Gatekeeper" brand bar on every page, then a second header with title, back arrow, switch and menu that scrolls off.
  - Scrolled down, you can't see which site you're editing, its master switch, or a back arrow (`k_hide_youtube_scrolled.png`).
  - On a partner's dashboard the "Partners › Sam" bar scrolls away too.
  - Above the fold on Today, brand + title + date + controls use about 200 of 915 px.
- Evidence: `v_today_412.png`, `v_profile-editor_412.png`, `k_hide_youtube_scrolled.png`.
- Rule broken: M3 top app bar; device fit (phone); consistency.
- Fix direction: drop the permanent brand bar. Each page gets an M3 small/center top app bar: the title, a back arrow on sub-pages, page actions (switch, ⋮), and Settings as an action only on top-level pages. Make it sticky with a scrolled-state surface tint. The partner context belongs in that bar.

### UX-09 Dashboard hierarchy: the answer most people want is below the fold
- Severity: major
- Surface: web-phone, android-embed
- Where: Today, 412 and 360
- Steps:
  1. Open the app
- Expected: total, how it went, and the top 3–5 apps visible without scrolling; the detailed timeline after that.
- Actual: the order is brand bar → "Today" + date → Day/device/arrows → hero → Timeline (unreadable slivers) → Where. The first app is at y≈790 and needs a scroll (`v_today_412.png`, `n_today_360.png`). "Today" (title), "Day ▾" (span) and the date say the same thing three times.
- Evidence: screenshots above.
- Rule broken: hierarchy/progressive disclosure; shortest path for the daily task "what did I use".
- Fix direction:
  - Put the hero's top apps inline: a top-3 list with icons under the bar, "See all" leading to the full list.
  - Move the timeline below the list, or collapse it to a summary strip.
  - Replace the title and span dropdown with a segmented "Day · Week · Month" plus a tappable date title that opens the picker.

### UX-10 Strict Mode is two different apps depending on which row you tap
- Severity: major
- Surface: android-native, web-phone
- Where: `/blocking/strict` (web) → "This phone" calls `openPhone('/phone/strict')` and opens the native `StrictScreen` (`Strict.kt`); "Computers and browsers" stays in the web app (`g_strict_computers_full.png`).
- Steps:
  1. Blocking
  2. Strict Mode
  3. This phone, then Back
  4. Computers and browsers
- Expected: one Strict Mode page design per device row, with the same layout and vocabulary. Phone-only differences are shown inline.
- Actual:
  - Native: 64 dp top bar, no bottom nav and no brand bar, Expressive cookie-shaped status icon, "Unlock method" as a separate screen, "Unlock length" sheet with Done, methods Cooldown/Timer/PIN/Charger/Partner, no schedule.
  - Web: inline method list Cooldown/PIN/Typing test/Timer/A partner, "Only at certain hours" schedule, and a "Turn off" button.
  - Different words for state ("On · locks tomorrow 10:00 AM" vs "Your profiles are locked").
- Evidence: `v_strict_412.png`, `g_strict_computers_full.png`; `Strict.kt:130-300`.
- Rule broken: owner rule "One app everywhere: same pages, own layouts"; consistency.
- Fix direction: design one Strict Mode device page: status card, how you unlock, schedule, what's locked. Build the phone's version to the same spec, natively or in the web with the native screen only for permissions. Match method names and order, and add the schedule to phones or say plainly that it's computer-only.

### UX-11 Five vocabularies for "how good was my time"
- Severity: major
- Surface: web-phone, shared
- Where:
  - Stars 0–5 (hero)
  - Score /100 (tooltip only)
  - Buckets Well spent / Neutral / Wasted (hero, `worth.ts`)
  - 7 steps Brain rot / Bad / Meh / Neutral / Okay / Good / Great (`shared/stats.ts:193`, category picker and editor)
  - Levels Addicted / Obsessed / Dependent / Habitual / Achiever / Champion (`shared/stats.ts:479`, week chip)
  - The Categories list shows "Bad / Good / Okay / Neutral" next to the dashboard's "Wasted / Well spent".
- Steps:
  1. Compare Today (`v_today_412.png`)
  2. Week ("Habitual", `v_week_412.png`)
  3. Categories (`i_categories_full.png`)
  4. The category picker (`f_sort_dialog.png`)
- Expected: one scale with one set of names everywhere, explained once.
- Actual: five, with overlapping words. "Neutral" is both a step and a bucket. "Addicted" and "Brain rot" are judgemental slang for a new user.
- Rule broken: owner rule "Names say what things are. No jargon"; consistency.
- Fix direction: keep the 3 buckets as the user-facing language (Well spent / Neutral / Wasted) and the stars as the score. Show the 7 steps as a slider labelled with those buckets at the ends. Drop or soften the level names, or make them tappable with a one-line meaning (UX-07). Product decision for `ux-designer`.

### UX-12 Hero legend filter acts on content out of sight
- Severity: major
- Surface: web-phone
- Where: `Dashboard.tsx:189` (scroll only `if (!phone)`)
- Steps:
  1. Today
  2. Tap "Wasted 2h 54m"
- Expected: you see the result (the filtered list) right away, either by scrolling to it or by opening the filtered list in a sheet.
- Actual: the bar dims and the chip highlights. The filtered list is about 600 px below the fold and the page doesn't move (`scrollTop` stays 0). The legend cells are 22 px tall.
- Evidence: `f_hero_wasted_tap.png`.
- Rule broken: feedback next to the action; things opening far from where you tapped; 44 px targets.
- Fix direction: on phones, tapping a bucket opens a sheet "Wasted · 2h 54m" with its apps, or scrolls the list into view. Give each legend cell a 44 px target.

### UX-13 Stuck desktop tooltip covers the sheet after tapping the timeline
- Severity: major
- Surface: web-phone, android-embed
- Where: `Timeline.tsx:250` (`onMouseMove` → `setTip`; cleared only on `mouseleave`). The same pattern is in `WeekStrips` (`Dashboard.tsx:429`).
- Steps:
  1. Today
  2. Tap a block
- Expected: the sheet opens clean.
- Actual: Chrome's compatibility mouse events set the hover tip. It stays over the sheet ("youtube.com · Directors React… 2:30 PM – 2:40 PM") until you tap elsewhere.
- Evidence: `f_timeline_tap.png`.
- Rule broken: no hover-only behaviours on phones; visual clutter over a main flow.
- Fix direction: ignore mouse events from touch (`pointerType === 'touch'`) for tips and clear the tip on pointerdown and on sheet open. On phones, show the block info in the fixed strip from UX-04 instead.

### UX-14 Permissions lost means blocking stops silently
- Severity: major
- Surface: android-embed, android-native
- Where: `permissionsLeft` is used only in `Settings.tsx:83/118` (Settings index subtitle and This phone)
- Steps:
  1. Turn off Gatekeeper's Accessibility service (Android does this after some updates or battery events)
  2. Open the app
- Expected: a prominent banner on Dashboard and Blocking ("Blocking is off on this phone: turn on Accessibility") with a one-tap fix.
- Actual: the only sign is "1 permission left" as a grey subtitle in Settings › This phone. Blocking and tracking stop without warning.
- Evidence: code; `v_set-phone_412.png`.
- Rule broken: trustworthy usage; feedback on state; error says how to fix.
- Fix direction: when a required permission is missing, show a persistent error-tonal banner at the top of Dashboard and Blocking that opens `/phone/setup`. Add a dot on the Settings gear.

### UX-15 Choosing what to block: one type-specific sheet per kind of rule
- Severity: major
- Surface: web-phone
- Where: `ProfileEditor.tsx` phone branch; `g_profile_empty.png`, `g_profile_add.png`, `g_profile_sites_sheet.png`, `g_profile_advanced.png`
- Steps:
  1. Blocking
  2. New profile
  3. Pick a type (Websites / Keywords / YouTube channels / Reddit / Apps / Reels, Shorts and more / Advanced rules)
  4. Sheet: type, Add, ✕
  5. Repeat per type
- Expected: one "Add" field at the top of the profile that understands what you type: site, `@channel`, `r/sub`, an app name with suggestions from your most-used apps, a keyword. Recent and most-used items are offered as chips.
- Actual:
  - Seven rows. An empty profile is ON and reads "Always blocked · every day" while blocking nothing.
  - The Websites placeholder is cut off at 412 ("youtube.com/s…").
  - Advanced rules use two native selects ("Site / is") and "Anything contains", which is jargon.
  - The ⋮ menu holds a single item (Delete).
- Evidence: screenshots above.
- Rule broken: no needless steps; no "empty → add" hop; names without jargon.
- Fix direction: a single smart add field with suggestions on the profile page. Show the type groups only once something is in them. A new profile stays off, or says "Nothing blocked yet", until its first rule. Make Delete a row at the bottom of the page instead of a one-item menu.

### UX-16 Sheets don't manage focus; routes don't announce
- Severity: major
- Surface: web-phone, android-embed
- Where: `ui/kit.tsx` `Dialog` (no initial focus, trap or restore); `App.tsx` (no per-route title or focus)
- Steps:
  1. With a keyboard or TalkBack, open an app's sheet
  2. Tab or swipe
- Expected: focus moves to the sheet title, stays inside the sheet, and returns to the row on close. Each page changes `document.title` and moves focus to its heading.
- Actual: focus stays on the row behind the scrim. Tab walks the page behind the sheet (verified: "8 more" was reached after 12 Tabs). The title is always "Gatekeeper".
- Evidence: `scripts/s7.py` output.
- Rule broken: WCAG 2.4.3 Focus Order, 2.4.11 Focus Not Obscured, 2.4.2 Page Titled, 4.1.3 Status Messages.
- Fix direction: give `Dialog` initial focus, a focus trap, restore on close and `aria-labelledby`. Set a title per route and focus the `h1` after navigation. Keep one always-mounted `role=status` live region for snackbars.

### UX-17 Many controls under 44 px on phones
- Severity: major
- Surface: web-phone
- Where (measured at 412):
  - `.seg` buttons 28 px tall (Apps/Rating, Apps/Categories)
  - Hero legend cells 22 px
  - "8 more" 32 px
  - Zoom handles 16 px
  - Switches 40×24 with no larger hit area
  - Mini chips and opt chips 40 px
- Steps:
  1. Measure with `scripts/s3.py`
- Expected: at least 44 px (owner).
- Actual: as listed.
- Evidence: `s3.py` output; `v_today_412.png`.
- Rule broken: owner rule "44 px minimum targets"; WCAG 2.5.8.
- Fix direction: on phones, give segmented buttons 40–48 px with a 48 px hit area, make legend cells full rows of at least 44 px, and give switches and list rows a hit area across the whole row.

### UX-18 Two places to block Shorts and Reels, and other duplicated controls
- Severity: major
- Surface: web-phone
- Where:
  - Profile › "Reels, Shorts and more" (sections) vs Blocking › Hide distractions › YouTube › "Hide Shorts" / Instagram
  - Schedule sheet: Daily allowance chips (None/15/30/1h/2h) **and** a − value + stepper for the same value (`g_profile_schedule_sheet.png`)
  - Partners: Invite in the header **and** in the empty state
- Steps:
  1. Try to "stop Shorts on my phone"
- Expected: one home per concept.
- Actual: two pages with different on/off semantics (always vs scheduled), and two controls for one number.
- Evidence: `g_profile_schedule_sheet.png`, `g_hide_youtube_full.png`, `h_partners_empty.png`.
- Rule broken: owner dislikes duplicated settings; one home for each thing.
- Fix direction: decide one home for app sections (for example Hide distractions = always, Profiles = scheduled) and cross-link it. Replace the allowance chips and stepper with one control (chips plus "Custom…"). Show one Invite.

### UX-19 Settings sits outside the navigation model, and Categories is buried in it
- Severity: major
- Surface: web-phone
- Where: `App.tsx:21-26`. Gear in the brand bar; `/settings/*` and `/categories` mark no bottom item.
- Steps:
  1. Tap ⚙
  2. Categories
- Expected: a stable place for every top-level area. Categories, a dashboard concept that the app sheet edits, lives with the dashboard or is reachable from it.
- Actual:
  - In Settings no bottom item is active (only the gear is tinted).
  - Categories is the 6th row of Settings and also reachable from a category's "Edit".
  - "This phone" in Settings opens native screens; "Devices" is a separate row.
  - "Account" is a page with a single button.
- Evidence: `v_settings_412.png`, `v_categories_412.png`, `v_set-account_412.png`.
- Rule broken: navigation consistency; one home for each thing.
- Fix direction (for the designer): consider a 4th nav destination "You" or "Settings", or keep the gear as the top app bar action on top-level pages only. Move Categories under the Dashboard ("Categories & ratings" from the hero or the list header). Merge General and Account, and fold "This phone" into Devices › this phone.

### UX-20 Partners list: unclear sections and inconsistent row controls
- Severity: major
- Surface: web-phone
- Where: `Partners.tsx:96-140`; `h_partners_list.png`
- Steps:
  1. Partners with one partner you see, one who sees you, and one pending invite
- Expected: clear headings, the same row anatomy everywhere, and the pending row's actions in one place.
- Actual:
  - Headings "You see" / "See you". "See you" reads as "goodbye".
  - Sam's row: ⋮ then ›. Alex's row: › then ⋮ (order flips).
  - The pending row wraps into 3 lines next to the code-copy button and an ✕.
  - Invite is Copy-only: no Android share sheet, and a separate "Create link" step.
- Evidence: `h_partners_list.png`, `h_invite_sheet.png`, `h_invite_made.png`.
- Rule broken: names say what things are; consistency; shortest path.
- Fix direction:
  - Headings "People you follow" / "People who see your days" (or similar).
  - One row anatomy: avatar, name, what's shared, and a trailing › that opens a detail sheet holding scope, stop and copy actions.
  - Invite opens the Android share sheet (`navigator.share`) straight away with "They see my days · Everything" as the default and the level editable afterwards.

### UX-21 Faint text fails contrast
- Severity: major
- Surface: web-phone (all pages)
- Where: `.c-faint { color: var(--outline) }` (`tokens.css:160`): "so far", "28m at the same time", "Last 7 days", hint lines, chevrons
- Steps:
  1. Measure #79747E on card #F7F2FA
- Expected: at least 4.5:1 for text under 18 px.
- Actual: 4.13:1.
- Evidence: computed in the audit.
- Rule broken: WCAG 1.4.3.
- Fix direction: use `--on-surface-variant` for text and keep `--outline` for non-text only.

### UX-22 First run asks for Accessibility before showing any value or an account
- Severity: major
- Surface: android-native
- Where: `Onboarding.kt` (`requireAll = true` on Required) → `Nav.kt` → web Login
- Steps:
  1. Fresh install
- Expected: welcome, then sign in or create an account, then one permission at a time, each with a concrete reason ("So Gatekeeper can see which app is open and close the ones you block"). The rest can wait, and the user can skip to look around.
- Actual: the whole checklist (Required/Recommended/Optional, with a progress bar) comes first and blocks Continue. Sign-in comes later in a visibly different UI. The welcome uses M3 Expressive shapes.
- Evidence: code.
- Rule broken: new-user clarity; one app (visual continuity); no needless steps.
- Fix direction: reorder to sign-in first. Ask for permissions just in time, with "Not now" allowed and the banner from UX-14 as the reminder. Unify the look of the native welcome and the web sign-in.

### UX-23 The app sheet stacks a second sheet and a desktop dropdown
- Severity: major
- Surface: web-phone
- Where: `Where.tsx:221` (category pill → `SortDialog` stacked), `apps.tsx BlockMenu` (an absolutely positioned `.menu` inside the sheet, closed on `mousedown`)
- Steps:
  1. Tap an app
  2. Block (or the category pill)
- Expected: the app sheet is the one place. Choosing a profile or category happens inside it (expand in place, or replace the sheet content with a back arrow).
- Actual: a desktop popover menu floats over the sheet (`f_item_block_menu.png`), and the category picker stacks a second sheet with Cancel/Save (`f_sort_dialog.png`).
- Evidence: screenshots above.
- Rule broken: phone conventions; sheets open where you tapped; no needless pop-ups.
- Fix direction: give the app sheet two primary actions as full-width rows, "Category: Development · Good ›" and "Block ›". Each pushes a sub-view inside the same sheet and applies on tap with Undo.

### UX-24 Hide distractions page: 26 switches, no structure on a phone
- Severity: major
- Surface: web-phone
- Where: `/blocking/hide/youtube` (`g_hide_youtube_full.png`, 3,416 px tall at 412)
- Steps:
  1. Blocking
  2. YouTube
- Expected: the 3–5 most effective switches first (Shorts, Home feed, Comments, Autoplay), the rest under "More", and phone-applicable ones clearly separated (UX-05).
- Actual: a long flat list with indented "↳" sub-items and tiny phone glyphs. The header scrolls away (UX-08).
- Evidence: screenshot.
- Rule broken: progressive disclosure; device fit.
- Fix direction: a "Most useful" group, a collapsed "More", and a sticky header with the site's master switch.

### UX-25 Span and period controls aren't phone-first
- Severity: major
- Surface: web-phone
- Where: `Dashboard.tsx:158-170`
- Steps:
  1. Switch Day to Week to Month
- Expected: one tap between periods; swipe or arrows to step; a tappable title to pick a date.
- Actual: Day/Week/Month/Custom is a dropdown (2 taps each time). Stepping uses two 44 px arrows in a pill on the right. There's no swipe between days (and no hint that there is none). The date title isn't tappable. "Today" chips appear only on past periods.
- Evidence: `f_span_menu.png`, `v_week_412.png`.
- Rule broken: shortest path; M3 segmented buttons for 3–4 options.
- Fix direction: a segmented button "Day · Week · Month" (with Custom in the date picker), a tappable title "Today ▾" that opens a date sheet, and optionally a horizontal swipe on the hero to step periods with the arrows kept visible.

### UX-26 The toast looks like a tooltip, sits over content, and has no Undo
- Severity: minor
- Surface: web-phone
- Where: `.snackbar { bottom: 84px }` (`base.css:139`); the nav bar is 72 + `--sab` tall, so the toast overlaps the nav's top edge or the sheet content (`j_block_toast.png`)
- Steps:
  1. Tap an app
  2. Block
  3. Pick a profile
- Expected: an M3 snackbar above the nav bar (or above the sheet), full width minus 16 px, with Undo.
- Actual: a small dark bubble in the middle of the sheet reading "pinterest.com → YouTube rabbit holes", with no action.
- Fix direction: anchor it above the nav and any open sheet, use full-width M3 layout, write the copy as "Added to YouTube rabbit holes" with an Undo action.

### UX-27 Copy: jargon and inconsistent names
- Severity: minor
- Surface: web-phone, android-native
- Where:
  - "Twitter" tile with the X logo vs "X" in Tracking copy
  - "PC" / "Computers" / "Windows" / "Computers and browsers"
  - "Count only active time", "Resets at"
  - "Advanced rules · Anything contains"
  - Strict "Computers on · This phone locked" (on vs locked unclear)
  - Hero "· so far"
  - Native "Usage reports: Daily, weekly and monthly stars"
- Fix direction: build a glossary (designer) and apply it in web and native. Pick one name per device class ("computer"), call the site "X (Twitter)", and give each Strict state one plain line ("On, locked" / "On, unlocked for 12 min" / "Off").

### UX-28 Profile title truncates at 360 and the summary line is cut
- Severity: minor
- Surface: web-phone
- Where: `n_profile_360.png` ("YouTube rabbit h", "30 min a day, then blocked · …")
- Fix direction: put the title in the top app bar (UX-08) with the switch moved to a full-width "Profile on" row under it, or wrap the title to 2 lines.

### UX-29 The week view's day rows aren't inspectable
- Severity: minor
- Surface: web-phone
- Where: `WeekStrips` (each row is a single button that opens the day)
- Expected: tapping a strip shows what that block was (as on the day timeline), or the row clearly says "Open day ›".
- Actual: the row navigates; blocks are hover-only.
- Fix direction: add a trailing chevron and the day total as the affordance. Keep blocks decorative on phones.

### UX-30 Numbers and controls change after first paint
- Severity: minor
- Surface: web-phone
- Where: `l_load_150.png` → `l_load_700.png` → `l_load_1500.png`
- Actual: the device menu "All ▾" appears late, and the "vs yesterday" change goes 24% → 22% when the previous day finishes loading. The skeleton (2 blocks) doesn't match the final layout (hero, timeline, list). The first-ever load shows plain "Loading…" text (`App.tsx:117`).
- Fix direction: reserve the device menu's slot, hold the comparison until both days are loaded, make the skeleton match the final cards, and use a branded first-load state.

### UX-31 Back buttons behave differently on each page
- Severity: minor
- Surface: web-phone
- Where:
  - Settings sub-page back = `navigate(-1)` or replace
  - Categories back = history or `/settings`
  - Profile editor back = `openPath('/blocking')` (doesn't return to the Dashboard if you came from an app sheet's "New profile")
  - Category editor back = replace to `/categories`
- Fix direction: one rule. In-app back = history back when the previous entry is in-app, else the logical parent.

### UX-32 Category editor repeats its title and uses rule jargon
- Severity: minor
- Surface: web-phone
- Where: `i_category_editor_full.png`: page title "Video", then a card titled "Video", then the Name field "Video"; rules "Anything / contains"; the list's "Test" card has no explanation
- Fix direction: the title lives in the app bar only. Write rules as sentences ("Apps named…", "Sites containing…"). Label the test as "Check where something goes".

### UX-33 Settings › This phone mixes a disabled info row with navigation rows
- Severity: minor
- Surface: web-phone
- Where: `v_set-phone_412.png` ("Version: Build 40" styled as a row with no chevron and a disabled button)
- Fix direction: show the version as footer text.

### UX-34 Native screens use M3 Expressive shapes and buttons
- Severity: minor
- Surface: android-native
- Where: `MaterialShapes.Cookie12Sided/Cookie9Sided` (Welcome, Strict status, Block screen), `ButtonDefaults.shapes()` (Block screen)
- Rule broken: design system "plain M3, not Expressive".
- Fix direction: use plain circles or rounded squares, matching the web's `lead-icon`.

### UX-35 No reduced-motion support; no page transitions
- Severity: minor
- Surface: web-phone
- Where: no `prefers-reduced-motion` in CSS; route changes swap instantly, sheets animate
- Fix direction: honour reduced motion. Add a subtle shared-axis transition for push and pop on sub-pages so the WebView feels native.

### UX-36 Viewport blocks zoom in a phone browser
- Severity: minor
- Surface: web-phone (outside the app)
- Where: `user-scalable=no, maximum-scale=1`
- Fix direction: keep zoom disabled only in the Android app (the WebView already disables it natively). Allow it in browsers (WCAG 1.4.4).

### UX-37 The Strict banner and the "Strict Mode" page title duplicate the device list
- Severity: minor
- Surface: web-phone
- Where: Blocking top banner "Strict Mode · Computers on · This phone locked" → `/blocking/strict` list → device page
- Expected: the banner's line tells you whether you need to act.
- Fix direction: make the banner state the one thing that matters ("This phone is locked until 7 PM"), and go straight to this device's page when there's only one relevant device.

### UX-38 Screenshot harness renders a layout no current user sees
- Severity: minor
- Surface: tools
- Where: `tools/screens/shoot.py` INIT (fake `GatekeeperAndroid` without `syncNow` → `.embed` hides `m-top` and `m-nav`)
- Expected: verification screenshots match Build 26+ (with the web bars).
- Fix direction: add `syncNow(){}`, `open(){return false}` and a realistic `info()` to the fake bridge, set `--sat` and `--sab`, and capture the viewport as well as the full page. `/home/claude/shots/audit-ux/scripts/h.py` does this.

### UX-39 Two equal "Invite" buttons on the empty Partners page
- Severity: polish
- Surface: web-phone
- Where: `h_partners_empty.png`
- Fix direction: keep the one in the empty state; hide the header button until there's a list.

### UX-40 The ⋮ menu has a single item
- Severity: polish
- Surface: web-phone
- Where: profile editor (`g_profile_more.png`, only "Delete" in the app)
- Fix direction: a "Delete profile" row at the bottom of the page.

### UX-41 Toast copy uses arrows
- Severity: polish
- Surface: web-phone
- Where: "Figma → Design", "pinterest.com → YouTube rabbit holes"
- Fix direction: "Figma is now in Design."

### UX-42 Account page holds one button
- Severity: polish
- Surface: web-phone
- Where: `v_set-account_412.png`
- Fix direction: merge into General as "Signed in as … · Sign out".

### UX-43 Month cells wrap durations to two lines at 412
- Severity: polish
- Surface: web-phone
- Where: `v_month_412.png` ("11h / 26m")
- Fix direction: on phones show hours only ("11h"), or a heat colour with the duration in a tap sheet.

---

## 5. What's genuinely good

- Auto-save is the norm in the profile editor, settings, partner scopes and hide switches. Sheets close with system Back, and stacked sheets unwind one per Back (verified). "New profile" opens with the name ready to type. Blocking straight from an app on the dashboard takes 3 taps.
- The bones are right: filled active nav icon, edge-to-edge bars with real insets, consistent row components, a solid dark theme, nothing breaking at 360 px, an offline pane, and native dialogs for `confirm()`.

## 6. What needs checking on a real device

1. TalkBack: does focus enter bottom sheets? Reading order of the hero (stars `aria-label`, legend buttons) and the timeline.
2. Do compatibility mouse events really leave the timeline tooltip stuck in the Android WebView (UX-13)?
3. Pinch and swipe on the timeline vs page scroll; sheet drag-to-close vs inner scroll; edge-swipe back gesture over the timeline.
4. System Back across the web ↔ native boundary (Strict, Setup, Block screen settings, Browsers) and from a stacked sheet.
5. Font scale 130% and 200% (WebView `textZoom`): hero, nav labels and segmented buttons at 360 px.
6. The keyboard (IME) covering sheet inputs (Websites "Add" field, Wi-Fi field, invite code): `imePadding` is on the Box, but check that the sheet's own field scrolls into view.
7. Gesture nav vs 3-button nav insets (`--sab`); the snackbar position above the nav.
8. Block screen: countdown, "Why was this blocked?", and Close in real apps (YouTube Shorts, Instagram Reels).
9. Revoke Accessibility and check what the user sees (UX-14).
10. Sign-up email confirmation link: where does it land on the phone? (UX-06)

---

## 7. Top 15 opportunities for a next-level mobile experience

1. **One M3 top app bar per screen** (title, back, page actions, sticky). Drop the global brand bar; the gear becomes the top-level action. Addresses UX-08, UX-28, UX-19.
2. **A "Today at a glance" dashboard**: total, the three buckets and the top 5 apps above the fold, the timeline as a secondary card. Addresses UX-09, UX-12.
3. **Segmented Day · Week · Month plus a tappable date title**, with swipe to step periods. Addresses UX-25.
4. **A touch-first timeline**: whole-lane hit area, a fixed "what's under your finger" strip, visible zoom presets, no hover tips. Addresses UX-04, UX-13, UX-17.
5. **The app sheet as an action hub**: rows for "Category ›" and "Block ›" that act inside the same sheet, apply on tap with Undo, and contain no PC-only controls. Addresses UX-02, UX-05, UX-23, UX-26.
6. **Block anything from anywhere**: a single smart "Block…" field (site, app, @channel, r/sub, keyword) with suggestions from your most-used apps, on Blocking and inside each profile. Addresses UX-15.
7. **One rating language** (Well spent / Neutral / Wasted plus stars), explained in a tap-to-learn sheet; drop the slang. Addresses UX-11, UX-07, UX-27.
8. **One Strict Mode design for every device**, a status-first banner, and the same methods and schedule vocabulary. Addresses UX-10, UX-37, UX-34.
9. **Block screen that always says why** (profile + rule) with "Go back". Addresses UX-03.
10. **A health banner when blocking is off** on this phone, with a one-tap fix and just-in-time permission asks. Addresses UX-14, UX-22.
11. **First run in four screens**: welcome, sign in (with reset and Google), one permission with a reason, then the dashboard with "Counting starts now". Addresses UX-06, UX-22.
12. **Partners built around the Android share sheet**: Invite shares a link immediately, with clear section names and the same row anatomy everywhere. Addresses UX-20, UX-39.
13. **Phone-first Hide distractions**: what works on this phone first, "Most useful" switches, a sticky header. Addresses UX-05, UX-18, UX-24.
14. **Accessible sheets and pages**: focus in, trap and restore, per-page titles, a live region, 44 px everywhere, AA contrast for faint text. Addresses UX-16, UX-17, UX-21.
15. **Native feel and no layout shift**: shared-axis page transitions, reduced-motion support, skeletons that match the final cards, an Undo snackbar above the nav, and no surprise confirmations (confirm only destructive actions, such as removing a device). Addresses UX-01, UX-30, UX-35, UX-26.

Screenshots: `/home/claude/shots/audit-ux/` (prefix `v_` viewport per page with the current bridge, `f_` dashboard flows, `g_` blocking and profile, `h_` partners, `i_` categories/settings/login, `j_`/`k_` toasts and scrolled states, `d_` dark, `n_` 360 px, `l_` loading). Scripts: `/home/claude/shots/audit-ux/scripts/`.

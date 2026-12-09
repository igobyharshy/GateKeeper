# Mobile revamp: research (knowledge base)

Date: 2026-12-09. Author: ux-designer. Input for `design.md` (written after audit-ux.md and audit-visual.md arrive).
Scope: the phone = web app in the Android WebView (360–412 px) + native Compose screens (onboarding, setup, Strict, block screen, block-screen settings, browsers).

---

## 0. Read first: the baseline screenshots are not what the phone shows

`tools/screens/shoot.py` mocks `window.GatekeeperAndroid = { setSession, setTheme, info }` with **no `syncNow`**. `App.tsx` treats an Android host without `syncNow` as a pre-Build-26 app and adds the `embed` class, which hides `.m-top`, `.m-nav`, the profile editor's back button and title, Settings' sub-page heads (`app.css:54–64`, `v2.css:242`). The shipped app (Build 37) has `syncNow`, so on a real phone every page has the brand top bar, the 3-item bottom nav and normal page heads.

Consequences for the audits and every later round:
- Baseline shots show no navigation, no back arrows, an untitled profile editor (`profile-editor_*`) and an untitled Strict page. Findings about those are artefacts.
- `profile-new_*` and `partners_*` show skeletons only (fixture never resolves those loads), so neither screen was really captured.
- No `--sat`/`--sab` are set, so status/gesture-bar padding is never exercised.
- Fix before round 1: add `syncNow(){}` and `open(){return false}` to the mock, set `--sat:24px; --sab:24px` (gesture nav) and shoot at a fixed 412×915 / 360×800 viewport as well as full-page, so "first screen" is visible.

The fixture also uses the owner's name ("Harshy", "Harshy's Graphene Phone") and a real-looking channel list (`tools/screens/fixture.py:13,17,118,136`). The repo is public and the owner rule says never use his data as examples: replace with neutral data.

---

## 1. Current state

### 1.1 Architecture of the phone app

| Layer | What | Where |
| --- | --- | --- |
| Native start | Onboarding: Welcome → permission checklist (all required) → web app | `ui/Nav.kt`, `screens/Onboarding.kt` |
| Main | One WebView for the app's lifetime, loads `WEB_URL?embed=android`, draws edge-to-edge, pads by `--sat/--sab` | `screens/Dashboard.kt` (`AppWeb`, `DashboardWeb`) |
| Web shell (≤860 px) | `MobileTop` (brand mark + "Gatekeeper" + Settings icon) and `BottomNav` (Dashboard, Blocking, Partners; filled icon when active; red dot on Partners for asks/unseen blocks) | `web/src/App.tsx` |
| Native screens pushed on top | `/phone/strict` → Strict (+ Unlock method, Advanced options, Cooldown), `/phone/setup` → checklist, `/phone/block-screen`, `/phone/browsers` | `Nav.kt` opener map, `web/src/phone.ts` |
| Overlay | Block screen in an accessibility overlay (no dialogs possible) | `block/BlockScreen.kt` |
| Glue | JS `confirm()` → native AlertDialog; Back → `webview.goBack()`; web sheets push a history entry so Back closes them; offline → native pane | `Dashboard.kt`, `ui/kit.tsx useBackCloses` |
| Platform | `targetSdk 36`, `enableEdgeToEdge()`: edge-to-edge can't be opted out and predictive back is on by default ([Android 16 behaviour changes](https://developer.android.com/about/versions/16/behavior-changes-16)) | `app/build.gradle.kts` |

Design-system state:
- Tokens: colour roles, elevation, radius for cards, a type-class ramp ("one size step down" from M3). **No spacing scale and no type tokens as variables**; phone spacing lives in per-build CSS layers (`v2.css` "Build 28… Build 37" blocks). Drift risk is high.
- Web kit: `Btn`, `IBtn`, `Chip`, `Switch`, `Seg`, `Field`, `Select`, `Dialog` (bottom sheet on phones, drag handle, Back closes), `Empty`, `Stars`, `TooltipLayer`. No list-row, section-header, top-bar, banner, FAB or chart primitives: each page builds `.r`, `.rows`, `.sec-label`, `.card-head` by hand.
- Native kit (`components/Gk.kt`): `GkScreen`, `GkTopBar`, `ListGroup`, `GkListItem`, `GkSheet`, `BigButton`, `StatusChip`, `ChoiceChips`, `SearchPill`, `EmptyCard`. It uses **M3 Expressive APIs** (`MaterialShapes.Cookie12Sided` on Welcome/block screen, `ButtonDefaults.shapes()`, `ExperimentalMaterial3ExpressiveApi` opted in), against the "plain M3, not Expressive" rule.
- Phone targets below the 44 px owner minimum: `.seg` 40, `.chip`/`.opt-chip` 40, `.btn` min 40, `.mini-seg` 36, `.ibtn.sm` 40, rule-line icon buttons 40 (`v2.css:511–540`).
- Bar heights: `.m-top` 56 px, `.m-nav` 72 px. M3 baseline is 64 dp small top app bar and 80 dp navigation bar; native `GkTopBar` follows M3, so web and native bars differ when you cross the seam.

### 1.2 Information architecture (phone, as shipped)

```
Top bar: [shield] Gatekeeper ............................ [Settings]
│
├─ Dashboard  (/, /day/:d, /week[/d], /month[/m], /range/a/b)
│    Title + date · [Day▾] [All devices▾] [‹ ›]
│    Summary card: total · stars · vs before · Well spent/Neutral/Wasted bar + legend · per-device split · "Nm at the same time" · level chip (week+)
│    Timeline (day) | Day by day strips (week, range ≤14 d) | Calendar (month)   [Apps | Rating]
│    Weeks / Months list (week, month)
│    Where your time went [Apps | Categories] [sort] [search] → row → sheet (detail, Block menu)
│    Blocked card
│
├─ Blocking
│    [New profile] [⋮ import/export]
│    Strict Mode row → /blocking/strict (device list) → this phone → NATIVE Strict
│    Profiles (switch per row) → /blocking/browser/:id editor
│         Blocks: Websites · Keywords · YouTube channels · Advanced rules · App sections → each a sheet; "Block something else" → sheet → sheet
│         When: Schedule and limits → sheet     Exceptions: Never block → sheet
│    Adult content (switch + SafeSearch / No NSFW chips)
│    Hide distractions: YouTube · Instagram · Reddit · Twitter (switch) → /blocking/hide/:site (long switch lists)
│
├─ Partners
│    [Enter a code] [Invite]   asks + partner blocks banners
│    You see / See you lists → partner's dashboard (read-only lens) · "What they see" sheet · Stop sharing
│
└─ Settings (top-bar icon) → index list
     This phone (permissions, block screen, browsers → NATIVE) · General (day starts, your name) · Devices (+ download cards)
     Tracking · Notifications · Categories (→ /categories) · Appearance · Account
```

### 1.3 Screen-by-screen observations (from code + baseline, read with §0 in mind)

| Screen | Works | Breaks / costs |
| --- | --- | --- |
| Dashboard · Day | One page for day/week/month; honest totals; worth bar; item opens a sheet in place; Block from usage exists | Brand bar + title row + a full row of 3 pill controls before any number (≈180 px of 640 visible at 360). Device filter is a dropdown though the split is already shown in the card. "· so far" wraps alone at 360. "28m at the same time" is jargon. Range scrubber is a drag-only control (needs a tap alternative; WCAG 2.5.7). Sort + search icon buttons sit on their own row under the segmented button. Nothing about *protection*: limits left, Strict state, "blocking is off on this phone" are absent from the page people open most. |
| Dashboard · Week / range | Weeks list with stars and level | "Day by day" = 7 rows of hairline colour slivers: unreadable at 360, colour-only meaning. Weeks list duplicates ‹ › navigation and shows "No data" rows. Long page (≈4,500 px at 412). |
| Dashboard · Month | Calendar with per-day totals | Cells wrap "11h 26m" over 2 lines; text + mini bars in 44 px cells; Months list duplicates navigation again. |
| Blocking | Everything on one page; switches inline | Four concepts stacked (Strict, Profiles, Adult, Hide distractions), ≈5 screens long. Strict row summary truncates ("Harshy's Graphene Pho…") and disagrees with the Strict page ("…Phone on" vs "Unlocked for now"). No "block something now" path; New profile is a tonal button at the top (far from the thumb). |
| Profile editor | Rows with counts + previews; each part edits in a sheet; auto-save; title edited in place | "Block something else" opens a sheet that opens another sheet. Long rule sheets (YouTube channels · 16) in a bottom sheet. |
| Hide distractions (per site) | Grouped switches; phone-only tag | 20–30 switches, nested items marked with ↳ glyphs and "Hidden with the sidebar" subtitles repeated on each child. |
| Strict (web list) | One list of devices with state chips | On the phone, an extra hop: Blocking → Strict list → this phone → native screen (3 taps, crosses web → native). State chip steals width from the name. |
| Strict (native) | Clear status card; method; sticky bottom action; unlock chooses length first | "Unlock length" sheet ends with a **Done** button (Save-button pattern). Turn-on confirmation dialog is justified (costly), but the "When it's on, you can't" list is over-explaining. |
| Partners | Asks banner + nav dot; levels and switches | Not captured (skeleton). Header has two actions (text + filled) at the top. |
| Settings index | Rows with live summaries (good pattern) | Brand top bar + Settings icon is a second navigation system beside the bottom nav. "Your name" sits in General; Devices on a phone shows "Download APK" for the phone you're holding. Long descriptions under each Tracking switch. Notifications segmented buttons carry long labels. |
| Categories | Tree with ratings and totals | Rating words in colour (Bad orange, Good green): meaning partly by colour; "Test" field unexplained. |
| Native Welcome / Setup | Short; one button; checklist with "n of m" | Expressive cookie shape; permissions asked **before** sign-in, so the person grants Accessibility before seeing anything of value; `requireAll` blocks entry if one permission fails. After onboarding, permission health is only visible in Settings › This phone. |
| Block screen (overlay) | Says why (profile + matched rule + where); no edit link; respects insets | "Close" is disabled for N seconds, so leaving the blocked thing, the outcome we want, is the thing that's delayed. No "when does this end" (schedule end / limit reset), no count of attempts, Expressive shape. |

### 1.4 Jobs a phone user does, and what they cost today

| # | Job (When…, I want to…, so I can…) | Frequency | Path today | Cost |
| --- | --- | --- | --- | --- |
| J1 | Check today: when I pick up the phone, see how I'm doing and whether I'm protected, so I can adjust | Many times a day, 5–10 s | Open app → Dashboard Day | 0 taps for time; protection state not on screen at all |
| J2 | Understand where time went: after a bad day/week, see what ate it and when | Daily/weekly, 1–3 min | Scroll past timeline → list → tap row → sheet; week: unreadable strips | 1–2 taps + 2–4 screens of scroll |
| J3 | Block something quickly: seeing an app eat my time, stop it now | Weekly, under 30 s | Usage row → sheet → Block menu → profile; or Blocking → profile → group → sheet → type | 3–4 taps from usage; 5+ taps + typing from Blocking; no "block for the next hour" |
| J4 | Survive a craving: when I hit a block or a limit, get back to what I was doing without a fight | Many times a day, 2–10 s | Native block screen, wait N s, Close | Forced wait to leave; no "when it ends" |
| J5 | Strict Mode: lock myself in, or unlock briefly with a cost | Daily/weekly | Blocking → Strict row → list → this phone → native | 3 taps across web/native; state wording differs by screen |
| J6 | Partners: answer an unlock ask / see what a partner hit; set what they see | Occasional; asks are time-critical | Nav dot → Partners → banner | 1–2 taps, OK |
| J7 | Set up a new phone: install, sign in, grant permissions, trust it works | Once (+ after OS updates revoke permissions) | Welcome → checklist → sign in | Permission prompts before value; no persistent health signal afterwards |

---

## 2. Patterns from the best apps and platform guidance

Only transferable, concrete patterns. "Job" refers to §1.4.

### 2.1 Screen-time and blocker apps

| Source | Pattern | Borrow for Gatekeeper | Job |
| --- | --- | --- | --- |
| [one sec research (PNAS 2023, PMC)](https://pmc.ncbi.nlm.nih.gov/articles/PMC9974409) · [App Store](https://apps.apple.com/il/app/id1532875441) | A short full-screen pause (breathing, ~10 s) *before* a target app opens; field study with 280 people over 6 weeks: opens of target apps down 57%. "Re-Intervention": after a set time in the app you're sent out and must pass the pause again. Delay, not ban. | Friction belongs on *getting in*, never on *getting out*. Block screen: "Go back" works immediately; any countdown moves to bypass paths (unlock, limit extension). Longer-term idea (feature, not this revamp): a "pause before opening" rule type for limited apps. | J4 |
| [ScreenZen (Play)](https://play.google.com/store/apps/details?id=com.screenzen) · [review](https://www.whistleout.com/CellPhones/Apps/screenzen-app-review) | Pause that can grow with each open; the pause screen shows the streak / opens so far; settings locked while you want to open an app; distracting-apps-only stats. | Block screen shows one fact that makes the cost visible: "3rd try today" or "Limit used: 30 of 30 min · resets 4:00 AM". No streak gamification (owner: plain). | J4, J1 |
| [Opal (App Store notes)](https://apps.apple.com/kn/app/id1497465230) · [features](https://apps.apple.com/app/1497465230) | Home = today's screen time card + most-used apps; tap the card for app-by-app. "Before you delete a Rule, Opal offers to pause it instead." The unblock Live Activity has a **Block again** button. Breaks: pick app, intention, timer. | Home = one summary card that drills in. While Strict is unlocked: an ongoing notification + Home banner "Unlocked · locks again at 3:40 PM [Lock now]". Offer "Turn off" (pause) as the safe alternative before Delete on a profile. | J1, J5 |
| [Android Digital Wellbeing (Google help)](https://support.google.com/android/answer/9346420) · [9to5Google](https://9to5google.com/?p=491683) | Today's chart answers at a glance; tap an app for its own page with daily bars; an **hourglass next to each app** sets a timer in place; Focus mode in Quick Settings; home-screen widget with top 3 apps. | Every app/site row opens one detail sheet with a 7-day bar chart and two actions in reach: **Block** and **Add a limit**. Consider a Quick Settings tile ("Strict Mode" / "Block now") and a small widget later. | J2, J3, J1 |
| [ActionDash (9to5Google)](https://9to5google.com/2019/01/21/digital-wellbeing-vs-actiondash-get-digital-health-tracking-on-any-almost-any-android-video/) · [AndroidGuys](https://androidguys.com/reviews/app-reviews/actiondash-review/) | Weekly tab compares with past weeks; per-app session-length graph; usage notification comparing with yesterday. | Week view = one comparison chart (this week vs average), not a list of week rows. | J2 |
| [StayFree (store notes)](https://www.bluestacks.com/campaign/com.burockgames.timeclocker/en) · [release notes](https://apkmirror.com/apk/stayfree-apps/stayfree-phone-usage-tracker-overuse-reminder/stayfree-phone-usage-tracker-overuse-reminder-4-2-0-release) | Tap "total time" for the apps behind it; sort by opens; filter the home list by category; widgets for total and top apps. | Tapping a total or a worth segment (Wasted 2h 54m) filters the list in place (Gatekeeper already supports `worth`; make it obvious on phone). | J2 |
| [YourHour (Similarweb listing)](https://www.similarweb.com/app/google/com.mindefy.phoneaddiction.mobilepe) | Six usage levels (Addicted … Champion) from the last 7 days; floating timer coloured green → amber → red. | Gatekeeper already shows levels ("Habitual", "Dependent"). Keep the level but put it in plain words next to the stars, without a trophy chip. Colour progress on limits (meter), always with text. | J1 |
| [AppBlock (Android help)](https://appblock.app/help/android/how-to-use/) · [store notes](https://apps.apple.com/kr/app/app-blocker-%EC%95%B1-%EC%B0%A8%EB%8B%A8-%EC%8A%A4%ED%81%AC%EB%A6%B0%ED%83%80%EC%9E%84-%EC%A0%9C%ED%95%9C/id1515753232?l=en-GB) | **Quick Block**: one tap "Start" blocks a preset now; Schedules for recurring; Strict Mode locks both; "Schedule recap: see how much time you get back"; tightening rules allowed during Strict. | "Block now" on Blocking (and in the app sheet): pick a profile or "Just this app", for 1 h / until tomorrow. Show the consequence before commit ("Blocks 3 apps on 3 devices until 6 PM"). | J3, J5 |
| [Freedom (App Store)](https://apps.apple.com/gb/app/id1269788228) · [Session Breaks](https://apps.apple.com/sg/app/id1269788228) | Sessions sync to every device; Locked Mode; "Session Breaks": 5-minute break without ending the session. | Frame Strict unlocks as a *break* that relocks by itself, with the relock time always visible; "End break" = Lock now. | J5 |

### 2.2 Platform guidance (Material 3 baseline, Android)

| Source | Guidance | Apply | Job |
| --- | --- | --- | --- |
| [Android layout & navigation patterns](https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-and-nav-patterns) | Navigation bar holds 3–5 top-level destinations; a drawer is worse on phones because it needs a reach to the top bar; one top-level action at a time (FAB). | 4 destinations fit; Settings can move from the top bar into the nav bar (thumb reach, one navigation system). | all |
| [Compose app bars](https://developer.android.com/develop/ui/compose/components/app-bars) | Small top app bar for screens with few actions; pinned or scroll-off; medium/large only for long titles. | Every phone page gets a small top app bar: title + ≤2 icon actions + overflow; no brand bar, no large titles (owner rule). Bar tints to surface-container on scroll. | all |
| [Segmented buttons (Compose)](https://developer.android.com/develop/ui/compose/components/segmented-button) | 2–5 short options; more or complex choices → chips; not for navigation. | Keep Apps/Categories, Apps/Rating; Notifications' 3 long-label segments → radio list rows. | J2 |
| [Extended FAB (Fluent on Android, mirrors M3)](https://fluent2.microsoft.design/components/android/core/button/usage) · [M2 FAB](https://m2.material.io/develop/ios/components/fabs) | One FAB per screen, constructive action; extended FAB collapses on scroll; don't use on non-scrolling screens. | Blocking: extended FAB "New profile" bottom-right above the nav bar, collapses to icon on scroll. Partners: "Invite" as FAB only if no partners list is shown otherwise. | J3 |
| [Bottom sheets (NN/g)](https://www.nngroup.com/articles/bottom-sheet/) · [MDC drag handle](https://super12138.github.io/material-components-android/components/BottomSheet.html) | Back must dismiss the sheet; avoid a sheet opening a sheet; drag handle is a 48 dp target. | Kit `Dialog` already closes on Back. Rule: one sheet level on phones; second level = full-screen page with back arrow. Handle area 48 px. | J2, J3 |
| [Predictive back design](https://developer.android.com/design/ui/mobile/guides/patterns/predictive-back) · [Android 16 changes](https://developer.android.com/about/versions/16/behavior-changes-16) | With targetSdk 36 predictive back is on; don't put touch or drag targets under the system gesture insets (left/right edges, bottom). | No horizontal drags starting within ~24 px of the screen edges (timeline scrubber, any swipe). Native screens use NavHost predictive-back transitions; web page changes keep a short fade so the WebView never "jumps". | all |
| [Edge-to-edge (Android 15)](https://developer.android.com/about/versions/15/behavior-changes-15) · [insets tips](https://medium.com/androiddevelopers/insets-handling-tips-for-android-15s-edge-to-edge-enforcement-872774e8839b) | Transparent system bars; app applies insets; users prefer edge-to-edge in both nav modes. | Top bar and nav bar backgrounds reach the edges (already via `--sat/--sab`); sheets' last action sits above `--sab`; FAB and snackbars sit above the nav bar. Test 3-button nav too. | all |
| [Mobile charts (designyourway)](https://www.designyourway.net/blog/inspiration/mobile-ui-design-inspiration-charts-and-graphs/) · [Keen](https://keen.io/?p=73944) · [ArcGIS mobile dashboards](https://extranet.who.int/map/help/en/dashboards/11.1/reference/dashboards-on-your-smartphone.htm) | Rebuild hierarchy for phones: the key number first, detail one tap away; tap-to-reveal, never hover; fewer series, thicker marks, fewer labels; don't shrink desktop charts. | Week = 7 vertical stacked bars (well spent / neutral / wasted) + average line; tap a bar → that day. Month = heat calendar without text in cells; tap a day → sheet with its number. Timeline lanes ≥ 28 px tall; tap a block → what it was. | J2 |

---

## 3. Draft direction

### 3.1 Principles for the phone (one line each)
1. **Glance, then act**: the first screen answers "how am I doing, am I protected" and offers the one action that fixes the worst thing.
2. **Every number is a door**: a total, a segment, a bar, an app row opens its detail in place (sheet from the tap point), and the detail always has the action (Block, Limit).
3. **Friction only on the way in**: leaving a block is instant; unlocking costs something and shows when it relocks.
4. **One shell, two technologies, one look**: web and native share bar heights, type, shapes and transitions; the seam is invisible.
5. **Phone-first data**: summaries and bars, not shrunken desktop strips or lists of periods.

### 3.2 Navigation and IA (recommended: option B)

| Option | Shape | Verdict |
| --- | --- | --- |
| A. Keep | Brand top bar with Settings icon + 3-tab nav | Two navigation systems; 56 px spent on the brand; Settings unreachable by thumb. |
| **B. 4-tab nav + page top bars** | Nav bar: **Dashboard · Blocking · Partners · Settings** (filled icon on the active tab, dot badge on Partners). Each page has its own small top app bar (title + page actions). Sub-pages: back arrow + title, nav bar stays. | **Chosen.** One navigation system, all destinations in the thumb zone, page context in the top bar (Jakob: Digital Wellbeing-style apps and Android Settings work this way). 4 is within M3's 3–5. |
| C. Today-centric | Home (glance + quick actions) · Activity · Blocking · Partners, Settings in Home | Splits the dashboard the desktop treats as one page ("one app everywhere" rule); more to learn. |

IA changes inside B:
- **Dashboard top bar** holds the period: title is the span/date menu ("Today ▾" → menu anchored at the title: Today, Yesterday, Last 7 days, This month, Pick dates…), ‹ › icon buttons on the right. The separate pill row disappears (≈60 px saved). The device filter moves into the summary card as the per-device split, which becomes tappable filter chips.
- **Strict Mode on a phone**: the Blocking page shows a Strict card for *this phone* with state + one button (Turn on / Lock now / Unlock), opening the native screen only for settings. Other devices are one row below ("Computers: Locked"). Removes the web list hop for the common case.
- **Settings › This phone** keeps native screens; their health also appears on Dashboard (see 3.3).
- **Categories** stays under Settings (one home), reachable from Where-your-time-went › Categories rows too (deep link, not a duplicate setting).

### 3.3 Dashboard · Today: hierarchy (360×800, gesture nav)

```
[status inset]
Today ▾                                   ‹   ›          small top app bar, 64
─ Status banner (0 or 1, highest priority wins; height reserved from first paint because phoneInfo() is synchronous)
   · Blocking is off on this phone (2 permissions)          [Fix]
   · Strict Mode unlocked · locks again at 3:40 PM          [Lock now]
   · Sam asks to unlock Strict Mode for 15 min              [Answer]
┌ Summary card
│ 8h 5m                       ★★☆☆☆   Habitual
│ 22% less than yesterday so far
│ ▇▇▇▇▇▇▇▇▇▇▇▇▇ well spent | neutral | wasted
│ [Well spent 2h 55m] [Neutral 2h 16m] [Wasted 2h 54m]       tap = filter the list below
│ [💻 6h 34m] [📱 1h 58m]                                    tap = device filter
└
┌ Limits today  (only if any profile has a daily limit)
│ YouTube rabbit holes      ▇▇▇▇▇▇▁▁  18 of 30 min
└
┌ Timeline (day) / Week bars / Month heat calendar
└
┌ Where your time went   [Apps | Categories]            [sort] [search]  (one row)
│ top 8 rows → "All 20 apps"; row tap = app sheet: 7-day bars · today's spans · [Block] [Add a limit]
└
┌ Blocked today: 14 times · Instagram Reels 9                 → list
└
[nav bar 80 + gesture inset]
```
First viewport at 360×800 shows: period, banner (if any), the whole summary card, limits. Today it shows the period controls and the summary only.

### 3.4 Highest-impact ideas (ranked)

1. **Phone shell: 4-tab nav bar + per-page small top app bar** (3.2). Removes the duplicate navigation and the brand bar, puts every destination under the thumb, gives every sub-page a title and back arrow that match native `GkTopBar` (64 px bar, 80 px nav, same type). Rejected: keeping Settings as a top-bar icon (second navigation system, far from thumb).
2. **Protection on the home screen**: one status banner slot (permission health, Strict break countdown, partner ask) + "Limits today" meters. Serves J1/J5/J7; fixes the silent-failure case where Android revokes Accessibility and nothing on the main page says so. Needs from data: `phoneInfo().permissionsLeft` (exists), `strict.unlockedUntil` (exists), per-profile allowance used today (check: phone computes it; web may need it via bridge or RPC).
3. **Usage → action in two taps**: every app/site row and timeline block opens the same detail sheet (7-day bars, when today, Block, Add a limit, Count in background where relevant). "Block" offers: an existing profile, or "Block now" (this app, 1 h / until tomorrow / always). Digital Wellbeing's hourglass and AppBlock's Quick Block, adapted to profiles. Rejected: a separate "Block" FAB on the Dashboard (competes with reading; the row already knows what to block).
4. **Phone-first charts**: week = 7 stacked vertical bars with an average line and the total on top; month = heat calendar (shade = total, dot = rating) with the number on tap; drop the Weeks/Months period lists on phones (‹ › and the title menu already navigate) or replace with one "vs previous weeks" bar row. Timeline lanes taller; the range scrubber gets tap-to-zoom presets (Morning/Afternoon/Evening/All) as its single-pointer alternative.
5. **Blocking page re-ordered for the job**: top bar "Blocking"; This phone's Strict card; Profiles (switch + summary, "18 of 30 min used" when limited); "Apps and sites" group: Adult content + Hide distractions as compact rows (each → own page); extended FAB **New profile** (collapses on scroll). Profile editor: "Block something else" becomes an inline list of the missing groups, no sheet-on-sheet; long rule lists (channels, sites) open as a full page, not a sheet.
6. **Block screen that ends the craving fast** (native): immediate full-width **Go back** in the thumb zone; one line of consequence ("Unblocks at 6:00 PM" / "Daily limit used · resets 4:00 AM" / "3rd try today"); why stays one tap away; the optional countdown moves off "Go back" (if the countdown exists to stop instant re-open, apply it to re-opening, not to leaving). Plain shape, no cookie.
7. **Strict Mode as a visible break**: wording unified across web chip, Blocking card, native screen, notification: *Off · On · Locked · Unlocked until 3:40 PM*. While unlocked: ongoing notification with **Lock now** and the relock time (Opal's "Block again", Freedom's session break). Unlock length chips apply on tap (remove the **Done** button).
8. **New phone setup that earns trust**: Welcome → Sign in → "Your 2 profiles will apply here" preview → permission checklist that advances by itself as each permission comes back, shows "Blocking works" when done; skip allowed with a persistent Dashboard banner instead of `requireAll`. Afterwards the same banner catches revoked permissions.

Also in scope, smaller: one sheet level max; all phone targets ≥44 px (seg, chips, buttons, small icon buttons); remove Expressive shapes in native; plain-language pass ("at the same time", trophy "Habitual" chip, "Test" in Categories); "Your name" to Account; Devices page on a phone hides the APK download for this phone.

### 3.5 Design-system pieces the revamp needs (web kit + native twins)

| Piece | Spec sketch | Replaces |
| --- | --- | --- |
| Spacing + type tokens | `--space-1…8` (4-based), `--type-*` variables mirroring M3 roles at phone size; phone overrides in one place | per-build CSS layers in `v2.css` |
| `TopBar` (phone) | 64 px + `--sat`; back or none; title `t-hl` 22/28, ellipsis; ≤2 `IBtn` + overflow; surface → surface-container on scroll; optional title-as-menu | `.m-top`, `.page-head.v2`, `.editor-head` on phones |
| `NavBar` | 80 px + `--sab`; 4 items; 64×32 active indicator; filled icon when active; label always shown; dot badge | `.m-nav` (72 px) |
| `ListRow` | 1/2/3-line, min 56/72/88; leading 40 icon tile / app mark / avatar; trailing chevron / switch / value / meta chip; whole row is the target; switch rows: row opens, switch toggles, both ≥44 | `.r`, `.blk-row`, `.sd-row`, `.plist-row`, `GkListItem` drift |
| `ListGroup` | rounded surface-low container, 2 px gaps, inset dividers off | `.rows`, `.strict-devs`, `ListGroup` |
| `SectionHeader` | title-small 14/20 on-surface-variant, 16 px inset, optional trailing text action | `.sec-label`, `.card-head`, `SectionLabel` |
| `Card` | filled surface-low, radius 12, padding 16 on phones, optional header row | `.card.pad`, `.set-card` |
| `StatusBanner` | one line + optional second, leading icon, one text/tonal action; tones attention / active / info; never colour-only | `.notice`, `.asks`, `StrictBanner`, `.lock-banner` |
| `Sheet` | existing `Dialog` + rules: 48 px handle target, title row, sticky actions above `--sab`, max 90% height, one level only; menus anchored at the tap point instead of sheets for ≤6 choices | `Dialog` usage on phones |
| `AnchoredMenu` | M3 menu opening from the tapped control (title menu, row overflow) | `SpanMenu`, `MoreMenu` positioning on phones |
| `ExtendedFab` | 56 px, primary-container, icon + label, collapses on scroll, sits above nav bar | top-of-page "New profile" / "Invite" buttons on phones |
| `Stat` | display number + delta line + stars/level, tabular figures | summary header markup |
| `FilterChip` row | 44 px chips with value ("Wasted 2h 54m"), toggles a filter | worth legend, device menu |
| `Meter` | labelled progress (used of limit), text always present, colour by state | none today |
| `BarChart7` / `HeatCalendar` / `Timeline` phone variants | tap-to-reveal, ≥28 px lanes/bars, no hover dependency, accessible table fallback | strips, calendar text cells |
| `EmptyState` | icon, title, one action, in place (never a hop) | `Empty` (keep, tighten copy) |
| `Skeleton` | same geometry as loaded content so nothing moves | ad-hoc `.skeleton` heights |
| `Snackbar` | above nav bar, with Undo for reversible actions (profile off, rule removed) | `.snackbar` |
| Native parity | `GkTopBar` 64, `ListGroup`, `GkListItem`, `BigButton` use the same tokens; no `MaterialShapes`, no `ButtonDefaults.shapes()` | Expressive bits in `Gk.kt`, `BlockScreen.kt`, `Onboarding.kt` |

---

## 4. Open questions (owner or engineering)

1. **Settings in the nav bar** (4 tabs) instead of a top-bar icon: OK with the owner? (Recommended.)
2. **Tab name**: keep "Dashboard", or a plainer noun ("Activity", "Time")? It holds day, week and month, so "Today" is wrong.
3. **Limits today**: does the web have per-profile allowance-used for today, or must the phone pass it through `phoneInfo()` / an RPC? Without it idea 2 shrinks to the status banner.
4. **Block screen countdown**: what is "Close after 10 s" for? If it's to stop instant re-opening, move the delay to re-entry; if the owner wants the wait itself, keep it but never on the only way out.
5. **Onboarding order**: sign in before permissions, and allow skipping a permission with a persistent banner (vs today's `requireAll`)?
6. **Outside the app**: Quick Settings tile (Strict / Block now), ongoing notification during unlocks, home-screen widget: in scope for this revamp or backlog?
7. **Week/Month period lists**: drop on phones, or keep as a compact comparison row?
8. **"Block now" without a profile**: create a hidden temporary profile, or always pick an existing one? (Data-model decision; affects sync.)
9. **Partners with no partners**: keep the tab (discoverability, asks) or fold into Settings until the first invite?
10. **Harness and fixture** (§0): approve fixing the mock (`syncNow`, insets, fixed-viewport shots) and replacing the owner's name/channels in `fixture.py` before round 1.

### What to measure after launch
- Time to first meaningful paint of the summary + banner on cold start (target < 1 s cached).
- Taps from a usage row to an active block (target 2–3).
- Share of block-screen visits that end in Go back within 3 s; unlock attempts abandoned at the method step.
- Setup completion and days with "Blocking is off on this phone" shown (should trend to zero after the banner ships).

# Mobile revamp: design

Date: 2026-12-09 · Author: ux-designer · Inputs: `brief.md` (owner decisions), `research.md`, `audit-ux.md` (UX-01…UX-43), `audit-visual.md` (V-01…V-40, merged into §2 and §8), corrected baseline `/home/claude/shots/baseline/*_vp.png`.
Scope: the phone. That is the web app at ≤860 px inside the Android WebView, plus the native Android screens. **Desktop layouts do not change** (§9).

---

## 1. Direction

Today Gatekeeper on a phone is a desktop dashboard fitted onto a narrow screen. After this revamp it should behave like an Android app. Each page has one M3 top app bar that stays put. A 4-tab navigation bar sits within thumb reach. Every number and every row opens its detail in place, and that detail carries the action (categorise, block) and applies it at once with Undo. The first screen answers two questions: how am I doing, and is blocking actually working on this phone. Charts are rebuilt for a finger, not shrunk from the desktop. Web and native screens share one look and one vocabulary, so crossing from one to the other is invisible. Friction stays where the owner wants it: a short pause on the block screen, plus the cost of unlocking Strict Mode. Everything else is the shortest path, with no Save buttons and no sheet stacked on a sheet.

### 1.1 Navigation and IA (phone)

```
NAV BAR (top-level pages only): Dashboard · Blocking · Partners · Settings      filled icon + indicator on the active tab
                                                                                 dot badge: Partners (ask / unseen block), Settings (blocking off)
Dashboard   /  /day/:d  /week[/:d]  /month[/:m]  /range/:a/:b
  TopBar: [Today ▾] ........................ [today] [‹] [›]
  [ Day | Week | Month ]                       (segmented, full width)
  Banner slot (blocking off > Strict break > nothing)
  Summary card · Where your time went (top 5) · Timeline / Week bars / Month calendar · Blocked
  Sheets: date picker · rating explainer · bucket list · app sheet (views: main / category / block)

Blocking   /blocking
  TopBar: Blocking ................................ [⋮ import/export, only if available]
  Banner slot · Strict Mode (device list inline) · Profiles · Always on (Adult content, Hide distractions)
  Extended FAB: New profile
  ├─ /blocking/browser/:id  Profile (sub-page)         TopBar: [←] name
  ├─ /blocking/hide/:site   Hide on <site> (sub-page)  TopBar: [←] YouTube [switch]
  ├─ /blocking/strict/:dev  Strict Mode · Computers (web sub-page)   (This phone → native Strict screen)
  └─ /blocking/strict       kept as a redirect to /blocking (old links)

Partners   /partners
  TopBar: Partners
  Asks / blocks banners · "They see your days" · "You see their days" · pending invites · Have a code? row
  Extended FAB: Invite (only when the list isn't empty)
  └─ /partners/:id   <Name>'s day (sub-page, read-only dashboard)   TopBar: [←] Sam's day

Settings   /settings
  TopBar: Settings
  This phone · General (incl. account) · Devices · Tracking · Notifications · Categories · Appearance
  footer: Gatekeeper Build 37
  └─ /settings/:section, /categories, /categories/:id   (sub-pages)

SUB-PAGES: TopBar with back arrow + title + page actions. The nav bar is hidden (same as the native screens).
NATIVE (pushed over the WebView, same TopBar spec): Strict · This phone, Unlock method, Advanced, Cooldown,
        Set up this phone, Block screen, Browsers.   OVERLAY: Block screen.   SYSTEM: Quick Settings tile, share sheet.
```

Decisions:
- **D1. Settings is the 4th tab and the brand bar goes** (owner decision 1).
- **D2. The nav bar shows on the 4 top-level pages only.** Sub-pages are full-screen with a back arrow, which is how the native Strict and Setup screens already behave, so web and native sub-pages feel the same. It also gives editors 80 px more height. Rejected alternative: keeping the nav bar on web sub-pages. That would make web sub-pages differ from native ones, and the bar would flicker in and out at every web/native crossing. *Assumption. Revisit if the owner wants the bar everywhere.*
- **D3. Strict Mode is reached from one list of devices, shown inline on Blocking** (owner rule). This removes the `/blocking/strict` hop. "This phone" opens the native screen, built to the same spec as the web Computers page (§6.2).
- **D4. Categories keeps its one home in Settings.** The app sheet's category view links to it ("Edit categories"). That's one page with two ways in, not a duplicated setting.
- **D5. Account merges into General** (UX-42). The version number moves to the Settings footer (UX-33).

### 1.2 Glossary: one word per concept, web and native

| Concept | Use | Never |
| --- | --- | --- |
| How time was spent | **Well spent · Neutral · Wasted** (3 buckets) | Good/Bad/Okay/Meh/Brain rot in lists; "worth" |
| Rating a category (7 steps, data 0–10 unchanged) | Wasted (0) · Mostly wasted (2) · A bit wasted (4) · Neutral (5) · A bit well spent (6) · Mostly well spent (8) · Well spent (10), shown as a 7-dot scale with "Wasted … Neutral … Well spent" labels | Brain rot, Bad, Meh, Okay, Good, Great |
| Day score | "2 of 5 stars" | score /100 in UI |
| Level (7-day) | Only inside the rating sheet, with its one-line meaning | Level chip with trophy on the phone hero |
| Device classes | **computer**, **phone**, **browser** | PC, Windows (except as an OS name), "Computers and browsers" as a state |
| Site | **X (Twitter)** | Twitter alone |
| Strict state | **Off** · **On · locks at 10:00 AM** · **Locked** (· until 7:00 PM) · **Unlocked until 3:40 PM** | "on" meaning locked; "Unlocked for now" |
| Overlap | "28m on two devices at once, counted once" | "at the same time" |
| Profile with no rules | "Nothing blocked yet" | "Always blocked · every day" |
| Leaving the block screen | **Go back** | Close |
| Confirm toasts | "Figma is now in Design" · "Added to YouTube rabbit holes" | arrows (→) |

---

## 2. Design-system foundations (Slice 1 builds these; later slices only use them)

Scoping rule: everything phone-specific lives in **one new file, `web/src/styles/phone.css`**. It is imported last in `main.tsx`, and every rule sits inside `@media (max-width: 860px)` or under the `.phone` class that `App.tsx` sets on `<html>` from `useNarrow()`. `v2.css` keeps its existing desktop rules. Its phone blocks ("Build 28…37") move into `phone.css` and get rewritten with tokens. Native twins live in `app/.../ui/components/Gk.kt` and `ui/theme/Theme.kt`.

### 2.1 Tokens (`web/src/styles/tokens.css`, appended to `:root`)

The names follow the visual audit's §6 (S1/S2/S7), so testers and the engineer use one vocabulary.

| Token | Value | Notes |
| --- | --- | --- |
| `--space-1 … --space-8` | 4, 8, 12, 16, 20, 24, 28, 32 px | The only spacing values in `phone.css` (V-30) |
| `--gutter` | 16 px (phones) | Page side margin for `.main`, the top bar and sheets; matches native 16 dp (V-05) |
| `--card-pad` | 16 px (phones) | The single card padding. Replaces `--card-px/--card-py` overrides and the 8 per-component paddings (V-03) |
| `--section-gap` | 24 px | Between sections |
| `--target` | 48 px | Minimum hit area (owner floor 44, M3 48) (V-22) |
| `--row-1 / --row-2 / --row-3` | 56 / 72 / 88 px | List row min heights (V-06) |
| `--field-h` | 48 px | Every text field, select and the button beside a field (V-23) |
| `--btn-h / --btn-r` | 40 px / 20 px | Common buttons are fully rounded; hit area 48 (V-17) |
| `--top-h` | 64 px | Top app bar (+ `--sat`) |
| `--nav-h` | 80 px | Navigation bar (+ `--sab`); indicator 64×32 (V-31) |
| `--r-xs / sm / md / lg / xl / full` | 4 / 8 / 12 / 16 / 28 / 999 px | Snackbar / chip / card + list group outer / FAB / sheet top + dialog / pills |
| `--t-display` | `400 36px/44px var(--font)` | Hero total |
| `--t-title-l` | `400 22px/28px` | Top bar title, sheet title (M3 title-large) |
| `--t-title-m` | `500 16px/24px` | Card titles |
| `--t-title-s` | `500 14px/20px` | Section headers |
| `--t-body-l` | `400 16px/24px` | List row headlines on phones |
| `--t-body-m` | `400 14px/20px` | Supporting text |
| `--t-body-s` | `400 12px/16px` | Captions, axis labels |
| `--t-label-l` | `500 14px/20px` | Buttons, segments, chips |
| `--t-label-m` | `500 12px/16px` | Nav labels, badges |
| `--t-label-s` | `500 11px/16px` | The smallest text allowed anywhere on phones |
| `--motion-short / medium` | 150 / 250 ms, `var(--ease)` | All phone transitions; 0 ms under `prefers-reduced-motion` |
| `--surface-container-low / -high` | aliases of `--surface-low` / `--surface-high` | Defines the tokens `v2.css` already references (V-29) |
| `--star`, `--tl-other`, `--scrim-shadow` | existing values moved into tokens | Replaces raw `#f4b400`, `#c9c4cf`, `#fff`, `#1c1b1f` and rgba shadows in `app.css`/`v2.css` (V-29) |

**Phone type ramp (V-07):** under `@media (max-width: 860px)`, `phone.css` remaps the role classes:

| Class | Phone value |
| --- | --- |
| `.t-bl` | `--t-body-l` 16/24 |
| `.t-bm` | `--t-body-m` 14/20 |
| `.t-bs` | `--t-body-s` 12/16 |
| `.t-tl` | `--t-title-m` 16/24 |
| `.t-tm` | 14/20 500 |
| `.t-ts` | 14/20 500 |
| `.t-hl` / `.t-hm` | 22/28 400 |
| `.t-hs` | 22/28 400 |
| `.t-ll` | 14/20 500 |
| `.t-lm` | 12/16 500 |
| `.t-ls` | 11/16 500 |

Rules:
- Weights are 400 and 500 only on phones; every `600/700/900` becomes 500.
- Nothing is smaller than 11 px: month and week values that used 10/14 move to `--t-label-s`.
- Raw `font:` shorthands in components (78 uses) are replaced by role classes as each slice touches the file. `phone.css` overrides the remaining ones by selector until then.
- The `tokens.css:3` comment pointing to a non-existent `mobile.css` is corrected to `phone.css`.

**Text colour rules (V-14, UX-21):**
- Text uses `--on-surface` or `--on-surface-variant` only. `.c-faint` text is remapped to `--on-surface-variant`; `--outline` is for non-text only (borders, ticks, dividers).
- No `opacity` on text: "No data" and disabled rows use `--on-surface-variant` plus a disabled state layer on non-text.
- Rating, worth and trend colours never colour text. They appear as an 8 px dot or a chip fill, with the words in `--on-surface-variant` or the chip's `--on-*` role. The trend arrow keeps its colour (non-text, ≥3:1), and the "22% less" text is `--on-surface-variant`.

**Hover and touch (V-25, V-27):**
- Every `:hover` rule moves inside `@media (hover: hover)`; pressed feedback comes through `.state:active`.
- `TooltipLayer` ignores touch, clears on `pointerdown`, and has `max-width: calc(100vw - 16px)` with wrapping.

### 2.2 Kit components (`web/src/ui/kit.tsx` unless noted)

Every component below has a full state set: default, pressed (12% state layer), focus-visible (2 px `--primary` ring, offset 2), disabled (38% opacity plus a visible reason), and dark. Each one names the audit findings it removes.

| Component | API | Spec (phone) |
| --- | --- | --- |
| **`TopBar`** | `{ title: ReactNode; back?: () => void; actions?: ReactNode; titleMenu?: () => void }` | Sticky at top. Height `--top-h` + `--sat`; background `--surface`. Once the page scrolls more than 4 px it changes to `--surface-container` over 150 ms (no shadow). Leading back `IBtn` 48. The title is `--t-title-l` with ellipsis, inset 16 px when there's no back arrow. With `titleMenu` the title becomes a button: text + `chevDown` 20 px, hit height 48, opening an anchored sheet. Trailing: up to 3 `IBtn` 48 (no selected/tonal state on top-bar actions, V-15). Title x = 16 at top level and 64 (after a 48 back button + 0 gap, inset 4) on sub-pages, the same on every page (V-02, V-38). Optional `toolbar` slot under the bar for page controls that must never move (V-01). Sets `document.title = "<title> · Gatekeeper"` and focuses its `h1` after navigation (UX-16). **Replaces** `MobileTop`, `.page-head.v2` and `.editor-head` on phones (UX-08, UX-28). |
| **`NavBar`** | in `App.tsx` | Height `--nav-h` + `--sab`, `--surface-container`. 4 equal items. Indicator 64×32, radius 16, `--secondary-container`. Icon 24: filled when active, outlined otherwise. Label `--t-label-m`, always visible. Active label `--on-surface`, inactive `--on-surface-variant`. Badge: 6 px `--error` dot at the icon's top-right, plus an `aria-label` suffix (", needs attention"). Hidden on sub-pages (D2). |
| **`ListGroup` / `ListRow`** | `ListRow { lead?: ReactNode; title; sub?; meta?; trail?: 'chev' \| ReactNode; onClick?; href?; danger? }` | One grouped style everywhere: group outer radius 12, inner radius 4, 2 px gaps, rows on `--surface-low`. Row min height `--row-1/2/3` by line count, padding 8px 16px, gap 16. Lead slot is either a bare 24 px icon or a 40 px container (icon tile r12 `--surface-high`, or `AppMark` 40), never both styles in one group, so text starts at x = group + 16 + 40 + 16 (V-04, V-06). Trailing slot order is fixed: meta text → switch → chevron; ⋮ never in rows (V-19). Title `--t-body-l`; sub `--t-body-m` `--on-surface-variant`, max 2 lines. The whole row is the hit target. A switch-only row toggles when the row is tapped; a row with a switch *and* a destination opens on the row and toggles only on the switch. `danger` = `--error` text, no lead tint. **Replaces** `.rows > .r`, `.set-row`, `.sd-row`, `.wl-row` (sheet detail), `.share-main`, `.cat-node`, `.rule-line`, `.hide-tile`, `.notify-row`, `.plist-row` and the This-phone rows on phones (V-06, V-12, V-20, V-39). |
| **`SectionHeader`** | `{ title; action?: ReactNode }` | `--t-title-s` `--on-surface-variant`, margin 24 px top (8 px when first on the page), 8 px bottom, x = gutter + 4 (inset 4 px), always outside its group. Optional trailing text button. **Replaces** `.sec-label`, `.card-head .t-tm` used as a section title, `.hide-group h2.t-ts`, sheet sub-labels and the `h3` inside `set-card` on phones (V-21). Never repeats the page title ("Account" under "Account"). |
| **`Card`** | `{ title?; actions?; children }` | `--surface-low`, `--r-md`, padding `--card-pad` (16) on every card, no per-component overrides (V-03). Header row min 48: title `--t-title-m` + trailing actions. Cards that hold a list use `ListGroup` instead of their own padding. |
| **`Seg`** (existing) | unchanged API, adds `full` | One M3 outlined style on every page: 40 px visual, 48 px hit (via `::before`), `--r-full`, 1 px `--outline` border, selected segment `--secondary-container` with a check icon, label `--t-label-l`. Delete the iOS-style `.card-head .seg` / `.page-head.v2 .seg` overrides (V-08). The focus ring is drawn inset (−3 px) so `overflow: hidden` can't clip it (V-35). `full` stretches the segments equally (UX-17). |
| **`Chip`** (existing) | adds `kind: 'assist' \| 'filter' \| 'input'` | Phone: 32 px visual, 48 px hit, `--r-sm` (8), label `--t-label-l`. Replaces the six chip shapes (V-33). Chip rows on phones scroll horizontally in one line, with no orphan on a second row. New **`Badge`** for status (Off/On/Locked): 24 px, `--r-full`, `--t-label-m`, `--surface-high` / `--secondary-container` / `--primary`, never a tap target. |
| **`Switch`** (existing) | unchanged | Phone: M3 52×32 track, thumb 16 (off) / 24 (on), 48×48 hit (UX-17, V-09). |
| **`Btn` / `Field` / `Select`** (existing) | unchanged API | Phone: `Btn` height `--btn-h` 40, radius `--btn-r` 20, 48 hit (V-17). `Field` and `Select` height `--field-h` 48 (no `.sm` on phones), label floats as today, placeholder ≤ 28 characters so it never clips at 360. A button beside a field is 48 tall (V-23). |
| **`Sheet`** = `Dialog` + rules | adds `views` / `onBack` and `initialFocus` | Surface `--surface-low` (M3 surface-container-low), top radius 28. Handle 32×4 in a 48 px drag area. Title row exactly 56: `--t-title-l` with ellipsis. One close pattern: drag handle, scrim tap and Back; ✕ only on sheets that open at full height (V-32). No Cancel buttons (an action sheet's own choices are the actions). Body padding 0 16; actions stick to the bottom above `--sab`; max height 90dvh. **One level only**: a second step replaces the sheet's content (title row gets a back arrow, content slides 250 ms on X), and Back returns to the first view before it closes the sheet. Focus moves to the title on open, is trapped inside, and returns to the opener on close; `aria-labelledby` on the title (UX-16, UX-23). |
| **`Confirm`** (new) | `{ title; body; confirm: string; danger?: boolean; alt?: { label; run } }` | Centred M3 basic dialog on phones too (not a sheet): radius 28, padding 24, title 24/32, body `--t-body-m`, text buttons right-aligned, destructive label in `--error`. Only for destructive or irreversible actions. |
| **`Snackbar`** (store) | `toast(msg, { action?: { label, run }, ms? })` | One `role="status" aria-live="polite"` region, always mounted in `App.tsx`. Visual: full width minus 2×16 px, `--inverse-surface`, `--r-xs`, min 48, padding 14 16, text `--t-body-m`, action text button `--inverse-primary`. Position: bottom = `--nav-h + --sab + 8` when the nav bar shows, `--sab + 16` when it doesn't or a sheet is open, so it never overlaps the nav with gesture (`--sab` 24) or 3-button (`--sab` 48) navigation (V-10). Sits above any sheet's scrim. 4 s, 8 s with an action (UX-26, UX-41). |
| **`Banner`** (new) | `{ tone: 'error' \| 'active' \| 'info'; icon; title; line?; action: { label; run } }` | Radius 12, padding 12 16, leading icon 24, title `--t-body-l` 500, line `--t-body-m`, trailing tonal button (40 visual / 48 hit). Tones: error = `--error-container`/`--on-error-container`; active = `--secondary-container`; info = `--surface-high`. Never colour-only: the icon and words carry the meaning. |
| **`Fab`** (new) | `{ icon; label; onClick }` | Extended FAB: 56 h, radius `--r-lg` 16, `--primary-container`. Icon 24 + label `--t-label-l`, padding 0 20. Right 16, bottom `--nav-h + --sab + 16`. Collapses to 56×56 icon-only after 48 px of downward scroll, expands on upward scroll or at the top (250 ms). Same accessible name in both states. Lists under a FAB get 88 px bottom padding so the last row stays reachable. |
| **`Meter`** (new) | `{ value; max; label; sub? }` | 8 px track (`--surface-high`), radius 4, fill `--primary` (`--error` at ≥ 100%). Label above in `--t-body-m`, value text always shown. |
| **`Empty`** (existing) | unchanged | Icon 32 in a 64 circle `--surface-high` (the icon style is scoped to `.empty > .icon`, so icons inside the action button stay 18 px `--on-primary`; V-11), title `--t-title-m`, body max 2 lines, one action. Rendered in place, never as a page hop. A page shows its create action once: either the empty state's button or the FAB/top-bar action, never both (V-36). |
| **`Skeleton`** (new) | `{ variant: 'hero' \| 'list' \| 'chart' }` | Same boxes and heights as the loaded component, so nothing moves on load (UX-30). `list` takes a `rows` count and renders `--row-1/2` rows. Every list that loads (Devices, Categories, Strict state, Blocking hide tiles, Partners) shows it with the expected count (last known count from `localStorage`, else 3) (V-24). |

Native twins (`Gk.kt`): `GkTopBar` (64 dp, title 22 sp regular, always shows Back on pushed screens, same colours on scroll), `ListGroup` + `GkListItem` (same row heights 56/72, 16 dp margins, leading 24 icon or 40 container; disabled rows dim the trailing chevron too), `GkBanner`, `GkSnackbar` placement. No Expressive APIs (§6). The web shell is aligned to these native metrics, not the other way round (V-37).

### 2.3 Interaction patterns

| Pattern | Rule |
| --- | --- |
| Reversible change (category, add to profile, profile off, rule removed, hide switch) | Apply on tap, snackbar with **Undo**. No Save, Done or OK. |
| Destructive and irreversible (remove a device, delete a profile, delete a category, stop sharing) | `Confirm` naming the object and what's lost. Offer the safe alternative where one exists ("Turn off instead"). |
| Text fields | Save on blur and on Enter. Invalid input shows an inline message under the field; the last good value stays. |
| Back | System Back and the top-bar arrow do the same thing: close the sheet view, then the sheet, then go back in history if the previous entry is in the app, else go to the logical parent (UX-31). One helper: `useBack(parent: string)`. |
| Page transitions | Sub-page push/pop: shared-axis X, 250 ms, content only (bars don't move). Tab switch: 150 ms fade-through. Off under reduced motion (UX-35). |
| Touch vs hover | Tooltips (`TooltipLayer`) ignore `pointerType === 'touch'` and clear on any `pointerdown` (UX-13). Nothing on a phone depends on hover (UX-07). |
| Zoom | `user-scalable=no` only when `inPhoneApp()`; phone browsers can zoom (UX-36). |

---

## 3. Slices in build order

| # | Slice | Surface | Depends on |
| --- | --- | --- | --- |
| S1 | Shell and foundations | web | none |
| S2 | Dashboard: hierarchy, period, hero, app sheet | web | S1 |
| S3 | Dashboard charts: touch timeline, week bars, month calendar | web | S2 |
| S4 | Blocking: page, Strict list, profile editor, Hide distractions | web | S1 (S7 bridge optional) |
| S5 | Partners, Settings, Categories, sign-in | web | S1 (S7 share bridge optional) |
| S6 | Native A: block screen, Strict · This phone, plain M3 | android | S1 vocabulary |
| S7 | Native B: setup order, blocking-off signal, Quick Settings tile, share sheet | android + web glue | S4/S5 banner and invite UI |

Each slice ends with a build, the screenshot set listed in it (412 + 360, light + dark, `_vp` viewport + full page, using `tools/screens/shoot.py` with the fixed bridge), a desktop non-regression set at 1280, and the UX tester's pass on its criteria. Android slices also open a draft PR so CI builds them and runs Roborazzi.

---

## 4. Web slices

### S1 · Shell and foundations

**Goal:** one top bar per page, the 4-tab nav, phone tokens and kit, accessible sheets and snackbars. After S1 every page looks native-shelled even before its content is redesigned.

**Files:** `tokens.css` (tokens §2.1), new `phone.css`, `kit.tsx` (TopBar, ListGroup/ListRow, SectionHeader, Card, Banner, Fab, Meter, Confirm, Skeleton; Dialog → Sheet rules; Seg/Chip/Switch phone sizes), `store.tsx` (toast with action), `App.tsx` (NavBar, remove `MobileTop` on phones, `.phone` class, route titles, back helper, live region, nav badges, transitions), `index.html` / `main.tsx` (viewport zoom rule). Every page swaps its phone `page-head` for `TopBar`; content is otherwise unchanged in this slice.

**Spec**
- `App.tsx` phone shell: `<TopBar>` comes from each page (pages render it); `<main>` scrolls under it; `<NavBar>` renders only when the route is top-level: `/`, `/day/*`, `/week*`, `/month*`, `/range/*`, `/blocking`, `/partners`, `/settings`.
- Nav items: Dashboard (`dashboard`/`dashboardFill`), Blocking (`block`/`blockFill`), Partners (`group`/`groupFill`), Settings (`settings`/`settingsFill`). Badges: Partners when `asks > 0 || unseen > 0`; Settings when the phone reports blocking off (S7; hidden until the bridge exists).
- Titles per page: Dashboard = period title (S2 refines it), "Blocking", "Partners", "Settings". Sub-pages: the profile's name, "Hide on YouTube", "Strict Mode · Computers", "<Name>'s day", the settings section name, "Categories", the category's name.
- Sheet: focus, trap and restore; one level (no stacking API on phones; a call to open a second sheet while one is open is a dev-time error in the phone branch).
- Snackbar: `toast()` keeps its signature; the second argument is optional.
- Faint text remap; reduced motion; tooltip touch fix; viewport zoom rule.

**Also in S1** (visual audit §6 S1–S7, merged): the tokens and type ramp from §2.1; every phone override in `v2.css` lines 373–392 and 508–539 is deleted and rebuilt in `phone.css` from tokens; `:hover` moves under `@media (hover: hover)`; the missing tokens are defined and the raw colours move into tokens; the `Empty` icon rule is scoped; `Seg`, `Chip`, `Badge`, `Switch`, `Btn`, `Field`, `Select`, `Sheet`, `Snackbar`, `Skeleton` get their phone specs. Pages keep their content but switch to `TopBar`, `--gutter` and `--card-pad` in this slice; rows move onto `ListRow` slice by slice (S2–S5).

**Resolves:** UX-08, UX-13, UX-16, UX-17 (kit part), UX-19 (nav part), UX-21, UX-26, UX-28 (title part), UX-31, UX-35, UX-36, UX-41 (copy rule); V-02, V-03, V-05, V-07, V-08, V-09 (switch size), V-10, V-11, V-14 (colour rules), V-15, V-17 (button shape), V-21 (component), V-22 (kit part), V-23 (field height), V-25, V-27, V-29, V-30, V-31, V-32, V-33 (kit part), V-35 (seg ring), V-37 (web side), V-38.

**Acceptance criteria (screenshots at 412×915 and 360×780, light and dark, `?embed=android`, fixed bridge)**
1. No "Gatekeeper" brand bar on any phone page. Each page shows exactly one top bar, 64 px below the status inset, with its title at the left.
2. The nav bar shows 4 items in this order: Dashboard, Blocking, Partners, Settings. The active one has a filled icon and the indicator pill, on each of the 4 top-level pages, and also in dark.
3. On every sub-page (profile, Hide on YouTube, a Settings section, Categories, a category, Strict · Computers, a partner's day) the nav bar is absent and the top bar has a back arrow plus the page's name.
4. Scrolled 600 px down on Hide on YouTube and on a profile: the top bar is still visible with title, back arrow and (Hide page) the master switch, and its background has changed to `--surface-container`.
5. With a sheet open (any app on Today), Tab never reaches anything behind the scrim; focus starts on the sheet title; closing the sheet returns focus to the row (scripted check in `h.py`).
6. `document.title` changes on each route ("Blocking · Gatekeeper", …).
7. A snackbar triggered on Today sits fully above the nav bar, is 12 px from each side, and shows an "Undo" action when given one. With a sheet open it sits above the sheet's bottom edge and over the scrim.
8. Measured targets on phones (`s3.py`): segmented buttons, chips, switches, icon buttons, nav items and list rows all have hit areas of at least 44 px (target 48).
9. Text in `.c-faint` measures at least 4.5:1 on cards in light and dark.
10. Tapping (touch) a timeline block leaves no tooltip on screen.
11. With `prefers-reduced-motion: reduce`, page changes and sheets have no slide animation.
12. **Desktop 1280 and 1440:** Dashboard, Blocking, a profile, Partners and Settings are pixel-identical to before, apart from the faint-text colour change. The sidebar and Settings nav are unchanged.

**Visual criteria (measured with `measure.js` / `contrast.js` at 360 and 412, light and dark):**
- V1. Top bar: height 64 px below the inset (`--sat` 32 in the harness). Title 22/28 weight 400. Title x = 16 at top level, 64 on sub-pages.
- V2. Nav bar: 80 px + `--sab`; indicator 64×32; labels 12/16 weight 500 for active and inactive alike; no weight 600 or 700 anywhere on phones (font census).
- V3. Content: every card's left edge is at x = 16; every card's computed padding is 16/16/16/16; text inside cards starts at x = 32. The 10 px gutter and the 9 padding values are gone (V-03, V-05).
- V4. Font census: list headlines 16/24, supporting text 14/20; no text under 11 px; only weights 400 and 500.
- V5. Segmented buttons: one outlined style, 40 px visual, ≥ 48 px hit, on Today, Notifications, the Invite sheet and Login alike.
- V6. Switches: 52×32 visual, 48×48 hit.
- V7. Common buttons: 40 px tall, radius 20; fields and selects 48 px tall; a button beside a field is 48 px.
- V8. Snackbar with `--sab` 24 and with `--sab` 48: its bottom edge is ≥ 8 px above the nav bar's top edge, and its width is viewport − 32.
- V9. Contrast sweep: 0 text leaves under 4.5:1 in light and dark; non-text UI (switch tracks, segment outlines, focus rings) ≥ 3:1.
- V10. The empty-state button icon is 18 px in `--on-primary` (≥ 4.5:1 on `--primary`).
- V11. After tap-then-scroll on a list, no row keeps a hover tint (Playwright touch emulation).
- V12. Grep: no `:hover` outside `@media (hover: hover)` in phone-reachable CSS; no raw hex/rgba in `app.css`/`v2.css`/`phone.css` outside `tokens.css`/`themes.css`; no `var(--surface-container-high)` without a definition.
- V13. CLS on Today, Blocking, Settings and Partners ≤ 0.01.

**Capture:** all baseline pages (`_vp` + full), plus `today_sheet_412`, `today_snackbar_412`, `hide-youtube_scrolled_412`, `profile_scrolled_360`.

---

### S2 · Dashboard: hierarchy, period, hero, app sheet

**Goal:** the first screen answers "how am I doing, is it working" and shows the top apps without scrolling. Every number opens its detail; the app sheet is the one place to categorise and block.

**Screen: Dashboard, Day (412×915 layout)**
```
[status inset]
Today ▾                                 [today] [‹] [›]      TopBar (title opens the date sheet; 3 fixed actions)
[   Day   |   Week   |   Month   ]                          Seg full, 16 px side padding, 8 px below the bar
Banner (only if any; see below)
┌ Summary ──────────────────────────────────────────────┐
│ 8h 5m                                  ★★☆☆☆ ›          │  stars + chevron = button "How today is rated"
│ 22% less than yesterday at this time                    │  (not "· so far")
│ ███████████████ ██████████ █████████████                │
│ [● Well spent ][● Neutral  ][● Wasted   ]               │  3 equal cells, 56 px tall: label + time on 2 lines
│ [  2h 55m     ][  2h 16m   ][  2h 54m   ]               │
│ (All) (Computers 6h 34m) (Phone 1h 58m)                 │  filter chips; shown when 2+ device groups exist
│ 28m on two devices at once, counted once                │  only if > 0
└────────────────────────────────────────────────────────┘
┌ Where your time went                       [⇅] [⌕]     │  header row
│ [      Apps      |     Categories     ]                 │  Seg full
│ (Visual Studio Code ......... 1h 8m) × 5 rows (56 px)   │
│ [ See all 20 ]                                          │  text button, 48 px, expands in place
└────────────────────────────────────────────────────────┘
┌ Timeline (S3) ┐   ┌ Blocked today ┐
[nav bar]
```
- Order on phones: Summary → Where your time went → Timeline → Blocked (UX-09). Desktop order is unchanged.
- **Period:** `Seg` Day/Week/Month. Custom ranges come from the date sheet. The top bar always has 3 actions in fixed slots: **Go to today** (icon `today`), **‹** previous and **›** next, each 48×48, all sharing the bar's centre line. "Go to today" and "›" are disabled on the current period; the title already says "Today", so the reason is visible. This replaces the old 36 px day-nav pill with its overflowing arrows and the 24 px "Today" chip (UX-25, V-18, V-40).
- **Title text:** Day: "Today" / "Yesterday" / "Mon 23 Nov". Week: "Last 7 days" / "17 – 23 Nov". Month: "This month" / "October 2026". Custom: "20 – 29 Nov". No separate date subtitle.
- **Date sheet** (title tap): title "Go to"; preset chips Today · Yesterday · Last 7 days · This month · Last month; a month calendar with 44 px day cells and future days disabled. Tapping a day opens that day, or in Week mode the 7 days ending that day, and closes the sheet. A "Pick a range" chip switches to range mode: first tap = start, second tap = end, which opens the range and closes the sheet (no Apply). The range is capped at 92 days, with the line "Up to 92 days" under the calendar while in range mode.
- **Stars → "How today is rated" sheet:** "2 of 5 stars"; one line: "Stars come from how your time was rated: more well-spent time, more stars." Then the 3 buckets with this period's times, and on week/month "Last 7 days: Habitual — Screens are part of every day. You are close to taking charge." (the level line, the only place levels show on phones). Then the text link "Change how categories are rated" → `/categories` (UX-07, UX-11).
- **Bucket cell tap** → sheet "Wasted · 2h 54m" with the apps in that bucket (ListRows). Tapping an app replaces the view with the app sheet's main view (UX-12).
- **Device chips:** All / Computers / Phone. The selected chip filters the whole page. The chips are rendered from `devices` when the page first loads, so their slot never pops in later (UX-30). They're hidden when there's only one device group. Chip labels ellipsize at 16 characters, and times never wrap (V-26). The chips sit on their own row at both 412 and 360, so the hero has the same structure at every width (V-34).
- **Comparison:** shown only once both periods have loaded. Until then the line is a 1-line skeleton of the same height (UX-30).
- **Loading:** `Skeleton` hero + list + chart with the final heights. First app load: the TopBar and NavBar render at once and the content shows skeletons (no "Loading…" text page).
- **Empty:** in the phone app, with no events today: hero "0m", line "Counting starts now. Use your phone as usual and check back." No "No devices yet" in the phone app (it is a device). Outside the app, keep "No devices yet" + the install text.
- **Banner slot** (between Seg and Summary; one banner at a time, highest first):
  1. Blocking off on this phone (from S7 `info().blockingOff`): tone error, icon `warn`, title "Blocking is off on this phone", line "Android turned off a permission Gatekeeper needs.", action "Turn on" → `openPhone('/phone/setup')`.
  2. Strict break (`info().strict.unlockedUntil` in the future): tone active, icon `lockOpen`, title "Strict Mode unlocked until 3:40 PM", action "Lock now" → `openPhone('/phone/strict?lock=1')` (S6 handles it; until then, open Strict).
  When no banner applies, the slot takes 0 px. `phoneInfo()` is synchronous, so the decision is made before first paint and nothing shifts.

**App sheet (one sheet, 3 views)**
- *Main view.* Title row: `AppMark` 32 + name. Line: "1h 8m · 14% of the day". Then a `ListGroup` with two rows:
  - "Category" row: sub "Development · Well spent", or "Not sorted" with sub "Add it to a category", chevron.
  - "Block" row: sub "Not blocked" or "In YouTube rabbit holes", chevron. Hidden when the item can't be blocked or the lens is read-only.
  - Then the device split (only if 2+ machines: "Computers 46m · Phone 22m"), then titles / pages as today, with "6 more" as a 48 px button.
  - Title and page rows use the main list's row layout on phones: name on line 1 (up to 2 lines, no truncation for names ≤ 60 characters), time trailing, bar 4 px under the name. The separate bar column goes (V-20).
  - **No "Count in the background" on phones** (it stays on desktop) (UX-05).
- *Category view* (replaces content, back arrow in the title row): the category tree as ListRows (dot + name + bucket word), current one checked. Tap = apply, return to the main view, snackbar "Figma is now in Design" + Undo. The last row is "Edit categories" → `/categories`. No Save, no Cancel (UX-02, UX-23).
- *Block view:* profiles as ListRows with a check on the ones that already block this item, then "New profile with Figma". Tap a profile = add, return to the main view, snackbar "Added to YouTube rabbit holes" + Undo (Undo removes the rule). "New profile with Figma" creates a profile containing the rule and opens it (`/blocking/browser/:id`).
- Desktop keeps `SortDialog` and the `BlockMenu` popover, but the apply-on-pick behaviour is shared: `SortDialog` loses Save on all widths. That's a copy/behaviour change, not a layout change.

**Where your time went: a toolbar whose controls never move** (V-01, blocker):
```
Row A, 48 px:  Where your time went ...................... [⌕]      title (ellipsis) + Search
Row B, 48 px:  [        Apps        |      Categories      ]        Seg full
Row C, 48 px:  (Most time first ▾)  (Wasted ✕)                      chip row, ALWAYS present
```
- Row C always exists. Its first chip is the sort menu ("Most time first ▾" / "Latest first ▾"; an anchored menu, applies on tap). Filter chips (bucket from the hero, device) are appended **after** it, and the row scrolls horizontally if it overflows. The separate "Latest first" line is gone. Nothing above or below the list moves when sorting or filtering.
- **Search** replaces Row A in place with a 48 px search field: back arrow, input with autofocus, ✕ to clear. Rows B and C stay where they are, and the list filters live. Closing restores Row A. No other control changes position or disappears.
- All three rows keep the same x positions at 412 and 360: the title and the first chip at x = 32 (card padding), and Search at right − 32 − 48.

**List rows:** The list itself: phones show 5 rows; "See all 20" expands in place to all of them (no navigation), and "Show fewer" sits at the end. Rows: AppMark 32, name `--t-body-l`, time right-aligned with tabular figures, bar 4 px under the name. The device glyph becomes the text "Phone" in `--t-label-m` on a `--surface-high` chip, only when the period has 2+ device groups (UX-07).

**Resolves:** UX-02 (category part), UX-05 (sheet part), UX-07, UX-09, UX-11 (dashboard part), UX-12, UX-23, UX-25, UX-30, UX-41; V-01, V-04 (dashboard), V-06 (Where rows), V-18, V-20, V-22 (legend, "more", Today chip), V-26, V-34, V-40.

**Acceptance criteria**
1. Today at 412×915: the top bar title reads "Today ▾"; the Day/Week/Month segmented button is directly under it; the hero total, stars and all 3 bucket cells are visible; **the first 3 app rows are fully visible without scrolling**. At 360×780 the first app row is fully visible.
2. No "Day ▾" dropdown and no separate date line on phones. One tap on "Week" shows the week.
3. Tapping the title opens the date sheet; tapping a past day opens it and closes the sheet; in range mode two taps open the range, with no Apply button.
4. Tapping the stars opens "How today is rated", showing "2 of 5 stars" and the three buckets; nothing on the phone dashboard needs hover to explain itself.
5. Tapping "Wasted" opens a sheet listing only wasted apps; tapping one shows that app's main view in the same sheet (still one sheet; Back returns to the list, Back again closes).
6. The bucket cells, device chips and stars each measure at least 48 px tall.
7. The overlap line reads "… on two devices at once, counted once"; "so far" and "at the same time" appear nowhere.
8. The app sheet for a computer app shows no "Count in the background" control on phones (desktop 1280 still shows it).
9. Category change: tap the Category row → pick → the sheet returns to the main view with the new category, a snackbar "<App> is now in <Category>" with Undo appears, and there is no Save or Cancel. Undo restores the old category.
10. Block: tap Block → pick a profile → snackbar "Added to <Profile>" with Undo; the Block row now reads "In <Profile>". No popover menu appears inside the sheet.
11. A load sequence (screenshots at 150, 700 and 1500 ms) shows no element moving vertically after first paint, and the comparison % never changes after it appears.
12. In the phone app with an empty day: "Counting starts now…" and no "No devices yet".
13. With `info().strict.unlockedUntil` set in the fixture: the banner "Strict Mode unlocked until …" with "Lock now" shows between the segmented button and the hero, in light and dark.
14. Dark 412: hero, sheets and banner meet AA contrast for text.
15. Desktop 1280: Dashboard layout unchanged (span menu, sidebar, hero, two-pane Where), except that the category dialog has no Save button.
16. **Controls never move (V-01):** record the x/y of the Where title, Search, both segments, the sort chip and the first list row in 4 states: at rest, search open, "Wasted" filter on, "Latest first". Title row: only Row A's content changes. Row B, the sort chip and the first row's y are identical (0 px difference) in all four states, at 412 and 360.

**Visual criteria (measured):**
- V1. The top bar's 3 actions are 48×48 with identical top edges; nothing sticks out of a container (V-18).
- V2. Seg row: x = 16 to right − 16, 40 px visual.
- V3. Hero: total 36/44 400; bucket cells ≥ 48 px tall and equal width; device chips 32 visual / 48 hit on their own row at both widths.
- V4. Where rows: 56 px min, AppMark 32 at x = 32, name 16/24, time 14/20 with tabular figures, right edge at right − 32.
- V5. App sheet: title row 56; Category and Block rows 72 (two-line); title rows show ≥ 24 characters at 360 before ellipsis.
- V6. Font census on Today: no text under 11 px; only 400/500.
- V7. CLS on cold load of Today, Week and Month: 0, with a skeleton of the final card heights.

**Capture:** `today`, `yesterday`, `week`, `month`, `range` (`_vp` + full); `today_date_sheet`, `today_range_mode`, `today_rating_sheet`, `today_wasted_sheet`, `today_app_main`, `today_app_category`, `today_app_block`, `today_snackbar_undo`, `today_banner_strict`, `today_empty_app`, `load_150/700/1500`.

---

### S3 · Dashboard charts: touch timeline, week bars, month calendar

**Goal:** charts you can read and tap with a thumb (UX-04, UX-13, UX-29, UX-43).

**Timeline (Day), phones only**
```
┌ Timeline                                [ Apps | Rating ]  │
│ ┌ readout strip, 48 px ───────────────────────────────┐   │
│ │ [◂] [icon] youtube.com · 2:30 – 2:40 PM  [›]   [▸]  │   │  shows the picked block; "Tap the timeline" when none
│ └────────────────────────────────────────────────────────┘   │
│ 8 AM      12 PM      4 PM      8 PM                      │
│ 💻 ███ ▌▌█ ▌  ██▌▌▌▌█ ▌▌ █            (lane 40 px)       │
│ 📱 ▌ ▌  █   ▌     ▌                    (lane 40 px)       │
└──────────────────────────────────────────────────────────┘
```
- Each lane is one hit area, 40 px tall with a 48 px hit. A tap picks the block nearest the touch x within ±22 px. The picked block gets a 2 px `--on-surface` outline and fills the readout.
- Readout: ◂ / ▸ (`IBtn` 48) step to the previous / next block across lanes. The text part is a button that opens the app sheet for that block's item. With nothing picked it says "Tap the timeline to see what you were doing".
- No range scrubber and no zoom on phones (desktop keeps both). Precision comes from tap-nearest plus ◂ ▸, which also works with a single pointer (WCAG 2.5.7).
- Lanes don't start within 24 px of the screen edges (page padding 16 + card padding 16), which keeps them clear of the back-gesture inset.
- Hover tooltips are off on touch (S1).

**Week (and ranges up to 14 days), phones only**
```
┌ Day by day                                               │
│ 11h  11h  10h  12h  10h  10h   8h                        │  day total above each bar (hours, rounded)
│  █    █    █    █    █    █    ▆     ─ ─ avg 10h 31m      │  stacked: well spent / neutral / wasted (or one tone if nothing rated)
│ Tue  Wed  Thu  Fri  Sat  Sun  Mon                        │  today bold + primary
└──────────────────────────────────────────────────────────┘
```
- Bars are 24 px wide inside columns about 46 px wide; each column is the hit target (≥ 46×160). Tapping a column opens that day (`/day/:key`). The column's accessible name is "Tue 24 Nov, 11h 49m, open day". The chart's plot area is 160 px tall.
- A dashed average line with the label "avg 10h 31m" (`--t-label-m`) sits at the right end.
- The "Weeks" list is removed on phones. The hero's "vs the 7 days before" is the comparison. Desktop keeps the list.
- Ranges of 8–14 days use the same chart with 2-letter day labels and totals shown on every other bar.

**Month (and ranges over 14 days), phones only**
- Heat calendar, Mon-first. Cells are 44 px square with a 4 px gap. Inside each cell: the day number (`--t-label-m`) and hours only ("11h", `--t-label-m`) (UX-43).
- Cell background is a 4-step tonal ramp of `--primary` at 8/16/28/40% by total-time quartile within the month. Text stays `--on-surface`, so contrast holds in light and dark.
- Under the calendar, one legend row: "Less ▢▢▢▢ More".
- Tapping a cell opens that day. Days with no data are plain `--surface-high` with "–".
- The "Months" list is removed on phones (desktop keeps it).

Keyboard: the timeline is one tab stop with a roving tabindex. ←/→ move between blocks and Enter opens the item (V-35).

**Resolves:** UX-04, UX-13 (fully), UX-17 (charts), UX-29, UX-43; V-07 (10 px chart text), V-14 (no-data rows at 0.55 opacity removed), V-22 (timeline blocks, 34 px week rows), V-35 (timeline tab stops).

**Acceptance criteria**
1. Today at 412: tapping anywhere on the phone lane between two blocks picks the nearer block, outlines it and shows its name and time range in the readout strip.
2. ◂ and ▸ each step to the adjacent block and update the readout; each measures 48×48.
3. The readout's text opens the app sheet for that item.
4. No scrubber handles on phones; desktop 1280 still shows the scrubber and zoom.
5. Week at 412 and 360: 7 bars with day labels and totals readable (no text under 11 px, nothing truncated). Tapping a bar opens that day. No "Weeks" list.
6. Month at 412 and 360: no cell's text wraps to a second line; hours show as "11h"; tapping a cell opens the day; the legend "Less … More" is present. No "Months" list.
7. Dark: bar segments and calendar shades are distinguishable and the text on cells meets 4.5:1.
8. Bars and cells carry accessible names with the date and total.
9. Desktop 1280: week strips, weeks list, month calendar and months list are unchanged.

**Visual criteria (measured):**
- V1. Timeline lanes are 40 px visual / 48 px hit; the readout strip is 48 px with its ◂ ▸ buttons 48×48; the lanes' left edge is ≥ 32 px from the screen edge.
- V2. Week chart: plot area 160 px; each column's hit area ≥ 44 px wide × 200 px tall; day labels 12/16; totals 11/16 minimum.
- V3. Month cells are 44×44 at 360 (gap 4) and 48×48 at 412; day number and hours on 2 lines, each ≥ 11 px; no text overflows a cell.
- V4. Contrast: cell text ≥ 4.5:1 on the darkest heat step in light and dark; heat steps adjacent ≥ 1.3:1 to each other and the legend shows all 4.
- V5. Tab order on Today reaches the timeline once (one stop), not per block.

**Capture:** `today_timeline_picked`, `week`, `month`, `range_10d`, `range_40d` (412/360, light/dark).

---

### S4 · Blocking: page, Strict list, profile editor, Hide distractions

**Goal:** block something in 2–3 taps, Strict reached from one inline device list, phone-first Hide distractions, one home per concept.

**Screen: Blocking**
```
Blocking                                                  [⋮]    ⋮ only when import/export is available
Banner slot (blocking off → same banner as Dashboard)
Strict Mode                                                      SectionHeader
┌ [phone]  This phone                                   ›  ┐     ListRow: title "This phone", sub = state (glossary)
│          Locked · until 7:00 PM                          │
│ [laptop] Computers                                    ›  │     sub: "On · locks at 10:00 AM" / "Off"
│ [phone]  Sam's Pixel (other phones of yours)          ›  │     sub: "Off · seen 2 h ago"
└───────────────────────────────────────────────────────────┘
Profiles
┌ [block] YouTube rabbit holes                       (●)  ┐     sub: "23 rules · 30 min a day" / "Off"
│ [block] Anime on Pinterest                         ( )  │
└───────────────────────────────────────────────────────────┘
Always on
┌ [shield] Adult sites and pages                     (●)  ┐
│          SafeSearch everywhere · No NSFW on Reddit       │     sub summarises the 2 options; row opens /blocking/adult
│ [yt]  YouTube                                  ›   (●)  │     sub: "6 hidden"
│ [ig]  Instagram · [reddit] Reddit · [x] X (Twitter)     │
└───────────────────────────────────────────────────────────┘
                                         [ + New profile ]       Extended FAB
[nav bar]
```
- The Strict rows replace both the old `StrictRow` banner and the `/blocking/strict` list (UX-37, D3). "This phone" → `openPhone('/phone/strict')`. "Computers" → `/blocking/strict/computers` (the existing web pane rebuilt with kit rows). Another phone → its read-only pane.
- State text comes from one helper `strictLine(state)` (glossary) used by web and native (the native copy is mirrored in `Describe.kt`). The phone's row title is always "This phone" and the device name isn't shown (fixes the truncation).
- Adult content becomes one row. Its two options move to a small sub-page `/blocking/adult` (switch rows: "SafeSearch everywhere", "No NSFW on Reddit"), so the 40 px chips leave the list.
- FAB "New profile" → creates a profile and opens it with the name field focused. Empty state (no profiles): `Empty` icon `block`, title "Nothing blocked yet", body "A profile is a set of things to block, with its own schedule.", action "New profile". The FAB is hidden in the empty state (one action, UX-39 pattern).

**Screen: Profile (sub-page)**
```
[←] YouTube rabbit holes                       (TopBar title, ellipsis; never an input, V-16)
┌ Profile on                                             (●)  ┐   switch row, sub = summary ("Blocks now · every day, all day" / "Off" / "Nothing blocked yet")
└──────────────────────────────────────────────────────────────┘
Name  [ YouTube rabbit holes                              ]       Field, saves on blur/Enter
┌ ⌕  Block a site, app, @channel, r/community or word      ┐     smart add field (sticky? no: in flow)
└──────────────────────────────────────────────────────────────┘
  Most used today: (Instagram) (youtube.com) (Reddit) (X)          chips, only when the field is empty; tap = add
Blocks
  Websites · 2          youtube.com/@…, reddit.com            ›    rows only for non-empty groups
  YouTube channels · 16  Asmongold TV, …                       ›
  Reels, Shorts and more  Instagram Reels                      ›   phone only
  More ways to block                                           ›   → in-place list of remaining groups (Keywords, Reddit, Apps, Advanced rules…)
When
  Schedule and limits   Every day · all day · 30 min a day     ›
Exceptions
  Never block           3Blue1Brown                            ›
Delete profile                                                      ListRow danger, last
```
- **Smart add** (UX-15). As you type, suggestions appear under the field as ListRows (max 4). The first one is the default for Enter. Rules:
  - Looks like a domain or URL → "Block website **reddit.com**"
  - Starts with `@` → "Block YouTube channel **@name**"
  - `r/x` or `u/x` → "Block on Reddit **r/x**"
  - Matches a known app label (apps seen on this account, phone + PC) → "Block app **Instagram**" (with AppMark)
  - Otherwise, and always as the last option → "Block pages with the word **reddit**"
  
  Tap = add the rule, clear the field, snackbar "Blocked reddit.com" + Undo. Advanced rules are only reachable through "More ways to block".
- Group sheets (Websites etc.) list rules with a 48 px remove ✕. Removing shows "Removed reddit.com" + Undo (no confirm). Each sheet keeps its own add field at the top. Long lists (> 12 rules) open as a sub-page instead of a sheet.
- "More ways to block" expands in place (an accordion row inside the Blocks group), not a sheet-on-sheet (UX-23 pattern).
- **Name:** the name is edited only in the Name field (48 px, `--field-h`), never in the top bar, so it can't clip mid-glyph (V-16). The top bar title updates on blur.
- **Rule lists in sheets** (Websites, Keywords, YouTube channels, Never block, Advanced): `ListRow`s with the value in the body font (no monospace), `--on-surface-variant` for the type line, a leading checkbox only in select mode, and a trailing ✕ 48×48. Value, checkbox and ✕ share one centre line; no bordered white table (V-12). Field placeholders: "reddit.com or a page", "A word or phrase", "@handle or channel name", "Wi-Fi name (empty = any)" (≤ 28 characters, V-23).
- **Schedule and limits sheet:** one allowance control: chips "None · 15 min · 30 min · 1 h · 2 h · Custom" (Custom reveals a minutes stepper in place). The duplicate stepper goes (UX-18). Day circles are 44 px at 360 and 48 px at 412, spread evenly across the content width (V-22). Phone-only rows keep a text chip "Phone" instead of the glyph (UX-07).
- **Reels, Shorts and more** (one home, UX-18): this sheet blocks sections *while the profile is on*. Sections already hidden all the time under Hide distractions show as checked and disabled, with the sub "Always hidden in Hide distractions". Hide distractions doesn't list profile sections. Each page owns one behaviour and shows the other's state.
- **Delete profile** → `Confirm` "Delete YouTube rabbit holes?" body "Its 23 rules are deleted too." buttons "Turn off instead" / "Delete" (danger). During Strict lock the row is disabled with the sub "Strict Mode is locked".
- New profile: created on, named "New profile" with the name selected. The summary reads "Nothing blocked yet" until the first rule. The ⋮ menu is gone on phones (UX-40); Export stays on desktop.

**Screen: Hide on YouTube (sub-page)**
- TopBar: back, "Hide on YouTube", trailing master `Switch` (stays visible while scrolling, UX-24).
- Phone app:
  - SectionHeader "Works on this phone" with the `ON_PHONE` switches.
  - SectionHeader "Most useful" with the top 4 per site (YouTube: Hide Shorts, Hide the home feed, Turn off autoplay, Hide comments).
  - One collapsed row "In browsers on your computers · 22 more ›" that expands in place, grouped as today.
- Phone browser (not in the app): no "Works on this phone" group, but "Most useful" first.
- Child switches are indented 16 px with no ↳ glyph. When the parent is off they're disabled, and only the first child carries "Hidden with the sidebar" (UX-05, UX-24).

**Resolves:** UX-05 (Hide part), UX-10 (web side + list), UX-15, UX-18, UX-24, UX-27 (Blocking copy), UX-28, UX-37, UX-39 (pattern), UX-40; V-04 and V-06 (Blocking, profile, Hide rows), V-09 (whole-row switch targets on Hide pages), V-12, V-16, V-17 (header actions → FAB / top bar), V-22 (day circles), V-23 (sheet fields, placeholders), V-24 (Strict · Computers and Blocking skeletons), V-33 (adult chips leave the list), V-36, V-39.

**Acceptance criteria**
1. Blocking at 412×915: Strict Mode rows, the Profiles group and the first "Always on" row are visible without scrolling; the "New profile" extended FAB sits above the nav bar on the right; no "New profile" button in the header.
2. The Strict section lists "This phone" first, with a state line from the glossary; the same state reads identically on Blocking, Dashboard banner and the native screen (cross-check with S6).
3. No `/blocking/strict` intermediate page on phones: "Computers" opens "Strict Mode · Computers" directly.
4. Scrolling Blocking down collapses the FAB to an icon; scrolling up restores the label; the last list row can still be tapped (not covered).
5. New profile: one tap on the FAB lands on the profile with the name selected and the keyboard up; the summary says "Nothing blocked yet".
6. Typing "reddit.com" in the smart field shows "Block website reddit.com" first; Enter adds it; snackbar "Blocked reddit.com" + Undo; the Websites row appears with "· 1". Typing "@mkbhd", "r/videos", "Instagram" (an app in the fixture), "drama" shows the matching first suggestion.
7. With the field empty, "Most used today" chips show up to 4 unblocked items; tapping one adds it.
8. The profile page never stacks two sheets; "More ways to block" expands in place.
9. Schedule sheet: one allowance control (chips + Custom); no −/+ stepper alongside the chips.
10. Delete profile shows a centred dialog with "Turn off instead" and "Delete" (Delete in error colour). There's no ⋮ menu on phones.
11. Hide on YouTube scrolled to the bottom: the top bar still shows back, "Hide on YouTube" and the master switch. In the phone app the first group is "Works on this phone", and computer-only switches sit behind "In browsers on your computers · N more". No ↳ glyphs.
12. "Twitter" appears nowhere; the tile reads "X (Twitter)".
13. 360: no row title or sub truncates mid-word in the Strict and Profiles groups for the fixture names.
14. Desktop 1280: Blocking page, profile two-pane editor (with ⋮ Export/Delete), Hide pages and Strict split view are unchanged.

**Visual criteria (measured):**
- V1. Blocking at 360: every row's text starts at the same x (16 + 16 + 40 + 16 = 88) in the Strict, Profiles and Always-on groups; every switch's right edge is at the same x (right − 32); groups use 12 outer / 4 inner radius with 2 px gaps.
- V2. Row heights: one-line 56, two-line 72 everywhere on Blocking, the profile and Hide pages.
- V3. Hide on YouTube: tapping a row's label toggles its switch (the row is the target, ≥ 56 px tall); 0 switches with a hit area under 48×48.
- V4. Rule rows: the value's centre y equals the ✕ centre y (±1 px).
- V5. Profile at 360 with the fixture's longest name: the top bar title ends in an ellipsis and no glyph is cut.
- V6. Fields and their Add buttons in sheets are both 48 px; no placeholder clips at 360.
- V7. CLS: Blocking ≤ 0.01; Strict · Computers ≤ 0.01 (the status card reserves its height before the state arrives).
- V8. Empty Blocking: exactly one "New profile" control on screen, with an 18 px `--on-primary` icon.
- V9. Strict device rows use the 40 r12 leading container and a kit `Badge` only where a badge is needed; status text 14/20, not 12/20 pills (V-39).

**Capture:** `blocking` (`_vp`, full, scrolled), `blocking_empty`, `profile-new`, `profile_smart_add_typing`, `profile_more_ways`, `profile_schedule_sheet`, `profile_delete_confirm`, `hide-youtube` (top + scrolled), `strict_computers`, `adult`.

---

### S5 · Partners, Settings, Categories, sign-in

**Partners**
```
Partners
[asks banner]  [partner blocks banner]           (existing, rebuilt as Banner)
They see your days                                          SectionHeader
  (A) Alex          Sees: Categories              ›        one row anatomy: avatar, name, what's shared, chevron
  (⏱) Invite sent   Waiting for them · Everything  ›
You see their days
  (S) Sam           Since 2 Nov                    ›
  Have a code?                                     ›        ListRow, last
                                   [ + Invite ]             Extended FAB
```
- Every row has the same anatomy and one trailing chevron (UX-20, V-19). The pending invite's code and status go in the supporting line ("Waiting for them · Code K7QX2P", 1 line, ellipsis), not as a button beside the text.
  - Tap someone who sees you → sheet "What Alex sees" (existing `ScopeLive`) with the row "Stop sharing" (danger) → `Confirm` "Stop sharing with Alex?" body "They won't see your days any more." / "Stop sharing".
  - Tap someone you see → their day (`/partners/:id`, TopBar "[←] Sam's day").
  - Tap a pending invite → sheet "Invite for Alex" with rows "Share link again", "Copy link", "Cancel invite" (danger). The same code can't be re-created, so this is irreversible and gets a `Confirm`: "Cancel the invite? The link stops working." / "Cancel invite". Afterwards the snackbar "Invite cancelled" shows, without Undo.
- **Invite** (FAB, or the empty-state button) → sheet "Invite a partner":
  - Two rows, radio-style: "They see my days" (default) / "I see their days".
  - "What they see" Seg Everything / Categories / Score only, with "Choose exactly" expanding the switches in place.
  - One primary button "Share invite" creates the link and opens the Android share sheet (S7 bridge `share()`; else `navigator.share`; else copy + snackbar "Link copied"). Share text: "Join me on Gatekeeper so we can keep each other on track: <link>". The sheet closes and the pending row appears. No separate "Create link" step.
- Empty: `Empty` icon `group`, title "No partners yet", body "Share your days with someone who keeps you honest, or ask to see theirs.", action "Invite", secondary text button "Have a code?". No FAB and no header actions in the empty state (UX-39).
- "Have a code?" → sheet "Enter a code" (6-character field, auto-uppercase, `inputMode="text"`, autofocus). It continues automatically at 6 characters, with no Continue button. An invalid code shows "That code didn't work. Check it with your partner." under the field.

**Settings (tab)**
- Index ListRows (lead icon, title, live sub, chevron):
  - This phone (sub "All set" / "Blocking is off" in error colour; shown in the app only)
  - General ("Day starts 4:00 AM · Alex")
  - Devices ("5 devices")
  - Tracking ("Calls · Inside apps")
  - Notifications ("Partner blocks: Phone too")
  - Categories ("8 categories")
  - Appearance ("Light · Purple")
  - Footer text: "Gatekeeper · Build 37 · owner@example.com" (UX-33, UX-42).
- **General:** "Your day" card (Day starts at; Your name; both save on blur), then an "Account" card: "Signed in as owner@example.com", and a ListRow "Sign out" (danger) → `Confirm` "Sign out of Gatekeeper on this phone?" body "Blocking keeps working with the profiles already on this phone." / "Sign out".
- **Devices:** ListRows per device (sub "Android 16 · Synced 4 min ago"), tap → sheet "Pixel 9a" with:
  - Name field, saved on blur, no Save (UX-02).
  - Row "Remove device" (danger) → `Confirm` "Remove Pixel 9a?" body "Its usage history (since 1 Nov) is deleted from your account. This can't be undone." / "Remove" (UX-01).
  - "This phone" is marked "This phone" and can't be removed from itself (the row is hidden; sub "Sign out to remove").
  - The "Add a device" section hides the Android/APK card when viewed in the phone app.
- **Tracking:**
  - In the phone app: SectionHeader "On this phone" with Calls, Playing in the background, Inside apps (sub shortened to "Reels, Shorts, videos and posts in social apps"), Private tabs.
  - SectionHeader "On your computers": one row "Count in the background · 2 apps ›" → sub-page with the existing list and "Add a computer app" (UX-05).
- **Notifications:** each choice becomes radio ListRows instead of a 3-way segmented button with long labels. "A partner hits a block": Off / In Gatekeeper / Also as a phone notification. "A partner asks to unlock Strict Mode": In Gatekeeper / Also as a phone notification.
- **Appearance:** unchanged layout; swatches get 48 px targets.

**Categories**
- List: ListRows with a colour dot, name, bucket word in text (Well spent / Neutral / Wasted) and time. The colour of the word isn't the only cue (UX-11). The "Test" card becomes the row "Check where something goes" → sheet with the field.
- Editor (`/categories/:id`): TopBar "[←] Video" (the title appears only here, UX-32). Fields auto-save: Name (blur), Inside (select), Colour (tap), "How is this time spent?" (7-dot scale from the glossary, tap applies). Rules are written as sentences: a select "Apps named / Sites containing / Titles containing / Anything containing", then the value and "Add". Delete is a danger row at the bottom → `Confirm` "Delete Video? Its apps go to Not sorted." No Save, no "Saved" toast (UX-02).
- Shared change: the band names in `shared/stats.ts` `BANDS` are renamed per the glossary. That's a copy change on every surface, and desktop layout stays the same.

**Sign-in** (`Login.tsx`, phone and desktop share it; the layout changes only on phones)
- Theme and insets: the sign-in page uses the saved theme (`gk-theme` in `localStorage`, else `prefers-color-scheme`), so there's no white flash in dark, and its top padding is `calc(var(--sat) + 24px)` (V-28).
- Fields: Email (`autocomplete="email"`, `inputMode="email"`), Password (`autocomplete="current-password"`; `new-password` in Create account) with a 48 px show/hide `IBtn` (UX-06).
- Under the password: "At least 6 characters" helper text, always shown in Create account.
- **"Forgot password?"** text button opens a sheet. There are two variants; the director picks one when the owner answers Q1, and both are specced so building isn't blocked.

  **Variant A: code (if the email templates may include `{{ .Token }}`).**
  - View 1, "Reset your password": Email field (prefilled from the sign-in form), primary "Send code".
  - View 2 (same sheet, back arrow): "Enter the 6-digit code we sent to a…@example.com"; a code field (`inputMode="numeric"`, `autocomplete="one-time-code"`, 6 boxes rendered as one 48 px field); a New password field with show/hide; primary "Set password and sign in". It continues automatically when 6 digits are typed and the password is valid.
  - Errors inline: "That code didn't work or has expired. Send a new one." (text button "Send a new code", enabled after 30 s with a visible countdown "Send a new code in 24 s").
  - Supabase calls: `resetPasswordForEmail`, then `verifyOtp({ type: 'recovery' })`, then `updateUser({ password })`.
  - Create account uses the same code view: "Enter the 6-digit code we sent to …" after sign-up (`verifyOtp({ type: 'signup' })`), so the user never leaves the app.

  **Variant B: link (templates unchanged).**
  - View 1 as in A, primary "Send reset link".
  - View 2: an icon `mail`, "Check your email", "We sent a link to a…@example.com. Open it, set a new password, then come back here and sign in.", primary "Back to sign in" and a text button "Send again" (enabled after 30 s with a countdown).
  - `redirectTo` = the web dashboard's `/reset` page, which shows only a New password field and "Set password". After saving it shows "Password changed. You can go back to the app and sign in."
  - Create account: after sign-up the sheet says "Check your email to confirm, then sign in here." and the Email field stays filled when they return.
- Errors are inline under the field ("Wrong email or password. Try again or reset it.").

**Resolves:** UX-01, UX-02 (editor + device), UX-05 (Tracking), UX-06, UX-11 (categories), UX-18 (Invite dup), UX-19, UX-20, UX-22 (sign-in part), UX-27 (copy), UX-32, UX-33, UX-39, UX-42; V-06 (Settings, Partners, Categories, Notifications rows), V-13, V-14 (category rating labels become dot + `--on-surface-variant` text), V-17 (Partners/Categories header actions → FAB / top bar), V-19, V-21 (duplicate "Account"), V-22 (colour swatches 48, rating chips 48 hit, small fields), V-23 (category editor fields), V-24 (Devices, Categories skeletons), V-28, V-34 (device rows).

**Acceptance criteria**
1. Partners with data: headings read "They see your days" and "You see their days". Every row ends in a single chevron, and no row has both ⋮ and ›.
2. Invite: FAB → sheet with "They see my days" preselected and "Share invite" as the only primary button; tapping it opens the Android share sheet in the app (S7) or the browser share/copy fallback; no "Create link" step.
3. Empty Partners: exactly one "Invite" button (in the empty state) plus "Have a code?"; no FAB, no header buttons.
4. Enter a code continues by itself at 6 characters; an invalid code shows the inline message.
5. Settings index shows 7 rows (6 outside the app) and the footer with the build and email; no Account row; no "Version" row.
6. Devices: renaming saves on blur (no Save button). "Remove device" asks with a dialog naming the device and that history is deleted, with Remove in error colour. Nothing is deleted before the confirmation (scripted network check).
7. The device sheet for "This phone" has no Remove row.
8. Tracking in the app: phone options first; "Count in the background" is one row under "On your computers".
9. Notifications use radio rows; no 3-segment control with long labels.
10. Category editor: no Save button and no "Saved" toast; the title shows only in the top bar; rules read as sentences; the rating scale uses the glossary words; "Brain rot", "Meh", "Bad", "Good", "Great" appear nowhere on phone or desktop.
11. Sign-in: show/hide password works; "Forgot password?" opens the reset sheet; the helper "At least 6 characters" shows in Create account; the inputs carry the autocomplete attributes (DOM check). For the chosen variant, both reset views render as specified (A: code view with numeric keyboard and `one-time-code`; B: "Check your email" view and the web `/reset` page), with resend disabled for 30 s.
12. Sign out asks first; in the phone app the body says blocking keeps working.
13. Desktop 1280: Partners expanding rows, Settings two-column layout, Categories two-pane, login card unchanged in layout. The copy changes (band names, no Save) are expected.

**Visual criteria (measured):**
- V1. Partners: every row 72 px with avatar 40 at x = 32 and one chevron as the last trailing element; the pending row's text is 2 lines max at 360.
- V2. Settings index and every section use `ListRow` (56/72) with the same leading slot; no row with a bare 24 px icon mixed into a group of 40 px containers.
- V3. Category editor at 412 and 360: Name, Inside, rule select, rule value and Add are all 48 px; colour swatches 48×48 hit in one horizontally scrolling row (no orphan row); the 7-dot rating scale's dots each have a 48 px hit.
- V4. Categories list: rating words are `--on-surface-variant` text next to a coloured 8 px dot; the contrast sweep finds 0 failures on the page.
- V5. CLS: Settings › Devices ≤ 0.01 ("Add a device" doesn't drop); Categories ≤ 0.01.
- V6. Devices at 360: "Synced just now" stays on one line (supporting text ellipsizes instead of wrapping) (V-34).
- V7. Sign-in in dark: no light surface on screen at any point during sign-out → sign-in (frame captures at 0/100/300 ms); top padding = `--sat` + 24.
- V8. No section title repeats the page title (Settings › General has one "Account" card heading at most, and no page called "Account").

**Capture:** `partners` (list, empty), `partners_invite_sheet`, `partners_scope_sheet`, `partners_pending_sheet`, `join_code`, `settings`, `set-general`, `set-devices`, `device_sheet`, `device_remove_confirm`, `set-tracking`, `set-notifications`, `categories`, `category_editor`, `login`, `login_reset_sheet`, `login_create`.

---

## 5. Banner + bridge contract (web ↔ native), used by S2/S4/S7

| Bridge (`window.GatekeeperAndroid`) | Returns / does | Web use |
| --- | --- | --- |
| `info()` (extended) | adds `blockingOff: boolean` (true when Accessibility or Display over apps is missing), `requiredLeft: number`, `setupDone: boolean` | Banner on Dashboard and Blocking, Settings badge, "This phone" sub |
| `share(json)` (new) | `{ text, title }` → `Intent.ACTION_SEND` chooser | Partners invite, pending "Share link again" |
| `open('/phone/strict?lock=1')` | opens Strict and locks now if unlocked (no dialog) | Strict-break banner "Lock now" |
| `open('/phone/setup')` | first missing required permission first | Banner "Turn on" |

The web feature-detects each method. Older APKs simply show no banner and fall back to copy for sharing.

---

## 6. Native Android slices

### S6 · Native A: block screen, Strict · This phone, plain M3

**6.1 Block screen (`block/BlockScreen.kt`, `ui/screens/InsightsSettings.kt` "Block screen")**
```
[status inset]
               (◯ block icon, 72 dp plain circle, primaryContainer)
               Gatekeeper kept this closed          headline (custom setting kept), headlineSmall 24/32
               Instagram · Reels                    where, bodyLarge
┌ Profile        YouTube rabbit holes            ┐  ListGroup, always shown (UX-03)
│ What matched   Reels (App section)              │  matched + kindLabel
│ Until          Blocked until 6:00 PM           │  only when the engine knows (schedule end / limit reset / allowance)
└─────────────────────────────────────────────────┘
               3rd time today                        only when count ≥ 2 (bodyMedium, onSurfaceVariant)
[ ███████████░░░  Go back ]                          56 dp, full width, 24 dp side margin, bottom = navigation inset + 24
```
- **Always says why:** Profile and What matched are always visible. The "Show 'Why was this blocked?'" setting and the expand button are removed (UX-03; owner rule).
- **Pause kept** (owner decision 2):
  - The button reads **"Go back"** from the first frame. It's disabled while a determinate fill sweeps left to right (`primary` at 35% over `primaryContainer`) for the configured seconds, then it becomes a filled primary button.
  - Accessibility label during the pause: "Go back, available in 5 seconds", updated each second via `stateDescription`.
  - Back gesture or Back key during the pause does nothing (consistent with the button). After the pause it equals Go back.
  - Setting "Go back works after": chips Right away / 5 s / 10 s / 15 s / 30 s (default stays 10). The setting stays locked while Strict is locked.
- "Until" line copy by kind:
  - USAGE_LIMIT "Daily limit used · resets at 4:00 AM"
  - LAUNCH_COUNT "Opens used up · resets at 4:00 AM"
  - schedule "Blocked until 6:00 PM"
  - PROTECTED_SETTING "Locked by Strict Mode"
  - ALLOW_ONLY "Only this profile's apps are allowed"
  
  Requires `BlockReason.until: Long?` from the engine (additive). The row is omitted when unknown.
- "3rd time today": a per-(profile, matched) counter kept in the overlay process, reset at day start. Omitted for the first and second hits ("2nd time today" shows at 2).
- Never a link to edit the profile (owner rule).
- Plain shapes: `CircleShape` icon container; default `Button` shape (no `ButtonDefaults.shapes()`, no `MaterialShapes`).

**6.2 Strict · This phone (`ui/screens/Strict.kt`), built to the same spec as the web "Strict Mode · Computers" page**

| Section | Phone (native) | Computers (web) |
| --- | --- | --- |
| TopBar | "[←] Strict Mode · This phone" (GkTopBar 64 dp) | "[←] Strict Mode · Computers" |
| Status card | icon 40 circle + `strictLine()` ("Locked · until 7:00 PM") + primary button: Turn on / Lock now / Unlock | same |
| How you unlock | radio ListRows, same order: Cooldown · PIN · Timer · A partner · then **Charger (phones only)** | Cooldown · PIN · Timer · A partner · then **Typing test (computers only)** |
| Method options | inline under the selected method (minutes chips, PIN set, timer end) | same |
| Unlocked for | chips 5 / 15 / 30 / 60 min, **apply on tap** (no sheet, no Done; UX-02) | same |
| Schedule | not shown (no phone support); nothing about it on the page | "Only at certain hours" |
| While it's locked | 3 short rows: "Turn off or change a profile" · "Change Gatekeeper's Android settings" · "Uninstall Gatekeeper" (if uninstall protection is on) | the existing 5, shortened to the same style |
| More | "Advanced options" row (Settings protection, App info, uninstall) | none |

- Turning on keeps its confirm dialog (a costly, hard-to-reverse action), with plain shapes: "Turn on Strict Mode?" body from `turnOnLine()`, buttons "Not yet" / "Turn on".
- Unlock sheet: keeps "choose first" ("Unlock for 15 minutes" / "Turn off Strict Mode"). Charger and Partner copy as today.
- `?lock=1` deep link (from the web banner or the Quick Settings tile): when unlocked, it locks immediately and shows the snackbar "Strict Mode locked".
- An ongoing notification during an unlock: "Strict Mode unlocked until 3:40 PM" with the action "Lock now" (the Opal/Freedom pattern). Low importance, silent. Removed when it relocks.

**6.3 Plain M3 across native** (UX-34)
- Remove `MaterialShapes.*` (Welcome, Strict status, Block screen) and `ButtonDefaults.shapes()`. Drop the `ExperimentalMaterial3ExpressiveApi` opt-in if nothing else needs it.
- `GkTopBar` stays 64 dp, title 22 sp regular. `BigButton` stays 56 dp, but `BottomActions` must respect the navigation inset.
- Native strings follow the glossary: "computer", the Strict states, "Go back"; `Describe.kt` gets `strictLine()` matching the web.

**Resolves:** UX-03, UX-10, UX-27 (native copy), UX-34, UX-02 (Unlock length).

**Acceptance criteria (Roborazzi screenshots from CI + code review)**
1. Roborazzi `BlockScreen` (light, dark, font 1.0 and 1.3) shows Profile and What matched rows, without any "Why was this blocked?" button.
2. During the pause the button reads "Go back" with a partial fill; after the pause it's enabled (two Roborazzi frames: t=0 and t=end).
3. No `MaterialShapes` and no `ButtonDefaults.shapes()` remain in `app/src/main` (grep in CI or review).
4. The Block screen settings page has no "Show why" switch; its countdown label reads "Go back works after".
5. Strict · This phone Roborazzi: the method list order is Cooldown, PIN, Timer, A partner, Charger; "Unlocked for" chips have no Done button; the status line uses `strictLine()` wording.
6. `strictLine()` unit tests (JVM) cover Off / On · locks at / Locked / Locked · until / Unlocked until, and match the web helper's outputs for the same inputs (shared fixture JSON in `shared/test`).
7. `?lock=1` handling has a unit test: unlocked → locked; already locked → no change.
8. Every pushed native screen (Strict, Unlock method, Advanced, Setup, Block screen, Browsers) shows a Back arrow in `GkTopBar` (the current `5a_strict_off` render has none) (V-37).
9. Disabled native rows dim the title, sub **and** trailing chevron to 38% (V-37, `5f_strict_on`).

**Visual criteria (Roborazzi at 1080×2400, density 2.625, light/dark):**
- V1. Native and web side by side (`cs_native_*` vs the web Strict · Computers page at 412): top bar 64 dp/px, title 22 regular, content margin 16, list rows 56/72, leading container 40 r12, section headers 14/20 500 `onSurfaceVariant`. The same metrics within ±1 dp.
- V2. Block screen: the icon container is a circle, Go back is 56 dp with a default (fully rounded) shape, side margins 24 dp, and it sits ≥ 24 dp above the navigation inset.

**Owner checks on a real phone**
1. Open YouTube Shorts / Instagram Reels when blocked: the block screen shows profile + rule, the button fills for the set pause and then "Go back" returns to the home screen; Back is ignored during the pause.
2. A daily limit block shows "Daily limit used · resets at …".
3. The third hit within a day shows "3rd time today".
4. Strict on this phone: turn on, unlock for 15 min (ongoing notification appears with Lock now), tap Lock now from the notification and from the Dashboard banner.
5. TalkBack reads "Go back, available in N seconds" during the pause.
6. Font size at the largest setting: the block screen still fits and Go back stays on screen.

### S7 · Native B: setup order, blocking-off signal, Quick Settings tile, share sheet

**7.1 First run and setup (`Onboarding.kt`, `Nav.kt`)**
1. **Welcome** (native): plain icon, "Gatekeeper", "See where your time goes and block what pulls you in.", the 3 existing rows, "Get started".
2. **Sign in** (web `Login`, in the same WebView; UX-22).
3. **Set up this phone** (native, shown when `web.signedIn` first becomes true and `setupDone` is false):
   - Title "Turn on blocking for this phone"
   - Required group: Accessibility "Finds what to block", Display over apps "Shows the block screen"
   - "Also recommended": Usage access, Ignore battery limits, collapsed into one row "2 more ›" that expands in place
   - One primary button that always names the next step: "Turn on Accessibility" → "Turn on Display over apps" → "Done". Each step opens the system screen; on return (`ON_RESUME`) the list re-checks and the button moves to the next missing item by itself.
   - Text button "Not now" → Dashboard, where the error banner keeps the reminder (no `requireAll` gate).
   - The "Android blocked this setting" detour stays as is.
4. **Dashboard** with snackbar "Blocking is on" when required permissions were completed.

**7.2 Blocking-off signal**
- `info()` adds `blockingOff`, `requiredLeft`, `setupDone` (§5). The web banner, Settings badge and the "This phone" sub read them (S2/S4/S5).
- When the accessibility service is unbound or destroyed unexpectedly (`onUnbind` / `onDestroy` without a user stop), post a notification: "Blocking is off on this phone", "Tap to turn it back on." → opens Setup. Channel "Setup", importance default.

**7.3 Quick Settings tile "Strict Mode"** (new `TileService`, manifest entry with `BIND_QUICK_SETTINGS_TILE`, icon `lock`)

| Phone state | Tile state | Subtitle (API 29+) | Tap |
| --- | --- | --- | --- |
| Blocking off | inactive | "Blocking is off" | open Setup (`startActivityAndCollapse` with PendingIntent on API 34+) |
| Strict off | inactive | "Off" | open Strict · This phone |
| On, unlocked (break) | active | "Unlocked until 3:40 PM" | **lock now** in place (no app opens), tile updates, haptic |
| On, not locked yet (schedule) | active | "Locks at 10:00 AM" | open Strict |
| Locked | active | "Locked" | open Strict with the unlock sheet |

The tile never unlocks or turns off on its own; every way out goes through the method in the app.

**7.4 Share sheet** (`DashboardWeb.Bridge.share(json)`): `Intent(ACTION_SEND).setType("text/plain").putExtra(EXTRA_TEXT, text)` wrapped in `Intent.createChooser(…, title)`, started from the activity context. The Android WebView doesn't implement `navigator.share`, so this bridge is required.

**Resolves:** UX-14, UX-20 (share), UX-22.

**Acceptance criteria**
1. Code review: `Nav.kt` starts at Welcome → MAIN (web login) → Setup only after sign-in; `requireAll` is gone from the first-run path.
2. Roborazzi Setup: the primary button reads "Turn on Accessibility" when nothing is granted, and "Done" when both required items are granted; "Not now" is present.
3. Unit test: `info()` JSON contains `blockingOff=true` when Accessibility is off (Robolectric with a stubbed checker).
4. Manifest contains the TileService with the correct permission and `android.service.quicksettings.ACTIVE_TILE` meta-data if used. A unit test covers the state → (tile state, subtitle) mapping table above.
5. The web shows the error banner on Dashboard and Blocking when the fixture's `info()` returns `blockingOff: true` (web screenshots `today_banner_off`, `blocking_banner_off`, light/dark), plus a dot on the Settings tab.
6. `share()` exists on the bridge; the web Invite calls it when present (unit test with a fake bridge in `h.py`).

**Owner checks on a real phone**
1. Fresh install: Welcome → sign in → setup → the button walks through Accessibility and Display over apps, coming back advances by itself → Dashboard says "Blocking is on".
2. "Not now" on setup: the Dashboard shows the red "Blocking is off" banner; "Turn on" opens setup at the missing permission.
3. Turn Accessibility off in Android Settings: the notification appears, the banner shows on Dashboard and Blocking, and the Settings tab has a dot.
4. Quick Settings: add the tile; check each row of the state table, including lock-now from the tile while unlocked.
5. Partners › Invite › Share invite opens the Android share sheet with the link text; sharing to a messaging app delivers the link.
6. Back from Setup and from Strict returns to the web page you came from (predictive back animation on Android 16).

---

## 7. UX audit findings → slices (visual findings: §8)

| ID | Sev | Slice | How |
| --- | --- | --- | --- |
| UX-01 | blocker | S5 | Remove device behind a named Confirm |
| UX-02 | blocker | S2 (category), S5 (category editor, device), S6 (Unlock length) | Apply on tap / blur + Undo |
| UX-03 | blocker | S6 | Profile + matched always shown; "Go back" with the pause kept |
| UX-04 | blocker | S3 | Lane hit area, tap-nearest, readout ◂ ▸ |
| UX-05 | blocker | S2 (sheet), S4 (Hide), S5 (Tracking) | Phone-first, computer options collapsed or desktop-only |
| UX-06 | blocker | S5 | Reset via code, show password, autocomplete, OTP sign-up (Q1) |
| UX-07 | blocker | S1 (touch tips), S2 (rating sheet, overlap copy), S4 ("Phone" chip) | No hover dependency |
| UX-08 | major | S1 | TopBar per page, sticky |
| UX-09 | major | S2 | Top apps above the timeline |
| UX-10 | major | S4 (list + web page), S6 (native page to the same spec) | One Strict spec |
| UX-11 | major | S2, S5 | Glossary: buckets + stars; band renames; levels only in the rating sheet |
| UX-12 | major | S2 | Bucket → sheet |
| UX-13 | major | S1, S3 | Touch-safe tooltips; readout strip |
| UX-14 | major | S7 (+ banner in S2/S4) | `blockingOff`, banner, notification, badge |
| UX-15 | major | S4 | Smart add + most-used chips; groups only when non-empty |
| UX-16 | major | S1 | Sheet focus, route titles, live region |
| UX-17 | major | S1, S3 | 48 px hit areas everywhere |
| UX-18 | major | S4 (sections, allowance), S5 (Invite) | One home per concept |
| UX-19 | major | S1 (4th tab), S5 (Settings index) | Settings in the nav, Account merged |
| UX-20 | major | S5, S7 | Headings, row anatomy, share sheet |
| UX-21 | major | S1 | Faint text remap |
| UX-22 | major | S7 (+ S5 sign-in) | Sign in before permissions, "Not now" |
| UX-23 | major | S2 | Sheet views, no popover, no stacking |
| UX-24 | major | S4 | Groups, collapsed computer list, sticky bar with switch |
| UX-25 | major | S2 | Day/Week/Month segmented + date sheet |
| UX-26 … UX-37 (minors) | minor | S1: 26, 31, 35, 36 · S2: 30 · S3: 29 · S4: 27, 28, 37 · S5: 32, 33 · S6: 34 · harness: 38 (already fixed) | |
| UX-39 … UX-43 (polish) | polish | S4/S5: 39, 40, 42 · S1/S2: 41 · S3: 43 | |

Deferred: none of the blockers or majors.
Backlog (`docs/backlog.md`):
- "Limits today" meters on the Dashboard: needs per-profile allowance used today on the web side.
- Google sign-in on Android.
- A home-screen widget.
- "Pause before opening" as a rule type (one sec style; that's a new blocking feature, not UX of existing screens).

---

## 8. Visual system fixes (from `audit-visual.md`)

The visual audit's §6 system fixes are merged into the foundations (§2) and built in **S1**. Component- and page-level fixes land in the slice that rebuilds that page. Every V- blocker and major is mapped below; minors and polish are mapped too, because they're cheap once the kit exists.

| Audit §6 fix | Where it lives in this design | Slice |
| --- | --- | --- |
| S1 spacing, radius, size scales (`--space-*`, `--r-*`, `--gutter` 16, `--card-pad` 16, `--target` 48, `--field-h` 48, `--btn-h/r` 40/20, `--nav-h` 80); delete the phone overrides in `v2.css`; fix the dead `mobile.css` reference | §2.1 tokens; S1 "Also in S1" | S1 |
| S2 phone type ramp (16/24 headlines, 14/20 supporting, 22/28 titles, min 11 px, weights 400/500) | §2.1 type ramp table | S1 (classes); S2–S5 remove raw `font:` as they touch files |
| S3 kit `TopBar` + sticky toolbar slot; Settings as a bottom destination | §2.2 TopBar, NavBar; §1.1 D1; S2 Where toolbar | S1, S2 |
| S4 `ListRow` / `ListGroup` / `SectionHeader` (56/72, leading 24 or 40 r12, fixed trailing order, whole-row target, 12/4 radii, 2 px gaps) | §2.2 | S1 (kit); migrations S2 (Where, app sheet), S4 (Blocking, profile, Hide, rules), S5 (Settings, Partners, Categories, Notifications) |
| S5 M3 controls: Switch 52×32, one outlined Seg 40/48, Chip 8 r / 32 / 48 + Badge, Btn r20, Field/Select 48 | §2.2 | S1 |
| S6 Snackbar above `--nav-h + --sab`; one sheet close pattern, fixed 56 title row, `--surface-low`; Empty icon scoped, no duplicate create; Skeleton rows; no touch tooltips; hover in `@media (hover: hover)` | §2.1 hover/touch; §2.2 Snackbar, Sheet, Empty, Skeleton | S1 (kit), S4/S5 (skeleton use on Strict, Devices, Categories) |
| S7 text colour roles (no `--outline` text, no opacity on text, rating colours as dots or chips); define the missing tokens; raw colours into tokens | §2.1 text colour rules, token rows | S1; S5 (Categories rating words) |
| S8 auto-save in the category editor and device sheet | S5 | S5 |

### Visual findings → slices

| ID | Sev | Slice | Fix in this design |
| --- | --- | --- | --- |
| V-01 | **blocker** | S2 | Three-row Where toolbar: Row A title + Search (search replaces Row A in place), Row B Seg, Row C sort chip + filter chips (always present). Criterion S2-16 checks 0 px movement across 4 states |
| V-02 | major | S1 | `TopBar` replaces brand bar + page head |
| V-03 | major | S1 | `--card-pad` 16, overrides deleted (S1-V3) |
| V-04 | major | S1, S2, S4 | One gutter, one padding, one leading slot (S1-V3, S4-V1) |
| V-05 | major | S1 | `--gutter` 16 |
| V-06 | major | S1 kit; S2, S4, S5 migrations | `ListRow` / `ListGroup` |
| V-07 | major | S1 | Phone type ramp; S3 removes 10 px chart text |
| V-08 | major | S1 | One outlined `Seg` |
| V-09 | major | S1, S4 | Switch 52×32; Hide rows toggle on row tap |
| V-10 | major | S1 | Snackbar position + width |
| V-11 | major | S1 | `.empty > .icon` scope |
| V-12 | major | S4 | Rule rows on `ListRow`, one centre line |
| V-13 | major | S5 | Auto-save; no doubled title |
| V-14 | major | S1, S3, S5 | Text colour rules; no-data rows gone; category words |
| V-15 | major | S1 | Settings is a nav destination; no selected top-bar action |
| V-16 | major | S4 | Name only in a field; top bar title ellipsizes |
| V-17 | major | S1, S4, S5 | `--btn-r` 20; create actions as FAB; other actions in TopBar |
| V-18 | major | S2 | Period arrows + Go to today as 3 equal top-bar actions |
| V-19 | major | S5 | One row anatomy, chevron last, ⋮ removed from rows |
| V-20 | major | S2 | Sheet title rows use the list-row layout |
| V-21 | major | S1, S5 | `SectionHeader`; duplicate "Account" removed |
| V-22 | major | S1 kit; S2 (legend, more, Today chip), S3 (timeline, week rows), S4 (day circles), S5 (swatches, rating chips, small fields) | 48 px hit everywhere |
| V-23 | major | S1, S4, S5 | `--field-h` 48, shorter placeholders |
| V-24 | major | S1 kit; S4 (Strict · Computers, Blocking), S5 (Devices, Categories) | Sized skeletons, reserved status area; CLS ≤ 0.01 |
| V-36 | major | S4 | One create action on empty Blocking |
| V-37 | major | S1 (web metrics), S6 (native Back arrow, dimmed chevrons, parity check) | Web shell matches native metrics |
| V-25, V-27 | minor | S1 | Hover in media query; touch-safe tooltips |
| V-26 | minor | S2 | Device menu becomes chips with ellipsis |
| V-28 | minor | S5 | Sign-in theme + insets |
| V-29, V-30, V-31, V-32 | minor | S1 | Tokens, spacing scale, nav metrics, sheet pattern |
| V-33 | minor | S1, S4 | Chip variants; adult chips leave the list |
| V-35 | minor | S1, S3 | Inset seg focus ring; roving tabindex in the timeline |
| V-40 | minor | S2 | "Go to today" top-bar action |
| V-34, V-38, V-39 | polish | S2/S5, S1, S4 | Device rows on their own line; one head height; Strict rows on the kit |

Deferred: none.

### Real-device checks added from the visual audit (owner, after S1 and S6)
1. Real `--sat`/`--sab` with gesture and 3-button navigation and a cutout: the snackbar and the FAB clear the nav, and the top bar clears the status bar.
2. No sticky hover after taps; no tooltip on long-press.
3. Keyboard open in sheets with fields (Websites, Schedule Wi-Fi, New category, the reset code): the field stays visible above the keyboard.
4. Web → native Strict → back: no header or margin jump.
5. Sign out in dark: no white flash.

## 9. Keeping desktop unchanged

- **Where phone code lives:** all phone layout goes in `phone.css` (media query or `.phone` class) and in components' `useNarrow()` branches. No desktop selector in `app.css`/`v2.css` changes, except the moves listed below.
- **Shared behaviour changes, intended on all widths:**
  - Apply-on-pick category (S2)
  - No Save in the category editor or device sheet (S5)
  - Confirm before removing a device (S5)
  - Band names (S5)
  - Tooltip touch fix and faint-text colour (S1)
  - Sign-in additions (S5)
  
  These are behaviour or copy, not layout.
- **Check per slice:** `shoot.py` at 1280 and 1440 for Dashboard (day/week/month), Blocking, Profile editor, Hide on YouTube, Strict, Partners, Settings (each section), Categories, Login. Diff before/after with `sheet.py`. Any pixel change outside the intended list is a blocker for that slice.
- Between 861 and 1000 px (narrow desktop windows) the existing desktop rules apply. The phone shell starts at ≤860 px, as it does today.

---

## 10. Owner questions (only what blocks)

1. **Q1 Password reset and sign-up codes.** Can the Supabase auth email templates include the 6-digit code (`{{ .Token }}`)? That's a dashboard setting, not a migration. Both variants are designed in S5 (A: code in the app; B: emailed link), so this doesn't block the build. The director picks the variant when the owner answers.

Assumptions taken (no answer needed unless you disagree):
- D2: the nav bar is hidden on sub-pages.
- Level names ("Habitual" …) leave the phone hero and appear only in the "How today is rated" sheet.
- Band names are renamed on every surface.
- Removing a device uses a confirm dialog, not a soft delete (no migration).
- New profiles start on, with "Nothing blocked yet".

### Owner answers (2026-12-09, director)
- **Email code: approved.** Change the Supabase sign-up and reset email templates to include a 6-digit code; the app gets a code field (S5). Use the code variant.
- **Defaults confirmed:** bottom bar hidden on sub-pages; the 7 rating words renamed everywhere (level names only inside the rating sheet); new profiles start On ("Nothing blocked yet"); confirm dialog before removing a device (no migration).

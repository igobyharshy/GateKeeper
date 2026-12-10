# Blocking on the phone: flow map

Phone = width ≤ 860 px (`useNarrow`). Two hosts: the Android app (WebView, `inPhoneApp()`), and a phone browser.
Mapped from the code at `28c4ec2` (`web/src/pages/Profiles.tsx` = the Blocking page, `ProfileEditor.tsx`, `Blocking.tsx` (helpers), `Distractions.tsx`, `components/RuleEditor.tsx`, `strict.tsx`, `App.tsx` nav bar).
The database guard `strict_guard_block_sets` (read-only check) allows, while Strict Mode is locked, only: inserts, adding block rules, and turning a profile on. Everything else (rename, reorder, turning off, removing a rule, any other config change, delete) is rejected.
"Locked" below = computers' Strict Mode locked (`useStrict().locked`). The phone's own Strict Mode is enforced natively on the phone; the web side only shows it.

| # | Group | Routes |
|---|---|---|
| G1 | Blocking page and the nav bar | `/blocking` |
| G2 | A profile and its rule groups | `/blocking/browser/:id` (+ group sheets) |
| G3 | New profile, delete, (archive: not there today) | `/blocking/browser/new`, profile ⋮ |
| G4 | Adult content | card on `/blocking` |
| G5 | Hide distractions | tiles on `/blocking`, `/blocking/hide/:site` |
| G6 | Strict Mode, web side | row on `/blocking`, `/blocking/strict`, `?d=`, unlock sheets, banners |

---

## G1. Blocking page (`/blocking`)

Top bar "Blocking", ⋮ (Import, Export all; only where file transfer works). Extended FAB "New profile" (only when there is at least one profile). Nav bar (4 tabs, Blocking selected: filled "block" glyph in the secondary-container pill).
Order: Strict Mode row → "Profiles" (rows) → "Adult content" (card) → "Hide distractions" (4 tiles).

Profile row: lead icon (tinted when on) · name · "23 rules · 30 min a day" or "… · Off" · Switch.

- **Happy:** glance at what's on → tap a row → the profile opens. Flip a switch → the profile turns on/off, list refreshes.
- **Happy:** tap FAB → a profile is created at once and opened (see G3).
- **Loading:** skeleton boxes of last-known heights until the first load (controls never move).
- **Empty:** "Nothing blocked yet" card with its own "New profile" button; FAB hidden.
- **Error (switch write fails):** snackbar with the raw server message; the switch stays as it was.
- **Locked:** turning a profile off fails → snackbar "Strict Mode is on. Unlock it to turn a profile off." The switch is not disabled up front (you only learn after tapping).
- **Long names:** ellipsis on one line. The sub-line loses the schedule first.
- **Many profiles (10+):** one long list, no grouping, no search; Adult and Hide sit far below.
- **Accidental taps:** a stray tap on a switch turns a profile off immediately (no undo). A stray FAB tap creates a profile (G3).
- **Long-press a row:** Android shows the focus/press state, then nothing happens (no selection, no menu).
- **Undo:** none for switches.
- **Nav bar:** Dashboard / Blocking / Partners / Settings; each selected state = filled icon in the pill. Blocking's filled glyph is a solid disc with a hairline slash cut out (reads as an inverted, heavy ball next to the others). Dots: Partners (needs you), Settings (blocking off on this phone).

## G2. A profile (`/blocking/browser/:id`)

Top bar: Back · **the name as an editable input** · on/off Switch · ⋮ (Export, Delete). Under it: "30 min a day, then blocked · every day" or "Off". Strict banner when locked/temporarily unlocked.
Sections: "Blocks" (one row per group that has rules, "Block something else" opens a picker sheet for the rest) · "When" (Schedule and limits) · "Exceptions" (Never block). Each row opens a sheet.

Rule groups: Websites, Keywords, YouTube channels, Reddit, Apps, Reels/Shorts and more (phone only), Advanced rules; plus Schedule and limits, Never block.

- **Rename:** tap the title, type, blur/Enter → saved; Esc restores. Empty → restored. Locked → input disabled.
- **Group sheet (Websites, Keywords, Channels, Reddit):** add field + Add → rule appears at the top. Duplicate → "Already here." Websites also has "Every website" (phones). Keywords also has "On your phone, look for them in" (Browsers, Social apps, Your apps, each expandable).
- **Rule rows:** an **always-visible checkbox** at the start, value, ✕ remove at the end. **Tap a row → edits inline** (field/op/value selects, "And also…", Done) – this stays exactly as is.
- **Select:** tick boxes (or Ctrl/Shift-click) → sticky bar "N selected · Select all · Move to… · Remove". Move to… menu: Move/Copy toggle, other profiles, New profile… (dialog asks a name).
- **Apps:** chosen apps (✕ each) + app chooser list.
- **Reels, Shorts and more:** chips per app; home feed "Block it / Open messages / Open my profile".
- **Advanced:** full rule builder (field, op, value, Add) + the same list.
- **Schedule and limits:** day letters, All day switch, From/To, allowance chips + stepper, Resets at, Count only active time, On phones (opens a day, only this profile's apps, Wi-Fi).
- **Never block:** full rule builder for exceptions.
- **Negative/edge:**
  - Long name: the title input shares the bar with the Switch and ⋮ → truncated to ~12 characters at 412 px.
  - Many rules (20+): a search box appears after 8; the sheet becomes long; checkbox column eats ~38 px of every row.
  - Error: a failed save shows a snackbar and the list returns to the last saved state.
  - Locked: rules can be added, not removed: ✕ hidden, Remove hidden, Move becomes Copy; Done-editing changes fail with "Strict Mode is on: things can be added, not taken out."
  - Profile gone (deleted elsewhere): "This profile is gone." with no way forward but Back.
  - Accidental remove: ✕ removes at once, **no undo**.
  - Accidental profile switch in the top bar: turns it off at once, no undo.
  - Delete: ⋮ → browser `confirm()` (not the app's dialog) → deleted → back to the list, "Profile deleted" (no undo).
  - Selection: no way in on touch except the tiny checkbox; there is no long-press.

## G3. New profile (`/blocking/browser/new`), delete, archive

- **Happy:** FAB → the row "New profile" (or "New profile 2"…) is **inserted at once**, the page opens with the name selected for typing.
- **Accidental tap:** a stray profile already exists. The only way out: ⋮ → Delete → confirm. If you just press Back, "New profile" stays in the list (blocks nothing, but is on).
- **Error:** insert fails → snackbar with server message, back to `/blocking`.
- **Locked:** creating is allowed (insert), but deleting the stray one is not → it's stuck until unlock.
- **Delete in use:** deleting an enabled profile with rules removes it everywhere at once; no undo, no "turn off instead".
- **Archive:** does not exist. Turning a profile off is the only way to keep it without it working.
- **From Move to… → New profile…:** a dialog asks a name, creates it with the picked rules, opens it.

## G4. Adult content (card on `/blocking`)

Card: shield icon · "Block adult sites and pages" · Switch. When on: two chips under it, "SafeSearch everywhere" and "No NSFW on Reddit" (tooltips on hover only, so on a phone the chips are unexplained).

- **Happy:** flip on → both extras on by default; tap a chip to turn one off.
- **Off:** chips hidden.
- **Locked:** the switch and on-chips are disabled with a lock icon; you can turn things on, not off.
- **Error:** snackbar "Couldn't save: …", value put back.
- **Edge:** chip label wraps at 360 px; meaning of the chips is only in hover tooltips (none on touch). The stacked chips look like a desktop filter bar.

## G5. Hide distractions (`/blocking` tiles, `/blocking/hide/:site`)

Tiles (YouTube, Instagram, Reddit, X): logo · name · "N hidden"/"Off"/"Nothing hidden" · Switch (disabled when nothing chosen).
Site page: top bar "Hide on YouTube" + master Switch · status line · grouped switches (sub-options indented, "Hidden with the feed", "Needs …"), phone icon where the phone does it too.

- **Happy:** tap tile → site page → flip options → saved at once, extension told.
- **Empty:** tile switch disabled with "Nothing hidden".
- **Locked:** on-switches disabled with a lock; can turn on, not off.
- **Error:** snackbar, value put back.
- **Unknown site in URL:** redirect to `/blocking`.

## G6. Strict Mode, web side

- **Row on Blocking:** "Strict Mode · Computers on · This phone off" style line, chevron. Looks the same as a plain list row; no call to start it when off.
- **`/blocking/strict`:** list of devices (This phone first, Computers and browsers, other phones), state pill. This phone → opens the native Strict screen (`/phone/strict`). Computers → `?d=pc` page with the hero (Turn on / Unlock / Turn off), methods, wait chips, PIN, typing, timer, partner, schedule.
- **Turn on:** confirm dialog → on.
- **Unlock:** method step (wait / PIN / typing / partner ask) → choose 15 / 30 min or off.
- **Banner on protected pages:** locked "Strict Mode is on · You can add, not remove. [Unlock]" or "Unlocked · locks again in N min [Lock now]".
- **Edge:** phone not reported; two phones with one name; timer method has no unlock.
- **Native (not in scope):** the phone's Strict screen and the block screen.

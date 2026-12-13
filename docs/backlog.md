# Backlog

## Partners (phone)

- **Remove the dead phone branches in `web/src/pages/Partners.tsx`** (`PartnersDesktop`: TopBar, Fab, scope Dialog; `JoinDesktop`: TopBar) now that phones use `pages/partners/`. Left in on purpose so the desktop diff is zero.
- **Optional migration M1 (identity)**: `share_list` returns `partner_id`, `_strict_asks_for` returns the share id. Lets people merge exactly and attach asks without matching names. Owner chose no migrations for now.
- **Optional migration M2 ("Tell them when something is blocked" switch)**: needs the server to honour a `blocks` scope flag (and `share_set_scope` to keep it). The switch and its copy are hidden until then.
- **Optional migration M3 (`share_restore`)**: exact Undo for stop sharing instead of the delayed call.
- **Android bridge**: add `share(text, url)` to `GatekeeperAndroid` (next to `haptic`) so Send link opens the system share sheet in the app (today it copies).
- **Their days card** on the person page is static; a live mini-day is its own task.

### From round 1 of the phone Partners page (fixes-r1.md, design 9.6)

- **M4 `share_today(p_id)`**: a read-only RPC (total, score, stars, masked by scope) so the person page's Their days card can show a live day. Today the card is a plain one-tap target and the list's Days button is the shortcut.
- **Android native share**: add `share(text, url)` to the `Bridge` in `Dashboard.kt` (`app/`, next to `haptic`). The web side already checks `window.GatekeeperAndroid.share`, so Copy and Send link come back on their own; until then the app shows one Copy link button.
- **Kit buttons are 40 px on phones** (`--btn-h` in `tokens.css`, `.btn` in `phone.css`). Partners overrides it to 44 px under `.pp-root`, `.pp-page` and `.pp-sheet`; the other pages still have 40 px visible buttons (a 48 px hit area through `::before`). App-wide decision for the owner.
- **Kit ✕ on phone sheets**: Partners shows a ✕ on all four of its sheets (override in `partners-phone.css`); whether the kit should do this for every phone sheet is an app-wide choice.
- **Add the other direction from a person's page** (U6): a person who only sees you cannot be asked from their page. Product addition; needs a design.
- **Stop shows as done during the 8 s Undo window** (U12): standard Undo pattern; the exact fix is migration M3 (`share_restore`) above.
- **Focus order**: the Add button comes after the navigation bar in the DOM (U14); wording "shares theirs" on the row (U14). Polish.
- **Polish from visual QA**: orphan words (V4), name shown twice on the person page (V5, same as the prototype), the "Ask to see their days" icon is heavier than its neighbours (V7), content max-width around 480 px on 600 px wide screens (V8).
- **Asks and blocks without a partner id**: with M1 the name-only card for an ask nobody matches would not be needed any more (the ask would carry the share id).

## Dashboard (phone), round 2

Left over from the two polish rounds of `docs/work/dashboard-r2/` (PR `dashboard-r2`).

- **The current hero wraps badly at 130% text and in the worst case at 360 px** (device times run onto a second line, the big number crowds the stars). Not patched: F-008 replaces this card with the chosen variation.
- **"· so far" starts its line with a dot** in the current hero when it wraps (E6). Goes away with F-008.
- **Timeline lanes have no names** for screen readers (T3): each lane should say its device.
- **Level names** (C14: "Habitual", "Brain rot"…) are still the old wording; a copy pass on its own.
- **Kit `Seg` has no accessible name**: give it an `aria-label` prop (used by the hero swap, the app detail variation 2, Where's Apps/Categories).
- **Week list label for a run of empty weeks** reads "Oct 1 – 4 – Oct 19 – 25"; should say "Oct 1 – 25".
- **Hero variation 1 keeps a blank row with only two devices; variation 2's Rating view has an empty fourth cell.** Both are the fixed height that keeps controls still. Revisit once one is chosen.
- **App detail, 30-day strip**: one bar is 10 px wide, below 44 px. You scrub the strip and tap the 48 px Open button instead; arrow keys work too. Check it on a phone.

## Blocking round 3 (after the two polish rounds)

- **Hide distractions, real numbers**: the phone page has no "last week" times yet. They need the phone's per-screen breakdown (InApp sections: Shorts, Reels, Explore, stories, comments, feed); show nothing where there is no number.
- **Quick Strict "Computers and browsers" and "other phones"** need the database change in `docs/work/blocking-r3/quick-strict-migration.md` (parts 1-5, and part 6 for other phones). Until then Quick Strict locks this phone only, and the "Where" choice isn't shown.
- **Quick Strict after a restart with the clock moved ahead** can end early: across a restart only the wall clock is known.
- **CI artifact storage is full** (96 artifacts, about 2.2 GB): the upload step now continues, so releases publish, but Roborazzi images can't be downloaded from pull-request runs until old artifacts are deleted or expire. Main publishes them to the `screenshots` release and the `ci-screenshots` branch.

## Strict Mode enforcement (branch strict-enforcement) leftovers

- **Devices page shifts on load** (CLS 0.087 at 360–600 px): the same on `main` and with nothing locked, so not from this work. Reserve the list's height before devices load.
- **Categories banner line repeats the title** ("Strict Mode is on" / "Categories can't change while Strict Mode is on."): could be "Categories stay as they are."
- **Disabled controls drop out of the tab order**: screen readers still read them (with the reason), keyboard users skip them. If that matters, switch to aria-disabled and refuse the click instead.
- **Allow-only switched on elsewhere waits for the unlock** on a locked phone (mode changes are held either way; see the decision list in docs/work/strict-enforcement/report.md).
- **Two different hours and two different day sets** merged on a locked phone block the union of both (a little more than either), until the unlock.
- **The phone's lock reaches the dashboard's device list** only on its next report (2 s after a Strict change with the app open, else at the next sync, about 10 min).

## When you're blocked (branch `anchors`) leftovers

Left over after the two critique rounds in `docs/work/anchors/self-critique.md` (PR #26).

- **App icon fallback on the block screen** (F7): when an app's icon can't load, the native Instead card shows an empty circle. It should show a first-letter mark, as the web pages do. Seen only in Robolectric, since an app that isn't installed is never shown.
- **Pause screen buttons** (F8): "Never mind" is a little wider than "Continue in 10" on the profile-edit pause. This predates the work, and `PauseScreen.tsx` is a collision file.
- **Very small phones**: with Quick Strict and What's going on? both on, the Instead card shows only its top until you scroll (the bottom fade says there's more). A two-column feelings row, or feelings shown after the card, needs a design.
- **The Dashboard card** `web/src/anchors/AnchorWeekCard.tsx` is built but not placed, because Dashboard pages were out of scope. Embed it as `<AnchorWeekCard />` (from `web/src/anchors/AnchorWeekCard`; it links to the journal itself) in the phone Dashboard's card list. It renders nothing outside the Android app.
- **The extension and Windows block pages** could show the same card later. They need the plan synced or kept per device, which in turn needs a migration (see `docs/work/anchors/db-options.md`).

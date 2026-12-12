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

## Strict Mode enforcement (branch strict-enforcement) leftovers

- **Devices page shifts on load** (CLS 0.087 at 360–600 px): the same on `main` and with nothing locked, so not from this work. Reserve the list's height before devices load.
- **Categories banner line repeats the title** ("Strict Mode is on" / "Categories can't change while Strict Mode is on."): could be "Categories stay as they are."
- **Disabled controls drop out of the tab order**: screen readers still read them (with the reason), keyboard users skip them. If that matters, switch to aria-disabled and refuse the click instead.
- **Allow-only switched on elsewhere waits for the unlock** on a locked phone (mode changes are held either way; see the decision list in docs/work/strict-enforcement/report.md).
- **Two different hours and two different day sets** merged on a locked phone block the union of both (a little more than either), until the unlock.
- **The phone's lock reaches the dashboard's device list** only on its next report (2 s after a Strict change with the app open, else at the next sync, about 10 min).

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

## Phone dashboard round 2

- **Desktop jump-back chip** still says "Last 7 days" or "This month" (the phone says "Today" everywhere). Left so the desktop stays unchanged; align it when the desktop Dashboard is next touched.
- **Hero 2 (switch in the card)** stays at 8.5: one half of the card is always hidden behind the switch. Only matters if it is the chosen variation.
- **App detail 2 (switch)** stays at 8.5 for the same reason.
- **App detail limits are fake on the dev pages** (`web/src/dev/dashboard/fake.ts`). The chosen variation needs the real profile limit and block count wired in when it is built.
- **Floating timer row**: the app detail keeps a marked place for it; the feature itself is not built.
- **Sessions** are pieces less than 90 s apart, joined (see `shape.md`). Revisit if the owner wants a different gap.

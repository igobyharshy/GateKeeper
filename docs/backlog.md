# Backlog

## Partners (phone)

- **Remove the dead phone branches in `web/src/pages/Partners.tsx`** (`PartnersDesktop`: TopBar, Fab, scope Dialog; `JoinDesktop`: TopBar) now that phones use `pages/partners/`. Left in on purpose so the desktop diff is zero.
- **Optional migration M1 (identity)**: `share_list` returns `partner_id`, `_strict_asks_for` returns the share id. Lets people merge exactly and attach asks without matching names. Owner chose no migrations for now.
- **Optional migration M2 ("Tell them when something is blocked" switch)**: needs the server to honour a `blocks` scope flag (and `share_set_scope` to keep it). The switch and its copy are hidden until then.
- **Optional migration M3 (`share_restore`)**: exact Undo for stop sharing instead of the delayed call.
- **`phone.css` sheet handle/title shrink bug**: fixed locally under `.pp-sheet` in `partners-phone.css`; fix it in the kit's sheet styles.
- **Android bridge**: add `share(text, url)` to `GatekeeperAndroid` (next to `haptic`) so Send link opens the system share sheet in the app (today it copies).
- **Their days card** on the person page is static; a live mini-day is its own task.

# Settings on the phone: flow map

Phone = width ≤ 860 px (`useNarrow`). Two hosts: the Android app (WebView, `inPhoneApp()` true, "This phone" shows) and a phone browser (no "This phone").
Mapped from the code on `main` at 2d025e5 (`web/src/pages/Settings.tsx`, `web/src/pages/Categories.tsx`, `web/src/components/RuleEditor.tsx`).
Strict Mode "locked" (`useStrict().locked`) changes several flows; it is listed as an edge path wherever it applies.

Groups used for screenshots and critique:

| # | Group | Routes |
|---|---|---|
| G1 | Settings home and This phone | `/settings`, `/settings/phone` |
| G2 | General, Appearance, Account | `/settings/general`, `/settings/appearance`, `/settings/account` |
| G3 | Devices | `/settings/devices` (+ device sheet) |
| G4 | Tracking | `/settings/tracking` (+ app picker sheet) |
| G5 | Notifications | `/settings/notifications` |
| G6 | Categories | `/categories`, `/categories/:id`, `/categories/new`, `/categories/__uncategorized__`, `/settings/categories` (redirect) |

---

## G1. Settings home (`/settings`)

Top bar "Settings" (no Back, top-level, nav bar visible). One row per section with a one-line summary:

| Row | Summary line | Opens |
|---|---|---|
| This phone (app only) | "N permissions left" or "Permissions, block screen, browsers" | `/settings/phone` |
| General | "Day starts 4:00 AM · <name>" | `/settings/general` |
| Devices | "N devices" | `/settings/devices` |
| Tracking | "Calls · private tabs · N PC apps" | `/settings/tracking` |
| Notifications | "Partners' blocks: Phone too" | `/settings/notifications` |
| Categories | "N categories" | `/categories` |
| Appearance | "Light · Purple" | `/settings/appearance` |
| Account | email | `/settings/account` |

- Happy: tap a row → the section page slides in; Back returns.
- Loading: until the first load answers, the data rows keep their line but leave the summary blank (no "0 devices").
- Edge: nav-bar Settings dot when the phone reports blocking off (`blockingOff`); nothing on the Settings page itself says which row needs you.
- Edge: no name set → General shows only the day start. Long email → ellipsis.
- Edge: old links `/settings/strict` and `/settings/protection` redirect to Blocking › Strict Mode; `/settings/categories` → `/categories`.
- Edge: unknown section (`/settings/xyz`) shows the index.

## G1. This phone (`/settings/phone`, Android app only)

Rows that open the phone's own native screens (`openPhone`):
- Permissions → `/phone/setup`. Sub: "N left" or "All set".
- Block screen → `/phone/block-screen`. Sub: "Close after N s" (N = 0 shows "Close after 0 s").
- Browsers → `/phone/browsers`. Sub: "N supported".
- Version: not tappable, "Build N" or "—".

- Negative: permissions missing (blocking is off): only the sub-line count says so; no warning colour or "Fix" call to action.
- Edge: opened in a phone browser (not the app) by URL: the section isn't in the list, the page falls back to the index.
- Edge: `openPhone` returns false (old app) → the tap does nothing, no feedback.

## G2. General (`/settings/general`)

Card "Your day":
- Day starts at: native `<input type=time>`. Changes save on every change (auto-save). Sub: "Late nights count toward the day before".
- Your name: text field, saves on blur; empty → null.

- Happy: pick 4:00 AM → saved instantly. Type a name, leave the field → saved.
- Negative: save fails (offline) → no error shown; the value looks saved but isn't (store updates optimistically, `saveSettings` ignores the error).
- Edge: name cleared → saved as null; the home row drops it.
- Edge: very long name → field scrolls; the home summary ellipsises.
- Edge: name field uses `defaultValue`: if settings arrive after first render, the field stays empty (uncontrolled) until remount.
- Edge: time input cleared (some browsers allow empty) → saves 0:00 (midnight).
- Unclear: what "Your name" is used for (partners see it) isn't said.

## G2. Appearance (`/settings/appearance`)

- Theme: Light / Dark / System big segmented buttons; saves instantly.
- Colour: 12 accent swatches (radio group); saves instantly; preview colours follow the current theme.
- Edge: in the Android app, native Settings can also set the theme (`gkSetAppearance`); both stay in sync.
- Edge: System + device in dark → swatches show dark variants.

## G2. Account (`/settings/account`)

- Shows the email, "Signed in on this device", Sign out (outlined button).
- Happy: Sign out → signs out immediately (no confirm) → Login page.
- Negative: Strict Mode locked → Sign out disabled, line explains.
- Edge: long email → wraps/ellipsis inside a row with a large button beside it.
- Missing: no way to see which account the partner sees (name), no delete-account path (out of scope).

## G3. Devices (`/settings/devices`)

Card "Your devices": each computer, then its browsers indented ("Vivaldi on Home PC"), each with icon, name, "platform · version · Synced N min ago", and an edit (pencil) icon button.
Then "Add a device": 4 download cards (Android, Windows, Chrome-family, Firefox), each with a download link.

Flows:
- Rename: tap pencil → sheet "Device": Name field, (browsers) "Runs on" select + explanation, warning text, actions Remove / Cancel / Save → Save writes and closes. **Save button.**
- Link a browser to a computer: in the same sheet, "Runs on" select → Save.
- Remove: Remove (in the sheet) → deletes the device **and its history immediately, no confirm**; snackbar "Device removed with its history".
- Add a device: tap a download link → file download (APK / exe / zip / xpi).

Negative and edge:
- Empty: no devices → "Nothing connected yet." then the download cards.
- Loading: skeleton of the last height.
- Rename to empty → keeps the old name silently.
- Save fails → no error (the update result isn't checked).
- Remove fails → snackbar with the server error.
- Strict Mode locked → Remove disabled (title tooltip only, invisible on touch).
- Device never synced → "Never synced". Old device (9 d) → "Synced 9 d ago" with no hint it may be gone.
- Browser whose computer was removed → shows as a top-level row.
- Removing a computer that browsers run on → browsers stay (become top-level).
- Removing the phone you're on → it re-registers on next sync (not explained).
- Long device names → the row wraps; the pencil stays.
- Downloads in a phone: Windows / Chrome downloads on a phone are useless; all 4 show at equal weight; the Chrome card explains "Load unpacked with Developer mode on" (jargon).

## G4. Tracking (`/settings/tracking`)

Card "Phones": four switch rows (whole row is a label):
- Calls (on by default), Playing in the background (on), Inside apps (on), Private tabs (off). Each saves instantly.

Card "Count in the background" (only if a Windows device exists):
- List of PC apps with Visible / Running mini segmented control and a remove ✕.
- "Add a PC app" → sheet (AppPicker: searchable list of PC apps from the last 2 weeks) → pick → added as "Visible", sheet closes.

Negative and edge:
- No PC → the section is hidden entirely (no hint it exists).
- No background apps → "Only the window in front counts."
- Picker: no PC apps seen in 2 weeks → empty list; search with no match.
- Remove an app → instant, no undo.
- Mini-seg tips are hover tooltips (`data-tip`): invisible on a phone, so "Visible" vs "Running" is unexplained there.
- "Private tabs" sits under "Phones" but is about browsers (any device).
- Save fails → no feedback.
- Long app names / exe names → ellipsis? (`.text` has no ellipsis rule on phones; long exe wraps).

## G5. Notifications (`/settings/notifications`)

Card "From partners":
- "A partner hits a block": Off / In Gatekeeper / Phone too (segmented). Default Phone too.
- "A partner asks to unlock Strict Mode": In Gatekeeper / Phone too (no Off: they're waiting).
- Saves instantly.

Negative and edge:
- No partners at all → both rows still show (they do nothing yet); no hint.
- Phone browser (not the app) → "Phone too" still offered; it means the Android app's notifications.
- 3-segment control with long labels on a 360 px phone → labels wrap or squeeze under the text.
- Long sub-lines ("What they tried and when. Listed in Partners; on your phone, a notification") over-explain.

## G6. Categories

### List (`/categories`)
Top bar "Categories", Back → Settings, + action "New category" (disabled when locked).
Card: header "Last 7 days", then the tree: drag grip · expand chevron · colour square · name · rating word (coloured) · time last 7 days. Sub-categories indented 18 px per level. Last row "Not sorted" with its rating and time.
Card "Test": a field "An app, site or title"; the winning category (path), the rule that matched and the rating chip.

- Happy: tap a category → its page. Tap Not sorted → the uncategorized page. Tap + → New category.
- Expand/collapse a parent: tap the chevron (20 px target).
- Reorder: HTML5 drag-and-drop on the grip among siblings → saves positions; **does not work on touch** (no touch DnD), so reordering is impossible on a phone.
- Move into another parent: only from the editor's "Inside" select.
- Loading: skeleton of remembered row count.
- Empty: no categories → only "Not sorted" shows; no hint what categories are or a way to start from suggestions.
- Many categories / deep nesting → long list; indentation squeezes names.
- Long names → ellipsis.
- Strict locked → + disabled; banner at top.
- Tester: empty → no result; match → path + rule + rating chip; no match → "Not sorted"; conflicting rules → shows only the winner, not that others also matched.

### Category page (`/categories/:id`) and New (`/categories/new`)
Top bar = the category name (or "New category"), Back → list.
One card: title row (name, trash icon, **Save** button), Name field, "Inside" select (None / any other category except itself and its descendants), Colour swatches (12), rating ("How do you feel about this time?" 7 named steps; inherits from parent when unset; "Same as its parent" text button for sub-categories), Rules (RuleList), "Last 7 days" preview of what matches with the draft rules.

- Create: + → New category (name autofocused, defaults: rating Neutral, blue colour, top level) → fill → **Save** → navigates to its page, snackbar "Saved".
- Edit: change anything → nothing saved until **Save**; Back loses changes silently.
- Rate: tap a step → draft only until Save. Sub-category: rating shows the parent's as "inherited" until you pick; "Same as its parent" resets.
- Sub-category: choose "Inside" → becomes a child (position = end of new siblings only for new; an edited category keeps its old position number).
- Rules: add bar (field select · operator select · value · Add). Duplicate → "Already in the list." Invalid regex → error, Add disabled. Tap a rule → inline edit (field/op/value, AND conditions, Done). ✕ removes. Selection (Ctrl/Shift-click, checkbox) and bulk Remove; search when >8 rules.
- Move a rule to another category: **not possible here** (RuleList supports a bulk "Move to…" but Categories doesn't pass one); you must delete and re-add.
- Preview: matching apps/sites/channels with time; expandable for YouTube/Reddit/X; "and N more"; "Nothing matches yet."
- Delete: trash → **browser `confirm()`** "Delete X and everything inside it?" → deletes (children cascade) → snackbar "X deleted" → list. No undo.

Negative and edge:
- Empty name on Save → saved as "Untitled".
- Save error → snackbar with the server message.
- Category deleted elsewhere → "This category isn't there any more."
- Rule conflicts: the same site in two categories → the most specific rule wins, then the deeper category, then the earlier one. Nothing warns you when a rule you add is already in another category, or that it will never win.
- Duplicate rule within a category → blocked ("Already in the list.").
- A rule with only spaces → dropped on Save. AND condition left empty → dropped.
- Deleting a category that is in use: its time becomes Not sorted (or the parent's rules if they match); sub-categories are deleted too. Blocking profiles don't reference categories (no breakage), but past reports recolour.
- Long name → title bar ellipsis; the card title repeats the name.
- Locked: trash hidden, Save disabled (lock icon) — so on a locked phone you can't even add a rule, although Strict Mode says "You can add, not remove".
- Rules UI on a phone: the add bar is two selects + a full-width field + full-width button; selection hints talk about Ctrl-click (desktop words).
- New category from Not sorted: "Add to… › New category…" opens New with the name and first rule filled in.

### Not sorted (`/categories/__uncategorized__`)
Card: title "Not sorted", rating picker (saves instantly), "Last 7 days" list of unsorted apps/sites (and YouTube channels inside sorted sites), each with an "Add to…" native select (every category + "New category…").

- Happy: pick a category in "Add to…" → adds an exact rule (site is / app is / channel is) → snackbar "X → Category" → the row disappears.
- Everything sorted → "Everything is sorted."
- Many items → first 40 (+25 channels each, "and N more channels").
- Locked → Add to… disabled (though adding is allowed in Strict Mode).
- Error → snackbar.
- No undo for an assignment.

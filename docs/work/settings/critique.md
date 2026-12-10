# Settings on the phone: critique

One `/impeccable critique` run per group, each given the brief below, then the group's flows (`flows.md`), then its contact sheet (412 px, Android app mode, from `tools/screens/settings_flows.py` + `contact.py`).
Flows were judged first (steps, order, dead ends, feedback, copy), visuals second. Only real problems are listed, ranked, at most 12 per group.

Run notes, the same for all six runs:
- `⚠️ DEGRADED: single-context (the owner's rules forbid subagents, so Assessments A and B ran in this session, A first)`.
- Assessment B: `impeccable detect --json` on `Settings.tsx`, `Categories.tsx`, `RuleEditor.tsx`: 0 findings (it checks markup patterns, not layout or flows). No browser overlay (no live-server host allowed); evidence instead from the 45 flow screenshots and a tap-target measurement script (Playwright, 412 px).
- Database checked read-only: `strict_guard_categories` rejects **every** insert, update and delete on categories while Strict Mode is locked; `strict_guard_devices` rejects device deletes only; settings only guard `strict` and turning distractions off.
- Snapshots not written to `.impeccable/critique/` (this file is the record). Questions skipped: the owner's message fixes the next steps.

Severity: P0 loses data or breaks a rule outright, P1 blocks or misleads a main task, P2 friction or rule bend, P3 polish.

---

## G1. Settings home and This phone

**Brief**
- Purpose: the one place to find every setting on this phone, and see at a glance what's set.
- The person: the owner, now and then, looking for one thing (change the day start, fix a permission, add a category), often in a hurry; occasionally because the nav bar's dot says something's wrong.
- Key flows: (1) find a setting → open its page → back. (2) Blocking stopped working → see why → fix the permission on the phone's own screen. (3) Glance at what's set without opening anything. Negative: loading, blocking off, old app that can't open native screens, phone browser without the app.
- Rules: names say what things are; no duplicated settings; don't over-explain; controls never move when data loads; 48 px rows; edge-to-edge phone layout.

**Heuristics** (H1 status 2 · H2 match 2 · H3 control 3 · H4 consistency 3 · H5 error prevention 3 · H6 recognition 2 · H7 efficiency 3 · H8 minimalist 3 · H9 recovery 1 · H10 help 3) = **25/40**, cognitive load: moderate (8 options in one flat list).

**Problems, ranked**
1. **P1 · Blocking off is invisible here.** The nav bar shows a red dot, but on the Settings page "This phone" says "2 permissions left" in the same grey as everything else. Someone sent here by the dot can't see what's wrong. → Make the row speak in the error colour: "Blocking is off · 2 permissions to allow", and open This phone with a banner and one "Allow" action.
2. **P1 · Dead taps on old apps.** `openPhone` returns false on apps that can't open the native screen; the tap does nothing, no feedback (H9 = 1). → Snackbar "Update the Gatekeeper app to open this".
3. **P2 · One flat list of 8.** Categories, a main tool, sits between Notifications and Appearance; nothing is grouped. → Three short groups: this phone; your time (Day, Categories, Tracking); devices and people (Devices, Notifications); then You (Appearance, Account).
4. **P2 · "General" says nothing.** It holds the day start and your name. → Rename to "Your day" (day start only) and move the name to Account, where identity lives.
5. **P2 · Summary lines read wrong.** Tracking says "Calls" (reads like one setting, not "calls are counted"); Notifications says "Partners' blocks: Phone too". → "Calls, background play, inside apps" listing what's counted; "Partner blocks: notification".
6. **P2 · "Version" looks tappable.** It's a disabled button styled like the rows that open screens. → Plain row, version as trailing text, no chevron space.
7. **P3 · "Close after 0 s"** reads like a bug when the block screen doesn't auto-close. → Leave the number out when it is 0 ("Block screen").

---

## G2. General (Your day), Appearance, Account

**Brief**
- Purpose: set when your day starts, what you're called, how the app looks, and which account you're in.
- The person: the owner, rarely: on first set-up, after a late-night pattern change, or to sign out on a shared phone.
- Key flows: (1) change the day start → it's saved → reports regroup. (2) set or change your name → partners see it. (3) pick theme and colour → the app changes at once. (4) sign out → login page. Negative: offline save, empty name, long name, Strict Mode locked (sign out off).
- Rules: auto-save, no Save buttons; names say what things are; don't over-explain; 44 px targets; no duplicated settings.

**Heuristics** (H1 1 · H2 3 · H3 2 · H4 3 · H5 2 · H6 3 · H7 3 · H8 3 · H9 1 · H10 2) = **23/40**, cognitive load: low.

**Problems, ranked**
1. **P0 · The name can be lost.** The name field is uncontrolled (`defaultValue`) and saves only on blur. If settings arrive after the page opens the field shows empty, and Back on Android unmounts without a blur, so a typed name is dropped. → Controlled field, saved as you type (debounced) and when the page closes.
2. **P1 · Saves fail silently.** `saveSettings` never reports an error; offline, every change looks saved and isn't (H1, H9). → Report failures with a snackbar "Couldn't save. Check your connection." and put the value back.
3. **P2 · Nobody says who sees your name.** → Sub-line "Partners see this name".
4. **P2 · Card titles repeat the page.** The Account page has a card titled "Account"; General has "Your day" as the only card. → No card titles when the page holds one group.
5. **P2 · Day start row wraps to three lines** beside a boxed time input. → One row: "Day starts at" / "Late nights count toward the day before", trailing the time; the row opens the time picker.
6. **P2 · Sign out has no confirm** on a phone where signing out stops syncing this device's time and blocking rules. → Confirm: "Sign out on this phone? Time here stops syncing until you sign in again."
7. **P3 · Theme is also in the Android app's own settings** (duplicated setting). Native screen is out of scope here; noted only.

---

## G3. Devices

**Brief**
- Purpose: see every phone, computer and browser on the account, rename or remove one, and get Gatekeeper on another.
- The person: the owner, now and then: after installing on a new device, when a report shows a strange device name, or cleaning up an old one.
- Key flows: (1) check each device synced recently. (2) rename a device. (3) say which computer a browser runs on (so time isn't counted twice). (4) remove an old device. (5) add a device (download). Negative: no devices, never synced, gone quiet for days, long names, Strict Mode locked (remove blocked by the database), save fails, removing a computer with browsers.
- Rules: no Save buttons; no needless pop-ups; never delete data without saying what's lost; sheets open where you tap; 44 px targets; no jargon.

**Heuristics** (H1 2 · H2 2 · H3 1 · H4 2 · H5 0 · H6 3 · H7 3 · H8 2 · H9 1 · H10 2) = **18/40**, cognitive load: moderate.

**Problems, ranked**
1. **P0 · Remove deletes a device's whole history with one tap and no confirm**, next to Cancel. → Confirm that names the loss: "Remove Pixel 9a? Its history is deleted from your account. This can't be undone."
2. **P1 · The device sheet has a Save button** (against the rule), and Cancel throws away a rename. → Name and "Runs on" save as you change them; the sheet just closes.
3. **P1 · Save errors are ignored** (`update` result unchecked). → Snackbar on failure, keep the old value.
4. **P2 · Only the 40 px pencil opens a device**; the row itself is dead, and the pencil suggests "rename" only. → The whole row opens the device sheet.
5. **P2 · "Add a device" outweighs the devices.** Four tall cards, the same on a phone as on a PC; Windows and extension downloads are useless on a phone. → One compact list of four rows with a download action each; the app for this platform first.
6. **P2 · Jargon:** "Unzip, then Load unpacked with Developer mode on"; "Runs on" plus a 3-line paragraph in the sheet. → Card line "Site time and blocking" for every browser; the install steps belong to the download, not the list; in the sheet: "Runs on" + one line "So its time isn't counted twice".
7. **P2 · A device that has gone quiet looks like the rest.** "Synced 9 d ago" in the same grey. → Same line, but in the error colour after 3 days: "Not synced for 9 days".
8. **P2 · Locked state only explained in a hover tooltip** (`title`), invisible on touch. → Line in the sheet: "Strict Mode is on, so devices can't be removed".
9. **P3 · Version numbers on every row** ("Windows 11 · 8.0.0") are noise in the list. → Platform and sync time in the list; version in the sheet.

---

## G4. Tracking

**Brief**
- Purpose: decide what counts as screen time beyond the app in front.
- The person: the owner, rarely, when a number looks too high or too low (calls, music, a game in the tray).
- Key flows: (1) turn a kind of tracking on or off. (2) add a PC app to count in the background and say when (visible / running). (3) change or remove one. Negative: no PC (section hidden), nothing added, picker with no apps or no match, remove by mistake, save fails.
- Rules: auto-save; no hidden gestures or hover-only help; don't over-explain; 44 px targets; trustworthy usage (every minute counted once).

**Heuristics** (H1 2 · H2 2 · H3 2 · H4 3 · H5 3 · H6 2 · H7 3 · H8 2 · H9 1 · H10 1) = **21/40**, cognitive load: moderate.

**Problems, ranked**
1. **P1 · "Visible" vs "Running" is only explained in hover tooltips**, which never show on touch (H10 = 1). → Each choice says what it means in words on the phone.
2. **P2 · "Private tabs" sits under "Phones"** but applies to browsers everywhere. → Groups by where: "Phones" (calls, background play, inside apps), "Browsers" (private tabs), "Computers" (background apps).
3. **P2 · Sub-lines run to three lines** ("Each reel, Short, video and post in Instagram, YouTube, Reddit, X and Pinterest. Never messages."). → One line each.
4. **P2 · Background app rows are crowded:** icon, name, exe name, a two-part control and ✕ in 380 px. → Row = app + "Counts while visible"; tapping it opens a sheet with the two choices (with their meaning) and Remove.
5. **P2 · Remove is instant with no undo.** → Snackbar "Spotify removed" with Undo.
6. **P2 · Switch targets** are the whole row (good), but the add button and switches measure 40 / 32 px high on their own. → Kept inside 48 px rows (ListRow).
7. **P3 · Save failures are silent** (shared with G2).

---

## G5. Notifications

**Brief**
- Purpose: choose how you hear about partners: when they hit a block, and when they ask you to unlock their Strict Mode.
- The person: an owner who has partners, once at set-up, or when notifications get too noisy.
- Key flows: (1) set partner blocks to off / in the app / notification. (2) set unlock requests to in the app / notification (never off: someone is waiting). Negative: no partners yet, phone browser (no Android notifications there).
- Rules: names say what things are; don't over-explain; 44 px targets; never shaming or watching over.

**Heuristics** (H1 3 · H2 2 · H3 3 · H4 3 · H5 3 · H6 3 · H7 3 · H8 2 · H9 3 · H10 2) = **27/40**, cognitive load: low.

**Problems, ranked**
1. **P2 · Option names are unclear on a phone.** "Phone too" when you are on the phone; "In Gatekeeper" when you are in Gatekeeper. → "Off · In the app · Notification".
2. **P2 · Sub-lines over-explain and mix places:** "What they tried and when. Listed in Partners; on your phone, a notification". → "What they tried and when"; second row "They're waiting for your answer" (which also explains why there's no Off).
3. **P2 · Segments are 38 px high** and hug their text, so the two rows' controls don't line up. → Full-width segmented buttons, 48 px hit area.
4. **P3 · Card title "From partners"** repeats what both rows already say. → Drop it.

---

## G6. Categories

**Brief**
- Purpose: sort apps, sites and channels into named groups and rate how each group's time feels, so reports and stars mean something.
- The person: the owner. First set-up (a burst of sorting), then small top-ups when "Not sorted" grows or a report puts something in the wrong place; sometimes in a weak moment, re-rating something honestly.
- Key flows: (1) sort what's Not sorted: pick an item → put it in a category (or a new one). (2) create a category: name, rate, add rules, maybe put it inside another. (3) fix a wrong placement: find why something landed where it did → move the rule. (4) tidy: rename, re-rate, reorder, nest, delete. Negative: nothing yet, nothing matching, duplicate rule, the same thing in two categories (conflict), invalid regex, deleting a category with sub-categories or time in it, long names, Strict Mode locked (the database rejects every category change), save fails.
- Rules: no Save buttons (auto-save); new things open ready to use; controls never move; no hidden gestures; sheets open where you tap; 44 px targets; names say what things are, no jargon; usage must be trustworthy (overlaps take the lowest rating, every minute once).

**Heuristics** (H1 2 · H2 2 · H3 1 · H4 2 · H5 1 · H6 2 · H7 1 · H8 2 · H9 2 · H10 2) = **17/40**, cognitive load: high (rule bar: 4 controls; editor: 6 sections on one card; Not sorted: native selects with 9+ options per row).

**Problems, ranked**
1. **P0 · Save button, and Back silently drops every change.** Rate a category, add two rules, press Back: all gone. → Every change saves on its own (name debounced, the rest at once), with a quiet "Saved" only on failure-free first save of a new category.
2. **P0 · Delete uses the browser's `confirm()`** (unstyled, "this page says…"), cascades into sub-categories, and has no undo. → Kit Confirm that names what goes: "Delete Video and 1 category inside it? Their time goes back to Not sorted." and a snackbar with Undo that restores them.
3. **P1 · Reordering is impossible on a phone.** The list uses HTML drag-and-drop, which touch doesn't fire; the grip icon promises it anyway. → A visible reorder mode (top bar action) with Move up / Move down per row, or Move up/down in the category's menu.
4. **P1 · Not sorted is unusable at 412 px.** Each row's native "Add to…" select takes 174 px and squeezes the item to one letter ("F…"). → Rows show the full name and time; tapping one opens a sheet (where you tapped) listing categories, plus "New category".
5. **P1 · Conflicts are invisible.** Adding "Site contains youtube.com" to Design when Video already has it says nothing; the tester only shows the winner. → When a new rule is already in another category, say so under the add bar with a "Move it here" action; the tester lists the other matches as "Also matches".
6. **P1 · Rules can't be moved between categories** (RuleList supports it; Categories never passes it). → "Move to…" for a rule.
7. **P1 · Strict Mode copy lies here.** The banner says "You can add, not remove", but the database rejects every category change while locked, and the editor only greys Save. → On Categories, locked means read-only: every control disabled, banner line "Categories can't change while Strict Mode is on".
8. **P2 · The rule bar is desktop-shaped.** Two selects ("Anything" "contains") + field + full-width button, "matches regex" in the list, selection hints about Ctrl-click and Shift-click. → One row: what kind (App / Site / Title / Anything…) and the value; "is / contains / starts with / regex" moves into the rule's own edit view; no keyboard-only hints on phones.
9. **P2 · The name appears three times** (top bar, card title, Name field) and the long name wraps into the card head with the trash and Save. → Top bar shows the name; the Name field is first; delete moves to the top bar menu.
10. **P2 · Targets under 44 px:** colour swatches 28 px, rating chips 32 px, the expand chevron 20 px. → 48 px hit areas (visuals can stay smaller).
11. **P2 · Colour and rating compete.** Each row has a colour square and a rating word; the editor shows 12 swatches above the rating, which is what matters. → Rating first; colour moves below the rules as a compact row.
12. **P2 · Empty list gives no start.** Only "Not sorted 79h 51m" shows. → "No categories yet" with a "New category" button and the Not sorted row under it.

What the critique liked across groups (keep): the Settings home summaries keep their line while loading (nothing jumps); whole-row switch targets in Tracking; the Not sorted → "New category…" hand-over that pre-fills name and rule; the live "Last 7 days" preview of what a category catches; the tester that says *why* something matched.

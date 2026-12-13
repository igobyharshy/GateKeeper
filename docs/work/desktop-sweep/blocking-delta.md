# Blocking: phone vs desktop delta

Inventory (13 Dec 2026). Phone: `mobile.py` 412 embed (baseline in the session scratchpad, `phone-before/`), `pages/BlockingPhone.tsx`, `blocking/*`. Desktop: `sweep.py` at 1280/900, light, normal and `--strict` (locked), plus `fixture_worst.json`. Code read: `pages/Profiles.tsx` (BlockingDesktop), `pages/ProfileEditor.tsx` (desktop branch), `pages/Distractions.tsx`, `strict.tsx` (StrictPage, StrictSection), `shared/profiles.ts`.

The desktop Blocking already has the right shape: one page, list rows with switches, the profile editor as a list and detail pane, Strict Mode as a device list and detail pane. Most of the gap is **rules and words** that the phone got in Builds 38 to 43 and the computer didn't.

Verdicts: **Port** = bring the phone's behaviour or words to the desktop, in a desktop form. **Already there**. **Does not apply** (with why). **Desktop opportunity** = something that earns its place on a PC only.

## Blocking page

| # | Phone | Desktop today | Verdict |
|---|---|---|---|
| 1 | Turning a profile that's on **off** waits for the 10-second pause (`pauseNeeded`, `PauseScreen`), unless Strict Mode is locked, the profile is new or the pause is off | Turns off at once. Settings → Blocking on the PC already says the pause comes "Before you turn off or change a profile that's on", so the PC breaks its own promise | **Port** (shared rule, same `PauseScreen`) |
| 2 | Turning off, archiving and deleting all have **Undo** in the toast | No Undo; the error toast has raw Postgres text when it fails | **Port** (same toasts, same `saveError` words) |
| 3 | Archive, Duplicate, Delete (long-press to select, then a bar of actions). Delete confirms, with "Archive instead". Archived profiles wait in a folded group at the end | None of these on the list. Archived profiles (made on a phone) show as ordinary "Off" profiles mixed with the rest | **Port** as a visible ⋮ menu per row (no hidden gesture on a PC) plus the same folded **Archived** group. Multi-select is a phone answer to small screens: **does not apply** for now (backlog) |
| 4 | Row line `profileLine()`: "23 rules · 30 min a day · Every day", "1 rule · Off", "… · Archived" | Own copy: "23 rules · 30 min a day" (drops the days) | **Port** (shared function) |
| 5 | Locked, an on profile shows a lock beside its switch | Switch greyed, no lock | **Port** |
| 6 | Strict Mode card: one line per device with the shared words (Off · Locked · Unlocked · On), "This phone" first; an intro line when nothing is on | One run-on line "Computers on · Pixel 9a on" (a phone that is *unlocked* says "on"); with 5 phones it becomes a sentence | **Port** the shared words (`pcWords`/`phoneWords`), laid out as columns across the card (**desktop form**) |
| 7 | Adult content: three switch rows that say what each does ("Block adult sites / Porn and other adult sites, in every browser", "Safe search / On Google, Bing, DuckDuckGo and more", "Hide NSFW on Reddit / Not in feeds or search, and won't open"); "Strict Mode keeps this on" when locked; turning it off waits for the pause | One switch and two chips with the explanation hidden in a tooltip; no pause | **Port** (same words, rows in one card; pause) |
| 8 | Hide distractions: the site is called **X** | "Twitter" on the tile and on its page | **Port** (web-only display name; the extension isn't in scope) |
| 9 | A site with nothing chosen says "Choose what to hide" | "Nothing hidden" with a disabled switch | **Port** the words; the switch stays (a PC can show both) |
| 10 | Hide cards per app, folded, with "on this phone" counts and a "More in browsers" sheet | Four tiles with switches, each opening the site's page | **Does not apply**: the folding and the phone counts are about the phone's own apps; the PC's tiles are the better PC form |
| 11 | Loading: skeletons with the remembered number of profiles (nothing claims "Nothing blocked yet" before it knows) | The empty state flashes before the data arrives | **Port** |
| 12 | Empty: "Nothing blocked yet / Make a profile for the apps and sites you want less of." + New profile | Title only | **Port** the line |
| 13 | New profile: a floating button | Tonal button in the header, plus ⋮ (Import / Export all) | **Already there** in the PC form |

## Profile editor

| # | Phone | Desktop today | Verdict |
|---|---|---|---|
| 14 | Opening a profile that protects you right now waits for the pause (once per visit) | Opens straight away, then anything can be removed | **Port** (same rule; same exceptions) |
| 15 | ⋮ → Archive; an archived profile shows Restore instead of its switch, and "Archived" as its line | No Archive; an archived profile shows a normal switch | **Port** |
| 16 | ⋮ → Delete asks first ("Delete YouTube rabbit holes? Its 23 rules go too, on every device." with "Archive instead"), then Undo | **Bug:** ⋮ → Delete does nothing. The confirm is only rendered in the phone branch | **Port** (and fixes the bug) |
| 17 | Header line `whenLine()`: "30 min a day · Every day"; "Add something to block" when empty | `summary()`: "30 min a day, then blocked · every day"; "Off" when empty | **Port** (shared function, same words) |
| 18 | Switching off: pause, then Undo | At once, no Undo | **Port** |
| 19 | New profile is a draft: nothing is made until something is added, then it's made **on** | Makes "New profile" at once, **off**, so a stray click leaves an empty profile behind | **Port** (no needless steps, no leftovers) |
| 20 | Rules: the list and the sheets; moving rules between profiles (`MoveView`) | Pane per part; `MoveMenu` | **Already there** (merged before this sweep, both devices) |
| 21 | Devices (device-limited profiles) | Same `ProfileDevices` in the pane | **Already there** |
| 22 | YouTube categories | Same `GroupBody` | **Already there** |

## Hide distractions page

| # | Phone | Desktop today | Verdict |
|---|---|---|---|
| 23 | Title "Hide on YouTube" | Title "YouTube" | **Port** (names say what things are) |
| 24 | Skeleton until loaded (no switch shows a wrong state) | Switches show "off" then jump | **Port** |

## Strict Mode

| # | Phone | Desktop today | Verdict |
|---|---|---|---|
| 25 | The status says the state in one word from the shared vocabulary ("Strict Mode is locked / unlocked / on / off") and what comes next ("Locks again in 12 min", "Free outside its hours", "Choose how you unlock, then turn it on.") | "Strict Mode is on" while locked; the unlocked line from `useStrict` | **Port** (shared `pcWords`) |
| 26 | "While it's locked": what **stays** (`PC_KEEPS`: "Profiles stay on. You can still add new ones." …) | A list of five things "you can't", each with an ✕ | **Port** (shared words; nothing shames) |
| 27 | Unlocked for now: **Turn off** and **Lock now** | Only Turn off: no way to lock again early | **Port** |
| 28 | Locked: the choices fold into one line, "Wait 15 min to unlock / You can change this after you unlock." | The whole form greyed out | **Port** |
| 29 | Turn on is disabled with a reason when a PIN or the timer's end is missing ("Choose a PIN first.", "Pick when the timer ends first.") | Only a red line inside the confirm dialog for the PIN; nothing for the timer | **Port** |
| 30 | Device list: each device's state from the shared words ("Locked", "Unlocked") and what comes next | Own words ("Unlocked for now", "On") | **Port** (one vocabulary) |
| 31 | Turn on asks first ("Turn on Strict Mode? To unlock, you'll wait 15 minutes.") | Same dialog | **Already there**: a one-time commitment deserves the confirm on a PC too |
| 32 | Partner unlock (`UnlockFlow`, `PartnerPick`) | Same components | **Already there** |
| 33 | Quick Strict on the pause screen | – | **Does not apply**: it locks *this phone* through the Android bridge (`canQuickLock`). The computers' Strict Mode has no "lock for N minutes" of its own; adding one would be a new feature |
| 34 | The lock on protected controls: `useLock()`; the database enforces the computers' Strict | Same hook | **Already there**; verified again under Playwright |

## Design language and logic inconsistencies

- **Two vocabularies for Strict Mode** on the PC: the Blocking card says "Pixel 9a on" while the Strict page says "Unlocked for now" for the same phone. → one vocabulary (`strictWords.ts`).
- **The PC's pause promise isn't kept** (Settings says it pauses; nothing does). → `pauseNeeded` everywhere on the PC.
- **Error text**: the PC shows Supabase's own messages in toasts; the phone says "Couldn't save. Check your connection." or the Strict line. → `saveError()` on both.
- **Explanations in tooltips** (adult chips) vs the phone's visible line. → visible lines, like the phone (a tooltip is a hidden answer).

## Out of scope seen here

- The extension's popup and block page still call the site "Twitter" (`shared/declutter.ts` name). Listed in `other-surfaces.md`, not changed.

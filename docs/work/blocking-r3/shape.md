# Blocking round 3: shape

Answers (one question round, all recommended defaults taken): Quick lock is a **layer** (`quickLockUntil`); default **15 min**, options 5 min / 15 min / 1 h / custom; **no Undo** on the main tap; cap **24 h**; floating timer **off**, default apps "only apps that have a limit".

## 1. Quick Strict (F-010) + wait screen (F-012)

**Job.** Someone about to undo their own setup, no willpower left, in a hurry. One tap must lock them in; Close/Never mind must still work.

**Semantics (decided).** `quickLockUntil` on top of the chosen method; locked whatever the method says; nothing ends it early; unlock screens say "Locked until 3:42 PM"; at the end the device is exactly as before (Off stays Off). Same scope as the Timer method. Android first (this phone, instant). Computers and browsers need the migration in `quick-strict-migration.md` (not applied). Other phones cannot be reached without it. Until it exists "Where" offers **This phone** (and computers/browsers once the migration is approved); "Other phones" is shown disabled with "Follows when it syncs" only after the migration.

**Decisions**
- *Undo window:* none on the main tap. A mis-tap costs at most 15 minutes; an Undo is an exit exactly when you want none. The confirmation is calm and clear instead.
- *Cap:* 24 h (custom hours + minutes, 1 min to 24 h; values above are held at 24 h with the line "Up to 24 hours").
- *Remember:* last duration and scope are kept per device (native: DataStore; web preview: memory).
- *Devices:* a row that expands in place: three check rows (This phone, Computers and browsers, Other phones), each with a plain state line. Chips were rejected: names are long and chips wrap.
- *After starting:* the block screen shows a calm confirmation in place of the button: lock icon, "Strict Mode is on until 3:42 PM", one line saying which devices ("This phone. Computers and browsers follow in a moment.") and **Close still works** (the countdown button stays as is). Nothing opens Gatekeeper.
- *When already locked:* the control is replaced by "Strict Mode is on until 3:42 PM" (never a button).
- *Never in the way:* the options open **over the free middle area, above the buttons**; the split button and Close do not move (controls never move).

**Copy (Impeccable clarify).** Plain, kind, a verb and an object, no warning words.
| Where | Copy | Why |
|---|---|---|
| Main part | "Lock for 15 min" (the number follows the remembered length: "Lock for 1 hour") | what happens, for how long; "lock" not "ban", "Strict Mode" kept for the state line only |
| Chevron | aria "Change how long and where" | names the options, not the gesture |
| Options headings | "How long" / "Where" | |
| Lengths | "5 min", "15 min", "1 hour", "Other" → "Hours" "Minutes" | |
| Custom hint | "Up to 24 hours" | the cap, said once |
| Places | "This phone" / "Computers and browsers" / "Other phones" | existing names |
| Place lines | "Now" · "Now" · "Next time they sync" | honest, no "all" |
| Done | "Strict Mode is on until 3:42 PM" | |
| Done, devices | "This phone. Computers and browsers too." / "Other phones follow when they sync." | which locked, which will follow |
| Locked screens | "Locked until 3:42 PM" | unlock-refused line, same words everywhere |
| Failure (no network) | "Locked on this phone. Couldn't reach your computers. Try again." | what happened and what next |
| Wait screen | "Continue in 7" / "Continue" / "Never mind" | matches the native "Close in 7" |

**Two variations (dev pages, real and clickable)**
1. **/dev/quickstrict/1 · split button.** A full-width 56 px primary split button above Close (wait screen: above the Never mind / Continue pair). Chevron part opens the options panel above it.
2. **/dev/quickstrict/2 · lock first, leave second.** A bottom strip: a primary lock button with the length chips visible under it (a chip *selects*, it does not start) and a one-line "Where: This phone ▾" row that expands in place; Close/Never mind/Continue become quiet (outlined) so the lock is the visually dominant choice.

Recommendation before testing on a phone: **1** (one control, the pattern already used for Close; no chip can start a lock by a stray tap). Variation 2 shows the whole choice at once but adds four more tap targets to the screen of a person in a hurry.

## 2. Hide distractions on phones (F-011)

**Job.** Flip what this phone can really do, at once, with evidence; keep browser-only options available but out of the way.

**Truth, checked.** `ON_PHONE` matches `ProfileSync.hideProfile` (8 options): YouTube home feed (opens Subscriptions instead), Shorts, comments; Instagram Reels, Explore, all stories, home to inbox (opens Messages); X Following. It is moved to `shared/declutter.ts` so web and docs share one list.

**Evidence.** Last-7-days time per option, only where the app recorded a per-screen number (Shorts, Reels, Explore, stories, comments, feed); otherwise nothing, never "0". In the dev pages the numbers are fake.

**Copy**
| Where | Copy |
|---|---|
| Section | "Hide distractions" |
| Var 1 group | "On this phone" (one card per app, switches inside) |
| Accordion | "In browsers with the extension" · sub "Also hide parts of YouTube, Instagram, Reddit and X on a computer." (var 2: "More in browsers") |
| Evidence | "12 min last week" (only if > 0) |
| Phone-only wording | "Open Subscriptions instead of Home" (not "Hide the home feed") |
| Locked | existing lock icon; the switch cannot be turned off |

**Two variations**
1. **/dev/hide/1 · split by device.** "On this phone": app cards with their phone options as switches; then the collapsed "In browsers with the extension" accordion holding the existing per-site tiles.
2. **/dev/hide/2 · grouped by app.** One card per app, phone options first, "More in browsers" sub-accordion inside the same card.
Desktop layouts stay as they are.

## 3. Floating timer (F-002)
See Part B (`floating-timer`). Decisions: tap = tiny in-place menu ("Hide for 5 min", "Hide in this app"); double tap hides as a shortcut; modes this app / phone total / countdown; format `H:MM:SS` or `1h 05m`; updates once a second only while visible.

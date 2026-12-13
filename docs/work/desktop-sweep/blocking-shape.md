# Blocking (desktop): shape

One design per screen. Desktop forms of the phone's decisions; the phone is not touched (every change is behind
`useNarrow()` or in `desktop.css`, which only applies above 860 px). Rules come from `shared/profiles.ts` and
`blocking/strictWords.ts`, never re-written.

## Blocking page

```
Blocking                                              [+ New profile] [⋮]
┌ Strict Mode ─────────────────────────────────────────────────────── › ┐
│ 🔒  Strict Mode                                                        │
│     💻 Computers and browsers  🔒 Locked │ 📱 Pixel 9a  🔓 Unlocked │ … │
└────────────────────────────────────────────────────────────────────────┘
Profiles
│ ⊘ YouTube rabbit holes   23 rules · 30 min a day · Every day   🔒 [■] ⋮ │
│ ⊘ Anime on Pinterest     1 rule · Off                             [□] ⋮ │
│ 🗄 Archived                                                       2  ⌄ │   (opens in place)
Adult content
│ 🛡 Block adult sites      Porn and other adult sites, in every browser [■] │
│ 🔍 Safe search           On Google, Bing, DuckDuckGo and more        [■] │   (only while the first is on)
│ 👁 Hide NSFW on Reddit    Not in feeds or search, and won't open      [■] │
Hide distractions
[YouTube 6 hidden ■] [Instagram 2 hidden ■] [Reddit 5 hidden ■] [X 6 hidden ■]
```

- **Strict card:** the same button and size as today; the second line becomes device cells (kind icon, name, state
  word from `pcWords`/`phoneWords` with its icon). At most four cells, then "N more phones". Nothing on: the phone's
  line "Keeps your blocks in place when it counts. You choose how to unlock."
- **Profile rows:** `profileLine()`; locked + on shows the lock beside the switch; a **⋮ per row** (32 px, visible,
  not on hover only): Duplicate, Archive, Export (where transfer works), Delete. Archived rows: Restore, Delete.
  Strict Mode locked: Archive and Delete are shown disabled with the lock reason (nothing moves).
- **Archived:** a folded group at the end, as on the phone; it opens in place, so nothing above moves.
- **Loosening waits:** switch off, Archive, Delete and adult off go through `pauseNeeded()` → `PauseScreen`
  (the same component; on a PC it keeps the whole window calm, with pointer-sized buttons). Tightening never waits.
- **Undo** in the toast after off, archive and delete; failures say `saveError()`.
- **Delete** confirms with the phone's words and "Archive instead".
- **Loading:** skeleton rows with the remembered count; the Strict card keeps its height.
- **Empty:** "Nothing blocked yet / Make a profile for the apps and sites you want less of." + New profile.
- **Hide tiles:** "X"; "Choose what to hide" when nothing is chosen.

## Profile editor

- Opening a profile that protects you right now → the pause first (same rule, once per visit).
- Header line: `whenLine()` / "Add something to block" / "Off" / "Archived". Archived: **Restore** instead of the switch.
- ⋮: Archive, Export, Delete. Delete → the same Confirm as the phone → back to Blocking with Undo. (Fixes the dead Delete.)
- The header switch works as on the phone: the pause already happened when the profile opened, so it doesn't pause twice.
- **New profile** opens a draft: the name is selected and ready to type, nothing is saved until the first rule,
  and it is made **on**, like the phone. No stray empty profiles.

## Hide distractions page

- Title "Hide on YouTube" (and "Hide on X"); the app mark stays.
- Skeleton of the groups' remembered height until loaded.

## Strict Mode

- Status title from the shared state: "Strict Mode is off / locked / unlocked / on", the line under it from the same
  words ("Choose how you unlock, then turn it on.", "Your blocks stay in place.", "Locks again in 12 min").
- Actions on the right of the status: Off → **Turn on Strict Mode** (disabled with "Choose a PIN first." /
  "Pick when the timer ends first."); Locked → **Unlock**; Unlocked → **Turn off** + **Lock now**; On → **Turn off**.
- "While it's locked": `PC_KEEPS` (what stays), not a list of ✕.
- Locked: the method choices fold into one line, "Wait 15 min to unlock · You can change this after you unlock.";
  the hours card shows its line without the switch.
- Device list: the state chip and line use the same words as the Blocking card.

## UX copy (same on both)

"A short pause before turning this off." · "A short pause before you put this away." · "A short pause before you delete this." ·
"A short pause before you change this. Take a breath." · "{name} is off" + Undo · "Archived {name}" + Undo ·
"Deleted {name}" + Undo · "Made Copy of {name}. It's off for now." · "Strict Mode keeps this on".

## Motion

None new. The pause's fill is the phone's (reduced motion: none). The archived group and the adult extras open
without animation on a PC: rare actions, and instant feels right with a mouse.

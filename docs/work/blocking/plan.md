# Blocking on the phone: plans (`/impeccable shape`)

Inputs: `flows.md`, `critique.md`, PRODUCT.md, DESIGN.md, the owner's list, and the database guard (`strict_guard_block_sets`: while locked only inserts, added block rules and turning on pass).
Discovery: no interview round. The owner's message fixes the process with no approval stop between steps, so assumptions are listed at the end of each plan for him to correct.
Mode: **Operate**, inside the established world (plain Material 3, tokens, `kit.tsx`). Ambition shows as fewer steps, honest feedback and an easy way out of every mistake, not decoration.
Web layer only. The desktop Blocking layout is untouched: every change below is behind `useNarrow()` unless it is shared copy or shared logic (archive, undo, create-on-first-add), which the desktop gets for free without a layout change.

---

## (a) The profile screen

### Job and audience
- The owner on his phone, adding a channel right after a slip, or setting up a new profile; sometimes tired, sometimes in a weak moment.
- Done = the thing is blocked, on every device, without a Save, and any slip of the thumb can be undone.

### Header: the name gets the full width
M3 **medium top app bar**, phone only:
- Row 1 (64 px): Back · (no title text) · on/off **Switch** · **⋮** (Archive, Export where available, Delete).
- Row 2: the **name**, full width, Title L (22/28), wrapping to two lines then ellipsis; it is a text field that looks like a title (no box at rest, an underline while editing). Tap to rename; Enter or leaving saves; empty puts the old name back. Locked: read-only.
- Row 3: one summary line, Body M muted: "30 min a day · Every day", "Weekdays · 9 AM–6 PM", "Off", "Archived".
- After scrolling past row 2, the name appears in row 1 as the bar title (ellipsis), so it's never lost.
- Strict banner under it when locked or unlocked for a while (unchanged).

### Rule groups
Same structure (Blocks · When · Exceptions; each row opens a sheet; "Block something else" lists the empty groups). Tap behaviour in the sheets is **unchanged**: tapping a rule opens it for editing in place, with Done.
- **No checkbox at rest.** A rule row is: value (+ handle/label), and its ✕. Nothing else.
- **Long-press a rule** (500 ms touch hold; also the WebView's `contextmenu`) → selection mode, that rule selected (a light tick haptic where available).
- **Contextual bar** replaces the sheet's title row: ✕ · "2 selected" · Select all · Move · Delete (locked: Copy instead of Move, no Delete). Tapping rules adds/removes them; tapping the last one off leaves selection. Back or ✕ leaves selection, not the sheet.
- **Move / Copy** → the sheet's second view "Move 2 to…": other profiles as rows ("12 rules · Every day"), then "New profile" with a name field inline. Done → snackbar "Moved 2 to Work hours".
- **Every removal has Undo**: ✕ on a row, Remove inside the edit, Delete in selection → snackbar "Removed reddit.com" / "Removed 3 rules" · **Undo** (puts them back where they were).
- Locked sheet: one line under the title, "Strict Mode is on: you can add, not remove."

### New profile: nothing exists until something is added
- FAB "New profile" → `/blocking/browser/new` opens a **draft**: the name "New profile" selected and ready to type, sub-line "Add something to block", the rule groups. No switch, no ⋮ (nothing to turn off or delete).
- The profile is created on the **first change that blocks or schedules**: a rule, an app, a section, every website, a schedule change. From then on it's a normal profile; the address quietly becomes `/blocking/browser/<id>`.
- Back before that: nothing was created, nothing to clean up. A typed name alone is not kept (it blocks nothing).
- Locked: creating is allowed (the guard accepts inserts).

### Archive
- **Archive** (⋮ on the profile, or selection on the list): the profile turns off everywhere and moves to **Archived** at the end of the profile list. Stored as `config.archived = { at, wasOn }` + `enabled = false` (no migration; other devices simply see an off profile).
- Snackbar "Archived Work hours" · Undo.
- **Archived** group on Blocking: a row "Archived · 3" that expands in place (below everything else, so nothing above moves). Archived rows are dimmed, no switch; tap opens the profile (no pause: it blocks nothing), whose header says "Archived" with **Restore** in place of the switch. Restore puts it back as it was (on or off).
- Locked: Archive and Restore are hidden (the guard rejects both); the list says nothing extra.

### Delete
Kit `Confirm`: "Delete Work hours?" · "Its 12 rules go too, on every device." · [Archive instead] [Cancel] [Delete]. After: snackbar "Deleted Work hours" · Undo (re-inserts the same row: id, name, position, config, on/off).

### States and ranges
Names 1–80 characters (wraps to 2 lines). 0–200 rules per group (search after 8, unchanged). Profiles 0–30. Loading: skeleton of the last height. Gone: "This profile was deleted." + "Back to Blocking". Save error: snackbar "Couldn't save. Check your connection." and the last saved state.

### Components (props in, callbacks out; no fetching)
- `ProfileHeader` — name, summary, on, archived, locked, draft; `onRename`, `onToggle`, `onRestore`, menu items.
- `RuleLines` — the phone rule list: rules, plain, locked, `editing` row content (render prop, so tap behaviour stays the existing inline editor), `onRemove`, selection (`selected`, `onSelect`, `onToggle`).
- `SelectionBar` — count, actions; used by the sheet (rules) and the page (profiles).
- `MoveView` — targets, mode (move/copy), `onPick(target | {new: name})`.
- `useLongPress` — the gesture, shared by rules and profiles.

### Assumptions
- Archive uses `config.archived` and `enabled=false`; restore uses `wasOn`. No new column.
- The ✕ on each rule stays (it's the quick path the owner uses), now with Undo.
- Swipe-to-delete is **not** used: PRODUCT.md bans hidden gestures; long-press is used only where the owner asked for it.

---

## (b) Strict Mode on the Blocking page

### Job and audience
- The owner opening Blocking, any day. Most days: a glance that Strict Mode still holds. After a slip: the moment he decides to lock things down — it must be one tap from here.
- Feeling: an invitation, never a warning. No red, no counts of slips, no "you should".

### One card, first on the page, three looks
It replaces the grey "Strict Mode" list row. The whole card opens `/blocking/strict` (all devices); a button appears only when there is something to start.

| State (for the device you're holding) | Look | Text | Action |
|---|---|---|---|
| **Off** here | primary-container card, the only coloured surface on the page; shield in a 40 px circle | **Strict Mode** · "Keep your blocks in place, even on a hard day." · second line with the other devices if any ("On for your computers") | filled **Turn on** → this phone's Strict screen (Android app) or the computers page (a phone browser) |
| **On, not locked right now** (free hours, or unlocked for a while) | surface-container-high, lock-open icon | **Strict Mode** · "Locks again at 10 AM" / "Unlocked for 12 more min" | chevron |
| **Locked** here | secondary-container, lock icon | **Strict Mode is on** · "Locked on this phone and your computers" / "Locked on this phone · Off for computers" | chevron |

- "Here" = this phone inside the Android app; in a phone browser it's computers and browsers (that's the Strict Mode this browser follows).
- Devices are named as people say them: "this phone", "your computers", a phone's own name.
- Loading: the card's own skeleton (same height in every state: two text lines + a 40 px button row slot reserved only in the Off look, whose height is remembered), so nothing jumps.
- Motion: none beyond the state layer (it's seen every visit).

### Components
- `StrictCard` — props: `here` ({ name, on, locked, line }), `others` (list), `loading`; callbacks `onOpen`, `onStart`. No fetching.

### Assumptions
- "Turn on" never turns Strict Mode on by itself: it opens the screen where you choose how it unlocks (the native screen on the phone; the computers page, which still asks to confirm).
- The phone's own Strict state is read from the app bridge as today; the web never offers a way around a locked phone.

---

## (c) The 10-second pause

### Job
Give the owner ten seconds between "I want to loosen this" and the screen where he can, so an impulse can pass. It is a pause, not a punishment, and it never stands in for Strict Mode.

### What it looks like
A calm full-screen page over everything (status bar colour, no nav bar):
- centred: an hourglass icon in a 56 px tonal circle; the **profile name** (Title L, two lines max); one line, Body L muted, kind and plain:
  - opening: "A short pause before you change this. Take a breath."
  - turning off: "A short pause before turning this off."
  - archive / delete (several): "A short pause before you put these away."
- a 4 px linear **progress bar** under it, filling left to right over 10 s (transform only, linear).
- bottom, thumb reach, 48 px: **Never mind** (text button, always works, leaves at once) and **Continue** (filled; disabled until the bar is full, then needs a tap). Nothing happens by itself when the bar fills.
- **Reduced motion:** no bar animation; a plain countdown instead ("10", "9", … in tabular figures), Continue enabled at 0.
- System Back and Esc = Never mind. Focus starts on Never mind; screen readers hear the name and the line, then a polite "Ready" when Continue enables.

### When it applies
- Opening a profile **that is on** from the list (or any link into it). Staying inside the profile, its sheets and its saves is free. Leaving and coming back starts it again.
- Turning a profile **off** from the list switch.
- List selection actions that loosen: **Turn off**, **Archive**, **Delete**.

### Exceptions (chosen)
- **Strict Mode locked:** no pause. Strict already decides: the profile opens add-only, the list switches are locked. The pause never replaces it and never offers a way around it.
- **Profile off or archived:** no pause (nothing it blocks is active; turning it on is free).
- **Created in the last 10 minutes** (`created_at`), or just created in this session: no pause, so setting up a new profile isn't interrupted.
- Tightening is never paused: turning on, adding, duplicating, restoring.
- The timer counts real time from when the pause opened; switching apps doesn't reset or skip it.

### Components
- `PauseScreen` — props: `title`, `line`, `seconds` (10), `reducedMotion`; callbacks `onCancel`, `onContinue`. Pure: it owns only its countdown.
- `pauseNeeded(profile, { locked, now })` — one rule, shared by the list and the profile page.

### Assumptions
- Ten seconds, fixed (no setting). The owner asked for 10; a setting would be a way to turn it down in a weak moment.
- The desktop keeps its layout; the pause rule applies on phones only (the owner asked for the phone; the desktop has its own flows).


---

## Step 5. Opportunities

From the critique (docs/work/blocking/critique.md) and the owner's list 9 (well-known interactions). Effort: S = under an hour, web only; M = a day; L = more, or needs another layer.

| # | Opportunity | Effort | Needs DB / native? | Recommendation |
| --- | --- | --- | --- | --- |
| O1 | Paste or type several at once in a group's add field ("reddit.com, x.com" or one per line): each is added, duplicates skipped, and the note says how many | S | No | **Built** (own commit) |
| O2 | When something you add is already in another profile, say so under the field ("Also in Work hours") so you know where it already lives; it is still added | S | No | **Built** (own commit) |
| O3 | Undo snackbar for every removal, archive, delete, turn off | S | No | Built as part of the plan (G1, G2), not a separate opportunity |
| O4 | Long-press for selection on profiles and rules | M | No | Built as part of the plan (owner's list 7, 8) |
| O5 | "Blocking now" / "Starts 9 AM" in a profile's sub-line | M | No (shared/engine has the schedule check) | Not built: needs a clock that ticks on the list and care with allowances; worth doing next |
| O6 | Start a new profile from a template ("Short videos", "Social media at night") | M | No | Not built: needs agreed template contents |
| O7 | Per-rule "blocked 12 times this week" | L | Yes: the phone and extension would have to report hits per rule, and a table to keep them | Not built |
| O8 | Swipe a rule or profile to delete | S | No | Rejected: a hidden gesture (DESIGN.md dislikes), and long-press + Undo already cover it |
| O9 | Drag to reorder profiles | M | No | Rejected: hidden gesture, and the order means nothing to blocking |

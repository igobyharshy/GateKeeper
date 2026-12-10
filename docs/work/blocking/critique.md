# Blocking on the phone: critique

Inputs per group, in this order: the brief below, the group's flows (`flows.md`), its contact sheet (`screens/before/<group>.png`, 412 px, Android app mode, from `tools/screens/blocking_flows.py` + `contact.py`).
The owner's list (items 1–11 in the brief of the task) is the primary input; `/impeccable critique` is the second opinion. Flows were judged first (steps, order, dead ends, mistakes and recovery, feedback, copy), visuals second. Ranked, at most 12 real problems per group; opportunities are listed separately at the end of each group.

Run notes, the same for all six runs:
- `⚠️ DEGRADED: single-context (the owner's rules forbid subagents, so Assessments A and B ran in this session, A first)`.
- Assessment B: `impeccable detect --json` on `Profiles.tsx`, `ProfileEditor.tsx`, `Distractions.tsx`, `RuleEditor.tsx`, `strict.tsx`, `App.tsx`: **0 findings** (it checks markup patterns, not flows or layout). No browser overlay (the live-server host isn't allowed from this sandbox); evidence instead from the 50 flow screenshots.
- Database checked read-only: `strict_guard_block_sets` lets a locked account only insert profiles, add block rules and turn profiles on. Rename, reorder, turn off, remove, any other config change and delete are rejected. Archive (turns a profile off) is therefore impossible while locked, by design.
- Snapshots not written to `.impeccable/critique/` (this file is the record). Questions skipped: the owner's message fixes the next steps.

Severity: P0 loses data or breaks a rule outright, P1 blocks or misleads a main task, P2 friction or rule bend, P3 polish. "(O n)" = from the owner's list.

---

## G1. Blocking page and the nav bar

**Brief**
- **Purpose:** see at a glance what is blocking you now, and get to the one profile you want to change.
- **The person:** the owner on his phone, several times a week: after a slip (tighten something), at the start of a focus block (turn a profile on), or in a weak moment wanting to loosen something (the moment the design must slow down, not shame).
- **Key flows:** (1) open Blocking → see Strict state + profiles → tap a profile (→ pause → profile). Negative: loading, error, locked. (2) Turn a profile on/off from the list. Negative: stray tap turns one off; locked. (3) Act on several profiles at once (archive, duplicate, turn off, delete) with long-press. Negative: long-press does nothing today; deleting one in use. (4) Start Strict Mode. Negative: it's per device; partner/PIN set-up.
- **Rules that matter most:** controls never move; filled icon for the active nav item (and it must look good); 48 px targets; no needless steps; Strict highlighted but calm, never guilt; names say what things are; undo instead of confirm where possible.

**Heuristics** (H1 status 2 · H2 match 3 · H3 control 1 · H4 consistency 2 · H5 error prevention 1 · H6 recognition 3 · H7 efficiency 1 · H8 minimalist 3 · H9 recovery 1 · H10 help 3) = **20/40**, cognitive load: low. Design specificity: generic list page; nothing says "this protects you".

**Problems, ranked**
1. **P1 · A stray tap on a list switch turns a profile off at once, with no undo and no pause (O 11).** It is the fastest way to loosen everything, faster than opening the profile. → Turning **off** goes through the same 10-second pause as opening; turning **on** is instant. After it, a snackbar with Undo.
2. **P1 · Long-press on a profile shows a pressed state, then does nothing (O 8).** In the harness the long-press even opens the profile. → Long-press enters selection mode: that row is selected, a contextual top bar shows "1 selected" and Duplicate · Archive · Delete · ⋮ (Turn on / Turn off); taps add/remove; ✕ or Back leaves.
3. **P1 · Strict Mode is a grey list row that looks like every other row (O 3).** Nothing invites you to start it, and "Computers on · This phone off" is jargon-ish. → A calm highlighted card: when off, one line on what it does and a "Turn on" button that opens this device's Strict Mode; when on, the state per device with a lock, no button.
4. **P1 · Selected Blocking nav icon is a solid black ball (O 1).** The other three filled icons (Dashboard tiles, Groups, Settings gear) keep their shape with small cut-outs; Blocking's filled form inverts the glyph to a heavy disc whose slash disappears at 24 px, so it looks heavier and different from the rest. → A filled glyph that keeps the ring readable: the ring drawn at a heavier weight with the slash, sitting in the pill like the others.
5. **P2 · No archive (O 10).** "Off" is the only way to keep a profile without it working, so the list fills with dead profiles. → Archive (off + moved to an "Archived" section at the end, restore or delete there).
6. **P2 · Locked, the switch looks live and only fails after you tap it.** → When locked, an on profile's switch is disabled with a small lock, same as on the profile page.
7. **P2 · Sub-lines contradict themselves.** "1 rule · Always · weekdays · 9:00 AM–6:00 PM" ("Always" and "weekdays"). → "Weekdays, 9 AM–6 PM", "Every day", "30 min a day".
8. **P2 · Raw server errors in snackbars** ("new row violates…"). → Plain words: "Couldn't save. Check your connection."
9. **P2 · Adult content card looks like a desktop filter bar (O 2)** (see G4).
10. **P3 · Empty state hop** "Nothing blocked yet" → New profile: fine, but its copy is cold. → "Nothing blocked yet" · "Make a profile for the apps and sites you want less of." with "New profile".
11. **P3 · Copy (O 4):** section names are fine; the Strict line and profile summaries are not (see 3, 7).

Nav bar, all four selected states: Dashboard, Partners, Settings filled icons read well; labels go 500 weight; pill is secondary-container (fine in light and dark). Only Blocking's glyph is off (4).

**Opportunities (not problems)**
- Profiles that are blocking *right now* could show "Blocking now" vs "Starts 9 AM" in the sub-line (needs the schedule check that `shared/` already has).
- Reorder profiles (long-press drag) — rejected: a hidden gesture and the order means nothing to blocking.

---

## G2. A profile and its rule groups

**Brief**
- **Purpose:** see and change what one profile blocks, when, and its exceptions.
- **The person:** the owner after a slip ("add this channel"), or setting up a new profile; sometimes in a weak moment wanting to take something out.
- **Key flows:** (1) add a rule: profile → group row → type → Add. Negative: duplicate, empty, locked (add only). (2) change or remove a rule: tap it (inline edit, unchanged) → change / ✕. Negative: accidental remove (no undo today), locked. (3) select several rules → move/copy to another profile or delete. Negative: no touch way in except a 18 px checkbox. (4) rename, turn off, archive, delete the profile. Negative: long name truncated; delete with `confirm()`.
- **Rules that matter most:** do not change what tapping a rule does (O 6); no always-visible checkboxes, long-press selection with a contextual bar (O 7); give the name room (O 5); auto-save; undo over confirm; 48 px targets; sheets open where you tapped.

**Heuristics** (H1 3 · H2 2 · H3 1 · H4 2 · H5 2 · H6 3 · H7 2 · H8 2 · H9 2 · H10 3) = **22/40**, cognitive load: moderate (Schedule sheet holds 9 controls).

**Problems, ranked**
1. **P1 · Removing a rule (✕) is instant with no undo.** One stray tap in a long list loses a rule you may not remember. → Snackbar "Removed @MrBeast" with Undo for every removal (single and selected).
2. **P1 · Checkbox on every rule (O 7):** ~38 px of every row, visual noise, 18 px target. → Gone. Long-press a rule = selection mode; the sheet's title row becomes the contextual bar ("2 selected", Move, Delete, ✕); Back leaves selection, not the sheet.
3. **P1 · The name is truncated to ~12 characters (O 5)** because Switch and ⋮ share its row. → Name on its own full-width line under the bar (M3 medium top app bar), wrapping to 2 lines; Switch and ⋮ stay in the bar row.
4. **P1 · Delete uses the browser's `confirm()`** (a system pop-up in the WebView, looks foreign, no "turn off instead"). → Kit `Confirm` "Delete YouTube rabbit holes?" · "Its 23 rules go too, on every device." with Archive instead.
5. **P2 · The on/off switch in the bar turns the profile off at once, no undo.** Inside the profile the pause has already happened, so it stays instant, but gets an Undo snackbar.
6. **P2 · "This profile is gone." is a dead end.** → "This profile was deleted." with "Back to Blocking".
7. **P2 · Copy (O 4):** "Advanced rules" intro is jargon ("Any field, any match… Phones skip rules with 'and'…"); placeholders truncate ("Site or page, like reddit.com or youtub"); "Block…" sheet title; "Nothing is excepted." → short, plain lines (see plan).
8. **P2 · Move to… menu is a desktop dropdown** with a Move/Copy toggle inside it. On a phone the menu opens over the list. → In selection mode, "Move" and "Copy" are separate actions; each opens the profile list as a sheet view.
9. **P2 · Locked state hides ✕ and Remove but the reason only shows on the page banner, not in the sheet.** → One line in the sheet when locked: "Strict Mode is on: you can add, not remove."
10. **P3 · Summary line "30 min a day, then blocked · every day"** reads as two sentences. → "30 min a day · Every day".
11. **P3 · "Block something else" sheet lists groups with no hint of what they are** (e.g. "Reels, Shorts and more"). Fine for now.

**Opportunities**
- A per-rule "blocked 12 times this week" count (needs data the phone reports per profile only).
- Paste several sites at once (one per line) in the add field: S, web only.

---

## G3. New profile, delete, archive

**Brief**
- **Purpose:** start a new profile without leaving debris; put away or remove ones you no longer use.
- **The person:** the owner deciding to block a new thing (often right after noticing a slip), or tidying.
- **Key flows:** (1) New profile → name → add something → it exists. Negative: accidental tap, leaving before adding anything, error, locked. (2) Archive a profile → it's off, in Archived → restore or delete. Negative: locked, archive by mistake (undo). (3) Delete. Negative: in use, by mistake.
- **Rules that matter most:** every mistake has an easy way out (O 10); new things open ready to use; no Save buttons; Strict Mode locked wins.

**Heuristics** (H1 2 · H2 3 · H3 0 · H4 3 · H5 0 · H6 3 · H7 3 · H8 3 · H9 2 · H10 3) = **22/40**.

**Problems, ranked**
1. **P0 · A stray tap on "New profile" creates a real profile (O 10).** Back leaves it in the list (on, empty). Locked, it can't even be deleted. → Nothing is created until you add something that blocks (a rule, an app, a section, every website) or change when it runs. Back from an untouched new profile leaves no trace.
2. **P1 · No Archive (O 10).** → ⋮ Archive and selection-mode Archive. Archived = off + `config.archived`, shown in an "Archived" group at the end of the list; restore puts it back as it was (on/off), delete is there too. Undo snackbar after archiving.
3. **P1 · Delete has no undo and no safer alternative.** → Confirm with "Archive instead"; after delete, Undo re-inserts the same row (same id).
4. **P2 · The new name field is the top bar title** (truncated, tiny underline). → The full-width name line from G2, focused and selected.
5. **P2 · "New profile 2", "New profile 3"** names pile up. With create-on-first-add they rarely appear; keep the numbering.

**Opportunities**
- Start from a template ("Short videos", "Social media at night") — M, web only; not built.

---

## G4. Adult content

**Brief**
- **Purpose:** one switch that blocks adult sites, plus the two extras that close the obvious gaps.
- **The person:** the owner, rarely: once at set-up; afterwards only seen. Locked most of the time.
- **Key flows:** (1) turn on → extras on by default. (2) turn one extra off. Negative: locked (can't turn off), save error.
- **Rules that matter most:** phone-native layout (O 2); explain on the row, not in a hover tooltip; 48 px targets; calm.

**Heuristics** (H1 3 · H2 2 · H3 3 · H4 2 · H5 3 · H6 2 · H7 3 · H8 2 · H9 3 · H10 1) = **24/40**.

**Problems, ranked**
1. **P1 · The extras are desktop filter chips (O 2)** stacked under the switch, their meaning only in hover tooltips that never show on touch. → A phone list group: main switch row "Block adult sites" with a one-line sub, then two switch rows with sub-lines: "Safe search everywhere" · "Google, Bing, DuckDuckGo and more"; "Hide NSFW on Reddit" · "Not in feeds or search, and won't open". Extras greyed (not hidden) while off, so nothing jumps.
2. **P2 · Card title duplicates the section label** ("Adult content" / "Block adult sites and pages").
3. **P2 · Locked: a lock icon sits next to a disabled switch** and the chips get lock icons; three locks for one fact. → One line "Strict Mode keeps this on" under the main row.
4. **P3 · "SafeSearch" is a brand word.** → "Safe search".

---

## G5. Hide distractions

**Brief**
- **Purpose:** switch off the parts of YouTube, Instagram, Reddit and X that pull you in, without blocking the site.
- **The person:** the owner, once per site, then rarely.
- **Key flows:** (1) tile → site page → flip options. (2) whole site on/off from the tile. Negative: nothing chosen yet (switch disabled), locked.
- **Rules:** controls never move; 48 px; names say what things are.

**Heuristics** (H1 3 · H2 3 · H3 3 · H4 3 · H5 3 · H6 3 · H7 3 · H8 3 · H9 3 · H10 2) = **29/40**. The site pages are good; problems are small.

**Problems, ranked**
1. **P2 · A tile with nothing hidden shows a disabled switch** that does nothing on tap. → The sub-line says "Choose what to hide" and the tile's switch is replaced by a chevron until something is chosen (no dead control).
2. **P2 · "Twitter" on the tile, "X" everywhere else.** → "X (Twitter)" once on the tile.
3. **P3 · Tiles are cards with 2 px gaps, while the rest of the page uses grouped rows.** Kept (they're the established look and scan well).

---

## G6. Strict Mode, web side

**Brief**
- **Purpose:** make it easy to start Strict Mode on each device, and clear how each stands.
- **The person:** the owner after a slip, deciding to lock things down; and later, every visit, glancing that it's still on.
- **Key flows:** (1) Blocking → Strict card → Turn on (this phone: native screen; computers: confirm). (2) See how each device stands. (3) Unlock (wait / PIN / typing / partner). Negative: phone not reported, timer method, two phones with one name.
- **Rules that matter most:** highlight, never guilt or shame (O 3); one list of devices; the web never offers a way around a locked phone.

**Heuristics** (H1 3 · H2 2 · H3 3 · H4 3 · H5 3 · H6 3 · H7 2 · H8 3 · H9 3 · H10 3) = **28/40**.

**Problems, ranked**
1. **P1 · No call to start it on the Blocking page (O 3).** Starting takes: row → list → device → Turn on → confirm (5 taps). → The card's "Turn on" goes straight to this device's Strict Mode (this phone: native screen; a phone browser: the computers page with its confirm).
2. **P2 · "Computers on · This phone off"** is a status dump. → "On for computers · Off on this phone", and when all are locked: "Locked on all your devices".
3. **P2 · The computers page title "Strict Mode · Computers"** truncates on 360 px. → "Computers and browsers" with the hero saying Strict Mode.
4. **P3 · The list of what's blocked while locked** repeats on every visit; fine on the computers page, not needed on the Blocking card.

The native Strict screens are out of scope (web only).

# When you're blocked (working name "Anchors"): shape

Inputs: the owner's message, `critique.md` (26/40: excellent blocker, empty support), `research.md`, PRODUCT.md, DESIGN.md, the code.
Discovery: one question round (owner's process). Answers: **the block screen stays as it is until the person sets something up**; **Open works at once** during the wait; **go on without the owner's research notes** (not attached).
Mode: **Operate**, inside the established world (plain Material 3, Roboto, tokens, `kit.tsx`, native `Gk` components). Ambition shows as fewer steps and a calmer moment, not decoration. The shape playbook's "confirm and stop" is replaced by the owner's process, which goes straight on to the build.

## 1. Job and audience

- **The moment:** the person, often in an idle moment (waiting, eating, alone, late at night), reaches for something on autopilot and hits a block. The urge is at full height; the block screen is up for 0-30 s (their Close countdown), the profile pause for 10 s, the Strict cooldown for up to hours.
- **The setup:** the same person, calm, in Blocking on their phone, writing what they'd want to hear and do in that moment.
- **Done** = in the weak moment they see something in their own words or something to do, they can act on it in one tap, and the urge passes while they're busy; later they can see their patterns ("most of my blocks are boredom, late at night").

## 2. Names (tested)

| Candidate | Says what it is? | Verdict |
| --- | --- | --- |
| **Anchors** | No: a coaching metaphor; a new user can't guess it. | Code name only (`anchors/`). |
| **Instead** | Yes as a label in context ("Instead · Read five pages"), but a fragment as a page title. | **The label of the card on the block screen.** |
| **When you're blocked** | Yes: it is literally the if-then ("when you're blocked, show me…"). | **The card on Blocking and its page.** |

Items: **Breathe for 3 minutes** (the owner's "Ride it out"; says exactly what happens), **Note to self**, **Think it through** (the owner's "Play it forward": an idiom a new user may not read), **Something to do**, **Link** ("Something to watch or read"), **App to open**. The feeling question is **What's going on?**. The log is the **Journal**.

## 3. Information architecture

- **Blocking (phone, in the Android app):** one new card right under the Strict Mode card: *When you're blocked* → its page. Not on the computer (desktop unchanged) and not in a phone's browser (the data is on the phone). No nav tab: four tabs stay.
- **/blocking/anchors**: the plan (the page). **/blocking/anchors/journal**: insights on top, then the entries.
- **Native**: the block screen, the Strict cooldown screen. **Web**: the 10-second profile pause.
- The Dashboard gets a ready, self-contained card (`AnchorWeekCard`) for the Dashboard session to place; this session doesn't touch the Dashboard.

## 4. Flows

**Set up (calm, about 30 s).** Blocking → *When you're blocked* → the page opens ready: *Breathe for 3 minutes* (a switch), *What's going on?* (a switch), and one-tap starters for the rest (*Note to self*, *Think it through*, *Something to do*, *Link*, *App*). A starter opens its sheet with the field focused; typing creates the anchor (nothing exists until something is written: same rule as a new profile). No Save. The block screen changes from the next block on.

**The moment (block screen, 0-30 s or as long as they want).** The block screen as today (icon, headline, where, Why, Quick Strict, Close in N) plus, in its empty middle: the **Instead** card with one anchor chosen by the plan, *Another* to see the next, and the **What's going on?** chips. One tap on a feeling logs it and brings the anchors set for that feeling to the front. *Add a few words* opens a field (the keyboard comes up over the block screen). Close is never held longer than today; *Open* (link or app) works at once; *I'll do this* marks the choice and leaves Close as it is.

**The profile pause (10 s, web) and the Strict cooldown (native).** The same card, showing only anchors that keep you on the screen (note, think it through, breathe, something to do): links and apps would leave the screen, and leaving the cooldown starts the wait over. No feeling row there (these aren't blocks).

**Looking back.** Blocking card: "You chose something else 9 times this week" (only when ≥ 1). Journal: this week or 30 days: blocks and choices, how you felt (bars), when blocks happen (24 hours), what you chose; then each block, newest first; tap one to fix the feeling, add or change the note, or delete it (Undo). Delete all is in the menu (confirm).

## 5. Screens

1. **Block screen + Instead card** (native, `block/anchors/AnchorPanel.kt`), in the block screen's one new slot. Card: label *Instead* and *Another* on one row (Another stays put whatever the content height); the anchor; its action. Under it: *What's going on?*, the chips, "Only on this phone.", *Add a few words*.
   - Note: the text, Body L. Think it through: three labelled lines (Right now / In 15 minutes / Tonight at bedtime). Something to do: the action, Title M, and *I'll do this* (turns into a quiet "Chosen"). Link / App: the name, the kind ("YouTube channel", "Website", "App") and *Open*. Breathe: a circle at rest with *Start*; running, the circle breathes, the phase is written inside it ("Breathe in" / "Breathe out"), a plain prompt changes every 30 s, the time left and *Stop* sit where *Start* was.
2. **Strict cooldown + card** (native): the card under "Ready at…", same component, kinds limited.
3. **Profile pause + card** (web, `anchors/PauseAnchor.tsx`): under the pause's line; same rules.
4. **When you're blocked** (web page): the person's anchors as rows (icon, the words, "Note · Evenings · When bored", switch). Starters row (chips) to add. *What's going on?* switch + the feelings shown on the block screen (toggle each; *Add your own*). *Journal* row.
5. **Anchor sheet** (web, kit `Dialog` = bottom sheet on phones): the fields for its kind; *When* (Any time, Morning, Afternoon, Evening, Night); *For* (any feeling or some); one honest line of numbers once it has been shown; *Delete* (Undo). *Try it now* on Breathe (a full-screen practice run).
6. **Journal** (web page).
7. **Blocking card** (web) and **AnchorWeekCard** (web, for the Dashboard session).

## 6. The plan (if-then), version 1

Each anchor: *when* (time of day; empty = any time) and *for* (feelings; empty = any feeling). Morning 5-12, Afternoon 12-17, Evening 17-22, Night 22-5.

Choosing the first anchor (pure function, the same in Kotlin and TypeScript, unit-tested):
1. Candidates: on, has content, and (links, apps) not blocked by an on profile right now. Pause and cooldown: only note, think, breathe, do.
2. Keep those whose *when* includes now (any time always fits). None left → no card.
3. A feeling tapped: anchors for that feeling first, then any-feeling ones; anchors only for other feelings drop out.
4. **Same episode, same anchor:** if the last block was under 10 minutes ago and its anchor is still a candidate, it stays first. Retrying never deals a new card (that would reward retrying).
5. Otherwise: more specific first (feeling match, then time match), then the higher "no block in the next 10 minutes" rate (smoothed: (helped + 1) / (shown + 2), so a new anchor gets tried), then the one shown longest ago; and never the same first anchor as the previous episode when there's another.
6. *Another* walks the same order, wrapping.

Learning is only that rate, from this phone's journal: an entry counts for the anchor that was on screen when it closed (or the one acted on); it "helped" when the next block came 10 or more minutes later. Shown plainly in the anchor's sheet ("No block in the next 10 minutes: 7 of 12"), never as "this works". Risky hours are shown in the Journal and under the *When* chips ("Most of your blocks: Night").

Not in version 1 (backlog): per profile or per app ("when Instagram is blocked…"), an "I'm bored" Quick Settings tile, the App info / uninstall pause, the extension's and Windows' block pages.

## 7. Data model and where it lives

- **On the phone only** (version 1): `noBackupFilesDir/anchors.json` (the plan) and `anchors_journal.json` (entries, 90 days, at most 3000), never in Android cloud backup, never synced. Read and written by the native block screen (works offline) and by the web pages through the bridge.
- **Plan:** `{ v, anchors[], ask, shown[], own[], updatedAt }`. Anchor: `{ id, kind (breathe|note|think|do|link|app), on, text?, lines?[3], url?, pkg?, minutes?, times?[], feelings?[], createdAt }`. Breathe is built in (`id: "breathe"`, off until turned on).
- **Journal entry:** `{ id, at, what, where?, profile?, feeling?, note?, anchor?, acted? (did|opened|breathed), breathedS?, closedAt? }`. Only while the plan is set up.
- **"Chose something else"** = *I'll do this*, *Open*, or a minute or more of breathing.
- **Bridge** (`GatekeeperAndroid`): `getAnchors()`, `setAnchors(json)`, `getAnchorJournal(sinceMs)`, `editAnchorEntry(json)`. The phone clamps every size (note 400, do 80, link title 60, think lines 160, URL 500 http(s) only, own feelings 8 × 24, feelings shown 8, anchors 60).
- Account sync and partner counts: proposals only, in `db-options.md`. Nothing applied.

## 8. Privacy

Feelings, notes and the journal stay on the phone; the screens say "Only on this phone." Partners see nothing of it. Uninstalling or clearing the app's data deletes it; Delete all is in the Journal.

## 9. Links are never a bypass

- **At save:** the link (domain, address, YouTube handle) or app is tested against every on profile of this phone with the same rule matching the extension uses (`setMatches`), plus "every website" and allow-only profiles; a YouTube link also checks the YouTube app. Blocked → the field says "Blocked by Work hours." and nothing is saved.
- **At show:** the phone checks again against its profiles; a link or app blocked by then is skipped.
- Opening goes through the normal browser or app, so the blocker still applies after. No pass, no exemption.
- **Strict Mode locked:** nothing here loosens a block, so the page stays fully editable (same checks). A safe "pass" for a blocked educational video is a follow-up decision, not built.

## 10. States and ranges (harden)

| Case | Behaviour |
| --- | --- |
| Not set up | Block screen exactly as today; Blocking card says what it's for. |
| Only *What's going on?* on | Block screen shows the feelings row, no card. |
| Nothing fits now (all anchors for Night, it's noon) | No card; feelings row if on. |
| 400-character note | Wraps; the panel scrolls between the header and the fixed bottom buttons, which never move. |
| 30 *something to do* items | One at a time; *Another* walks them. The page lists all 30. |
| Rapid repeated blocks | Same anchor within 10 minutes; every block is its own journal entry. |
| Offline | Everything native works; the page reads and writes through the bridge (no network). |
| Strict locked | Unchanged behaviour; Quick Strict slot as today. |
| Countdown 0 ("Right away") | Card shows; Close is ready at once. |
| Reduced motion | Breathing circle stays still; the phase and its seconds are written inside it ("Breathe in · 3"). |
| TalkBack | Phase changes announced politely; every control labelled; the circle is one node, "Breathing guide". |
| Font 130% | Texts wrap; card scrolls; nothing clips. |
| Older app (no bridge methods) | The card on Blocking isn't shown; pause unchanged. |
| Keyboard won't open over the block screen (some phones) | The feeling is logged; the note can be added in the Journal. |

## 11. Motion (animate)

- Breathing: about 6 breaths a minute, 4 s in, 6 s out, scale 0.6 → 1.0 → 0.6 on a smooth sine-like curve, transform only, driven by the time since Start so the words and the circle never drift; Stop is instant. Reduced motion: no scale.
- Card change (*Another*): a 150 ms cross-fade, no slide. Feeling chip: state layer only (seen often). "Chosen": 150 ms. No confetti, no haptic patterns; one light tick on a feeling tap where the app already uses ticks.

## 12. Copy (clarify)

- Card label: **Instead**. Feelings: **What's going on?** · "Only on this phone."
- Breathing prompts (≤ 55 characters each): "Let it rise and fall." · "You don't have to act on it." · "Notice where you feel it." · "It's allowed to be here." · "Nothing to fix. Just this breath." · "Stay with it a little longer." End: "You stayed with it for 3 minutes."
- Blocking card, not set up: "A note from you, a breather or something to do, on the block screen."
- Count: "You chose something else 9 times this week." Never "only", never a streak.

## 13. Hooks into shared files (the whole footprint)

| File (being edited elsewhere) | Change |
| --- | --- |
| `block/BlockScreen.kt` | one parameter `anchors` and one slot in the middle column |
| `block/BlockOverlay.kt` | one call: `anchors = Anchors.forBlock(…)` in `show()` |
| `ui/screens/Strict.kt` | one call in `CooldownScreen` |
| `ui/screens/Dashboard.kt` (`Bridge` only) | four methods |
| `web/src/pages/BlockingPhone.tsx` | one component under the Strict card |
| `web/src/blocking/PauseScreen.tsx` | one component under the line |
| `web/src/App.tsx` | two routes and the dev route |

Everything else is new: `block/anchors/*`, `web/src/anchors/*`, `web/src/dev/anchors/*`, `shared/anchors.ts`, tests.

## 14. Build order

1. `shared/anchors.ts` + tests. 2. Kotlin model, store, pick, guard + tests. 3. Native card and breathing + hooks + Roborazzi. 4. Bridge. 5. Web page, sheets, journal, card, pause card, Dashboard card. 6. Dev pages. 7. Checks, screenshots, PR, CI.

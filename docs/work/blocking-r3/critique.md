# Blocking area, round 3: critique (before)

⚠️ DEGRADED: single-context (the repo's CLAUDE.md forbids subagents, so Impeccable's two isolated assessments ran as one; no detector overlay). Evidence: 412 px light/dark screenshots in Android WebView mode (`/blocking`, `/blocking/strict`, `/blocking/strict?d=computers`, `/dev/blocking/pause`, `/blocking/hide/youtube|instagram`) and the code. The native block screen was read from `BlockScreen.kt`; its Roborazzi image comes from CI.
Concerns used: the owner's F-010, F-011, F-012, F-002 and rules (nothing jumps, 44 px, no needless steps, in place, no shaming, calm M3, plain names).
Ranked, flows before visuals, at most 12 per area.

## A. The moment of regret (block screen, wait screen, Strict)

1. **P0 · F-010 · No way to lock yourself in at the moment of weakness.** The block screen offers only "Why was this blocked?" and "Close". The wait screen offers "Never mind" / "Continue". Strict Mode is reached only through Blocking → Strict Mode → device → pick a method → confirm: at least 5 taps, in a calm moment. Fix: one split button on both screens, one tap = locked.
2. **P0 · F-010 · The only existing "lock for a time" is the Timer method, and it replaces what you chose.** `StrictModeManager.turnOn` rewrites `Timer.lockedUntil`; `tick` turns Strict Mode off when it runs out. Reusing it would overwrite method/PIN/partners and drop you out of Strict Mode. Fix: a layer (`quickLockUntil`) that never touches the method.
3. **P1 · Unlock screens will contradict a quick lock.** Cooldown, PIN, charger and partner all offer an unlock path today; during a quick lock every one must say "Locked until 3:42 PM" and offer none.
4. **P1 · "All devices" is not true today.** Computers/browsers are enforced by the database; other phones pull profiles about every 10 minutes and keep Strict Mode on-device. The UI must say which devices were locked and which will follow.
5. **P1 · F-012 · Two different "wait" idioms.** Native Close is the progress bar ("Close in 7"); the web wait screen has a separate thin track above two buttons, so the eye reads one thing (the bar) and acts on another (the button).
6. **P2 · Wait screen: "Never mind" is an outline button on the left, "Continue" a disabled tonal on the right.** The safe action is the visually heavier one, which is right, but both are 40 px high on a phone, below the native 56 px and the 44 px rule.
7. **P2 · Strict device page is five taps deep and only opens from the Blocking card.** Fine for setup; just not reachable from where regret happens (see 1).
8. **P2 · The Strict list copy has a "Turning one off takes a step you choose" paragraph before the first device.** Over-explained for a returning user; one line is enough.
9. **P3 · Native block screen: "Close" is a primary filled button while the countdown runs, in the primary-container colour at 35% fill.** Calm and fine; keep it as the shape reference.

## B. Hide distractions

1. **P0 · F-011 · Hidden on phones by default.** Section absent from `/blocking` on a phone unless a Settings switch is on; the Settings row ("Hide distractions on phones") is a setting about a setting.
2. **P0 · Two taps to flip one phone option.** Tile → page of 26 switches (YouTube) where 3 work on the phone, marked only by a tiny phone glyph at 16 px, with a tooltip as the only explanation (tooltips do not exist on touch).
3. **P1 · Dishonest by omission.** On a phone, 23 of 26 YouTube switches do nothing on that phone. Only a browser with the extension honours them. Nothing says so in words.
4. **P1 · No evidence in the switch.** The app already records time per screen (Shorts, Reels, comments); the decision is a guess. Show last-7-days time only where it exists.
5. **P1 · `ON_PHONE` is hand-copied** in `Distractions.tsx`. Checked against `ProfileSync.hideProfile`: the eight options match (YouTube feed/shorts/comments; Instagram reels/explore/storiesAll/homeToInbox; X following). Keep one source of truth in `shared/declutter.ts`.
6. **P2 · "Hide the home feed" on the phone means "open Subscriptions instead"** (the phone cannot hide part of another app's screen). The label should say what happens: "Open Subscriptions instead of Home".
7. **P2 · Nested rows with an arrow glyph and "Hidden with the sidebar"** make a 26-row page read like a form.
8. **P3 · Master switch in the top bar** switches the whole site; with 3 phone options on, one switch hides 23 inert ones. Per-option switches are what the phone needs.

## C. Blocking page

1. **P1 · The Strict card is a summary, not an action.** It says "This phone: Off" and offers nowhere to turn it on from here (by design in round 2). Quick Strict is the answer for the impulse; setup stays on the device page.
2. **P2 · Adult content card sits above where Hide distractions will return.** Order must stay: Strict, Profiles, Hide distractions (phone options first), Adult content.
3. **P3 · FAB overlaps the last card at 412 × 860** (clears on scroll).

## D. Native block screen (from code)

1. **P1 · Everything is centred in one column; "Why was this blocked?" and "Close" are the only actions.** Room for one more calm action above Close; do not shame, do not add a danger colour.
2. **P2 · The reason expands in place (good); a Quick Strict option panel must do the same and must not push Close** (controls never move).
3. **P3 · Headline style `headlineMedium` is the largest text; keep.**

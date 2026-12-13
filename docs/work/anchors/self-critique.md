# When you're blocked: self-critique

Step 7 of the owner's process: `/impeccable critique` as the owner would, with every screen scored out of 10. Anything under 9 is fixed, then polished, then critiqued again (two rounds at most). Whatever is left goes to `docs/backlog.md`.

⚠️ DEGRADED: single-context (the owner's rules allow no sub-agents). Assessment A ran here first. Assessment B is the detector: on the changed files (`detect --json --changed`: no findings) and on six dev pages at 412×915. That scan found only false positives:
- Roboto, which is pinned by the brief.
- The kit's segmented button, whose segment divider was read as a side stripe.
- The hidden hours table, now wrapped (see Round 1).

**Evidence**
- Web: the dev pages at 360/412/600 px, light and dark, from a preview build.
- Native: Roborazzi images from CI run 49075925377 (branch `ci-screenshots-pr-26`).

## Round 1

### Scores per screen (out of 10, as the owner would)

| Screen | Score | Why not higher |
|---|---|---|
| Native block screen with Instead and What's going on? | 8 | F1, F5 |
| Blocking card | 9 | none |
| When you're blocked page | 9 | none |
| Its sheets (note, think, do, link, app, breathe) | 8 | F3, F4 |
| Journal | 8.5 | F6 |
| Pause card (profile edit) | 9 | none |
| Strict cooldown card | 9 | none |
| The page outside the Android app | 9 | none (was 6 before Round 1's first fix) |

### Nielsen heuristics (whole feature)

| # | Heuristic | Score | Key issue, and what earns the next point |
|---|---|---|---|
| 1 | Visibility of system status | 3 | F1: a long note at 130% is cut off with no sign that it scrolls. F1 → 4 |
| 2 | Match with the real world | 3 | F3: "No block in the next 10 minutes: 7 of 7" reads like a formula. F3, F4 → 4 |
| 3 | User control and freedom | 4 | Close is never held longer; every delete has Undo; Another is always one tap |
| 4 | Consistency and standards | 3 | F6: the day labels in the journal look like section headers. F6 → 4 |
| 5 | Error prevention | 4 | Links and apps are checked against the profiles when saved and when shown |
| 6 | Recognition rather than recall | 3 | F4: the For rule has to be worked out. F4 → 4 |
| 7 | Flexibility and efficiency | 3 | One tap for a feeling; no shortcut to set things up from the block screen (on purpose: block pages never edit) |
| 8 | Aesthetic and minimalist design | 3 | F5: a privacy disclaimer sits in the middle of the block screen. F5 → 4 |
| 9 | Error recovery | 3 | "Couldn’t save on this phone. Try again." gives no cause, but the plan is still in memory |
| 10 | Help and documentation | 3 | A short line per section; nothing more is needed for a new user |
| **Total** | | **32/40** | **Good** |

### Findings

| ID | P | H | Where | What | Fix |
|---|---|---|---|---|---|
| F1 | P1 | 1 | Native block screen (`AnchorPanel.kt`), 10p at 130% | A 400-character note is cut at the bottom of the panel. It scrolls, but nothing shows that it does. | Fade the bottom edge while there is more below. |
| F2 | P2 | n/a | `AnchorScreenshotTest.capture` | The block-screen `_dark` images render light: the theme change is never waited for. Only a verification gap. | `compose.waitForIdle()` after switching to dark, as `ScreenshotTest` does. |
| F3 | P2 | 2 | Sheets › Stats (`AnchorSheet.tsx`) | "No block in the next 10 minutes: 7 of 7." | "Chosen 7 times. 7 of them were followed by 10 minutes with no block.", with plain words for once and for none. |
| F4 | P2 | 6 | Sheets › For | "Shown first when you tap one of these, and not for other feelings." is hard to parse. | "Comes first when you tap one of these. Left out for other feelings." |
| F5 | P2 | 8 | Block screen, under the feelings (native and replica) | "Only on this phone." stands alone in front of "Add a few words". In a craving moment it reads like small print. | Keep it only as the open field's supporting text, where words are typed. The closed row is just "Add a few words". |
| F6 | P3 | 4 | Journal › Blocks | "Blocks" and the day label right under it ("Yesterday") look alike. | Day labels in a smaller label style. |
| F7 | P3 | 4 | Native app anchor (10f) | When the icon can't load, an empty grey circle shows (Robolectric only; a missing app is never shown). | Backlog: a first-letter mark, as on the web. |
| F8 | P3 | 4 | Pause screen (existing) | "Never mind" is wider than "Continue in 10". This predates this work, and `PauseScreen.tsx` is a collision file. | Backlog. |

Already fixed in this round, before scoring:
- Outside the Android app, the page and the journal showed controls that saved nowhere. They now say "Set this up in the Gatekeeper app on your Android phone. It stays on that phone." (`NotHere.tsx`)
- The hidden hours table took layout space (detector `text-occlusion`). It is now wrapped.
- The native long-note test was 337 characters. It is now exactly 400.

**What's working**
- The wait is the help. Nothing is added to the path, Close never waits longer, and nothing changes until it is set up.
- One thing at a time, with Another: no wall of options at the worst moment.
- Links can't become a bypass: the profile is named at save time, and the link is checked again when shown.

**Personas**
- *Casey, distracted on a phone:* one tap for a feeling, one tap for Another, everything in thumb reach. F1 is the only place where content hides.
- *Sam, with a screen reader:* every chip and switch is labelled; Another announces the new item; the hours chart has a table. No red flags.
- *Someone in a craving (project-specific):*
  - F5 adds reading at the wrong moment.
  - The breathing guide needs one tap on Start, which is intended: it never starts by itself.

Questions skipped: the owner's process goes straight on to fix everything under 9, then polish.

### Fixes and polish after Round 1

- **F1:** the native panel fades its bottom edge while there is more below. The web replica does the same.
- **F2:** the screenshot test waits for the dark theme before taking the dark image.
- **F3:** the stats line now reads "Chosen 4 times. No block in the 10 minutes after, each time." It also has plain wording for once, for none, and for some.
- **F4:** the For line reads "Comes first when you tap one of these. Left out for other feelings."
- **F5:** "Only on this phone." now appears only under the open field. The closed row is just "Add a few words".
- **F6:** the journal's day labels use a smaller label style than the section headers.
- **Polish (360 px walk):** "Ask on the block screen" was cut to "Ask on the block scr…". The title now wraps.
- **New finding during the walk (F9, P1):** on a 360×640 phone with What's going on? turned on, the Instead card sat entirely under the fade (Roborazzi 10q). The headline wrapped to two lines. With a plan, the block screen now uses a headline one step smaller: 24 sp fits on one line at 360 dp (296 of 312 dp, measured in Roboto). Today's 26 sp wraps. Screens without a plan are unchanged.

## Round 2

Checked against:
- the CI images for `321fb8a`, where dark images are now dark and the fade shows at 130%;
- the preview build at 360, 412 and 600 px, light and dark.

| Screen | Round 1 | Round 2 | Note |
|---|---|---|---|
| Native block screen with Instead and What's going on? | 8 | 9 | F1, F5 and F9 fixed. The card's top stays visible on small phones, and the fade says there's more. |
| Blocking card | 9 | 9 | |
| When you're blocked page | 9 | 9 | The Ask title wraps at 360 px. |
| Its sheets | 8 | 9 | F3 and F4 fixed. |
| Journal | 8.5 | 9 | F6 fixed. |
| Pause card | 9 | 9 | |
| Strict cooldown card | 9 | 9 | |
| The page outside the Android app | 9 | 9 | |

Nielsen, whole feature: 1 → 4, 2 → 4, 4 → 4, 6 → 4, 8 → 4. Heuristics 3 and 5 stay at 4; 7, 9 and 10 stay at 3. **Total: 37/40, Excellent.**

### Left for the backlog

- **F7:** a first-letter mark when an app's icon can't load (native).
- **F8:** the pause screen's "Never mind" is wider than "Continue in 10". It predates this work.
- **Very small phones:** with Quick Strict and What's going on? both on, the card shows only its top until you scroll. It works, but it's tight.

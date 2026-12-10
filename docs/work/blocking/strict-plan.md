# Strict Mode on phones: shape (round 2)

Scope: the Blocking page card, the device list, the Computers and browsers page, choosing how you unlock, and a phone's page seen in a browser. Phones only (`useNarrow()`); the desktop list + pane layout stays as it is. Web layer only; the native Strict screens are untouched.

Assumptions (no discovery round; the owner's brief answers it): the person is the owner or someone like him, on their phone, who wants their blocks to hold when a craving hits, and opens Strict Mode either to set it up once or, later, to check it's still on. The mood to design for is "calm, confident, on my side". Never guilt, never threat.

## 1. Job and audience

- **First visit:** "What is this, and is it for me?" Then: pick how unlocking works, turn it on.
- **Later visits:** "Is it on, everywhere?" and occasionally "How do I unlock?"
- **Seen from a browser:** "Is my phone covered?" They cannot change a phone's Strict Mode here, and must not be left wondering why.

## 2. Outcome and proof

Success: in one glance at the Blocking page you know where Strict Mode stands on each device; in two taps you're on the device; on the device page you choose how you unlock, then turn it on, without reading a wall of text.

## 3. Direction

Stay inside the existing Material 3 world (tokens, kit, Roboto, MD icons). The Strict surfaces get structure and words, not a new look.

- **One vocabulary of states, everywhere** (card, list, pages):
  - **Off**
  - **Locked**: with how it unlocks ("Locked · wait 15 min to unlock")
  - **Unlocked**: with when it locks again ("Unlocked · locks again in 12 min")
  - **On, outside its hours**: "On · locks at 9 AM"
  - **Not set up yet** (a phone that has never reported)
- **State is carried by an icon + a word**, never by colour alone: `lock` (locked), `lockOpen` (unlocked / on outside hours), `shield` outline (off).
- **No red, no ✕.** What Strict Mode keeps safe is written as what *stays* ("Profiles stay on"), with neutral bullets.

## 4. Screens

### Blocking page card (`StrictCard`)
- A tonal card (calm: `surface-container-high`, primary accent on the icon only; the old filled primary slab is gone), whole card is one button to the device list, chevron at top right.
- Header: shield icon + "Strict Mode".
- One line per device group, max 3 lines (this phone, computers and browsers, other phones; "+2 more phones" beyond): device icon, name, state word with its lock icon on the right. Rows are a summary, not separate buttons.
- When nothing is on: under the header, one inviting line, "Keeps your blocks in place when it counts. You choose how to unlock." The device lines still show "Off" so the card never changes shape (controls never move).
- No "Turn on" button: turning on is per device and happens on the device's page, after choosing how you unlock.

### Device list (`/blocking/strict`)
- Intro line (once, muted): "Turning off a block takes a step you choose, like a short wait. Each phone has its own Strict Mode; computers and browsers share one."
- One 64 dp row per device: tonal device icon, name, state line (same vocabulary), chevron. The tiny On/Off pill goes.
- "This phone" first (inside the app it opens the native screen, as today), then Computers and browsers, then other phones.

### Computers and browsers page
Order follows the decision: what it is → how you unlock → when → what it keeps → act.
1. **Status block**: state icon + state title ("Off", "Locked", "Unlocked · locks again in 12 min") + "Covers every computer and browser signed in to your account."
2. **How you unlock** (radio group, `role=radiogroup`): five 56 dp rows, all the same: leading icon, title + one line, trailing radio. The chosen one's options open directly under it, inside the group:
   - Wait: a 3 × 2 grid of equal chips (1, 5, 10, 15, 30, 60 min), so nothing wraps unevenly or gets cut off.
   - PIN, typing, timer, partner keep their existing inputs.
   - One line: "After that, you can unlock for 15 or 30 minutes, or turn Strict Mode off."
3. **Only at certain hours**: the existing switch row and day/time pickers.
4. **While it's locked**: a calm summary list (neutral dot bullets):
   - Profiles stay on. You can still add new ones.
   - Categories stay as they are.
   - Devices stay on your account, and you stay signed in.
   - These settings stay as they are.
5. **The action, last and full width** (thumb reach): "Turn on Strict Mode" (off); "Unlock" (locked, not a timer); "Turn off" with "Lock now" beside it (unlocked); nothing but the time for a running timer.
- **While locked:** the method group collapses to the chosen method as one read-only row ("Wait 15 minutes to unlock") with the line "You can change this after you unlock." The hours card shows its summary only. Nothing dimmed without a reason.
- The confirm sheet stays (it states the consequence), with rewritten copy.
- Bottom padding clears the navigation bar.

### A phone, seen in a browser
- Title: the phone's name. Status block: state icon + state ("Locked", "Off", "Unlocked · locks again in 12 min", "Not set up yet") + "Last seen 5 min ago".
- **How it unlocks**: one row with the method's icon and name (from what the phone reports), when on.
- **While it's locked, on this phone**: calm summary:
  - Profiles and rules stay on.
  - Blocking can't be switched off in Android settings.
  - Gatekeeper can't be uninstalled or stopped.
  - These settings stay as they are.
- **Why here?** One line: "A phone's Strict Mode guards the phone itself, so it can only be changed on that phone."
- **Next step**: "To change it, open Gatekeeper on {phone} and go to Blocking › Strict Mode." plus a tonal button "Computers and browsers" to set up the one you *can* change from here. No dead end.

## 5. Copy (all Strict Mode copy on phones; shared lines also reach the desktop's text, never its layout)

| Where | New |
|---|---|
| Method: Wait | "Wait" · "Wait a few minutes, then unlock" |
| Method: PIN | "PIN" · "Someone you trust keeps the PIN" |
| Method: Typing test | "Typing test" · "Type out a few lines of random words" |
| Method: Timer | "Timer" · "Stays locked until a time you pick" |
| Method: Partner | "A partner" · "A partner says yes" |
| Wait note | "After that, you can unlock for 15 or 30 minutes, or turn Strict Mode off." |
| Confirm | "Turn on Strict Mode?" · "To unlock, you'll wait 15 minutes." / "…enter the PIN." / "…type 30 words." / "…ask a partner." / "It stays locked until {time}." |
| Card, nothing on | "Keeps your blocks in place when it counts. You choose how to unlock." |

The desktop's ✕ list and its heading keep their own wording (changing them would mean changing its layout): noted in the report.

## 6. States and ranges for the dev pages

Strict off everywhere; computers locked (wait); computers unlocked for 12 min; computers on outside its hours; this phone locked + computers off; several phones (3 phones, one never reported, a long name); a phone seen in a browser: off, locked, unlocked; timer running.

## 7. Constraints

- `StrictSection` keeps the desktop markup. The phone page is a new component (`blocking/StrictComputers.tsx`) sharing the save logic through a hook extracted from `StrictSection` (`useStrictDraft`), so behaviour (auto-save, RPC, toasts) is identical.
- 48 dp rows, 44 px targets, 16 dp gutters; tokens only.
- Native: a phone's own Strict Mode screen is native and unchanged. The method the phone reports (`meta.strict.method`) is enough for the browser page; the wait length is not reported, so the browser page names the method only.

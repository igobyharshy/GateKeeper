# Partners on the phone: two prototypes

**A, people first:** Partners is a list of people. Each person has one page that holds everything between you (what they see of yours, what you see of theirs, their asks, their blocks), and adding someone starts with what you want to happen: share my days, ask to see theirs, or use a code.

**B, what's new first:** Partners opens on what needs you (new links, unlock asks, blocks), then two plain lists, "You share with" and "Shared with you". Every send is a named request ("Ask Robin to see my days") with the message shown before you send it.

These are prototypes only. They use no real app logic, no network, no database and no migrations, and they don't touch the desktop layout. Nothing is merged.

## Open them

| | Phone (open on a phone, or narrow the window) | Data sets |
| --- | --- | --- |
| A | `/dev/partners-a` | `?data=none`, `one` (default), `many`, `waiting`, `long`, `error` |
| B | `/dev/partners-b` | same |

- Add `&theme=dark` (or `light`) to force a theme.
- On a wide screen the page shows in a 412 × 915 phone frame. There's a link to the other variation and a theme toggle.
- The dashed **Prototype controls** box at the bottom isn't part of the design. It switches data sets, and it fakes what would arrive from outside:
  - a link someone sent you (one that shares, one that asks, an expired one)
  - a partner asking for a Strict unlock
  - a partner's block
- **Codes:** any 6 letters or numbers "work" and bring up an invite from Robin. A code that starts with **Z** is a wrong code. Your own waiting code (`K7Q2PX` in the "many" data) shows the "this is yours" state.
- Only the Partners tab works. Other tabs show a snackbar.
- The routes are outside the sign-in gate (`web/src/App.tsx`), so the Vercel preview opens them without an account. They're not linked from the navigation.

Screenshots (412 px, 2×): `a/` and `b/`, each with `contact.png` and a `dark/` sample. The current design is in `current/` (with `flows.md`). Re-take them with `python3 tools/screens/protos.py a|b OUTDIR [regex] [--dark]` and the preview on :4173. The script fails if a prototype makes any request outside the app.

## The two ideas

### A, people first

- **List:** one row per person, whatever the direction. The sub line says the relationship: "Sees your categories", "Shares their days with you", or "Sees your score · shares theirs".
  - No arrow and no kebab. The whole row opens the person.
  - A person who is asking for something rises to the top as a tonal card with Allow / Not now.
- **Person page:** a header, their asks, a "Their days" card that opens their day, "Blocked recently", then **What they see of yours**. Those are three plain choices, plus "Pick each part", a blocks switch and what being a partner includes. All of it saves as you change it. Stop rows go last, each with Undo.
- **Add partner** opens a small menu right above the button:
  - **Share my days** opens a full-height sheet with the link ready on top. Pick what they see below it, then Send link or Copy.
  - **Ask to see their days** opens a small sheet with the link ready.
  - **I have a code or link** opens a field that checks the code as soon as it's complete.
  - On the empty page, the same three choices are on the page itself.
- **Links you sent** wait under "Not opened yet", saying what they share and when they end. You can copy, send again or cancel them, with Undo.

### B, what's new first

- **New** (only when there's something):
  - links someone sent you, answered right on the card (an ask has the level picker inline)
  - unlock asks
  - new blocks, which open that person's day
  - an expired link, with Close
- **You share with:** each row has a chip with its level. Tapping the row opens a menu anchored to the row with:
  - the three levels
  - "Pick each part…"
  - "Tell them about blocks"
  - "Stop sharing", with Undo
- **Shared with you:** each row shows today's time and opens their day.
- **Add partner** opens a request form (on the empty page the form *is* the page):
  - their name ("Only you see this")
  - the direction: "Ask Robin to see my days" or "Ask to see Robin’s days"
  - the level, in a fixed-height slot so nothing moves
  - **the message they'll get**, shown as a bubble, then Copy / Send to Robin
  - "Have a code or link?" switches to the code field
- **Requests you sent** are named rows ("Waiting for Robin"). Each opens the message again, with Send again and Cancel.

## Decisions I made instead of asking

1. **Invite or request?** Neither word on its own. "Invite" hides which way the data flows, and that was the real confusion behind "You see / See you" and "They see my days / I see their days".
   - **A** gives each direction its own verb: *Share my days* is an offer, *Ask to see their days* is a request.
   - **B** makes every send a *request* to a named person, because a name makes the direction obvious ("Ask Robin to see my days").
   - Both drop "invite", "Enter a code", "You see" and "See you".
2. **Default level is Categories.** It's the middle ground: enough to be useful, with no app names. "All my days" is one tap away.
3. **"Tell them when something is blocked" is a new switch** (on by default), and the notice only says as much as the level allows. Adopting it needs **a server-side mask** for block notices. Today blocks reach every partner with the site name, so this is a backend change and would need a migration. None was run.
4. **Links are made on the first Send or Copy**, so opening and closing the sheet leaves nothing behind. A real backend could create the code when the sheet opens and discard it if it's never sent.
5. **Strict unlocks:** sharing your days also lets that person allow your unlocks. Both variations say this where you share, and when you stop ("They won’t see your days or allow your unlocks").
6. **Asks get no Undo on Allow:** the unlock is time-boxed and the person asked for it.
7. **The native share sheet:** Send uses `navigator.share` and falls back to copying. The Android WebView has no `navigator.share`, so the real app needs a small native share bridge, next to the haptics bridge.
8. **Haptics** go through `web/src/dev/partners/haptic.ts`. It calls `window.GatekeeperAndroid.haptic(kind)` only if that exists, and does nothing until the native bridge does.
9. **Kit sheet bug found:** in a tall bottom sheet, the handle and title can shrink, so the first row slides under the title. The prototypes work around it in `proto.css` (`flex-shrink: 0` on the sheet's fixed parts, and the body scrolls in full-height sheets). The real fix belongs in `web/src/styles/phone.css`, out of scope here.
10. **Small shared additions:** two icons in `web/src/ui/Icon.tsx` (`share`, `key`) and the two routes in `App.tsx`. Nothing else outside `web/src/dev/partners/` changed.
11. **Out of scope** (from the brief): the partner's dashboard itself (a stand-in "day" card is shown), sign-in for brand-new partners, and native notifications.

## Copy: before and after

| Where | Today | A | B |
| --- | --- | --- | --- |
| Add button | Invite | Add partner | Add partner |
| Add sheet title | Invite a partner | (menu) Add a partner | Add a partner |
| Direction, mine | They see my days | Share my days · *They see my days, as much as I choose* | Ask Robin to see my days · *You choose what they see* |
| Direction, theirs | I see their days | Ask to see their days · *They choose what you see* | Ask to see Robin’s days · *They choose what you see* |
| Main action | Create link → Copy → Done | Send link / Copy (the link is ready, no "Create") | Send to Robin / Copy (with the message shown) |
| Link details | Or the code K7Q2PX. Works once, for 14 days. | Code K7Q2PX · Works once, for 14 days | Works once, for 14 days · code K7Q2PX |
| Code entry | Enter a code → Continue | I have a code or link · *Someone sent me one* (checks itself) | Have a code or link? (checks itself) |
| Own code | This is your own invite | This is your link. Send it to the person you’d like to add. (+ Copy / Send) | That’s your own request to Robin. You can send it again. (+ Send again) |
| Wrong code | Invite not found or expired | That code doesn’t work. Check it, or ask for a new link. | same |
| Expired link | Invite not found or expired · Back | This link doesn’t work any more · Links work once, for 14 days. Ask the person who sent it for a new one. | same |
| Section: whose days I see | You see | (rows) Shares their days with you | Shared with you |
| Section: who sees mine | See you | (rows) Sees your categories | You share with |
| Pending | Invite sent · Waiting for them to accept | Not opened yet · Link to share your days · Sent 2 h ago · ends in 14 days | Waiting for Robin · Sent 2 h ago · ends in 14 days |
| Levels | Everything / Categories / Score only | All my days / Categories / Score only, each with a line saying what it shows | same |
| Edit sheet | What Priya sees | What they see of yours (on Priya's page) | What Priya sees (menu at the row) |
| Stop | Stop sharing with Sam? · They won't see your days any more. · Keep / Stop sharing | Stop sharing my days · *They won’t see your days or allow your unlocks* → snackbar with Undo | Stop sharing → snackbar with Undo |
| Strict ask | Asking you · Sam asks to unlock for 15 minutes · Don't allow / Allow | Asks for 15 minutes off Strict Mode · 4 min ago · Pixel 8 · Not now / Allow | Sam asks for 15 minutes off Strict Mode · Not now / Allow |
| After answering | (nothing) | Sam has 15 minutes off Strict Mode / Sam’s Strict Mode stays on | same |
| Blocks | Partners' blocks · Sam hit reddit.com 2 times | reddit.com blocked twice · 20 min ago · Pixel 8 (only as much as their level shows) | Gatekeeper blocked reddit.com for Sam, 2 times |
| Incoming, shares | Invite · Sam wants to share their days with you · You'll see their dashboard (categories). | Partner link · Robin wants to share their days with you · You’ll see their categories and score. They can change this any time. | (card in New) same, Accept / Not now |
| Incoming, asks | Sam asks to see your days · You can change this or stop any time. | Robin would like to see your days · Choose what they see. You can change it or stop any time. · Share my days / Not now | same, levels inline |
| Empty | No partners yet · Invite | Partners help you stay on track · Share your days with someone you trust, or see theirs. + the three ways | Partners help you stay on track · Ask someone you trust to see your days, or ask to see theirs. + the request form |
| Load error | Couldn't load: Failed to fetch | Couldn’t load your partners · Check your connection and try again. · Try again | same |

Every string for each variation is in one object: `web/src/dev/partners/copyA.ts` and `copyB.ts`.

## Motion and haptics

Timings come from DESIGN.md. Everything turns off with `prefers-reduced-motion`.

| What | How |
| --- | --- |
| Press feedback | Scale to 0.98 over 100 ms on rows, cards and buttons |
| Sheet | Springs up over 320 ms with a `linear()` spring and about 1.5% overshoot. The scrim fades in. |
| List entrance | Rows rise 8 px and fade in over 180 ms, 30 ms apart (capped at 6 rows). Rows that leave fold away. |
| Pages | Push slides in over 280 ms. Back slides out the other way, and the list keeps its scroll position. |
| Menus | Open from where you tapped: from the button in A, from the row in B. |
| Haptics | `tick` when a level or direction changes. `confirm` on Send, Accept or Allow. Nothing on Copy, errors or wrong codes. |

## Critique: what was applied and what was ignored

The current design scored 21/40 (`critique-current.md`). Its findings and the owner's gut list became the 10-item `brief.md`.

- **A** scored 29/40 (`critique-a.md`).
  - All must-fixes are applied: blocks follow the level, no sheet jump, the code field gets the keyboard, your own code can be sent, Back keeps scroll, copy fixes, ARIA fixes.
  - Ignored: Undo on Allow (the unlock is time-boxed and was asked for) and the name shown twice (standard M3 top bar plus header).
- **B:** see `critique-b.md`.

The Impeccable interview step was skipped because the owner asked not to be stopped with questions. The brief and the gut list were used as the answers.

## Check on a real phone

These can't be checked in this sandbox:

- [ ] Open both URLs in the Android app's WebView. Do the sheets spring and the lists animate without jank?
- [ ] Send link: in the WebView it copies (there's no native share). In mobile Chrome it should open the system share sheet.
- [ ] The keyboard opens on the code field (A, B) and on the name field (B) when the sheet opens.
- [ ] TalkBack: the level radios, the "Pick each part" button, the code read as letters, and the B row menu (menuitemradio).

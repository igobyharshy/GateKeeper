# Critique: Partners on the phone, as it is today

Method: dual-agent (A: design review sub-agent · B: detector sub-agent). `/impeccable critique`, run once over every Partners flow (screens in `current/`).
Design health: **21/40 (Acceptable: significant improvements needed)**.

## Detector (Assessment B)

- Source scan (`impeccable detect` on Partners.tsx, asks.tsx, lens.tsx, share.ts): 0 findings. The scan does not judge layout.
- Rendered scan (CDP, 412x915, 5 states): **skipped-heading** (h1 "Partners" then h3 section titles; real, WCAG 1.3.1) ×4; overused-font (Roboto) ×5, false positive (Roboto is the design system); side-tab on the segmented button ×2, false positive (the segment divider).
- Contrast, undersized text: no findings (light theme only). The detector has no tap-target rule.

Questions skipped: the owner asked for no stops; the brief (`../brief.md`) decides scope instead.

# Design review (Assessment A)

### 1. Design-specificity verdict

The parts are built for this product: the consent model (an invite does nothing until accepted), the three sharing levels with switches for each part (titles and addresses tied to apps), and a partner dashboard that reuses your own dashboard read-only. An unrelated product could not use these unchanged. The surface around them is generic and in places clumsy: a stack of outlined cards, cramped list rows, bottom sheets that clip their own first control, and copy that drifts from "calm" into "watching" (the "Partners' blocks" feed and the red badge). The bones are about 8/10. The phone execution is about 6/10.

### 2. Nielsen heuristics (total 21/40)

| # | Heuristic | Score | Key issue | Next point from |
|---|---|---|---|---|
| 1 | Visibility of system status | 2 | "Invite sent" (nothing was sent); pending invites show no direction or expiry; any error reads as "Not shared with you any more" | F7, F11, F12 → 3 |
| 2 | Match with the real world | 2 | "See you" / "You see"; "Where your time went" on Sam's dashboard; "hit an opens limit"; "(categories)" | F8, F10, F23, F33 → 3 |
| 3 | User control and freedom | 3 | Cancelling an invite is instant with no undo; no retry anywhere | F19, F6 → 4 |
| 4 | Consistency and standards | 2 | Chevron and ⋮ swap order between sections; a chevron means "go to page" in one section and "open sheet" in the other; stop sharing uses a sheet instead of the kit's `Confirm`; the code button copies the link | F13, F14, F16, F18 → 3 |
| 5 | Error prevention | 2 | Someone else's request starts at "Everything"; the invite limit is only discovered after tapping | F4, F27 → 3 |
| 6 | Recognition rather than recall | 3 | Pending rows don't say who sees whom; partnership duties (asks, block notices) are never shown | F5, F12 → 4 |
| 7 | Flexibility and efficiency | 2 | No native Share on Android; pasting a link into "Enter a code" works (good) | F20, F22 → 3 |
| 8 | Aesthetic and minimalist design | 2 | Squeezed pending row, clipped segmented button and field label, 13 controls in the invite sheet | F1, F2, F3, F21b → 3 |
| 9 | Recognise and recover from errors | 1 | "Couldn't load: Failed to fetch" with no retry; raw server text in toasts; "Invite not found or expired" offers no next step | F6, F7, F25, F34 → 2 → 3 |
| 10 | Help and documentation | 2 | "Works once, for 14 days" and "You can change this or stop any time" are good, but nothing says what a partner can do | F5, F17 → 3 |

### 3. Cognitive load

The checklist has 4 failures, which the rubric rates as high load:
- **Chunking:** the invite sheet (11) shows 2 direction rows, 3 levels, 6 switches and 2 actions at once.
- **Minimal choices:** every scope editor shows 9 controls or more.
- **Progressive disclosure:** the six switches are always open, even when a level is chosen.
- **Working memory:** a pending row doesn't say which way the invite goes, when it ends, or which link was sent to whom.

It passes single focus (partly), grouping, visual hierarchy (asks first is right), and one thing at a time (borderline).

Decision points with more than 4 options:
- Invite sheet with "They see my days" selected: 13 controls (10, 11).
- Join page when someone asks to see your days: 11 controls (31, 34).
- "What X sees" sheet: 9 controls (40, 41).
- List with asks and blocks: each ask has 2 actions, each block is a link, plus the partner rows, ⋮, the FAB and "Enter a code". That is about 20 targets on one screen (03).

### 4. Emotional journey

- **Peak (good):** the join page. "Sam asks to see your days", a clear choice of what they see, "You can change this or stop any time", and "Share my days" as the verb. This is the best moment in the flow.
- **Valley 1:** someone who has never used the app opens an invite link and lands on a generic sign-in with no mention of Sam or the invite (F47). Trust drops at first contact.
- **Valley 2:** the "Partners' blocks" feed: red block icons, "Sam hit reddit.com 2 times", "Mia hit Instagram 3:40 AM", and a red badge on the Partners tab ("needs attention"). This turns the partner into a monitor and the owner into a suspect. It is surveillance in tone and conflicts with "Never shaming, never watching over you" and "no re-engagement hooks". Worse, the owner never agreed to it: no switch and no line of copy mentions block notices (F5, F9).
- **Valley 3:** the partner dashboard says "Wasted 2h 54m" in orange-red. The owner's private judgement word is now read by someone else (F37).
- **High-stakes moments with thin reassurance:**
  - "Stop sharing with Sam?" does not say that Sam can no longer allow Strict Mode unlocks (F17).
  - Accepting a share does not say you will get unlock requests and phone notifications (F5).
  - "Allow" is the filled, emphasised button even for "turn Strict Mode off" (F30).
- **End:** ending a share is calm ("Keep" / "Stop sharing"). The ended-share screen is cold and sometimes wrong: "Not shared with you any more" also appears on a network error (F7).
- **Shame copy:** the empty state says "someone who keeps you honest", which implies the person is dishonest (F38).

### 5. Strengths

1. **Consent and reversibility are built into the structure, not just the copy.** Accepting is the consent, either side can stop, the person accepting a request chooses what to share, and a pending ask invite can't be opened early.
2. **Scope model.** One tap picks a level, the switches handle exceptions, titles and addresses turn off with apps, changes save as you switch, and the row summarises ("Sees categories"). No Save buttons, as the owner wants.
3. **The partner dashboard is the real dashboard** (70), read-only, with "Shares: categories" when limited. This follows "one app everywhere" and keeps the numbers trustworthy.

### 6. Findings

**F1 · P1 · Aesthetic / layout · 04, 03, 06; Partners.tsx:93-104, 165-173.** The pending invite row is squeezed. "Invite / sent" wraps onto two lines, and "Waiting for them to accept · Sees everything" takes 5 lines in a column about 90 px wide. The code button, the ✕ and a chevron all share the row. **Fix:** on phones the row should hold avatar, "Invite link" and "Not used yet · ends Dec 23 · Sees everything", with one trailing control. Move copy, share and cancel into the row's sheet or the ⋮ menu.

**F2 · P1 · Aesthetic (visual bug) · 20, 21, 40, 41; kit.tsx:480, phone.css:262, base.css:97.** The sheet body clips its first child. The floating label "Code or link" is cut off at the top of the field, and the top border of the segmented button in "What X sees" is missing. The label also paints a white patch (`--surface`) on the tinted sheet. **Fix:** give the sheet body enough top padding (or `overflow: clip` with a margin) for the field label and the 48 px touch overlay. Set `--label-bg` to the sheet's surface token inside dialogs.

**F3 · P1 · Consistency ("controls never move") · 11 vs 12; Partners.tsx:191-201.** Tapping "I see their days" collapses the sheet by about 400 px. The row you just tapped jumps from mid-screen to near the bottom, and switching back jumps it up again. **Fix:** keep the sheet height constant (the kit's `firstHeight` approach), or anchor the sheet top. Alternatively, put the direction in a segmented button with a fixed-height area below it.

**F4 · P1 · Error prevention / privacy · 31, 34; Partners.tsx:230.** When someone asks to see your days, the choice starts at "Everything", including page addresses and video titles. Their request decides the default for your privacy. **Fix:** start at "Categories" (or the level the requester proposed, capped), so accepting with one tap never exposes the most.

**F5 · P1 · Help / consent · 11, 30, 31, 40; Partners.tsx:200, 256-260; asks.tsx:298.** Neither inviting nor accepting says what a partnership includes beyond "their days":
- Partners get your Strict Mode unlock requests, with phone notifications.
- Partners get your block notices (who, what, when, device).
- There is no "Blocks" switch, so the owner can't choose this, which breaks "Partners see what the owner chooses".

**Fix:** one line on the join page and the invite sheet: "They'll also see when something is blocked and can allow your Strict Mode unlocks." Add a "Blocks" switch to the scope, masked server-side.

**F6 · P1 · Error recovery · 05; Partners.tsx:135.** "Couldn't load: Failed to fetch" shows raw browser text, has no retry, and its warning icon uses the primary colour instead of the error role. **Fix:** "Couldn't load your partners. Check your connection." plus a Try again button, with the icon in the error colour.

**F7 · P1 · Error recovery / trust · 71; Partners.tsx:280.** Every error loading a partner's view renders "Not shared with you any more", including network and server failures, so a flaky connection tells you a partner cut you off. The top bar has an empty title and there are two Backs (the arrow and a button). **Fix:**
- Tell the cases apart: share ended ("Sam stopped sharing") versus "Couldn't load Sam's day" with Retry.
- Title the bar with the partner's name.
- Drop the in-card Back.

**F8 · P1 · Match / copy · 70; activity/Where.tsx:91.** The section on Sam's dashboard says "Where your time went". **Fix:** use the lens name ("Where Sam's time went") or the neutral "Where time went".

**F9 · P1 · Emotional fit / principle · 03, 60; asks.tsx:288-337; App.tsx:80.** The "Partners' blocks" feed sits above your partners. It uses red ⊘ icons and "X hit Y" copy, and a red nav badge reads "needs attention" for someone else's blocks. This is a re-engagement hook and surveillance framing. It also pushes the actual partner list below the fold (60). **Fix:**
- Show the badge only for asks that need an answer.
- Fold block counts into each partner's row ("2 blocks today") rather than a feed.
- Use muted icons and neutral copy (see F33).

**F10 · P2 · Match / copy · Partners.tsx:143-144.** The headings "You see" and "See you" mirror each other and are easily confused. **Replace:** "You see" → "Sharing with you"; "See you" → "You share with".

**F11 · P2 · Copy / status · Partners.tsx:96.** "Invite sent" is inaccurate, because the app only makes a link. **Replace:** "Invite link". Subtitle: "Not used yet".

**F12 · P2 · Visibility · 04; Partners.tsx:98.** A pending invite shows no expiry and, inside "See you", only implies its direction. **Fix:** "Not used yet · ends Dec 23".

**F13 · P2 · Consistency · 03, 06; Partners.tsx:102, 110.** In "You see" rows the order is ⋮ then chevron; in "See you" rows it is chevron then ⋮. On viewer rows the chevron is outside the button, so tapping it does nothing. **Fix:** one order (⋮ last), with the chevron inside the tap area.

**F14 · P2 · Consistency · Partners.tsx:102.** On owner rows the chevron opens a sheet; on viewer rows it navigates to a page. The same icon makes two promises. **Fix:** no chevron on rows that open a sheet; keep chevrons for navigation only.

**F15 · P3 · Minimalism (duplicated navigation) · 50; Partners.tsx:106.** The "What they see" menu item duplicates tapping the row. **Fix:** remove it.

**F16 · P2 · Consistency · 51, 52; Partners.tsx:154-158 vs kit.tsx:490.** Ending a share uses a bottom sheet with a filled primary "Stop sharing" button. The kit says destructive actions use the centred `Confirm` with danger text. **Fix:** use `Confirm` with `danger`.

**F17 · P2 · Copy / reassurance · 51.** "They won't see your days any more." leaves out the bigger consequence. **Replace:** "Sam won't see your days or be able to allow your Strict Mode unlocks." If Sam is the only partner, add: "No one will be able to unlock Strict Mode for you."

**F18 · P2 · Consistency · 04; Partners.tsx:169.** The button is labelled with the code ("K7Q2PX") but copies the link. **Fix:** label it "Copy link", or move it into the sheet (F1).

**F19 · P2 · User control · Partners.tsx:82, 170.** The ✕ on a pending invite cancels at once with no undo, killing a link already sent. **Fix:** snackbar "Invite cancelled · Undo".

**F20 · P2 · Flexibility (phone-first) · 13; Partners.tsx:204-205.** The only option is "Copy". On Android the natural action is the system share sheet. **Fix:** make Share (`navigator.share` / Android intent) the filled button, with Copy beside it.

**F21 · P2 · Copy / visibility · 13; Partners.tsx:206.** "Or the code K7Q2PX. Works once, for 14 days." doesn't restate who sees what or the end date. **Replace:** "Send this to your partner. They'll see everything. Works once, until Dec 23 · Code K7Q2PX".

**F21b · P2 · Cognitive load · 10, 11, 31, 40; Partners.tsx:39-53.** All six switches are always visible under the level buttons. **Fix:** show the 3 levels plus a one-line summary ("Apps, titles, addresses, categories, timeline, devices"), with a "Choose each part" row that expands in place.

**F22 · P3 · Flexibility / needless steps · 10-13.** You pick a direction and a scope, tap "Create link", then get the link. The rule is "New things open ready to use". **Consider:** open the invite with the link already made and the scope editable live, since `setScope` already exists for pending shares.

**F23 · P2 · Copy · 30; Partners.tsx:257.** "You'll see their dashboard (categories)." uses a jargon-like parenthetical. **Replace** with copy built from the scope: "You'll see Sam's score, categories, timeline and device names."

**F24 · P3 · Copy · 30-34; Partners.tsx:247.** The top-bar title "Invite" is generic. **Replace:** "Partner invite".

**F25 · P2 · Error recovery · 33.** "Invite not found or expired" gives no next step. **Replace:** "This invite has ended or was already used" with body "Ask for a new link."

**F26 · P3 · Flow · 32.** "This is your own invite" says "Send the link to your partner." but only offers Back. **Fix:** offer Share / Copy link here.

**F27 · P2 · Error prevention / recovery · 14; Partners.tsx:184.** The toast "You already have 5 open invites" appears mid-sheet over the switches, after the user has configured everything, and gives no fix. **Fix:** check before opening and say it inline: "You have 5 unused invite links. Cancel one to make another." Or reuse an unused link.

**F28 · P2 · Layout · 60.** The extended FAB covers the ⋮ and chevron of the last visible row. **Fix:** bottom padding on the list of FAB height plus 16 px.

**F29 · P2 · Layout / copy · 41; Partners.tsx:150.** A long name truncates the title to "What Maximilian Alexander Featherst…", losing "sees". **Fix:** title "What they see" with the name as a subtitle, or use the first name only.

**F30 · P2 · Emotional fit / error prevention · 60; asks.tsx:371-372.** "Allow" is the filled, emphasised button even for "turn Strict Mode off", so the design leans the partner toward loosening protection. **Fix:** give both answers equal weight (two tonal buttons), or make "Don't allow" no lighter than "Allow" for the "off" request.

**F31 · P2 · Visibility · 60; asks.tsx:363-374.** The partner decides with no context: the ask row doesn't link to the person's day, and a 2-hour-old request is still answerable with no expiry shown. **Fix:** tapping the name or text opens their day; show "Ends in 8 min", or hide asks that have expired.

**F32 · P2 · Copy · asks.tsx:367-368.** "Sam asks to unlock for 15 minutes" with "Strict Mode on Pixel 8 · 5 min ago" splits the meaning across two lines. **Replace:** "Sam asks for 15 minutes without Strict Mode" with "Pixel 8 · 5 min ago". For the off request: "Sam asks to turn off Strict Mode" with "Work laptop · stays off until they turn it back on · 2 h ago".

**F33 · P2 · Copy / jargon / tone · asks.tsx:295, 329.** Replacements:

| Current | Proposed |
|---|---|
| "X hit Y" | "Y was blocked for X" (a block is the app working, not a failure) |
| "hit an opens limit" | "reached a limit on opens" |
| "hit a protected setting" | "tried to change a locked setting" |
| "hit part of an app" | "a blocked part of an app" |
| "hit an app not allowed" | "an app outside their allowed list" |

**F34 · P2 · Error recovery · Partners.tsx:63, 82, 184, 242; asks.tsx:356.** Raw server and RPC messages go straight into toasts. **Fix:** map known errors to plain copy, with a generic "Couldn't save. Try again." fallback.

**F35 · P2 · Match / status · Dashboard.tsx:162.** The partner top bar always says "Sam's day", even on Week, Month or a custom range. **Fix:** "Sam · This week" (or reuse the period title).

**F36 · P3 · Aesthetic · 70.** "Today" and "Monday, November 30" sit on two lines with a large gap, costing about 50 px above the fold. **Fix:** one line.

**F37 · P3 · Emotional fit · 70.** A partner reads the owner's "Wasted 2h 54m" in orange-red. **Consider** softer wording in the partner view, or let the owner hide ratings.

**F38 · P3 · Copy / shame · 01; Partners.tsx:139.** "Share your days with someone who keeps you honest, or ask to see theirs." **Replace:** "Share your days with someone you trust, or ask to see theirs."

**F39 · P3 · Copy · 01; Partners.tsx:122.** First-timers may not know what "Enter a code" means. **Replace:** "Join with a code".

**F40 · P3 · Feedback · 20.** "Continue" stays disabled below 6 characters with no hint why. **Fix:** a helper line under the field, "6 letters or the full link".

**F41 · P3 · Tokens · v2.css:333-340, 560.** Raw values instead of tokens: `padding: 10px 12px`, `border-radius: 14px`, `gap: 10px`, `padding: 8px 8px 8px 14px`. **Fix:** use the `--space-*` and `--r-*` tokens.

**F42 · P3 · Copy · 41; share.ts:57.** A custom scope gives the vague "Sees some details", and no level button is selected. **Fix:** summarise the parts ("Sees apps and categories"), cut off with "+2".

**F43 · P3 · Recognition · 03.** A mutual partner (Sam) appears as two unrelated rows. "Stop sharing" on one may be read as ending both. **Fix:** a subtle "Also shares with you" on the row, or group mutual partners.

**F44 · P2 · Accessibility · asks.tsx:371-372; Partners.tsx:105.** Every ask has identically named "Allow" / "Don't allow" buttons, and every row's menu is "More". A screen reader hears "Allow, button" twice without knowing whose. **Fix:** labels such as "Allow Sam's 15 minutes" and "More for Sam".

**F45 · P3 · Accessibility · 40, 31; v2.css:502.** Turned-off sub-rows drop to 45% opacity (exempt as disabled, but hard to read), and nothing says why they're off. **Fix:** a sub-line "Needs Apps and sites", or a stronger disabled token.

**F46 · P3 · "Show more" target · asks.tsx:335.** The "N more" control is a `.link` text button with no 48 px hit area. **Fix:** use a text `Btn`, or give it a full-width row.

**F47 · P1 · Help / first impression · App.tsx:161; Login.tsx.** Someone who has never used the app opens /join/:code and gets the generic Login screen, with no mention of Sam or the invite. **Fix:** when the URL is /join/…, Login shows "Sam invited you to be partners. Sign in or create an account to see the invite." This needs an anonymous, minimal peek; the server must only reveal the inviter's display name.

### 7. Persona red flags

**Jordan (confused first-timer, a trusted partner opening the link):**
- Generic sign-in with no context (F47).
- After sign-in, "Sam wants to share their days with you · You'll see their dashboard (categories)": what is a "dashboard (categories)"? (F23)
- Not told they'll get Strict Mode requests and notifications (F5).
- After accepting they land on Sam's dashboard, which says "Where your time went" (F8).
- Later they see "Asking you" and "Partners' blocks" with no explanation.

**Casey (distracted one-handed phone user):**
- Invite sheet jumps under the thumb (F3).
- No native Share; must Copy, switch apps and paste (F20).
- The pending row is unreadable at a glance (F1).
- The FAB covers the last row's controls (F28).
- "Enter a code" sits top-right, out of thumb reach (acceptable for a rare action).

**Sam (screen-reader user):**
- Clipped field label (F2).
- Duplicate "Allow" and "More" labels (F44).
- The chevron on viewer rows looks tappable but isn't (F13).
- Positive: the segmented buttons are radiogroups, the switches are labelled, and the nav dot says "needs attention".

**Project persona, the owner in a weak moment (1 a.m., wants out of Strict Mode):**
- They can end the share with one menu tap and one confirm, and nothing says this removes their partner's ability to unlock (F17). If the intent is consent ("either side can stop at any time"), fine. But in a weak moment this is the escape hatch, and the copy neither slows them nor informs them.
- Their partner, meanwhile, gets a red badge for every block (F9). The owner learns that every slip is broadcast, which is shame-driven accountability rather than calm accountability.

**Project persona, the trusted partner day to day:**
- Gets a red badge for someone else's blocks and a feed of "X hit Y".
- Must decide unlock requests with no context (F31), with "Allow" emphasised (F30).
- On a flaky connection, is told the share ended (F7).

### 8. Provocative questions

1. Should a partner ever see individual blocks, or only that one happened ("2 blocks today")? Who decided the owner shares block notices without a switch?
2. If accepting with one tap should never expose the most, why does someone else's request default to "Everything", including every page address?
3. Is the red Partners badge for someone else's blocks accountability, or exactly the "watching over you" and re-engagement loop the product says it never does?
4. Why does inviting take two decisions and a "Create link" step on a phone, when the link could be ready the moment the sheet opens and edited live?
5. When the owner's only partner is removed, should Strict Mode's "ask a partner" path keep working, warn, or block removal while Strict is on? Right now the confirm doesn't even mention it.

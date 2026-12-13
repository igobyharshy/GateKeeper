# Partners: phone vs desktop delta

Inventory (13 Dec 2026). Phone: `partners.py` at 412 embed, light and dark, all 38 flows (baseline in the session scratchpad, `pp-before-phone/`). Desktop: the same flows at 1280 and 900 (`partners.py --width=`, which this sweep added), light. Code read: `pages/Partners.tsx` (PartnersDesktop, JoinDesktop, InviteDialog, JoinDialog, ScopeEditor), `pages/partners/*` (the phone: PartnersPhone, PersonPage, JoinPhone, Sheets, controls, data, model, copy), `asks.tsx` (PartnerAsks, PartnerBlocks).

The phone got a whole new Partners in Builds 35 to 43: people instead of shares, three plain ways to start, a person page, words reviewed in one file (`partners/copy.ts`). The PC still runs the Build 29 page: two lists of *shares* ("You see" / "See you"), an Invite dialog, its own words. Almost everything is **Port**; the desktop form is a list with the person (or the way you chose) in a pane beside it.

Verdicts: **Port** = the phone's behaviour or words on the PC, in a PC form. **Already there**. **Does not apply** (why). **Desktop opportunity**.

## The list

| # | Phone | Desktop today | Verdict |
|---|---|---|---|
| 1 | One row per **person** (`buildPeople`: both directions merged by name, never a wrong merge), A–Z, people with an ask first | Two cards of shares: Sam appears twice, once under "You see" and once under "See you" | **Port** (shared `usePartnerData`) |
| 2 | Row line from `copy.ts`: "Sees your categories · shares theirs", "Shares their days with you", "Sees your score" | "Since Nov 20 · Sees categories", and nothing for people you see | **Port** |
| 3 | The latest block you haven't seen is a second line on that person's row ("20 min ago · reddit.com blocked twice") | A separate "Partners' blocks" card for everyone, in its own words ("Sam hit **reddit.com** 2 times"), at the top | **Port**; the card goes |
| 4 | A Strict Mode ask is a tonal card on the asker's row: "Asks for 15 minutes off Strict Mode", where and when, Not now / Allow (inert for 600 ms after any answer, so a double click can't answer the next one) | A separate "Asking you" card, "Don't allow" / "Allow", no settle time | **Port** (`useAnswerAsk`, `useAnswerSettling`, same words) |
| 5 | An ask from someone not on the list still gets a card (name only) | Same in "Asking you" | **Already there**, ported with #4 |
| 6 | "Days" opens a person's dashboard from the row | A chevron on "You see" rows | **Port** the labelled button |
| 7 | Links nobody opened: "Not opened yet" rows ("Link to share your days · Sent yesterday · ends in 13 days"); tap for the link, Copy / Send, Cancel link with Undo | "Invite sent / Waiting for them to accept" rows mixed into "See you", the code as a copy button and an X that cancels at once | **Port** |
| 8 | Loading: rows of the same height (`SkeletonRows`) | One 160 px grey block | **Port** |
| 9 | Load error: a card with Try again | A notice with the raw error text ("Couldn't load: Failed to fetch") | **Port** |
| 10 | Empty: "Partners help you stay on track / Share your days with someone you trust, or see theirs." and the three ways as rows, no extra tap | "No partners yet" + Invite | **Port** |

## Adding someone

| # | Phone | Desktop today | Verdict |
|---|---|---|---|
| 11 | Three ways, said as what happens: **Share my days** / **Ask to see their days** / **I have a code or link** (FAB menu) | Invite (a dialog with a radio "They see my days / I see their days") and Enter a code | **Port** the three ways: an **Add partner** button with the same menu (the FAB's PC form) |
| 12 | The link is made the moment a way is chosen (no Create link step); a link nobody got is removed when you leave | Choose, then "Create link", then the link; every link stays | **Port** (`useDraftLink`) in the **pane**, not a dialog (no pop-ups for core flows on a PC) |
| 13 | What they see: three levels that say what's in them (`LevelPicker`: All my days / Categories / Score only, "Pick each part"), saved as you tap, plus the sentence that says what comes with it (approving unlocks, seeing blocks) | Seg "Everything / Categories / Score only" + six switches always open; no word about unlocks or blocks; default "Everything" | **Port** (same picker, same disclosure, same default: Categories) |
| 14 | The code is big enough to read out, with the link and "Works once, for 14 days"; Copy / Send link (Send only where the system can share) | Link + Copy, the code in a sentence | **Port** (`LinkBox`, `SendButtons`). On a PC browser Send link appears only where `navigator.share` exists |
| 15 | Code entry checks itself when complete; says if it's wrong, your own, or offline; no Continue | "Continue" button, nothing checked until the next page | **Port** (`CodeSheet` body in the pane) |

## A person

| # | Phone | Desktop today | Verdict |
|---|---|---|---|
| 16 | A page per person: since when, their asks, Their days, Blocked recently (5, then "N more"), what they see of yours (picker + sentence), Stop sharing / Stop seeing with Undo | No person view (`/partners/p/:id` sends a computer back to the list). What they see opens under the row; Stop is a confirm dialog with no Undo | **Port** as the **pane** beside the list (desktop form) |
| 17 | Opening the person marks their blocks as seen (per person), which clears the nav dot | Seeing the "Partners' blocks" card marks *every* block seen | **Port** (`markBlocksSeen`, and the sidebar dot uses the phone's `usePartnersNeedYou`, which only counts what the list can show) |

## Someone else's link (`/join/:code`)

| # | Phone | Desktop today | Verdict |
|---|---|---|---|
| 18 | "Robin would like to see your days / Choose what they see…" + picker + sentence; Not now / Share my days. "Robin wants to share their days with you / You'll see their categories and score…" + Accept. Dead link, offline, own link each have their own words and a way on | Own words ("asks to see your days"), Seg + six switches defaulting to Everything, raw server errors as the title | **Port** (`JoinPhone`, centred at 560 px; the bottom bar sits under the content instead of on the screen's edge) |

## Does not apply / desktop only

| # | What | Verdict |
|---|---|---|
| 19 | Phone: rows rise in and fold out, sheets slide up, haptics | Rows rising and folding: **Port** (same classes). Sheet slide, haptics: **does not apply** |
| 20 | Phone: 44 px buttons inside Partners | **Does not apply**: the PC keeps the kit's 40 px with 32 px minimum pointer targets |
| 21 | Phone: list scroll kept while a person's page is open | **Does not apply**: on a PC the list never leaves |
| 22 | The partner's dashboard (`/partners/:id`) with the "← Partners › Sam" crumb | **Already there**. Back returns to that person in the pane (**desktop opportunity**, it's free with the `/partners/p/:id` route) |
| 23 | Keyboard: ↑/↓ between people, the pane following | Considered, **not taken**: the rows stay buttons in Tab order, like the Blocking list, and Tab reaches the pane right after the row |

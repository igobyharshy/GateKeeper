# Design: Partners on the phone, Variation A on real data

Date: 2026-12-09. Stage 1 of `/feature`. Source of truth for look, flow and copy: the approved prototype (`web/src/dev/partners/ProtoA.tsx`, `copyA.ts`, `proto.tsx`, `proto.css`). This document maps it onto the real code and database so it can be built without guessing. The database functions below were read (definitions only, read-only SQL) from the live project; no data was read and nothing was changed.

**Job.** When I want someone I trust to keep me honest (or I want to keep an eye on them), I want to add them, say what they see, and answer their asks in a couple of taps on my phone, so I can stay on track without feeling watched.

**Ship without a migration.** Everything in A can ship on today's database with an honest UI, except the "Tell them when something is blocked" switch, which is hidden until a migration is approved (section 2.3). Two small optional migrations are described; the owner is asked only if he wants them.

---

## 1. Scope

- **Phone only**: `useNarrow()` true (max-width 860 px), which includes the Android WebView embed. The Windows app and browsers on a wide window see exactly what they see today.
- **How the desktop stays untouched.** In `web/src/pages/Partners.tsx`:
  - Rename today's `PartnersPage` to `PartnersDesktop` (body unchanged) and add `export const PartnersPage = () => (useNarrow() ? <PartnersPhone /> : <PartnersDesktop />)`.
  - Same for `JoinPage`: rename to `JoinDesktop`, new `JoinPage` branches to `JoinPhone`.
  - `PartnerRoutes` (the partner's dashboard) is already phone-aware and stays as is.
  - The old phone branches inside `PartnersDesktop` (TopBar, Fab, scope Dialog) become dead code. Leave them in this change (zero desktop diff is the goal); list their removal in `docs/backlog.md`.
  - All new phone code lives in `web/src/pages/partners/` (new folder). `ScopeEditor`, `ScopeLive`, `InviteDialog`, `JoinDialog` are not touched.
- **Small shared edits** (desktop behaviour unchanged, see 3 and 5): `asks.tsx` (per-person "seen" and an exported block-grouping helper), `ui/kit.tsx` (export the sheet's Back-closes hook for the menu), `ui/haptic.ts` (moved), one route in `App.tsx`.
- **Out of scope**: the partner's dashboard itself, Strict Mode's asking side (`AskStep`), native notifications, sign-in for new partners.

---

## 2. Data mapping

### 2.1 What the backend gives (read from the code and the SQL)

| Call | Returns / does | Notes that matter |
| --- | --- | --- |
| `share_list` | `Share[]`: `id, role (owner = they see me, viewer = I see them), status, mine, scope, partner (name, active only), code (pending and mine only), created_at, accepted_at` | Hides ended rows. Hides my pending links older than 14 days. **No partner user id.** Pending: `role owner` = a "share my days" link, `role viewer` = an "ask to see theirs" link. `scope` is on every row (pending "share" rows hold what I chose). |
| `share_invite(kind 'give'/'ask', scope)` | creates a pending row, returns `{id, code}`; code is 8 characters from `ABCDEFGHJKMNPQRSTUVWXYZ23456789` | Max 20 open links ("Too many open invites. Cancel some first."). Link expires at `created_at + 14 days`, once used. |
| `share_peek(code)` | `{kind, from, scope, mine}` | Error text `This invite is no longer valid` for unknown, used or expired. |
| `share_accept(code, scope?)` | `{id}` | Scope is only applied for an "ask" link (the accepter becomes the sharer). Errors: own link, "You already share with them", "You already see them". |
| `share_set_scope(id, scope)` | new scope | Works for an active share **and for my own pending "share" link** (`owner_id = me`). The scope is 6 keys; unknown keys are dropped. |
| `share_end(id)` | pending: row **deleted**. Active: `status = ended`, code cleared | No way to re-activate an ended share. |
| `strict_asks().theirs` | `{id, who (name), where (device), action, minutes, asked_at}` | Only asks from people whose days I see, pending, under 2 hours old. **No share id.** |
| `strict_answer(id, yes)` | allow or decline | "Already answered or too old" if late. |
| `partner_blocks()` | `{id, share, who, at, kind, what, app_name, device}`, last 2 days, newest first | `what` and `app_name` are `null` unless the sharer's `apps` is on; `device` is `null` unless `devices` is on. **So block notices are already masked by level on the server.** Empty if my own notification setting "partnerBlocked" is off. |

Polling already exists: `useShares()` (60 s, `reload()`), `useAsks()` (20 s, 4 s while one of mine waits; `refreshAsks()`).

### 2.2 Prototype to real

**Person** (one row per person, both directions). Built in a pure function `buildPeople(shares, asks, blocks)` in `web/src/pages/partners/model.ts` (no React, no Supabase, unit-testable):

| Prototype | Real |
| --- | --- |
| `Person.id` | the share id of the person's `iSee` share if there is one, else of the `seesMe` share. This is also the route param (section 3). |
| `Person.name` | `Share.partner` |
| `Person.seesMe` | active `Share` with `role === 'owner'`: `{since: accepted_at ?? created_at, scope: fullScope(s.scope)}` |
| `Person.iSee` | active `Share` with `role === 'viewer'`: same shape; `scope` is what they chose to share with me |
| `Ask` | `TheirAsk`; `personId` = the person whose `iSee.id` matches `ask.share` (see 2.4) else by name |
| `Block` | `PartnerBlock`; `personId` = person whose `iSee.id === block.share`. `what = app_name ?? what` (null stays null), `limit = kind === 'limit'`, `device` may be null (then omit the device from the line) |
| `Waiting` | pending `Share` with `mine`: `dir = role === 'owner' ? 'share' : 'ask'`, `code`, `at = created_at`, `scope` (share only), `expires = created_at + 14 days` (derived; the server enforces it the same way) |
| `Incoming` | `share_peek` result: `dir = kind === 'give' ? 'share' : 'ask'`, `from`, `scope`, `mine` |

**Merging the two directions.** Without a partner id the only key is the name. Rule until the optional migration M1 ships: an active `owner` share and an active `viewer` share merge into one person only when their names match (trimmed, case-insensitive) **and** that name appears at most once in each role. Anything ambiguous stays as two separate people (never a wrong merge; two Sams show as two rows, each with the direction they have). With M1, merge by `partner_id`.

**Order.** By name (A to Z, locale compare), people with an open ask first (a tonal card). Rows never reorder otherwise (not by time, not by who changed). Waiting links: newest first, under "Not opened yet".

**Row sub-line** (copy section 4): `seesMe` and `iSee`: "Sees your categories · shares theirs"; only `seesMe`: "Sees your categories"; only `iSee`: "Shares their days with you". Second line (only when `iSee` and unseen blocks): latest unseen block as in the prototype, grouped (bursts of the same thing within 10 minutes become "twice" or "N times"; reuse the grouping from `PartnerBlocks`, exported from `asks.tsx` as `groupBlocks`).

### 2.3 Every real action

| Action | Call | UI behaviour |
| --- | --- | --- |
| **Create "Share my days" link** | `share_invite('give', LEVELS.categories)` when the sheet opens | Created on open (the code must be on screen at once; the real code is server-made). Level taps call `share_set_scope(id, …)` on the pending row (saved as you tap). Send or Copy marks it **sent**. Closing the sheet unsent calls `share_end(id)` (deletes the pending row; best effort, if it fails the link just waits under "Not opened yet" and can be cancelled). One in-flight guard so a double mount or double tap never creates two. |
| **Create "Ask to see their days" link** | `share_invite('ask')` on open | Same lifecycle, no level. |
| **Cancel a link** (Not opened yet) | `share_end(id)` (deletes) | Row folds away at once, snackbar "Link cancelled" with Undo. See Undo below. |
| **Open an incoming link or code** | `share_peek(code)` | Code sheet auto-checks at 8 characters; result is passed to the page in router state so there is no second skeleton. A link opened directly (`/join/:code`) peeks itself. |
| **Accept "they share with you"** | `share_accept(code)` | Button "Accept". Success: back to `/partners` (replace), snackbar "You can now see Robin's days". |
| **Accept "they ask to see you"** | `share_accept(code, scope)` | Level picker defaults to Categories. Button "Share my days". Snackbar "Robin can now see your days". |
| **Decline** | none | "Not now" just leaves. The link stays valid for the sender; nothing is sent to them. |
| **Change what they see** | `share_set_scope(seesMe.id, scope)` | Optimistic, saved as you tap. Taps are serialised per share (one request in flight, the latest wins). On failure the control returns to the last saved value and a snackbar says why. Then `reload()`. |
| **Stop sharing / Stop seeing** | `share_end(id)` | Deferred with Undo, below. |
| **Allow / Not now on an ask** | `strict_answer(id, true/false)` then `refreshAsks()` | Optimistic: the ask leaves at once. On failure it returns and a snackbar explains. No Undo (decision in the design record: the unlock is time-boxed and was asked for). |
| **Mark blocks seen** | local only | Opening a person's page marks their blocks seen (per person, `localStorage`). See 3.2. |

**Undo against a backend with no restore.** `share_end` deletes a pending link and permanently ends an active share; nothing can bring either back (an ended share needs the other person to accept again). So Undo is **a delayed call**:

1. The row leaves the list at once (hidden by id in local state; the prototype's fold animation).
2. A snackbar with Undo shows for `UNDO_MS = 8000` (the app's action-snackbar time; pass `ms: UNDO_MS` explicitly so the two cannot drift).
3. Undo cancels the timer and the row returns. If the timer fires, `share_end(id)` runs and `reload()` follows.
4. The timer lives in a module-level helper (`web/src/pages/partners/defer.ts`, `deferEnd(id, apply, restore)`), not in the page, so leaving the page does not lose it. It also **flushes immediately** on `visibilitychange: hidden` and `pagehide`, so closing the app does not leave someone seeing your days (privacy first).
5. If the call fails: the row comes back and a snackbar says "Couldn't stop sharing. Try again." (copy in section 4).
6. If a second snackbar replaces the first, the first one's Undo is gone but its call still fires at its time. Acceptable.
7. While a "stop" is pending, the person's direction is hidden everywhere on the phone (row line, page, asks, blocks) and the poll must not bring it back: `useShares` results are filtered by the pending set.

**Backend needs (optional, additive, each needs the owner's OK in that turn).**

| ID | Why | Smallest change | UI until it exists |
| --- | --- | --- | --- |
| **M1 identity** | Merge both directions of one person exactly, and attach asks to the right person. | `CREATE OR REPLACE FUNCTION share_list` adds `'partner_id', <other user's id>` (active rows only). `_strict_asks_for` adds `'share', <id of my active viewer share with that owner>`. Both are extra JSON keys, no table change, old clients ignore them. | Name matching with the "never merge ambiguous" rule above; an ask with no `share` attaches to the person with that exact name (or the first, if two). Honest and right in all normal cases. |
| **M2 "Tell them when something is blocked" switch** | The prototype's per-share switch. Today a partner is always told about blocks. | `_share_scope` accepts a `'blocks'` boolean (default true). `_partner_blocks` and `share_blocks` return nothing for a share whose `scope->>'blocks' = 'false'`. **`share_set_scope` must keep the existing `blocks` value when the new scope has no `blocks` key** (otherwise the desktop editor, which sends 6 keys, would silently reset it). `scope.blocks` then arrives in `share_list` with no other change. Client: add `blocks?: boolean` to the share scope only (not to `FULL_SCOPE`, so `levelOf` is unaffected) and always send it back. | **Hide the switch and its copy.** Nothing in the UI promises control that does not exist. Block lines are already as vague as the level allows (see 4.3). |
| **M3 exact Undo for stop sharing (nice to have)** | Stop takes effect immediately and Undo is real, instead of a delayed call. | `share_restore(p_id)`: set `status = 'active', ended_at = null` where `ended_by = me and ended_at > now() - interval '1 minute'`. | The delayed call above. |

The prototype's "category in the block line at Categories level" is **not possible today** (a block has no category, and the server hides the app at that level). Real behaviour at Categories and Score only: "Something was blocked". Not worth a migration.

### 2.4 Edge cases in the data

- **Same name twice, same role** (two people called Sam see me): two rows, no merge; asks by name go to the first Sam (M1 fixes it). Documented limitation, rare.
- **Name is `Someone`** (no display name): shown as is; the avatar letter is "S".
- **Link expires while the list is open**: next `reload` drops it; if its sheet is open, the sheet closes with snackbar "That link has ended".
- **The other person stops while I look at their page**: next `reload` shows no such person; replace-navigate to `/partners` and snackbar "That partner is no longer in your list".
- **Max links**: `share_invite` error "Too many open invites. Cancel some first." shown inside the sheet (4.5).

---

## 3. Routing

| Screen | Route | Notes |
| --- | --- | --- |
| List | `/partners` | existing |
| Person | `/partners/p/:id` | **new**, `:id` = a share id of that person (section 2.2). A static segment outranks `/partners/:id/*`, so it cannot be mistaken for a partner dashboard. Phone only: on a wide window it redirects to `/partners`. |
| Their days | `/partners/:id` (+ `/week`, `/day/:key`…) | **existing** partner dashboard (`PartnerRoutes` + `PartnerLens`), `:id` = `iSee.id`. Back returns to the person page because the card pushed it. |
| Incoming | `/join/:code` | existing route, phone branch `JoinPhone` |
| Add menu, three ways, waiting link | sheets and a menu, no route | `Dialog` already adds a history entry, so Back closes a sheet first. |

- **Back button.** Person page, their days and incoming are real routes, so the phone's Back and the TopBar back arrow (`useBack('/partners')`) behave like the rest of the app. A person page opened by a link or a refresh falls back to `/partners`. The list keeps its scroll position on Back (check this on the real route: `App.tsx` resets `.main` scroll on navigation; save `.main.scrollTop` in `sessionStorage`-free module state when opening a person and restore it in a layout effect on return, as the prototype's `useSubPage` did).
- **The `useSubPage` hook is dropped** (it was a stand-in for routes). The `pp-pop`/`pp-page` slide is dropped too: `usePageMotion` in `App.tsx` already pushes and pops by route depth. Check the direction is right: person page (`/partners/p/:id`, 3 segments) to their days (`/partners/:id`, 2 segments) would pop. Fix by making `depth()` count `/partners/p/…` as 1 (one-line change in `App.tsx`).
- **Their days card** on the person page (only when `iSee`): a tappable card. See 4.2 for why it has no live numbers. Tap opens `/partners/:id`.
- **Nav bar** hides on sub-pages already (`TOP_LEVEL` regex) and the Partners tab stays active via `match: /^\/(partners|join)/`: filled icon on all three routes. No change.
- **After accept**: `navigate('/partners', { replace: true })`. After a stop on the person page: `history.back()` (to the list), then the snackbar.
- **From the code sheet**: close the sheet, then navigate after about 120 ms (the sheet gives back its history entry first, as the prototype's `openIncoming` does), passing the peek result in router state.
- **Old links**: `/shareables/*` and `/join` redirects stay.
- **Top-of-list cards** (`PartnerAsks`, `PartnerBlocks`) are not rendered on the phone; their content is in the rows and person pages. Desktop still renders them.

### 3.1 Nav dot

`usePartnersNeedYou()` (asks or unseen blocks) stays. It must not clear just because the list is open (that was the old card's behaviour), otherwise the dot disappears before the person sees which row needs them.

### 3.2 Seen blocks

`asks.tsx`: keep the global `gk.partnerBlocksSeen` (desktop card keeps writing it). Add `gk.partnerBlocksSeenBy` (JSON map share id to timestamp). A block is unseen when `at > max(global, by[share])`. Export `markBlocksSeen(shareId)`; the person page calls it on mount and when new blocks arrive while open. `useUnseenBlocks()` uses the new rule. Desktop: opening Partners still marks everything seen (global), unchanged.

---

## 4. States and exact copy

**Copy lives in one file, `web/src/pages/partners/copy.ts`**, created from `copyA.ts` (`export const A`, same keys). Changes from `copyA.ts`:

- **Code length.** Real codes are 8 characters, not 6: `code.hint` = `8 letters and numbers, or paste the link`.
- **Plurals.** `waiting.line`: `Sent 2 h ago · ends in N days`, and `ends in 1 day` when one is left (the prototype printed "1 days").
- **Remove** `demo`, and the `link.blocks`, `link.blocksLine`, `person.blocks`, `person.blocksLine` strings until M2 ships (keep them in the M2 section of this doc: "Tell them when something is blocked" / "As much as they see of my days").
- **Add** the `errors` and `copy` strings in 4.5.
- `blockLabel`, `sees`, `theirs`, `lc` (time phrasing) move over unchanged. `when()` and `sinceDate()` move to `model.ts`.
- The prototype's Copy button copied `host/join/CODE`; the real one copies the full `inviteLink(code)` (`https://…/join/CODE`). The code box shows it without `https://`, as the prototype does.

### 4.1 List (`/partners`)

Top bar title "Partners", no actions. Bars reach the screen edges. No Save buttons anywhere on the page.

| State | What shows |
| --- | --- |
| **Loading** (`shares === null`, no error, and while Try again runs) | Three skeleton rows, same height as person rows (`--row-2`, 72 px with two lines), `aria-busy`. No FAB yet. Nothing below them. |
| **Empty** (no people, no waiting links) | The prototype's hello block (icon, "Partners help you stay on track", line) and the three ways as rows on the page (Share my days, Ask to see their days, I have a code or link). No FAB (one create action per page). |
| **One person** | One row. FAB "Add partner". |
| **Many** | Rows by name; a person with an ask is a tonal card with Not now / Allow right on the list. Under them "Not opened yet" with waiting links. FAB. |
| **Only waiting links** (nobody yet) | Not "empty": the waiting rows under "Not opened yet" plus the FAB. No hello block. (Avoids hiding the sent link.) |
| **Waiting** | Row: link icon avatar, "Link to share your days" or "Link to see someone's days", "Sent 2 h ago · ends in 14 days". Tap opens the waiting sheet (4.4). |
| **Error** (`shares === null && error`) | The prototype's error card (cloud-off icon, "Couldn't load your partners", "Check your connection and try again.", **Try again**). `role="alert"`. |
| **Refresh fails with data on screen** | Keep the rows, say nothing; the poll retries. Only a user action that fails shows a snackbar. |
| **Long names** | Row title one line with ellipsis, person page name two lines (`pp-clamp1`, `pp-clamp2`). Sheet titles ellipsize. |
| **Dark** | Tokens only; the tonal card uses `--secondary-container`; check both themes. |

**Add partner** (FAB): opens a menu **above the FAB** (`PopMenu`), three items with a sub line each (copy `add.*`). The FAB never moves; it collapses on scroll like every FAB (`Fab` from the kit).

### 4.2 Person page (`/partners/p/:id`)

Top bar with Back and the name. Order (all sections optional): header (avatar, name, "Partners since 12 Nov"), open asks (tonal cards), **Their days** (if `iSee`), **Blocked recently** (if `iSee` and any), **What they see of yours** (if `seesMe`), stop rows last.

- **Their days card.** Real data for the prototype's `FakeDay` would mean loading `share_view` and the `share-events` function on every person page (slow, can fail, makes the card jump). So the card is **static**: a tappable card whose line says what they share (`Shares their categories and score with you`) with the text action "Open their days". No "Today" label, no numbers, no bars. It opens the real partner dashboard. (Open question 1.)
- **Asks**: each open ask is its own card ("Asks for 30 minutes off Strict Mode", "4 min ago · Pixel 8" or just the time when the device is hidden), Not now / Allow. After answering, the card folds away and the snackbar says "Sam has 30 minutes off Strict Mode" or "Sam's Strict Mode stays on".
- **Blocked recently**: last 2 days, grouped, up to 5 lines, then a "N more" text button that expands in place below (nothing above moves). Each line uses `blockLabel`; device omitted when `null`.
- **What they see of yours**: `LevelPicker` (three radios plus "Pick each part"), then "They can also allow your Strict Mode unlocks." No blocks switch until M2. Saves as you tap; a short check does not move anything (no spinner in the control; on failure it snaps back and a snackbar appears).
- **Stop rows**: "Stop sharing my days" (They won't see your days or allow your unlocks) and "Stop seeing their days" (You can ask again later). Red title, no confirm dialog (reversible by Undo, section 2.3). After tapping: back to the list, row folds or updates, snackbar with Undo.
- **Loading** (deep link or refresh before `share_list` answers): top bar plus header skeleton and two skeleton cards, fixed heights.
- **Not found** after load: see 2.4.

### 4.3 Block line wording (server-masked)

`blockLabel(what, limit, times)` from `copyA.ts`: `{what} blocked`, `{what} blocked twice`, `{what} blocked 3 times`, `{what} time limit reached`; when the server sent no name (their level hides apps): `Something was blocked` / `Something was blocked 3 times`. No category in the line (see 2.3).

### 4.4 Sheets (opened where you tapped)

Reuse the kit `Dialog` (bottom sheet on phone), one at a time, Back closes. Give each a `className="pp-sheet"` for the spring entry (replaces the prototype's `body:has(.pp-app)` selector).

- **Share my days** (`full` height so picking parts never makes it jump): code box on top (code large with spaced letters for screen readers, link, "Works once, for 14 days"), "What they'll see" level picker, note "They can also allow your Strict Mode unlocks.", actions Copy and Send link. While the link is being created the code box shows a skeleton of the same size and Copy and Send link are disabled (the reason is visible: the box is loading). If creation fails: in the box area "Couldn't make your link" + "Try again" and the buttons stay disabled.
- **Ask to see their days**: note then code box, Copy and Send link.
- **I have a code or link**: field with the keyboard open at once; checks itself when 8 characters are there (a pasted link is cut at the last `/` and cleaned to letters and numbers). States: hint, "Checking…", wrong (error colour plus text, `aria-live`), own (see below), network failure (4.5, with "Try again").
  - **Own code**: "This is your link. Send it to the person you'd like to add." with Copy and Send link for that link (found in the list by code).
- **Waiting link** (tap a "Not opened yet" row): description line (`Sent 2 h ago · ends in 12 days · will see your categories` for a share link), code box, Copy and Send link, red "Cancel link" row (Undo snackbar).
- Closing a Share or Ask sheet without sending removes the unsent link (2.3). Sending or copying keeps it and `reload()`s so it shows under "Not opened yet" behind the closing sheet.

### 4.5 Incoming page (`/join/:code`, phone)

Use IncomingPage A: top bar "Partner link" with Back, avatar, title, lines, bottom actions "Not now" (outlined) and the primary.

| Case | Content |
| --- | --- |
| They share (kind give) | "Robin wants to share their days with you", "You'll see their categories and score. They can change this any time.", "They can ask you to allow their Strict Mode unlocks.", **Accept** |
| They ask (kind ask) | "Robin would like to see your days", "Choose what they see. You can change it or stop any time.", `LevelPicker` default Categories, "They can also allow your Strict Mode unlocks.", **Share my days** |
| Loading (direct open) | Top bar plus avatar and two line skeletons, bottom actions hidden until loaded (they appear in a fixed bar, no jump). |
| Link doesn't work | Hello block: "This link doesn't work any more", "Links work once, for 14 days. Ask the person who sent it for a new one.", **Back to Partners** |
| Your own link | "This is your link. Send it to the person you'd like to add." with Copy and Send link and Back to Partners |
| Offline on peek | Hello block: "Couldn't check this link", "Check your connection and try again.", **Try again** |
| Accept fails | Buttons re-enable, snackbar (below). Already partners: "You already share with them" / "You already see them" are shown as the server says them (plain already). |

### 4.6 Failures and snackbar wording (every action)

Raw server text (`Sign in first`, `Not found`) is never shown. Map in `model.ts`: known plain messages pass through (`You already share with them`, `You already see them`, `Too many open invites. Cancel some first.`), everything else uses the line for the action.

| Action | Failure line |
| --- | --- |
| Create link | `Couldn't make a link. Check your connection and try again.` (in the sheet) |
| Send or copy | Copy blocked by the WebView: `Couldn't copy. Press and hold the link to copy it.` (the link text is selectable) |
| Cancel link | `Couldn't cancel the link. Try again.` (row returns) |
| Stop sharing | `Couldn't stop sharing. Try again.` (direction returns) |
| Stop seeing | `Couldn't stop seeing their days. Try again.` |
| Change what they see | `Couldn't save that. Try again.` (control snaps back) |
| Allow or Not now | `Couldn't send your answer. Try again.` ; if the server says it ended: `That request has ended.` |
| Check a code | `Couldn't check the code. Check your connection and try again.` with Try again |
| Accept | `Couldn't accept. Check your connection and try again.` |

Offline in general: the snackbars above, input preserved (a code stays typed, a level stays chosen). No toasts for errors that need a decision: those are inline (sheet, card).

---

## 5. Components, tokens, files

**Moves into production** (new `web/src/pages/partners/`):

| File | From | Notes |
| --- | --- | --- |
| `PartnersPhone.tsx` | `ProtoA.tsx` `PartnersA` list, sheets | real data via `useShares`, `useAsks`; local `hidden` set for pending undo; `retrying` flag |
| `PersonPage.tsx` | `PersonPage` | route component |
| `JoinPhone.tsx` | `IncomingPage` + dead/own/error cases | |
| `model.ts` | `Person`, `Waiting`, `blockShown` (dropped, see below), `when`, `sinceDate`, `levelKey` | plus `buildPeople`, `waitingOf`, `daysLeft`, `friendlyError`; pure, unit-tested |
| `controls.tsx` | `LevelPicker`, `PopMenu`, `Avatar`, `LinkBox` (`partsLine` too) | `LevelPicker` takes `Scope` (no `blocks`); PopMenu closes on Back (below) |
| `defer.ts` | new | `deferEnd`, `UNDO_MS`, flush on hide |
| `copy.ts` | `copyA.ts` | section 4 |
| `web/src/styles/partners-phone.css` | `proto.css` "Shared parts" and "Variation A" parts | imported next to `v2.css`; rename the `.pp-app` and `pb-` selectors to a `.pp-` page class; keep the motion block (press, rise, fold, sheet spring, reduced-motion off switch) |
| `web/src/ui/haptic.ts` | `dev/partners/haptic.ts` | unchanged behaviour |

**Dropped:** `ProtoFrame`, `PhoneShell`, `FakeNav`, `DemoControls`, `DATA_SETS`, `useProtoData`, `FakeDay` and its CSS (`pp-day`, `pp-bars`, `pp-legend`), `newCode`, `LONG_NAME`, the dashed demo box, `copyA` `demo`, `blockShown` (the server masks), `useSubPage`, `pp-desk*`/`pp-phone*` frame CSS, `SwitchRow` (comes back with M2).

**Kit changes (minimal):**
- Export `useBackCloses` from `ui/kit.tsx` and use it in `PopMenu`, so the phone's Back closes the Add menu instead of leaving the page (the prototype's menu closed on scrim and Esc only).
- Keep the prototype's `flex-shrink: 0` workaround for the sheet handle and title in `partners-phone.css`, scoped to `.pp-sheet`. The real fix belongs in `web/src/styles/phone.css` and is a separate task (`docs/backlog.md`).
- Icons `share` and `key` are already in `Icon.tsx`.

**Tokens only.** Spacing, radius, type and colour all from `tokens.css` and `themes.css` (the prototype already does; the only literals are the 32 px code size and 36 px total, which go with `FakeDay` or become `--t-*`-based; the code box keeps a documented 32/40 display size).

**The `/dev/partners-a` route and `ProtoA` are removed** when the real page ships: delete `web/src/dev/partners/`, the lazy import, `PROTO_PATH` and the `Suspense` branch in `App.tsx`, and `tools/screens/protos.py`'s A mode (keep the shots in `docs/work/partners/a/` as the record). Reason: two sources of truth drift; the prototype with fake data on a public preview is also confusing. Git history keeps it. Update `docs/work/partners/README.md`'s header pointer.

**Screenshot harness:** `tools/screens/partners.py` and `fixture.py` fake `share_list`, `strict_asks`, `partner_blocks`, `share_invite`; extend for the new shots (list states, person page, sheets, incoming) at 412 and 360 px, light and dark, `embed=True`.

---

## 6. Native share and haptics

- **Send link**: `sendLink(text, url)` tries, in order: `window.GatekeeperAndroid?.share?.(text, url)` (future native bridge, returns true if it opened the system sheet; no-op until the app has it), then `navigator.share` (mobile Chrome), then **copy `text + ' ' + url` and show "Link copied"**. The Android WebView has neither today, so it copies. A cancelled system sheet (`AbortError`) sends and keeps nothing, and the sheet stays open.
- Send link and Copy both mark the link as sent (only after a successful share or copy).
- Note for the Android app (later, not this change): add `share(text, url)` to the `GatekeeperAndroid` bridge, next to `haptic`.
- **Haptics** through `ui/haptic.ts` (no-op without `window.GatekeeperAndroid.haptic`): `tick` when a level or part changes, `confirm` on Send link, Accept, Allow and Share my days. Nothing on Copy, Not now, errors, wrong codes, stop or cancel.

---

## 7. Acceptance criteria

IDs for the testers. "Phone" means 412 px and 360 px wide, light and dark, and the Android embed (`embed=True`), unless stated.

**Happy paths**
1. With no partners, `/partners` shows the hello block and the three ways on the page, no FAB, no Save button anywhere.
2. Tap Share my days: a sheet opens at full height with a real code and link visible in under 1.5 s on a normal connection; level defaults to Categories; changing the level does not change the sheet's height.
3. Changing the level in the share sheet saves (`share_set_scope` on the pending row); after Send, the accepter sees that level.
4. Send link on a device with `navigator.share` opens the system sheet; without it the link is copied and "Link copied" shows; the sheet closes and the link appears under "Not opened yet" with "Sent just now · ends in 14 days".
5. Closing the Share sheet without Send or Copy leaves no link in the list (even after a reload).
6. Ask to see their days works the same, with no level.
7. Typing or pasting a full code (8 characters, or a pasted `https://…/join/CODE`) in "I have a code or link" checks itself, with no Continue, and opens the incoming page.
8. Incoming "they share": Accept makes them appear in the list as "Shares their days with you" and I can open their days.
9. Incoming "they ask": the level picker defaults to Categories; Share my days applies the chosen level (check `share_list` scope).
10. A person who sees me and whom I see is one row: "Sees your categories · shares theirs".
11. An open ask shows as a tonal card on the list with Not now and Allow; Allow calls `strict_answer(id, true)`, the card folds away, the snackbar reads "Sam has 15 minutes off Strict Mode"; Not now reads "Sam's Strict Mode stays on".
12. The person page lists their asks, Their days, Blocked recently (grouped), What they see of yours, then the stop rows.
13. Their days opens the existing partner dashboard `/partners/:id`; Back returns to the person page, then to the list at the same scroll position.
14. Changing the level or a part on the person page saves as I tap, updates the list sub-line after reload, and never shows a Save button.
15. Stop sharing and Stop seeing leave the page, update or remove the row, and show a snackbar with Undo.
16. Undo within 8 s restores the row and **no `share_end` was sent**; without Undo `share_end` is sent at 8 s (and at once if the page is hidden or closed).
17. Cancel link works the same (row folds, Undo, delayed `share_end`).

**Negative**
18. A wrong or expired code shows "That code doesn't work. Check it, or ask for a new link." in the field, in error colour and text; typing again clears it.
19. My own code in the field shows the own-link state with Copy and Send link; `/join/MYCODE` shows the same.
20. A dead `/join/CODE` shows "This link doesn't work any more" and Back to Partners.
21. Offline: the list shows the error card with Try again; Try again shows skeletons then the list; each action in 4.6 shows its own snackbar, preserves input, and leaves the UI as it was (rows return, controls snap back).
22. 20 open links: creating another shows "Too many open invites. Cancel some first." inside the sheet.
23. Allow on an ask that expired: "That request has ended." and the card goes.
24. Accepting a link from someone I already see shows the server's plain message and keeps the page.
25. A raw server error ("Not found", "Sign in first", "Failed to fetch") never appears on screen.

**Edge**
26. Two people with the same name who both see me stay two rows (no wrong merge); a person who sees me and whom I see with the same unique name is one row.
27. Name of 60 characters: row ellipsizes on one line, no horizontal scroll; person page wraps to two lines; sheet titles ellipsize.
28. Zero blocks hides "Blocked recently"; 12 blocks show 5 and "7 more", expanding without moving anything above.
29. A block from a sharer at Categories or Score only reads "Something was blocked" (no name, no device if hidden).
30. A person whose share ended elsewhere disappears at the next refresh; if their page is open, I land on the list with "That partner is no longer in your list".
31. Refreshing on `/partners/p/:id` shows a skeleton then the page (no flash of the list); a bad id returns to the list.
32. Two quick taps on Share my days create one link, not two.
33. Link at 1 day left reads "ends in 1 day".
34. The nav dot stays on while an ask or an unseen block exists and clears only after the block's person page is opened (asks: after answering).

**Owner rules**
35. No Save button on any new screen; every control change saves itself.
36. Every tappable target is at least 44 px (rows, FAB, buttons, radios, switch rows, menu items, the Try again button, the top bar back); measured on 360 px.
37. Controls never move: skeletons match row height; the FAB appears only after load and never moves afterwards; sheets keep their height when the level changes; the "N more" expansion pushes only what is below it; an Undo snackbar does not shift the page.
38. The Partners nav item shows the filled icon on `/partners`, the person page, their days and `/join/:code`; the nav bar hides on the sub-pages.
39. Everything opens where it was tapped: the Add menu above the FAB, sheets from the bottom, the person page by route push; no desktop-style dialog and no confirm dialog (Undo instead).
40. Copy matches `copy.ts` exactly, calm and plain, with no "invite", "Enter a code", "You see", "See you" and no owner data in the UI.
41. A stop or cancel is never confirmed with "Are you sure?".

**Accessibility (WCAG 2.2 AA)**
42. Levels are `role=radiogroup` with `aria-checked`; "Pick each part" has `aria-expanded`; switches have names; the Add menu is `role=menu` with arrow-key navigation and focus returns to the FAB on close.
43. The code is read letter by letter (the visual code is `aria-hidden` with a spaced screen-reader copy); the code field result is announced (`aria-live=polite`); the error card is `role=alert`; skeleton regions are `aria-busy`.
44. Each ask's buttons have full names ("Allow Sam's 15 minutes", "Not now, Sam").
45. Contrast 4.5:1 for text and 3:1 for icons, focus rings and the radio border in light and dark; rating colours never colour text; state is never colour alone (the wrong code has text).
46. Focus is never hidden behind the FAB, the snackbar or the sheet; Back closes a sheet or menu before leaving the page; `prefers-reduced-motion` removes the rise, fold, sheet spring and page slide while every state change stays visible.
47. 200% text size: rows grow, nothing is clipped or overlaps the FAB.
48. Paste works in the code field (no blocked paste); password managers are not involved.

**Desktop unchanged, and Android**
49. At 1280 px, `/partners` and `/join/:code` are pixel-identical to today (screenshots from `docs/work/partners/current/` machinery), including the Asking you and Partners' blocks cards; `/partners/p/x` redirects to `/partners`.
50. At 860 px and below the phone page shows; at 861 px and above the desktop page shows; resizing across it loses no data and creates no link.
51. In the Android embed: no `navigator.share`, so Send link copies and says "Link copied"; clipboard failure shows the "Couldn't copy" line; haptic calls are no-ops without the bridge and never throw; sheets, Back and the keyboard on the code field work (owner verifies on the device, below).
52. `npm run build` passes (strict, `noUnusedLocals`); `model.ts` has unit tests for merging (including ambiguous names), waiting derivation (direction, expiry, plural), ask and block attachment, and error mapping.

**On the owner's phone (cannot be checked in the sandbox):** Send link in the Android app (copy and snackbar), the keyboard opening on the code field, sheet and page motion feel, TalkBack reading the levels, code and ask buttons, Back from every sheet and page, and a real two-device accept in both directions.

---

## 8. Open questions (owner's call only)

1. **Their days card without a live mini-day.** The prototype showed a small day summary (total, stars, bars) from made-up numbers. The real one would need to load that person's day on every person page, which is slow, can fail and makes the card change after it appears. **Default: static card, "Open their days" opens the real dashboard.** Say so if he wants the live summary (then it becomes its own task with skeleton, error and a fixed height).
2. **"Tell them when something is blocked".** Ship now without the switch (partners keep getting block notices, as today, as vague as the level allows), or hold the page for migration M2? **Default: ship now, hide the switch, apply M2 later if he approves it.** M1 (exact person matching) is a small, safe improvement and can go with M2; neither blocks the page.

## Owner's answers (2026-12-09)

- Database: **ship without migrations.** M1, M2 and M3 are not applied. The block-notice switch stays hidden, and people are merged by name as designed. Both go to `docs/backlog.md`.
- "Their days" card: no answer was needed. The default applies: a static card that opens the real partner dashboard.

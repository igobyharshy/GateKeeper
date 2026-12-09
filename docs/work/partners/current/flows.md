# Partners today: flow map (phone, 412 px)

Screenshots: this folder, 2x, Android embed mode, synthetic people. `contact.png` shows them all.
Re-take with `python3 tools/screens/partners.py docs/work/partners/current` (needs the preview server on :4173 and `fixture.json`, see `tools/screens/README.md`).

Code: `web/src/pages/Partners.tsx` (page, invite, code, join, partner dashboard), `web/src/share.ts` (RPCs, levels), `web/src/lens.tsx` (a partner's dashboard, masked server-side), `web/src/asks.tsx` (Strict asks, partner blocks).

## The page (`/partners`)

Top bar "Partners" + text button "Enter a code". FAB "Invite" (hidden when empty). Then, stacked cards: "Asking you" (Strict asks) → "Partners' blocks" → "You see" (people whose days I see) → "See you" (people who see my days).

| State | Shot | What happens |
| --- | --- | --- |
| None | `01-list-none` | Empty card "No partners yet" + Invite button. No FAB. |
| One | `02-list-one` | "See you" card with one row: avatar, name, "Since Nov 20 · Sees everything", chevron, kebab. |
| Many | `03-list-many` | Asks card, blocks card, "You see" rows (kebab + chevron), "See you" rows. Same person (Sam) appears twice, once per direction. |
| Pending | `04-list-pending` | Row "Invite sent / Waiting for them to accept · Sees everything", copy-code chip, ✕. Text squeezes to one word per line. |
| Error | `05-list-error` | One line "Couldn't load: Failed to fetch". No retry. |
| Long names | `06-list-long-names` | Names wrap to 3 lines; pending row overflows. |

## Flows

1. **Invite someone** (`10`–`14`). FAB or empty-state button → sheet "Invite a partner": radio "They see my days" / "I see their days"; for "they see", the full "What they see" editor (segmented + 6 switches) → "Create link" → same sheet shows the link, "Copy", "Or the code K7Q2PX. Works once, for 14 days." → "Done". The invite then sits in the list as "Invite sent". Errors show as a snackbar over the sheet.
2. **Enter a code** (`20`–`21`). Top-bar "Enter a code" → sheet with one field "Code or link" → "Continue" → navigates to `/join/:code`.
3. **Get invited and accept** (`30`–`34`). `/join/:code` page titled "Invite": "Sam wants to share their days with you" + "You'll see their dashboard (categories)." → "Not now" / "Accept". Or "Sam asks to see your days" + the full "What they see" editor + "You can change this or stop any time." → "Not now" / "Share my days". Own invite: "This is your own invite". Bad code: "Invite not found or expired" + "Back".
4. **Change what a partner sees** (`40`–`41`). Tap a "See you" row → sheet "What Priya sees": segmented Everything / Categories / Score only + 6 switches, saves as you switch. Long names truncate the sheet title.
5. **End sharing** (`50`–`52`). Kebab → menu "What they see" / "Stop sharing" (or "Stop seeing") → sheet "Stop sharing with Sam?" "They won't see your days any more." → "Keep" / "Stop sharing". Pending invite: ✕ cancels at once, no confirm.
6. **Partner asks (Strict approvals)** (`60`). Card "Asking you" at the top: "Sam asks to unlock for 15 minutes · Strict Mode on Pixel 8 · 5 min ago" → "Don't allow" / "Allow". The asking side lives in Strict Mode (`AskStep` in `asks.tsx`): choose 15 / 30 minutes or "Ask to turn it off", then "Waiting for your partner".
7. **Partner block notices** (`60`). Card "Partners' blocks": "Sam hit reddit.com 2 times · 9:10 PM · Pixel 8", each row opens their dashboard. Seeing them clears the Partners nav dot. Phone notifications are native and not in this page.
8. **View a partner's dashboard** (`70`–`71`). Tap a "You see" row → `/partners/:id`: the same dashboard as yours, read-only, titled "Sam's day". Ended share: "Not shared with you any more" + "Back".

## Not captured

- The asking side of Strict approvals lives on `/blocking/strict` (needs Strict Mode on with the partner method); unchanged by this work.
- Native Android notifications for asks and blocks.

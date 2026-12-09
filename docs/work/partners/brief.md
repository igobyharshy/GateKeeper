# Partners on the phone: the brief

Sources: the owner's gut list (primary) and one `/impeccable critique` of every current flow (`critique-current.md`, 21/40; F-numbers below). Only real problems are kept: broken, confusing, against the owner's rules, or accessibility. Both prototypes must solve all ten.

1. **Arrange around people and what needs you, not around two mirrored directions.** Today the page stacks "Asking you", "Partners' blocks", "You see", "See you"; the same person shows twice, once per direction, and the people sit below a feed. A person appears once; something that needs an answer is never below the fold. *(gut: design and arrangement; F43, F9)*

2. **Rewrite every string.** Plain, short, warm, says what will happen. Retire "You see" / "See you", "They see my days" / "I see their days", "Invite sent", "Enter a code", "(categories)", "hit", "keeps you honest", raw server text. *(gut: copy is the biggest problem; F10, F11, F23, F32, F33, F38, F39, F34)*

3. **Rows without the arrow or the kebab.** The whole row is the target and always means the same thing. No duplicate ways to the same place. *(gut: arrow and kebab; F13, F14, F15)*

4. **Adding someone takes one decision, and the link is ready.** No "Create link" step, no second sheet, no sheet that jumps when you pick an option. The phone's own Share is the main action; Copy and a readable code sit beside it. Decide "invite" vs "request": *each direction gets its own verb* (see README). *(gut: invite flow is junior, the sheet after choosing, invite vs request; F3, F20, F22, F27)*

5. **Joining with a code or link needs no separate "Enter a code" pop-up.** It lives with adding someone, checks the code as you type (no Continue), takes a pasted link, and shows who it's from before you accept. A dead link says what to do next; your own link offers to send it. *(gut: "Enter a code"; F2, F25, F26, F39, F40)*

6. **"What they see" is three plain choices that say what's in them, with the parts one tap away, never all at once.** Safe defaults: sharing and accepting someone's request start at Categories, never Everything. Auto-saved, no Save. *(F4, F21b, F42, F45)*

7. **Say what being a partner includes.** A partner who sees your days can also allow your Strict Mode unlocks and is told when something is blocked. Say it once where you decide, and let the owner switch block notices off (a new part, masked server-side). *(F5, F17)*

8. **Calm, never watching.** Blocks are the app working, not a slip: neutral wording, no red feed, no red badge for someone else's blocks (the dot is for asks only). Unlock asks say plainly what is asked, from where, and give both answers equal weight. *(F9, F30, F31, F32, F33)*

9. **Waiting links, endings and errors are honest.** A waiting link says which way it goes, that nobody has opened it yet, and when it ends; cancel and stop come with Undo instead of a pop-up, and stopping says what changes. "Couldn't load" offers Try again; a failed load never claims the share ended. Long names never break a row or a title. *(F1, F6, F7, F12, F16, F17, F18, F19, F29; gut: design)*

10. **Accessible on a phone.** Heading levels in order (detector: skipped-heading), 48 px targets including "N more" and code entry, labels never clipped, buttons named per person ("Allow Sam's 15 minutes"), nothing under the FAB, reduced motion respected. *(F2, F28, F44, F46; WCAG 1.3.1, 2.5.8)*

## Out of scope for these prototypes

The partner's dashboard itself (F8 "Where your time went", F35 period title, F36, F37 "Wasted" in a partner's view), the sign-in screen a brand-new partner meets from a link (F47), and token clean-up in `v2.css` (F41). They go to `docs/backlog.md` when this lands.

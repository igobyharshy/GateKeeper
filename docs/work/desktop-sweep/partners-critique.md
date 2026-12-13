# Partners (desktop): critique

⚠️ DEGRADED: single-context (the owner's rules forbid sub-agents). Assessment A was done inline from the delta,
the code and the harness shots (1280 and 900 px, every list state, join, partner dashboard). Assessment B: `impeccable detect --json`
over `pages/Partners.tsx` and `asks.tsx` returned no findings (`[]`).

Brief: `partners-delta.md`. Mode: Operate. Flows first, then visuals. Ranked, most harmful first.

| # | P | Finding | Why it matters (owner's rules) |
| --- | --- | --- | --- |
| 1 | P1 | **Invite on a PC defaults to "Everything"** (apps, titles, page addresses) and never says that a partner can approve unlocks and sees blocks; the phone defaults to Categories and says both | Consent: what you hand someone must be said where you choose it. The PC is the riskier default |
| 2 | P1 | **The same person appears twice** (Sam under "You see" and under "See you"); there is no place for "everything between me and Sam" | One app everywhere: the phone thinks in people. Two rows for one person is the kind of thing the owner rates 5/10 |
| 3 | P1 | Stopping is a **confirm dialog with no Undo**; cancelling a link is an **X that acts at once**, also without Undo | A pop-up on a PC for a core flow, and an irreversible mis-click next to a copy button |
| 4 | P1 | **Strict Mode asks**: "Don't allow" vs the phone's "Not now"; no settle time, so a double click on Allow can answer the *next* ask unread | Allow can turn someone's Strict Mode off: the phone guards it; the PC doesn't |
| 5 | P2 | Adding someone is **"Invite" → radio → Create link → link**: three steps and a dialog. The phone: pick what you want to happen, the link is there | No needless steps; no pop-ups for core flows on a PC |
| 6 | P2 | **Blocks** live in a separate "Partners' blocks" card with its own wording ("Sam hit reddit.com 2 times") and marking it seen clears every partner's blocks at once | Identical copy; blocks are the app working, said plainly, per person |
| 7 | P2 | Links nobody opened read "Invite sent / Waiting for them to accept · Sees everything" mixed in with people | A link is not a person; the phone keeps them under "Not opened yet" with when it ends |
| 8 | P2 | **Load error** prints the raw error ("Couldn't load: Failed to fetch"); join errors use the server's own words as a title | Never the server's own words; say what to do |
| 9 | P2 | **Loading** is one 160 px grey block; the list then jumps to its real height | Controls never move |
| 10 | P2 | **Enter a code**: a dialog with Continue, nothing checked until the next page; your own code gives a dead end | No needless steps; the phone checks as you type and offers to send your own link |
| 11 | P3 | The join page's scope editor is six switches always open with a Seg on top: a wall of toggles for a first-time decision | The phone's three levels that say what's in them are the clearer first choice; parts stay one click away |
| 12 | P3 | Empty page: "No partners yet" + Invite. The phone opens ready: the three ways, no extra hop | New things open ready to use |

Scores (owner's 10-point scale, before): list 6, adding someone 5.5, a person 4 (there is none), join page 6.5, states (loading, error, empty, long names) 6.

Questions skipped: the owner answered the job's questions once at the start.

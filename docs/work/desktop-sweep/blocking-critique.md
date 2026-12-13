# Blocking (desktop): critique

⚠️ DEGRADED: single-context (the owner's rules forbid sub-agents). Assessment A was done inline from the delta,
the code and the harness shots (1280 and 900 px, normal, Strict locked, worst data). Assessment B: `impeccable detect --json` over
`Profiles.tsx`, `ProfileEditor.tsx`, `Distractions.tsx`, `strict.tsx` returned no findings (`[]`).

Brief: `blocking-delta.md`. Mode: Operate. Flows first, then visuals. Ranked, most harmful first.

| # | P | Finding | Why it matters (owner's rules) |
| --- | --- | --- | --- |
| 1 | P0 | In the profile editor, **⋮ → Delete does nothing** on a computer (the confirm only exists in the phone branch) | A visible command that fails silently; the owner would hit it the first time he cleans up |
| 2 | P1 | **No pause before loosening** anywhere on the PC: switching a profile off, opening one that protects you, turning off adult blocking. Settings on the PC says the pause happens | The whole point of the pause is the moment of friction; a PC is where the urge is strongest (a browser is one click from the site). The product contradicts itself |
| 3 | P1 | **Archived profiles look like ordinary "Off" profiles** on the PC, and a PC can't archive, restore or duplicate | One app everywhere: an archive made on the phone must read as archived on the PC. Clutter grows with no way to put things away |
| 4 | P1 | Nothing **undoes** a removal on the PC list (turning off, deleting), and failures show raw database text | "Every removal can be undone" is a phone rule that matters more with a mouse (mis-clicks on a long row) |
| 5 | P1 | **New profile on a PC makes an empty, off profile at once**; a stray click leaves "New profile 2" behind | No needless steps, no leftovers; the phone's draft is made, on, at the first rule |
| 6 | P2 | Strict Mode card says "Pixel 9a on" for an *unlocked* phone while the Strict page says "Unlocked for now"; with five phones it's a sentence | Two vocabularies for the most serious feature. One set of words (`strictWords.ts`) |
| 7 | P2 | Strict page: while locked, the whole form is greyed out, and the panel lists five things "you can't" with ✕ marks; no **Lock now** when unlocked | Nothing greyed out without a reason; nothing shames (the phone says what stays); a PC user who unlocked for a minute has to wait it out |
| 8 | P2 | Adult content explains its two extras only in a **tooltip** on chips | Hidden answers; the phone's three rows say what each does |
| 9 | P2 | Loading: the Blocking page flashes "Nothing blocked yet", the hide page shows every switch off, then both jump | "Controls never move"; a wrong state for a protection is worse than a blank |
| 10 | P2 | Header lines differ from the phone: "30 min a day, then blocked · every day" vs "30 min a day · Every day"; list rows drop the days | Identical copy across devices (shared `profileLine`, `whenLine`) |
| 11 | P3 | "Twitter" on the PC, "X" on the phone; the hide page is titled "YouTube", the phone's "Hide on YouTube" | Names say what things are |
| 12 | P3 | Locked, an on profile's switch is greyed without the lock icon the phone shows | Says why at a glance, before the hover tooltip |

Scores (owner's 10-point scale, before): Blocking page 7, profile editor 6.5, hide page 8, Strict page 7, locked states 7, worst data 7.

Questions skipped: the owner answered the job's questions once at the start (desktop-only features stay and may only be improved).

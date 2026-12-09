# Critique: Variation A (people first)

Method: Impeccable critique, two isolated assessments. A is a design review against `critique-rubric.md`, PRODUCT.md, DESIGN.md, CLAUDE.md and `brief.md`. B is the automated detector, run on the source and live at 412×915 over CDP.

Score: **29/40**, up from 21/40 for the current Partners page.

## Detector (assessment B)

- *Bounce easing* on the sheet spring: **kept, on purpose.** DESIGN.md asks for a spring on sheets. The overshoot is about 1.5%, and reduced motion turns it off.
- *Straggler words* in two-line sub text: **fixed** with `text-wrap: pretty`.
- *Tiny text*: appears only in the dashed prototype-controls box, which is not part of the design. **Ignored.**

## Design review (assessment A), and what was done

| # | Priority | Finding | Done |
| --- | --- | --- | --- |
| F1 | P0 must-fix | Block notices showed app and site names even to partners whose level hides them. | **Fixed.** A block now shows only what that partner's level allows: the site or app with Apps on, the category with Categories, and just "Something was blocked" with Score only. A time limit reads "Video time limit reached". (`blockShown` in `proto.tsx`, `blockLabel` in `copyA.ts`) |
| F2 | P1 must-fix | The add sheet jumped in height when you picked an option, and the link was below the fold. | **Fixed.** "Add partner" now opens a menu right above the button. "Share my days" opens at full height from the start, with the link box on top. The other two choices are small sheets that never change size. |
| F3 | P1 must-fix | "I have a code" didn't open the keyboard, because the sheet moves focus to its title. | **Fixed.** The field is focused just after the sheet's own focus move. |
| F4 | P1 must-fix | Typing your own code was a dead end. | **Fixed.** You now get "This is your link…" with Copy and Send link right there. |
| F5 | P1 must-fix | Back from a person lost your place in the list. | **Fixed.** Scroll position is saved and restored, and Back slides the page back. |
| F7 | P1 must-fix | Copy slips: "your" and "my" mixed in the levels, a cut-off time, unclear "declined" toast. | **Fixed.** The levels are all in the first person, the time comes first ("5 h ago · Pixel 8"), and the toasts are "Sam has 15 minutes off Strict Mode" and "Sam’s Strict Mode stays on". |
| F9 | P1 must-fix | The "Pick each part" button sat inside the radio group, and screen readers read the code letter by letter. | **Fixed.** The button is now outside the group, and the code also has a spelled-out version for screen readers. |
| F10 | P2 must-fix | The day card's aria-label hid its content. | **Fixed** (the label is removed). |
| F11 | P2 must-fix | The time was cut off at the end of rows, and the link wrapped. | **Fixed.** The time comes first, and the link stays on one line. |
| F8 | P2 optional | The waiting-link sheet didn't say what the link shares. | **Applied** ("· will see your categories"). |
| F12 | P3 optional | Ask buttons on the need card had two styles. | **Applied** (one shared outlined style). |
| F14 | P3 optional | Icons: "visibility" for sharing and "dialpad" for a code read wrong. | **Applied** (share, key). |
| F15 | P3 optional | Haptics on Copy and on a wrong code. | **Applied** (removed). A wrong code isn't an achievement, and Copy already shows a snackbar. |
| F17 | P3 optional | The avatar was invisible on the tonal card in dark theme. | **Applied.** |
| F6 | P2 optional | Undo for "Allow" on an ask. | **Ignored.** Allowing an unlock is time-boxed, and the person asked for it; an Undo would let a partner take it back after the timer started. |
| F13 | P3 optional | The name shows twice (top bar and header) on a person page. | **Ignored.** It's the standard M3 pattern: a small top bar and a large header. On a long name, the top bar truncates and the header wraps. |
| F16 | P3 optional | There was no back transition. | Done anyway as part of F5. |

Questions skipped: the owner asked not to be stopped with questions, so the Impeccable interview step was skipped and the brief was taken as the answers.

# Partners (desktop): self-critique

One round was enough: every part scored 9 or more after it. Shots: `partners.py --width=1280/1440/1920` (all list, person and join states, light and dark), `sweep.py` at 900/1280/1440/1920 light and dark, and the shots `desktop_partners_flows.py` saves.

## Round 1 (scored after the build, before these fixes)

| Part | Score | What pulled it down | Fix |
| --- | --- | --- | --- |
| List | 8.5 | At 1920 the list and pane stopped at 1016 px while the page head (Add partner) ran to the 1360 content edge | List `minmax(300px, 400px)`, pane takes the rest |
| Adding someone | 8 | In the pane, Copy link came after "What they'll see" (share) and after Cancel link (a waiting link): the main action far from the code, the destructive row between them | The pane frame puts the sheet's buttons straight under the code (`order`), everything after the code below them |
| A person | 9 | `/partners/p/nope` silently showed someone else | Toast "That partner is no longer in your list" (the phone's words), then the list |
| States | 8.5 | Load error left an empty grey pane card beside the error | Empty pane is not drawn (`:empty`) |
| Join | 9 | — | — |

## After

List 9, adding someone 9, a person 9, join 9, states 9 (loading, error, empty, one, many, long names, a name-only ask, only links).

Left as they are (and why): the selected row and the pane both offer the person's days (row **Days**, pane **Their days**), as the phone's row and page do: one click from the list, and the pane's card is where you look after picking someone. Asks are answered on the row only; a second ask from the same person takes the first one's place on the row after an answer, as on the phone.

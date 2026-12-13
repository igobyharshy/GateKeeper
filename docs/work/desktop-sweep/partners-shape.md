# Partners (desktop): shape

Inputs: `partners-delta.md`, `partners-critique.md`. Mode: Operate. Constraint: the phone (`pages/partners/*`) does not change on screen; the PC reuses its data, rules, words and parts.

## One page: people on the left, the one you picked on the right

```
Partners                                              [+ Add partner]
┌ list (360) ───────────────────┐  ┌ pane (rest, ≤ 640) ─────────────────────┐
│ ▌Sam  ⏱ Asks for 15 min…   Days│  │ (S) Sam                                  │
│      5 min ago · Pixel 8       │  │     Partners since Nov 20                │
│      [Not now] [Allow]         │  │ [📅 Their days                      ›]   │
│ Alex Rivera              Days │  │ Blocked recently                          │
│ Jordan                        │  │  ⊘ reddit.com blocked twice …            │
│ …                             │  │ What they see of yours                    │
│ Not opened yet                │  │  ◉ All my days / ○ Categories / ○ Score  │
│ 🔗 Link to share your days    │  │  Pick each part ⌄                         │
└───────────────────────────────┘  │  They can approve your requests…         │
                                   │ ⊘ Stop sharing my days                   │
                                   │ ✕ Stop seeing their days                 │
                                   └──────────────────────────────────────────┘
```

- **List** = the phone's rows (`PersonRow`, waiting rows, `SkeletonRows`, `LoadError`), from the same `usePartnerData`. The selected row is tinted (secondary container, like the profile editor's parts list). Asks are answered **on the row** (where they arrive, with the phone's settle time); the pane doesn't repeat them.
- **Pane** = what the phone opens on top: the person (`PersonContent`, minus its bar and the asks), or one of the three ways (`ShareSheet`, `AskSheet`, `CodeSheet`), or a link nobody opened (`WaitingSheet`). The sheets take a `frame` prop: a `Dialog` on the phone (unchanged), a pane with its title and a close button on the PC. Esc closes a way and returns to the person.
- **First load**: the first person is shown (asks sort first, so a pending ask is what you see). An empty list: the three ways are the list, the pane says hello (the phone's empty words). Nothing selected never happens while there's something to show.
- **Add partner** (page head): the phone's FAB menu (`PopMenu`, same three items and lines), opening under the button. Hidden while the list is empty (the ways are already the list), as the phone hides the FAB.
- **URL**: `/partners/p/:id` selects that person on a PC too (the partner dashboard's crumb returns there). Ways are local state.
- **Stop sharing / seeing**: the phone's `useStopLater` (Undo in the toast); the selection moves to the next person.
- **Join** (`/join/:code`): `JoinPhone` on both, centred at 560 px on a PC with a page head instead of the phone bar; its bottom bar sits under the content.
- **Sidebar dot**: the phone's `usePartnersNeedYou` (counts only what the list shows). Opening a person marks their blocks seen, as on the phone.

## Removed

`PartnersDesktop` (two share lists), `InviteDialog`, `JoinDialog`, `JoinDesktop`, `ScopeEditor`, `ScopeLive`; `PartnerAsks` / `PartnerBlocks` in `asks.tsx` (only the old page used them).

## States

Loading (rows + `PersonSkeleton`, same heights), error (the phone card), empty (ways + hello), one person, many, long names (clamped), name-only ask (row not selectable, like the phone), only waiting links (the first link is shown), link making / error / ready, code idle / checking / wrong / own / offline.

## Sizes

Grid `minmax(300px, 360px) minmax(0, 640px)`, gap 16, inside the 1080 content. Pane: card (surface-low), rows one tone up as in a sheet. Buttons 40 px (kit), 32 px minimum pointer targets. The pane is sticky at the top while the list scrolls.

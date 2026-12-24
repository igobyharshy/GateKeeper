---
name: Gatekeeper
description: Calm, plain Material 3 for screen time and blocking, on phone and PC.
colors:
  primary: "#6750a4"
  primary-container: "#eaddff"
  error: "#b3261e"
  surface: "#fffbfe"
  on-surface: "#1c1b1f"
  on-surface-variant: "#49454e"
  outline: "#79747e"
typography:
  title-l: { fontFamily: "Roboto", fontSize: "22px", fontWeight: 400, lineHeight: "28px" }
  body-m: { fontFamily: "Roboto", fontSize: "14px", fontWeight: 400, lineHeight: "20px" }
rounded: { xs: "4px", sm: "8px", md: "12px", lg: "16px", xl: "28px", full: "999px" }
spacing: { 1: "4px", 2: "8px", 3: "12px", 4: "16px", 5: "20px", 6: "24px", 8: "32px" }
---

# Design System: Gatekeeper

## Overview

Plain Material 3, calm and quiet. Roboto, tonal surfaces, colour only for selection and meaning. Not M3 Expressive: no big titles, no expressive colour.

## Colors

12 accents (Purple baseline, Blue, Teal, Green, Olive, Amber, Orange, Rose, Brown, Slate, Mono, Midnight), each in light and dark, in `web/src/styles/themes.css` (Purple, the baseline, is in `tokens.css`). Themes: light, dark, system. Dark raises with lighter surfaces, not shadows. Ratings use one fixed scale (`--r-rot` to `--r-great`); rating colours never colour text.

## Typography

Roboto, weights 400 and 500 only. Phone uses the M3 roles (`--t-*`: title-l 22/28, title-m 16/24, body-l 16/24, body-m 14/20, label-l 14/20). A computer runs one step smaller (Computers, below). Numbers use tabular figures.

## Layout

Phone: 16 px gutter, 24 px section gap, 48 px target, 64 top bar, 80 nav bar, 56 FAB, 40 buttons. A computer has its own frame (Computers, below). Phone nav has 4 destinations on top-level pages only.

## Elevation & Depth

Tonal layers first. Three shadow levels (`--elev-1..3`) for menus, dialogs and snackbars only.

## Shapes

Radius scale 4/8/12/16/28/full. Phone: buttons fully rounded (20), chips 8, cards 12, dialogs 24-28, switch 52x32. Computer: 6 for buttons, fields and rows, 8 for cards and menus. Material icons (`react-icons/md`): outlined by default, filled for the active nav item.

## Motion & Haptics

Easing: `--ease` cubic-bezier(0.2, 0, 0, 1) for entering and reacting; springs for gestures and anything interruptible (sheet drag, swipe, toggles).
- Tap feedback 80-120 ms. Small state changes 150-200 ms. Sheets and page transitions 250-350 ms. Celebrations 600-1200 ms, rare only.
- Animate transform and opacity only.
- Frequency rule: seen 100+ times a day (taps, list rows, tab switches) gets no animation beyond the state layer. Occasional (sheets, toasts) gets standard motion. Rare (milestones) may delight.
- Rewards are earned and rare, never a loop, never a nudge back into the app.
- Haptics: light tick for toggles and selection, firmer for confirm and block, a soft pulse for a rare milestone. Never for routine taps or notifications.
- `prefers-reduced-motion`: no slides, sheets or shimmer; state changes stay instant and visible.

## Components

Per device. Phone: sheets open where you tapped, bars reach the screen edges, 48 px hit area under 40 px visuals. Computer: list + detail panes, inline editing, no pop-ups for core flows. Auto-save everywhere; controls never move when data loads.

## Computers

The same Material 3 roles, colours and icons, set for a mouse, a keyboard and a screen an arm's length away. Tokens: `web/src/styles/pc-tokens.css`, loaded at 861 px and wider by the dashboard (`pc.css`, then `pc-dash`, `pc-block`, `pc-pages`), for a mouse by the extension, and always by the Windows app's own windows (`pc-small.css` has their controls). Nothing here reaches a phone.

- **Frame.** One window: a 216 sidebar (a 56 rail under 1100), a 48 title bar that never scrolls and holds the page's name and its controls, and one sheet of work. Panes scroll on their own, split by hairlines (`--pc-line`), not by tinted blocks. In the Windows app the title bar is the window's.
- **Type.** 13/18 text and labels, 12/16 for the second line, 14 to 16 (500) for headings, 28 only for the one number a page is about.
- **Sizes.** 32 controls, 28 for a small button in a row, 30 to 32 rows, 40 where a row has two lines, 36 × 20 switches. A control drawn smaller still answers over 28 to 32 (`::before`). A selected segment has no check mark.
- **Forms.** `FormRow`: a 152 label column, then the control with its words right beside it. Radio rows, tick boxes and days in one line (`blocking/DeskForm.tsx`). Never a switch across the page from its label.
- **Panes.** A 320 list and the pane it opens (`split-list`, `Pane`). The pane's 48 head has the thing's name (edited in place), one line about it, and its actions; the rest of them are behind ⋮ and a right-click.
- **Dialogs.** For the pause, the block page and the Windows app's windows: an icon and words from the top left, reasons as a small table, buttons in a strip along the bottom. The way back is focused and answers Esc.
- **Charts.** An axis with round steps, values on hover, a dashed average with its number, today in bold. Seven colours in a fixed order and grey for the rest, or the rating's colours; pick a row and the rest dims. A bar's top corners are 4, the gap between its parts 2. Labels in text colours, never the series'.
- **Pointer and keys.** Hover shows what can be clicked, at once and without a ripple; a tooltip names every icon button and its key. Ctrl+K finds pages, profiles, apps and settings; ? lists the keys; ↑ ↓ move in lists, Enter opens, Esc goes back one step.

## Do's and Don'ts

- Do use tokens and `web/src/ui/kit.tsx`. Do keep WCAG 2.2 AA, 44 px minimum targets on a phone and 28 to 32 with a mouse.
- Don't add huge titles, Save buttons, duplicate navigation or settings, hidden gestures, over-explained text, needless steps or pop-ups, or anything that opens far from the tap.

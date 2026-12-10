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

Roboto, weights 400 and 500 only. Phone uses the M3 roles (`--t-*`: title-l 22/28, title-m 16/24, body-l 16/24, body-m 14/20, label-l 14/20). Desktop runs one step smaller. Numbers use tabular figures.

## Layout

Phone: 16 px gutter, 24 px section gap, 48 px target, 64 top bar, 80 nav bar, 56 FAB, 40 buttons. PC: 272 sidebar, 1080 content, 400 sheet. Phone nav has 4 destinations on top-level pages only.

## Elevation & Depth

Tonal layers first. Three shadow levels (`--elev-1..3`) for menus, dialogs and snackbars only.

## Shapes

Radius scale 4/8/12/16/28/full. Buttons fully rounded (20 on phone), chips 8, cards 12, dialogs 24-28, switch 52x32. Material icons (`react-icons/md`): outlined by default, filled for the active nav item.

## Motion & Haptics

Easing: `--ease` cubic-bezier(0.2, 0, 0, 1) for entering and reacting; springs for gestures and anything interruptible (sheet drag, swipe, toggles).
- Tap feedback 80-120 ms. Small state changes 150-200 ms. Sheets and page transitions 250-350 ms. Celebrations 600-1200 ms, rare only.
- Animate transform and opacity only.
- Frequency rule: seen 100+ times a day (taps, list rows, tab switches) gets no animation beyond the state layer. Occasional (sheets, toasts) gets standard motion. Rare (milestones) may delight.
- Rewards are earned and rare, never a loop, never a nudge back into the app.
- Haptics: light tick for toggles and selection, firmer for confirm and block, a soft pulse for a rare milestone. Never for routine taps or notifications.
- `prefers-reduced-motion`: no slides, sheets or shimmer; state changes stay instant and visible.

## Components

Per device. Phone: sheets open where you tapped, bars reach the screen edges, 48 px hit area under 40 px visuals. PC: list + detail panes, inline editing, no pop-ups for core flows. Auto-save everywhere; controls never move when data loads.

## Do's and Don'ts

- Do use tokens and `web/src/ui/kit.tsx`. Do keep WCAG 2.2 AA and 44 px minimum targets.
- Don't add huge titles, Save buttons, duplicate navigation or settings, hidden gestures, over-explained text, needless steps or pop-ups, or anything that opens far from the tap.

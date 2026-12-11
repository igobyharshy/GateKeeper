# Opportunities: Dashboard and the whole app (written, not built)

Ranked by value to the owner's goal ("reward living well, never pull people back") against effort and risk.
Effort: S (a day), M (a few days), L (a week or more). "DB" = needs a Supabase table, column or RPC (additive
migration, owner approval). "Native" = needs Kotlin (Android) or Electron work.

Ground rules every idea below must keep (PRODUCT.md): rewards are rare and earned; no variable rewards, no streak
pressure, no re-engagement pushes; never guilt or shame for a bad day; partners see only what the owner chose.

## A. Rewards and gamification (in depth)

### Design principles for all rewards
- **Earned from the past, not the present.** Reward a day only when it is over (after the day-start minute). Today
  "so far" is never celebrated: that would reward opening the app.
- **Shown once, where you already are.** The moment plays the first time you see a sealed day on the dashboard, then
  never again. No notification announces it.
- **Calm scale.** 600–1200 ms, transform/opacity, one soft haptic. No confetti, no sound, no fireworks, no "spin".
- **Silence on bad days.** A 1-star day shows its stars and nothing else. No "try harder", no sad faces, no red.
- **Nothing is lost.** No streak that "breaks", no countdown, no "don't lose your progress". Counts only go up.
- **Reduced motion:** the end state, plus the haptic (haptics are not motion).

| Rank | Idea | Problem it solves | What the person sees | Effort | DB / Native | Risk |
|---|---|---|---|---|---|---|
| R1 | **Day sealed** (the prototype in this round, extended) | A good day ends unnoticed | Opening the app the morning after a 3+ star day: yesterday's stars fill one by one, a count-up of "well spent" time, one soft pulse; a single line "Yesterday: 3 stars." Next time it's just the stars. | S (web) | Native: `haptic(kind)` on the bridge (~20 lines Kotlin: `View.performHapticFeedback` / `VibrationEffect.createPredefined(EFFECT_TICK/HEAVY_CLICK)`); DB: optional `seen_rewards` to make "once" sync across devices (localStorage per device works first) | Low. Must never fire for "today so far". |
| R2 | **A block counted as a win** | The Blocked card reads as failure (red icons, at the bottom) | Blocked becomes "Held back": "3 times today, the rule held." Neutral/primary colour, a shield icon, moved up under the Hero on days with blocks. On the day's seal: "and 3 blocks held". | S | None (block_events exist) | Low. Wording must not praise the urge, only the rule working. |
| R3 | **Good days, counted (no streak)** | Progress over weeks is invisible | In Week/Month list rows and the Hero for a week: "5 good days" (3+ stars), as filled dots. A *count*, never a *streak*: a bad day doesn't reset it. A personal best is noted once: "Most good days in a week so far." | S | None | Medium: "best week" can feel like pressure; show only when beaten, never "2 more to beat it". |
| R4 | **Level-up moment** | Levels change silently; names shame | When the 7-day level rises (computed from finished days), the level chip grows in place with a short fill and a soft pulse, once. Rename the ladder to what you are doing, e.g. *Starting out · Noticing · Choosing · Steady · In charge · Free*. A level never "drops" visibly: going down just shows the current one, no animation. | M | Copy decision (owner); DB optional (`level_seen`) | Medium: renaming changes partner views too. |
| R5 | **Weekly recap** | No reflection without digging | On the first open after the week ends (Monday, or the day after your week ends), the Week view's first row is a recap card: stars for the week, good days, time won back vs the week before, top well-spent category, blocks held. Dismiss = it becomes a normal row. No push notification. | M | None | Low–medium: must never become a notification. |
| R6 | **Partner cheers** | Partners only see numbers; encouragement has no channel | A partner who sees your days can send one of three fixed cheers on a sealed good day ("Nice day", "Proud of you", "Keep going"). You see it on that day's row, quietly, next time you open. One per day per partner, no replies, no counts, no read receipts. | M | DB: `cheers` table + RLS + RPC; Native: none | Medium: social pressure; must be opt-in for both, never notify. |
| R7 | **Collection badges (earned once, never lost)** | Long-term milestones go unnoticed | A small "Earned" row in Settings → You (not on the dashboard): *First 5-star day · 7 good days · 30 good days · A month with fewer wasted hours than the one before · 100 blocks held*. Earned on the dashboard as a one-line note under the Hero, once. | M | DB: `badges` (or computed client-side from history, which is slow) | Medium: collecting can become the goal; keep the list short (≤ 8) and finite. |
| R8 | **Time won back** | "−22 %" is abstract | Under the total: "1 h 20 m less than your usual Monday" — a positive frame only when it's true; when it's more, the line is neutral ("about your usual"). | S | None | Low. Comparisons need 3+ weeks of data. |

Not doing (and why): random rewards (slot machine), daily login rewards (pull back), streak counters with "don't
break it" (pressure), leaderboards between partners (comparison and shame), push notifications for rewards (pull back).

## B. Dashboard revamp ideas

| Rank | Idea | Problem | What the person sees | Effort | DB / Native | Risk |
|---|---|---|---|---|---|---|
| D1 | **"How the day went" first** | The Hero leads with the total, stars are a corner detail | Hero row 1: stars (large) + one sentence ("Mostly well spent"); row 2: total and trend; the split bar stays. | S | None | Low; changes the most-seen screen, needs the owner's eye. |
| D2 | **What the stars mean, on tap** | Tooltips never show on touch | Tapping the stars opens a small sheet: how stars come from ratings, how far to the next star ("about 25 m more well-spent time, or 15 m less wasted"), a link to rate categories. | S | None | Low. "How far to the next star" must not nag on today. |
| D3 | **Timeline ↔ List everywhere** (built for Week/Month this round) | Some people read lists, not charts | The same switch on Day: a list of the day's sessions in order (time, app, duration), which also fixes tiny 2 px targets. | M | None | Low. |
| D4 | **Unrated time prompt, calm** | Unsorted time gives no stars | "56 m not sorted" chip in the Hero opens a sheet listing the top unsorted apps to rate in one tap each. | M | None (uses SortDialog) | Low. |
| D5 | **Sticky period header** | Scrolling a long page loses which day you're on | The control row docks under the top bar while scrolling. | S | None | Low. |
| D6 | **Swipe between days on the Hero** | Arrows are at the top, far from the thumb | Visible "‹ Sun · Tue ›" ghost labels at the Hero edges show it can be swiped (not a hidden gesture). | M | None | Medium: conflicts with the timeline's own swipe; only on the Hero. |
| D7 | **Compare** | Only a trend % exists | In List view, long-press is *not* used; instead a "Compare" chip picks two weeks and shows them side by side (stars, split, top categories). | M | None | Low. |

## C. Insights and goals

| Rank | Idea | Problem | What the person sees | Effort | DB / Native | Risk |
|---|---|---|---|---|---|---|
| I1 | **Goals you set** ("under 2 h wasted", "phone under 1 h") | Measuring without aiming | One goal per profile or per day type; the Hero shows a quiet ring that fills; a day that meets it is sealed with the goal's tick (feeds R1/R3). | M | DB: `goals` (settings JSON is enough first) | Medium: missed goals must not shame — show nothing, not red. |
| I2 | **Your hardest hour** | Patterns are invisible | Month view note: "Most wasted time starts around 11 pm." Tapping shows that hour across the month. | M | None (client-side from events) | Medium: privacy for partners (respect scope). |
| I3 | **What pulls you in** | Doesn't know which app opens the spiral | "After WhatsApp, 40 % of the time you went to Instagram." | L | None, but heavy compute (shared/) | Medium: correctness. |
| I4 | **Weekday vs weekend** | Different rhythms hide in averages | Week list groups weekdays and weekends with their own averages. | S | None | Low. |
| I5 | **Profile effect** | "Is my profile working?" | Profile page: time in its blocked categories before vs after it was turned on. | M | None | Medium: confounders; label as a rough guide. |

## D. Whole app

| Rank | Idea | Problem | What the person sees | Effort | DB / Native | Risk |
|---|---|---|---|---|---|---|
| W1 | **Haptics bridge** | `haptic()` is a no-op on Android | Toggles tick, block confirm thuds, milestones pulse | S | Native (Kotlin bridge method) | Low. |
| W2 | **Home-screen widget: yesterday's stars** | Seeing progress requires opening the app (which is itself a risk) | A small Android widget with yesterday's stars and good days this week; tapping it does nothing special. | M | Native | Low–medium: must not show *today* (no checking loop). |
| W3 | **Weak-moment mode** | In a weak moment the dashboard shows usage, not help | From a block page's "Go back", a calm screen: breathing timer, your reason for blocking (written by you), your good days count. | M | Native (block screen) + DB (`reason` text) | Medium: tone. |
| W4 | **Partner view: "how they're doing" first** | A partner lands on raw usage | Partner's page leads with stars and good days, details below, still masked server-side. | S | None | Low. |
| W5 | **Desktop list + detail for weeks** | Desktop has no list view of weeks either | The phone's list pattern as a left pane with the week's days on the right. | M | None | Low. |
| W6 | **Export a week as an image/PDF** | Sharing progress with a counsellor | "Share week" makes a calm summary image (no app names unless chosen). | M | None | Medium: privacy. |

## Recommended order
1. R1 day sealed (finish the prototype) + W1 haptics bridge — the first thing that makes good behaviour *feel* like something.
2. R2 blocks as wins, D2 stars explained, D1 how the day went first — small, high-emotion changes.
3. R3 good days counted, R5 weekly recap — the weekly rhythm.
4. R4 level-up with renamed ladder (owner decides names), then I1 goals.
5. R6 partner cheers and R7 badges once the above feel right.

# Categories on the phone: plan (`/impeccable shape`)

Inputs: `flows.md` (G6), `critique.md` (G6), PRODUCT.md, DESIGN.md, the database guard (`strict_guard_categories` rejects every category write while Strict Mode is locked).
Discovery: no interview round. The owner's message fixes the process and has no approval stop between steps 4 and 5, so the assumptions are listed at the end for him to correct.
Mode: **Operate**. Plain Material 3 inside the existing world (tokens, kit). Ambition shows as fewer steps and honest feedback, not decoration.

## 1. Job and audience

- **Who:** the owner, on his phone. Two moments: a **sorting burst** (first set-up, or after a week when Not sorted grew), and a **fix** (a report put YouTube in the wrong pile; why?).
- **State of mind:** often tired or in a weak moment. Each tap must do something visible, and nothing typed may be lost.
- **The job:** make every minute land in a pile with an honest feeling attached, so reports and stars can be trusted.

## 2. The model, in the person's words

- A **category** is a pile of time with a name and a **feeling** (Brain rot … Great). The feeling is what matters; the colour only helps you spot it.
- **What goes here** (rules) decides what lands in the pile. Most rules are made for you: you sort an item and the rule is written ("Site is reddit.com").
- **Not sorted** is the inbox. It has its own feeling (Neutral by default) and is the first thing on the page while it holds time.
- A category can sit **inside** another and take its feeling until you give it one.
- When two piles both claim something, the **most specific rule wins**; you're told when that happens, never left to guess.

## 3. Outcome and proof

- Sorting one item: **2 taps** (item → category), from the list, with Undo.
- Creating a category: type a name; it exists. No Save. Back keeps everything.
- Fixing a wrong placement: type it in "Where does it go?" → see the winner and the losers → open the category → move the rule. ≤ 5 taps.
- Nothing silently fails: a failed write says so and keeps what you typed.

## 4. Screens

### 4a. Categories (`/categories`)

Top bar: Back · "Categories" · Reorder (icon, becomes "Done" while reordering). FAB "New category" (extended, collapses on scroll; kit `Fab`).

1. **Not sorted** (its own one-row group, always first, so nothing below it moves when it empties):
   `Not sorted` / "5h 5m in the last 7 days · Neutral" → opens Not sorted. When empty: "Everything is sorted · Neutral".
2. **Your categories** (SectionHeader, trailing "Last 7 days" label): one 56 px two-line row per category, as a tree:
   lead: colour dot in the 40 px tile; title: name (ellipsis); sub: feeling word ("Bad", or "Bad, from Video" when inherited); meta: time in the last 7 days. Sub-categories are indented one step (16 px) per level, max 3 steps of indent so deep names keep room. Tap → its page.
3. **Where does it go?** (SectionHeader): one field "An app, site or title". Result row: the winning category path, the rule that matched, the feeling. When others also match: "Also matches" lines, each with its rule and "less specific" / "listed later", so conflicts are visible.

States: loading = skeleton of the last row count (no jumps); empty = `Empty` "No categories yet" + "New category" button (FAB hidden), Not sorted row still first; error loading = the store's state (unchanged); locked = banner, FAB hidden, Reorder hidden, rows still open read-only.

**Reorder mode** (replaces drag, which touch never fired): rows lose their chevron and show Move up / Move down (48 px each) within their siblings; disabled at the ends. Each move saves at once; rows move with a 150 ms transform (none under reduced motion). "Done" leaves the mode. Moving into another category stays in the category's page ("Inside").

### 4b. A category (`/categories/:id`, `/categories/new`)

Top bar: Back · the name · Delete (trash icon, hidden when locked or new).
One column of sections, every change saved as it happens:

1. **Name** field (first, autofocused on new). Saves 600 ms after typing stops and when leaving. On new: nothing is created until the name has a letter; the first save creates the row and the address quietly becomes the category's (`replace`). Leaving a new page with no name creates nothing.
2. **How does this time feel?** seven chips (Brain rot … Great), 48 px hit area. Sub-category: an eighth chip first, "Same as Video" (with Video's feeling), selected while it inherits.
3. **What goes here** (rules):
   - Add row: **kind** (Anything, App, Site, Title, Page address, YouTube channel, YouTube category, Reddit) + value + Add. New rules start as "contains" (app and site: "is"), the same defaults as today.
   - Same rule already here → "Already here." Same rule in another category → note under the bar: "Also in Design. The one inside, or listed first, wins." with **Move it here** (removes it there, keeps it here).
   - Each rule is a 56 px row: title = the value (or its label, e.g. a channel name), sub = "Site contains" (+ "and Title contains …"). Tap → a **sheet** (opens from the bottom, kit `Dialog`): kind, match (is / contains / starts with / ends with / pattern), value, "And also…" conditions, **Move to…** (category list) and **Remove**. Changes save as made; invalid pattern shows "That pattern isn't valid" and isn't saved until it is.
   - Remove from the list: ✕ on the row, with an Undo snackbar.
   - More than 8 rules: a search field above them.
4. **Last 7 days**: what lands here with the rules as they are now (unchanged behaviour, expandable YouTube/Reddit/X rows, "and N more").
5. **Group**: "Inside" (select: None, or any category that isn't this one or inside it) and **Colour** (12 dots, 48 px hit area).

Delete: kit `Confirm` "Delete Video?" / "Its rules go too, and 1 category inside it. Their time goes back to Not sorted." → deleted, back to the list, snackbar "Video deleted" with **Undo** (puts the rows back with the same ids and positions).

States: loading = skeleton of the editor's remembered height; gone = "This category isn't there any more." with a "Back to categories" button; save failed = snackbar "Couldn't save. Check your connection." and the field keeps what you typed (the next change retries); locked = banner line "Categories can't change while Strict Mode is on", every control disabled (the database refuses them anyway).

### 4c. Not sorted (`/categories/__uncategorized__`)

Top bar: Back · "Not sorted".
1. **How does unsorted time feel?** chips (saves at once).
2. **Last 7 days**: 56 px rows: icon, the item's name, its address or app id under it, time. YouTube channels inside a sorted site follow as indented rows ("YouTube channel"). Tap a row → sheet "Put Figma in…" with every category (tree, colour dot, feeling) and "New category…" last. Pick → the exact rule is added (Site is / App is / Channel is), sheet closes, the row leaves (150 ms fade, none under reduced motion), snackbar "Figma → Design" with **Undo**.
   "New category…" opens the new category page with the name and its first rule filled in; since it has a name, it is created on arrival.
3. Empty: "Everything is sorted." Many: first 40 items, "and N more"; 25 channels per site, "and N more channels".
Locked: rows don't open; the banner explains.

## 5. Components (props in, callbacks out, no fetching)

`web/src/settings/categories/`:
- `CategoryList` — rows (id, name, depth, color, feeling, inherited-from, seconds), not-sorted summary, loading, locked, reordering, `onOpen`, `onNew`, `onMove(id, -1|1)`, `onReorder(on)`.
- `WhereDoesItGo` — `test(q) → { winner, rule, others[] }`.
- `CategoryEditor` — category, parent options, inherited feeling, conflicts lookup, preview rows, locked, `onChange(patch)`, `onDelete`, `onMoveRule(rule, toId)`, `onTakeRule(rule, fromId)`.
- `RuleSheet` — one rule, kinds, categories, `onChange`, `onRemove`, `onMove`.
- `NotSortedList` — items, rating, category options, locked, `onRate`, `onAssign(item, catId | 'new')`.
- `CategoryPicker` sheet — shared by Not sorted and "Move to…".

Wiring (`pages/Categories.tsx`, phone branch only): reads the store, computes the 7-day stats, writes to Supabase, shows snackbars and Undo. Desktop keeps its layout and code path untouched.

Dev pages: `/dev/settings/categories`, `/dev/settings/category`, `/dev/settings/not-sorted` with `?state=empty|one|many|long|error|locked`, fake data in `web/src/dev/`.

## 6. Motion and haptics (DESIGN.md)

- Rows, chips, switches: state layer only (seen many times a day).
- Sheets: kit timing (250–350 ms, `--ease`), none under reduced motion.
- Row leaving Not sorted, reorder steps: 150 ms opacity/transform.
- Haptics: tick when a feeling or a category is picked; confirm on delete.

## 7. Constraints and decisions a builder must not invent

- No migrations: positions, rules and ratings use the existing columns. Undo of a delete re-inserts the same rows (ids kept).
- Strict Mode: the database refuses all category writes while locked; the UI must say so rather than offer controls that will fail.
- The rule matching (`shared/stats.ts` `categorize`) is unchanged; conflict notes only explain it.
- Desktop Categories layout stays as it is.

## Assumptions (for the owner to correct)

1. Sorting from Not sorted adds an **exact** rule (is), as today.
2. The category list drops expand/collapse on the phone: every category shows, indented. (Collapsing hid categories and was a 20 px target.)
3. A new category's default feeling stays **Neutral** and colour **blue**, as today.
4. Reorder is a mode with Move up / Move down, not long-press drag (no hidden gestures).
5. "Where does it go?" stays on the Categories page (it's how you find why something landed somewhere).

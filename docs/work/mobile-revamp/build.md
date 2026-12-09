# Mobile revamp: build log

## S1 · Shell and foundations

Branch `mobile-revamp`. Web only; native Android untouched.

### Files changed
- `web/src/styles/tokens.css`: phone tokens (`--space-*`, `--gutter`, `--card-pad`, `--target`, `--row-*`, `--field-h`, `--btn-h/r`, `--top-h`, `--nav-h`, `--fab-h`, `--r-*`, `--t-*`, `--motion-*`), data colours moved in from app.css/v2.css (`--star`, `--tl-other`, `--on-swatch`, shadows), `--surface-container-low/high` aliases, `mobile.css` comment fixed to `phone.css`, `.c-faint` text now `--on-surface-variant`.
- `web/src/styles/phone.css` (new, imported last): every rule inside `@media (max-width: 860px)`. Shell, top bar, nav bar, type ramp, text colours, kit control sizes, lists, banner, meter, FAB, empty, skeleton, sheet, confirm, snackbar, and the phone sizes of pages not yet on the kit.
- `web/src/styles/base.css`, `app.css`, `v2.css`: `:hover` under `@media (hover: hover)`, `.empty > .icon` scope, inset segmented focus ring, reduced-motion rule, old phone overrides removed from v2.css, raw colours moved to tokens, `.band-word`.
- `web/src/ui/kit.tsx`: TopBar, ListGroup/ListRow, SectionHeader, Card, Banner, Badge, Meter, Fab, Skeleton (+`rememberCount`), Confirm, SnackbarHost, `useBack`; Dialog gets focus in/trap/restore (inert root), `view`/`onBack` (one level), `initialFocus`, `full`; Chip `kind`, Seg `full`; tooltips ignore touch.
- `web/src/App.tsx`: `NavBar` (4 tabs, Settings 4th, filled active icon, badges), brand bar removed, nav only on top-level routes, `.phone` class, page motion, document titles, snackbar live region, dev-only `/dev/kit`.
- `web/src/store.tsx`: `toast(msg, { action, ms })`, `snack`, dev-only `window.gkToast`.
- `web/src/phone.ts`: `blockingOff` field (drives the Settings badge once S7 reports it).
- Pages (`Dashboard`, `Blocking/Profiles`, `ProfileEditor`, `Distractions`, `Partners`, `Settings`, `Categories`, `strict.tsx`, `Timeline`): phone `page-head` replaced by `TopBar`. Content otherwise unchanged.
- `web/src/dev/KitGallery.tsx`, `web/src/env.d.ts` (new): dev-only kit gallery.
- `tools/screens/`: `phonecheck.py` (S1 acceptance checks), `desktop.py` + `diff.py` (desktop before/after), `contrast.js`, `shoot.py` (partner-day fixture).

### Acceptance criteria
| # | Result | How |
| --- | --- | --- |
| 1 brand bar gone, one 64 px bar, title left | met | `phonecheck bars`: 33 page/width/theme cases, 1 bar, top 32 (inset), h 64, 22/28 400, x=16 (top level) |
| 2 4 tabs, filled active icon + pill, light/dark | met | `nav` checks, indicator 64×32 `--secondary-container` |
| 3 sub-pages: no nav, back arrow + name | met | `bars` (profile, Hide on YouTube, General, Categories, category, Strict Computers, partner's day) |
| 4 scrolled 600 px: bar visible, switch, `--surface-container` | met | `scrolled` |
| 5 sheet focus in/trap/restore | met | `sheet`: title focused, 40 Tabs never leave, focus returns to the row |
| 6 document.title per route | met | `titles` |
| 7 snackbar above nav, 16 px sides, Undo, above sheet | met | `snackbar` at `--sab` 24 and 48 (dev server hook) |
| 8 hit areas ≥ 44 | met | `targets`: 201 elements per width, 0 below 44 |
| 9 `.c-faint` ≥ 4.5:1 | met | `faint`, light + dark; plus sweep of all text: 0 below |
| 10 no tooltip after touch | met | `tooltip` |
| 11 reduced motion | met | `motion` |
| 12 desktop 1280/1440 unchanged | met | `desktop.py` + `diff.py`: 26 of 34 identical, rest are 0.02–0.04 % (faint text colour). Month page flips between runs in the base build too (list load timing). |
| 13–16 (Dashboard banner, Where toolbar) | S2 | out of S1 scope |

Also: CLS 0.0000 on the four tabs; font census 360 px: nothing under 11 px, weights 400/500 only; cards at x=16 with 16 px padding.

### Verified
- `cd web && npm run build` (tsc strict, noUnusedLocals): passes. 5/5 shared tests pass.
- Production bundle contains no `KitGallery`, `gkToast`, or `/dev/kit` (grep of `web/dist`).
- `python3 tools/screens/phonecheck.py <out>`: 77/77 after this round's fixes.
- Screenshots: `/home/claude/shots/s1-build` (412 + 360, light, 412 dark, full and `_vp`), `checks/` (sheet, snackbar, scrolled bars, kit gallery light/dark/sheet/confirm), desktop `/home/claude/shots/s1-desktop-{base,after,diff}`.

### Fixed this session (previous engineer's tail)
- Trend text ("22%") and category rating words were coloured text below 4.5:1: now `--on-surface-variant` on phones (arrow and swatch keep colour; desktop keeps band colour via `--band`).
- `contrast.js` skips disabled controls (WCAG exempts them).

### Not verified
- Real device: `--sat/--sab` with gesture/3-button nav and cutouts (simulated 24/48), sticky hover on a real touch screen, keyboard over sheet fields, Android back with the sheet history entry.
- Windows app and the Android WebView itself.

### Interpretations
- Pages keep their S1 content; list rows move onto `ListRow` in S2–S5 (design says so). Old band names (Bad/Good) remain until S5.
- Dashboard's date/controls under the bar are interim (S2 moves them into the bar).
- Dev snackbar hook and gallery exist only under `import.meta.env.DEV`, so the screenshot checks for them use `vite --port 5173`.
- `.claude/agents/*` and `plan.md` edits in the working tree belong to the director and are not committed here.

## S1 round 1 fixes

Source: `fixes-s1-r1.md` (UX tester FAIL with 2 majors, visual PASS with minors). Checks: `python3 tools/screens/phonecheck.py <out>` now has 91 checks, all pass. Screenshots: `/home/claude/shots/s1-r2-build` (full, `_vp`, `checks/`: `blocking_bottom_*`, `confirm_360`, `snackbar_fab_412`, `profile_scrolled_real_360`); desktop `/home/claude/shots/s1-r2-desktop` and `-diff`.

| # | Item | Result | What changed / measurement |
| --- | --- | --- | --- |
| 1 | UX-S1-01 FAB covers last switch | fixed | `.app:has(> .navbar) .main` (specificity 0,3,0) beat `body:has(.fab) .main` (0,2,1), so the 88 px padding never applied. Rule is now `body:has(.fab) .app .main`. New `fab` check: 412/360 × `--sab` 24/48, Blocking and Partners, scrolled to the end: nothing tappable under the FAB, last row ≥ 8 px above it (e.g. 412: row bottom 723, FAB top 739). |
| 2 | UX-S1-02 empty states before data, CLS | fixed | `store.loaded` (true after the first settings/devices/categories/profiles answer). Phone pages show `Skeleton` of their own heights until then: Blocking (strict row, profiles, adult, hide tiles; counts remembered), Settings > Devices (remembered height), Categories list (remembered count), category editor (remembered height, preview skeleton until usage arrives; "Loading…" replaced). Empty states only after a real empty answer. Dashboard, Partners, Join, Strict, Settings sections were already guarded or don't flash; the new check covers them. New `latecls` check: every fetch delayed 1.8 s, 21 pages × 412/360, CLS ≤ 0.01 and no `.empty` text visible before the answer: passes (category editor 0.0096 at worst, others 0). The check runs a first visit to fill the remembered sizes, then the slow one: a brand-new install (nothing remembered) uses a default size (3 rows, 6 categories, etc.) and can still move a little once. |
| 3 | UX-S1-03 snackbar covers FAB | fixed | With a nav bar and a FAB the snackbar sits above the FAB (`snackbar_fab_412.png`). |
| 4 | UX-S1-04 SafeSearch / NSFW chips 40 → 48 | fixed | The 48 px hit areas of two wrapped chips overlapped (8 px gap). `.opt-row` row gap is 16 px on phones, so each keeps its own 48. Adult-card skeleton height updated. |
| 5 | UX-S1-05 / S1-V02 focus | fixed | Focus restore runs after the closing click (`setTimeout`), so a scrim tap returns to the opener. A sheet's second view moves focus to the title; Back returns it to the row that opened the step (matched by its text). Checks `scrimfocus` (two). |
| 6 | UX-S1-06 tab history | fixed | Tab `NavLink`s use `replace`; Dashboard → Blocking → Partners → Settings → Dashboard leaves history idx 0 (`tabhistory`). |
| 7 | UX-S1-07 / S1-V01 segmented hit areas | fixed | Segment `::before` accounts for the 1 px border (46 → 48); `min-width: var(--target)` (43 → 48). `targets` check still 201/201 ≥ 44, and the new seg rule gives 48. |
| 8 | S1-V03 Confirm at 360 | fixed | `.confirm-actions.stacked` (when an alternative exists) at ≤ 400 px: full-width column, order alternative, Cancel, destructive last (`confirm_360.png`). |
| 9 | S1-V04 sheet height between views | fixed | The sheet body keeps the first view's height as `min-height` (kit gallery: 286 → 286). |
| 10 | S1-V05 / S1-V06 | fixed | AppMark letters on marks ≥ 32 px use `--fs-label-l` (14, new token) on phones; desktop keeps its size. `.share-item` radius is `--r-md`. |
| 11 | UX-S1-08 profile scroll proof | fixed | New `scrolledreal` check: 360×420 screen, the real profile page overflows by 304 px with no filler; bar stays at the top, is `--surface-container`, has Back and the switch (`profile_scrolled_real_360.png`). |

Other: `Skeleton` gets a `box` variant (page-sized block in tokens) and `lastCount` / `lastHeight` / `rememberHeight` helpers; skeleton heights are tokens in `phone.css` (`--skel-*`) and go away as S4/S5 move these sections onto kit rows.

Verified: `npm run build` and 5/5 shared tests pass; phonecheck 91/91; desktop 1280/1440 against the clean-HEAD baseline: same 8 files differ by 0.02–0.04 % (faint-text colour) as in round 0, everything else identical (month flips between runs in the base build too).

Not verified: real device (Android back with the tab history, `--sab` on gesture/3-button nav, focus with a screen reader).

## S1 round 2 fixes

Source: director's final batch (`test-visual-s1-r2.md`: 2 majors; `test-ux-s1-r2.md`: 2 minors). `phonecheck.py` now has 96 checks, all pass. Screenshots: `/home/claude/shots/s1-r3-build` (full, `_vp`, `checks/`); desktop `/home/claude/shots/s1-r3-desktop` and `-diff`.

| # | Item | Result | What changed / measurement |
| --- | --- | --- | --- |
| 1 | R2-V01 Strict shows Computers pane before devices load | fixed | `strict.tsx`: on phones until `store.loaded` the page is the top bar plus a skeleton of the list height (remembered row count, default 2). New check `early`: with answers 1.8 s late, no tappable control, no "Strict Mode is off"/"Turn on", page height equal early and late (412/360). |
| 2 | R2-V02 Hide pages show "Nothing hidden yet", tappable switches | fixed | `HideSiteEditor`: until loaded, top bar + blank status line + skeleton of the groups' height (remembered per site, else from the option and group counts: cold heights within 17 px of loaded at 412/360 on all four sites). `early` check covers YouTube and Instagram. |
| 3 | R2-V03 profile editor "Loading…" | fixed | Skeleton of the page height (`--skel-profile-page`); "This profile is gone." only after a load that really lacks it. |
| 4 | R2-V04 / S1-V05 letter marks 30 px | fixed | Letter marks of 28 px and up use `--fs-label-l` on phones. |
| 5 | R2-V05 Settings counts before data | fixed | The sub-lines that depend on loaded data (General, Devices, Tracking, Notifications, Categories) stay blank (a non-breaking space keeps the row height) until `loaded`. |
| 6 | UX-S1-09 aria-current on Day/Week/Month/Range | fixed | The cause was `NavLink` overwriting our `aria-current` with its own (false on those routes). The bar uses `Link`. New check `ariacurrent`: exactly one tab has `aria-current=page` and it is the highlighted one on `/`, `/day`, `/week`, `/month`, `/range`, `/blocking`, `/partners`, `/settings`. |
| 7 | UX-S1-10 / R2-V06 cold start shifts | fixed | New check `coldcls` (empty localStorage, 1.8 s latency, 21 pages × 412/360): CLS ≤ 0.01 everywhere. Causes found: the Devices skeleton had `flex: 1` that ignored its height (card showed only its title) and now defaults to 5 rows of the loaded row height (two sizes: ≥ 381 px wide and narrower); the Categories list defaults to 10 rows; the category editor mounted before its category existed and filled in after (now a gate component mounts the form only once the category is there, with a skeleton of the editor's default height). One known remainder, not measured by CLS: Blocking's bottom padding is 24 px while the skeleton shows and 88 px once the FAB exists (the page end moves, nothing visible does). |
| 8 | R2-V07 / R2-V08 | fixed | `.sd-state` uses the label-m role (12/16); `.lock-banner.strict-card` padding is `--card-pad` (the skeleton height follows: 68). |

Verified: `npm run build` and 5/5 shared tests pass; phonecheck 96/96; desktop 1280/1440 against the clean-HEAD baseline: the same faint-text diffs (0.02–0.04 %), everything else identical. The month shots differ between runs because the Where list is captured at 10 rows or fully loaded ("13 more"); the layout is the same.

Not verified: a real device and real network latency on Strict and Hide pages.

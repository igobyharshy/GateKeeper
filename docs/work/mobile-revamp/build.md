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

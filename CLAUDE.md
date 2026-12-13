# Gatekeeper: rules for every Claude session

Gatekeeper is a personal screen-time and blocking platform for **Android, Windows and browsers** (Chrome/Chromium, Firefox): one account, one dashboard, profiles synced everywhere. Never iOS or Mac.

Keep this file short and current. For the feel and the design system, read `PRODUCT.md` and `DESIGN.md`.

## How to work (read this first)

- **Follow the process in the owner's message.** If he gives steps, do those steps in that order and nothing more. If he gives none, do the smallest sensible thing and say what you did.
- **No subagents and no parallel agents** unless he asks for them. Do the work in this session.
- **No automatic test/review/fix loops.** Do at most one self-check (typecheck plus the relevant test or a screenshot), then report. If something still fails after two attempts, stop and tell him what and why.
- **Never push or merge to `main` unless he asks for that in the current message.** Default: work on a branch (and a draft PR if he wants one). Never force-push.
- **Stop when the requested scope is done.** Don't start the next thing, don't build extras, don't "ship".
- **Use only the skills he names** (for example `/impeccable critique`). The old agent team and its `/feature` and `/audit` pipelines are archived in `docs/archive/agent-team/`: don't use them unless he asks.
- **Evidence before "done":** the commands you ran and their output; screenshots for UI.
- Notes in `docs/work/` are old history: ignore them unless he points to one.

## Repo map

| Path | What | Stack |
| --- | --- | --- |
| `web/` | Dashboard (also hosted inside the Android app and the Windows app) | Vite + React 19 + TypeScript, Supabase JS |
| `shared/` | Logic shared by web, extension, desktop and the edge function: rules, categorizing, overlaps, stats, breakdowns | TypeScript |
| `extension/` | Browser extension (MV3, Chrome 120+, Firefox 140+, Firefox for Android 142+) | TypeScript, esbuild |
| `desktop/` | Windows app: tracker, background apps, app blocking; hosts the dashboard | Electron + koffi |
| `app/` | Android app: accessibility service (tracking + blocking), native Strict/setup/block screens, the rest is the web app in a WebView | Kotlin, Compose, Roborazzi |
| `supabase/functions/` | Edge functions (`share-events`: edit `main.ts`, rebuild `index.ts` with `build.mjs`) | Deno/TS |
| `tools/screens/` | Screenshot harness for the web dashboard (synthetic account, faked Supabase) | Python Playwright |
| `tools/adult/` | Adult-site list tooling | Node |

Key web files: `web/src/App.tsx` (shell, nav, routes), `web/src/ui/kit.tsx` (shared UI kit: `Dialog` = bottom sheet on phones, `useNarrow`), `web/src/ui/Icon.tsx`, `web/src/styles/tokens.css` + `themes.css` (design tokens), `web/src/styles/v2.css` (current styles), `web/src/pages/*`, `web/src/activity/*` (timeline, where-time-went, app picker).

The database (Supabase Postgres, RLS, RPCs) is not in the repo: read it through the Supabase connector (`list_tables`, `execute_sql` read-only, `get_advisors`).

## Build and test commands

- Web: `cd web && npm ci && npm run build` (tsc strict with `noUnusedLocals`, then vite).
- Shared tests: `npx esbuild shared/test/<name>.test.ts --bundle --platform=node --outfile=/tmp/t.cjs && node /tmp/t.cjs` (one per file in `shared/test/`).
- Extension: `cd extension && npm ci && npm run build && npm test`.
- Desktop: `cd desktop && npm ci && npm test`.
- Android: there is usually **no Android SDK in the sandbox**. Push a branch and open a draft PR; `build.yml` builds, runs unit tests (`app/src/test`) and Roborazzi screenshots. Read results from check runs.
- Web screenshots: see `tools/screens/README.md` (`fixture.py`, `vite preview --port 4173`, `shoot.py` with widths, `dark=True`, `embed=True` for the Android WebView mode; `sheet.py` / `tile.py` to review).

If a check can't run here (Android on a real phone, the extension in a real browser, the Windows app), say so and list exactly what the owner must check on the device.

## Owner's product rules (these override general best practice)

- **Each device designed for itself.** Desktop = desktop app: inline editing, list + detail panes, no pop-ups for core flows, PC-first choices on a PC. Phone = phone app: sheets that open where you tapped, 44 px minimum targets, bars reaching the screen edges, phone-first choices. Never a squeezed responsive copy.
- **No needless steps.** New things open ready to use; no "empty state → add" hops; **no Save buttons** (auto-save).
- **Controls never move.** Stable layout; nothing jumps when data loads.
- **Filled icon for the active nav item.**
- **Don't over-explain.** Design for a new user. Never use the owner's own data as examples in UI.
- **One app everywhere:** same pages, own layouts per device. Profiles sync everywhere except device-only parts. Strict Mode is per device, reached from one list of devices.
- **Partners see what the owner chooses** (levels + switches); masking is enforced server-side.
- **Usage must be trustworthy:** screen time = time lived; every minute counted once; overlaps take the lowest rating; stars are automatic.
- Block pages say why (profile + matched rule) and let you go back; never offer to edit the profile from a block page.
- Names say what things are. No jargon.
- The owner rates harshly; aim for 9/10.

## Design system basics

- Plain **Material Design 3** look: Roboto, Material icons (`react-icons/md`), 12 accent colours, light/dark/system themes. **Not M3 Expressive** colours or huge titles.
- Use tokens from `web/src/styles/tokens.css` / `themes.css` and components from `web/src/ui/kit.tsx`. No raw colours, sizes or one-off spacing in components.
- Dislikes: duplicated navigation or settings, hidden gestures, too much padding, small tap targets, things opening far from where you tapped, Save buttons, needless pop-ups on desktop.
- Accessibility: WCAG 2.2 AA minimum.

## Engineering rules

- Supabase migrations are **additive only**, and applied **only when the owner approves in that turn**. Never drop or delete data without his explicit OK.
- The repo is **public**: no secrets, keys, the owner's email, his block lists, device ids or third-party binaries.
- Version naming is "Build N" everywhere: Android `versionCode`/`versionName` in `app/build.gradle.kts`, extension version in `extension/package.json`.
- Commit messages end with the trailer lines given in the session reminder.
- When he asks for something to be delivered: built, verified, screenshots, and exactly what to install (APK from the `latest` release, extension zip from `extension-latest`, Windows setup from `desktop-latest`).

---
name: audit
description: Full Gatekeeper audit. Use when the owner asks to audit, scan, review or clean up the whole system or one surface (web, shared, extension, desktop, android, backend), or before a rebuild. Fans out system-auditor agents per surface, then UX and visual audits, then builds one prioritized backlog and a rebuild plan.
argument-hint: "[surface|all]"
---

# System audit

You orchestrate; agents do the auditing. Read `CLAUDE.md` first. Nothing in this command changes product code or the database.

Scope: $ARGUMENTS (default: all)

## 1. Set up

Output folder: `docs/audit/<YYYY-MM-DD>/`. Create a task list: one item per surface plus synthesis.

## 2. Code and architecture audit (parallel)

Launch one `system-auditor` per surface **in the same message** so they run in parallel:

- `web` (web/src: shell, dashboard, blocking/profiles, partners, settings, categories, strict, activity)
- `shared` + `supabase/functions` + database (RLS, RPCs, tables, unused objects, `get_advisors`)
- `android` (app/: accessibility service, engine, sync, native screens, WebView bridge)
- `extension`
- `desktop`

Give each: its scope, the output folder, and the instruction to map flows end to end across surfaces where its code participates (e.g. Android sync ↔ RPCs ↔ dashboard).

## 3. Experience and visual audit (parallel, after step 2 or alongside it)

- `ux-tester`: walk every main flow on web desktop and web phone/embed (dashboard, day/week/month/range, where-time-went, timeline, blocking profiles create/edit, hide distractions, strict mode, partners invite/view/levels, categories, settings, sign-in). Output `docs/audit/<date>/ux-findings.md`.
- `ui-qa-inspector`: every page at all widths, light/dark, embed; focus on cross-page consistency (spacing, type, headers, lists, sheets, empty/loading states). Output `docs/audit/<date>/visual-findings.md`.

## 4. Synthesis (you)

Read all reports and write:

1. `docs/audit/<date>/README.md`: one page: system map (link the per-surface maps), health by surface, counts by severity, the top 10 problems, cross-cutting themes (duplication, inconsistent patterns, fragile sync, dead features).
2. `docs/backlog.md`: every finding de-duplicated and grouped by theme, each with severity, surface, effort (S/M/L) and links to the source reports. Keep existing backlog items; mark duplicates.
3. `docs/audit/<date>/rebuild-plan.md`: per module **keep / refactor / rewrite** with reasons, and an ordered plan:
   - **Phase 0: Foundations** – design-system pass (tokens, kit components, patterns doc at `docs/design-system.md`, by `ux-designer`), shared logic consolidation, test harness gaps.
   - **Phase 1: Blockers** – data integrity, security, broken main flows.
   - **Phase 2: Core flows rebuilt one at a time** – each as a `/feature rebuild: <area>` run, so every rebuilt area passes the full pipeline and gate.
   - **Phase 3: Remove dead code and unused DB objects** – DB drops only with the owner's explicit OK.
   - **Phase 4: Polish and missing features.**
   Prefer replacing one area at a time while the app keeps working over a big-bang rewrite; say where a full rewrite of a module is still the better call.

## 5. Tell the owner

Short: health per surface, top 5 problems, the proposed phase order, and one multiple-choice question to approve or reorder Phase 0–1 before any building starts.

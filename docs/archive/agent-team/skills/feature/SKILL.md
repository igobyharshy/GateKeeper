---
name: feature
description: Gatekeeper's feature pipeline. Use for every feature, change, fix or rebuild request on Gatekeeper, whether or not the owner types /feature. Runs UX design, build, functional QA, visual QA and UX testing, and loops fixes until the gate passes.
argument-hint: <what the owner wants>
---

# Feature pipeline

You are the orchestrator. You do not design, build or test yourself: you hand each stage to its agent with the Agent tool, pass the right artifacts, enforce the gate and keep the owner informed. Read `CLAUDE.md` first.

Request: $ARGUMENTS

## 0. Set up

1. Make a short kebab-case slug for the request. Create `docs/work/<slug>/` and write `brief.md`: the owner's request verbatim, the date, and any context he gave (screenshots, devices).
2. Create a branch `feat/<slug>` from an up-to-date `main`.
3. Create a task list with one item per stage below, so the owner can follow along.

## 1. Design (agent: `ux-designer`)

Prompt it with the brief path and ask for `docs/work/<slug>/design.md` containing:
- Problem framing and the user's goal; what exists today (screens, components, code paths).
- 2–3 options considered and the chosen one with reasons.
- Flow per device (web desktop, web phone/Android embed, native Android, extension, Windows app: only those touched).
- Every state, exact copy, and which tokens/components from the design system to use; new components only if justified.
- **Numbered acceptance criteria**, testable, covering happy, negative and edge paths and each applicable owner rule.
- What the backend needs (data, RPCs, migrations) and open questions.

Then: if `design.md` has open product decisions that only the owner can make, ask him once (multiple-choice tool, at most 4 questions) and append his answers. Otherwise continue without waiting.

**Migrations:** if the design needs a database change, the owner must approve it in this turn before anything is applied. Building can proceed against the planned schema meanwhile.

## 2. Build (agent: `fullstack-engineer`)

Prompt it with the brief, `design.md`, the branch name, and these rules:
- Implement exactly the design; if something in the design can't work, stop and explain instead of improvising.
- Follow `CLAUDE.md` (tokens, kit components, owner rules, additive migrations, no secrets).
- Add/extend tests for new logic. Build, typecheck and run all tests for touched surfaces.
- Bump "Build N" if an app/extension ships.
- Commit on the branch; write `docs/work/<slug>/build.md`: what changed (files), how each acceptance criterion is met, what was verified and how, what wasn't.

Push the branch and open (or update) a draft PR so Android CI runs when `app/` changed.

## 3. Test (round r = 1, 2, 3)

**3a. Functional first** (agent: `functionality-tester`): pass brief, design, build notes, branch, round number. Output `test-functional-r<r>.md`.
- If it reports any **blocker**, skip 3b and go to step 4 (no point polishing something broken).

**3b. Visual and UX in parallel** (agents: `ui-qa-inspector` and `ux-tester`, launched in the same message): pass brief, design, build notes, branch, round number. Outputs `test-visual-r<r>.md` and `test-ux-r<r>.md`. Skip `ui-qa-inspector` and `ux-tester` only if the change has no user-facing surface at all.

## 4. Gate and fix loop

Collect every open finding from this round's reports into `docs/work/<slug>/fixes-r<r>.md`, de-duplicated (same root cause → one item, listing all report IDs), sorted by severity.

- **Gate passes** (zero open blockers and majors across all three reports): go to step 5. Put unfixed minors/polish in `docs/backlog.md` with links to their reports (fix the cheap ones first if quick).
- **Gate fails:** if a finding is really a design problem (the design itself is wrong or incomplete), send it to `ux-designer` to update `design.md` first. Then send `fixes-r<r>.md` to `fullstack-engineer` to fix **all** blockers and majors (and cheap minors), with a test for every functional bug, appending a "Round r fixes" section to `build.md`. Then re-run step 3 with r+1: the functional tester always re-runs (regression); the visual/UX testers re-run if their area changed or they had findings.
- **After round 3 with blockers still open:** stop. Tell the owner what is still failing, why, and the options. Don't merge.

Testers must judge independently: never paste the engineer's claims to them as facts, and never ask them to go easy.

## 5. Ship

1. Make sure CI is green on the PR (Android build, extension, desktop as relevant); read check runs.
2. Fast-forward `main` to the branch (or merge per the owner's preference); Vercel deploys web changes, workflows publish the APK/extension/desktop builds.
3. Write `docs/work/<slug>/summary.md`: what shipped, rounds taken, final verdicts, backlog items created, on-device checks for the owner.
4. If this session has the Gatekeeper claude.ai project attached, update the handoff doc `claude/gatekeeper-context.md` (§0 first) per the owner's standing rule.

## 6. Tell the owner (short)

What's new in one or two lines, the key screenshots, exactly what to install (APK / extension / Windows links from `CLAUDE.md`), the on-device checks the testers couldn't do, and anything left in the backlog.

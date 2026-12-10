# Archived: the old agent team (retired 10 Dec 2026)

These files used to live in `.claude/agents/` and `.claude/skills/` and ran automatically on every request (director, designer, engineer, functional tester, UI inspector, UX tester, auditor, plus the `/feature` and `/audit` pipelines). They were slow, cost a lot of tokens and looped, so they were moved here, where Claude Code does not load them.

To bring something back on purpose: move the file back into `.claude/agents/` or `.claude/skills/<name>/`. Don't re-add the "every request goes through /feature" rule to `CLAUDE.md`.

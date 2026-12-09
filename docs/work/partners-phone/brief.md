# Brief: Partners on the phone, Variation A for real

Date: 2026-12-09

## Owner's request (verbatim)

> You can stop with variation B actually. The first variation itself is looking really good. You don't need a second variation. Variation B, you can just stop it. Push variation A that you did to the main branch and to the live app.

Asked to choose between shipping the prototype as-is and making it the real page, the owner chose: **"Make it the real page"**. That means rebuilding the phone Partners page as Variation A on real data (links, codes, asks, blocks, levels) and replacing the current phone layout. Desktop stays as it is. It goes through the build and test loop and Android CI, then to main. The "tell them about blocks" switch needs a database change, and the owner is asked before it is applied.

## Inputs

- The approved prototype: `web/src/dev/partners/ProtoA.tsx`, `copyA.ts` (every string), `proto.tsx`, `proto.css`. Try it at `/dev/partners-a?data=none|one|many|waiting|long|error`.
- Design record: `docs/work/partners/README.md` (concept, decisions, copy table, motion), `brief.md` (10 items), `critique-current.md`, `critique-a.md`.
- 412 px screenshots: `docs/work/partners/a/`. The current page is in `docs/work/partners/current/` (with `flows.md`).
- The real code: `web/src/pages/Partners.tsx`, `web/src/share.ts`, `web/src/lens.tsx`, `web/src/asks.tsx`.

## Constraints

- Phone only (`useNarrow()`, and the Android WebView embed). The desktop layout is unchanged.
- Migrations are additive and need the owner's approval before they are applied.
- Owner rules in `CLAUDE.md`.

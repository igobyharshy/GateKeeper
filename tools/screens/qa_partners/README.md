# Partners phone: QA flow scripts (round 1)

Playwright scripts that drive the phone Partners page against a stateful fake backend (`h.py`: `World` records every RPC and answers `share_*`, `strict_*`, `partner_blocks`). Needs `vite preview` on :4173 (and a build of `main` on :4174 for `t14.py`, the desktop comparison). Run from this folder: `python3 t10.py`. Scripts print observations; read them against `docs/work/partners-phone/test-functional-r1.md`. All names are made up.

# Screenshot harness for the web dashboard

Renders every page at several widths against a **synthetic** account (no real data), with Supabase faked by Playwright routes.

```
python3 fixture.py                      # writes fixture.json (gitignored)
(cd ../../web && npm run build && npx vite preview --port 4173 &)
python3 shoot.py /tmp/shots [page-regex] # PNGs: <page>_<width>[_dark][_embed].png
python3 sheet.py /tmp/shots dashboard /tmp/sheet.png 1280 400   # side-by-side review
python3 tile.py /tmp/shots/dashboard_400.png /tmp/tiled.png 380  # long phone page in columns
python3 hit_areas.py                     # every phone sheet scrolls; no hit area escapes its control (exit 1 if one does)
```

Needs Python Playwright and Chrome at /usr/bin/google-chrome. `shoot()` takes `dark=True`, `embed=True` (Android WebView mode) and `signed=False` (login page). The clock is fixed at 30 Nov 2026 21:30 IST.

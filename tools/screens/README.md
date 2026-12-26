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

## Computers

```
python3 desktop.py /tmp/d [page-regex] --widths=1440 --window [--dark]   # every page as a 900 px tall window shows it
python3 desktop_app_audit.py /tmp/audit   # nav, focus, Esc, hit areas, no sideways scroll at 900 to 2560
python3 desktop_contrast.py               # text contrast, every accent, light and dark
python3 desktop_keys.py /tmp/keys         # Ctrl+K, ?, arrows, menus, right-click
python3 desktop_dash_flows.py | desktop_blocking_flows.py | desktop_block_forms.py | desktop_limits.py | desktop_quick_blocks.py |
        desktop_quick_strict.py | desktop_settings_flows.py | desktop_categories.py | desktop_partners_flows.py | desktop_this_computer.py | desktop_float_timer.py  OUTDIR
python3 desktop_windows.py /tmp/w         # the Windows app's own windows (first: cd desktop && node build.mjs)
python3 extension.py /tmp/e [phone]       # popup and block page (first: cd extension && npm run build)
python3 ext_popup_quick.py /tmp/e; node ext_float_timer.js limits
```

Each check prints PASS or FAIL and the script exits 1 when something fails (`desktop_contrast.py` prints a count). "phone" on `extension.py` is Firefox for Android.

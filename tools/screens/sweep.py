"""Desktop sweep screenshots: pages x widths x light/dark, desktop layout (not embed).

Usage: python3 sweep.py OUTDIR [page-regex] [--widths=900,1280,1440,1920] [--light-only] [--strict] [--viewport] [--nopause]
--nopause: the 10-second pause turned off (Settings → Blocking), so a protecting profile opens straight away.
GK_FIXTURE=fixture_worst.json for the worst case. Files: <page>_<width>[_dark][_strict].png
Needs the preview server on :4173 and fixture.json (see README.md).
"""
import os, re, sys
from playwright.sync_api import sync_playwright
import shoot as S
from shoot import shoot, FX

BS = FX["block_sets"][0]["id"]
CAT = FX["categories"][0]["id"]
PAGES = [
    ("today", "/"), ("day", "/day/2026-11-29"), ("week", "/week"), ("month", "/month/2026-11"),
    ("range", "/range/2026-11-20/2026-11-29"), ("empty-day", "/day/2026-10-01"), ("partner-day", "/partners/s2"),
    ("blocking", "/blocking"), ("profile-new", "/blocking/browser/new"), ("profile-editor", f"/blocking/browser/{BS}"),
    ("hide-youtube", "/blocking/hide/youtube"), ("hide-instagram", "/blocking/hide/instagram"), ("strict", "/blocking/strict"),
    ("partners", "/partners"), ("person", "/partners/p/s1"), ("join", "/join/ABC123"),
    ("categories", "/categories"), ("category", f"/categories/{CAT}"),
    ("settings", "/settings"), ("set-general", "/settings/general"), ("set-devices", "/settings/devices"),
    ("set-tracking", "/settings/tracking"), ("set-notifications", "/settings/notifications"), ("set-appearance", "/settings/appearance"),
    ("set-account", "/settings/account"), ("set-blocking", "/settings/blocking"), ("login", "/"),
]

if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    out, only = args[0], (args[1] if len(args) > 1 else "")
    widths = [1280, 1440, 1920, 900]
    for a in sys.argv:
        if a.startswith("--widths="): widths = [int(x) for x in a.split("=", 1)[1].split(",")]
    themes = [False] if "--light-only" in sys.argv else [False, True]
    strict = "--strict" in sys.argv
    S.OUT = out
    os.makedirs(out, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
        class P: new_context = b.new_context
        for name, path in PAGES:
            if only and not re.search(only, name): continue
            for w in widths:
                for dark in themes:
                    fx = {"settings": [dict(FX["settings"], appearance={"theme": "dark" if dark else "light", "accent": "purple"}, protection={"method": "none", "pause": False})]} if "--nopause" in sys.argv else None
                    print(shoot(P, name, path, w, dark=dark, signed=name != "login", strict=strict, fx_override=fx,
                                height=900 if "--viewport" in sys.argv else None))
        b.close()

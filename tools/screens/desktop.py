"""Desktop screenshots for the per-slice non-regression check (design.md §9).

Usage: python3 desktop.py OUTDIR [page-regex] [--widths=1280,1440]
Files: <page>_<width>.png (whole page). Compare two runs with diff.py.
Needs the preview server on :4173 and fixture.json (see README.md).
"""
import os, re, sys
from playwright.sync_api import sync_playwright
import shoot as S
from shoot import shoot, FX

BS = FX["block_sets"][0]["id"]
PAGES = [
    ("today", "/"), ("day", "/day/2026-11-29"), ("week", "/week"), ("month", "/month/2026-11"),
    ("blocking", "/blocking"), ("profile-editor", f"/blocking/browser/{BS}"), ("hide-youtube", "/blocking/hide/youtube"),
    ("strict", "/blocking/strict"), ("partners", "/partners"), ("categories", "/categories"),
    ("set-general", "/settings/general"), ("set-devices", "/settings/devices"), ("set-tracking", "/settings/tracking"),
    ("set-notifications", "/settings/notifications"), ("set-appearance", "/settings/appearance"), ("set-account", "/settings/account"),
    ("login", "/"),
]

if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    out, only = args[0], (args[1] if len(args) > 1 else "")
    widths = [1280, 1440]
    for a in sys.argv:
        if a.startswith("--widths="): widths = [int(x) for x in a.split("=", 1)[1].split(",")]
    S.OUT = out
    os.makedirs(out, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
        class P: new_context = b.new_context
        for name, path in PAGES:
            if only and not re.search(only, name): continue
            for w in widths:
                print(shoot(P, name, path, w, signed=name != "login"))
        b.close()

"""Phone screenshots of every page as the Android app shows it (embed mode).

Usage: python3 mobile.py OUTDIR [page-regex] [--widths=412,360] [--light-only] [--viewport]
--viewport captures only what fits on the screen (412x915, 360x780) instead of the whole page.
Needs the preview server on :4173 and fixture.json (see README.md).
Files: <page>_<width>[_dark]_embed.png
"""
import re, sys
from playwright.sync_api import sync_playwright
from shoot import shoot, FX

BS = FX["block_sets"][0]["id"]
PAGES = [
    ("today", "/"), ("day", "/day/2026-11-29"), ("week", "/week"), ("month", "/month/2026-11"),
    ("range", "/range/2026-11-20/2026-11-29"),
    ("blocking", "/blocking"), ("profile-new", "/blocking/browser/new"), ("profile-editor", f"/blocking/browser/{BS}"),
    ("hide-youtube", "/blocking/hide/youtube"), ("hide-instagram", "/blocking/hide/instagram"), ("strict", "/blocking/strict"),
    ("partners", "/partners"), ("join", "/join/ABC123"),
    ("categories", "/categories"),
    ("settings", "/settings"), ("set-phone", "/settings/phone"), ("set-general", "/settings/general"), ("set-devices", "/settings/devices"),
    ("set-tracking", "/settings/tracking"), ("set-notifications", "/settings/notifications"), ("set-appearance", "/settings/appearance"),
    ("set-account", "/settings/account"), ("login", "/"),
]

if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    out, only = args[0], (args[1] if len(args) > 1 else "")
    widths = [412, 360]
    for a in sys.argv:
        if a.startswith("--widths="): widths = [int(x) for x in a.split("=", 1)[1].split(",")]
    themes = [False] if "--light-only" in sys.argv else [False, True]
    import shoot as S
    S.OUT = out + "/.vp" if "--viewport" in sys.argv else out
    import os; os.makedirs(S.OUT, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
        class P: new_context = b.new_context
        for name, path in PAGES:
            if only and not re.search(only, name): continue
            for w in widths:
                for dark in themes:
                    if w != widths[0] and dark: continue  # dark only at the main width
                    vp = {412: 915, 390: 844, 360: 780}.get(w, 860) if "--viewport" in sys.argv else None
                    fn = shoot(P, name, path, w, dark=dark, embed=True, signed=name != "login", height=vp)
                    if vp:
                        import os as _o; nf = _o.path.join(out, _o.path.basename(fn).replace("_embed.png", "_embed_vp.png")); _o.replace(fn, nf); fn = nf
                    print(fn)
        b.close()

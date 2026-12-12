"""Round 2 dev pages (/dev/hero/<n>, /dev/app/<n>, -worst, -partner) at phone widths, light and dark.

Usage: python3 devpages.py OUTDIR [regex] [--widths=360,412,600] [--light-only] [--base=http://localhost:4173]
Files: <kind>-<n>_<width>[_dark].png (hero: the hero card; app: the open sheet, whole page scrolled).
The pages make no network calls; Supabase is answered with nothing just in case.
"""
import os, re, sys
from playwright.sync_api import sync_playwright

args = [a for a in sys.argv[1:] if not a.startswith("--")]
out, only = args[0], (args[1] if len(args) > 1 else "")
widths, base = [412], "http://localhost:4173"
for a in sys.argv:
    if a.startswith("--widths="): widths = [int(x) for x in a.split("=")[1].split(",")]
    if a.startswith("--base="): base = a.split("=", 1)[1]
themes = [False] if "--light-only" in sys.argv else [False, True]
os.makedirs(out, exist_ok=True)
PAGES = [(k, n) for k in ["hero", "hero-worst"] for n in (1, 2, 3)] + [(k, n) for k in ["app", "app-worst", "app-partner"] for n in (1, 2, 3)]


def shot(b, kind, n, w, dark):
    ctx = b.new_context(viewport={"width": w, "height": 915}, device_scale_factor=1, has_touch=True, color_scheme="dark" if dark else "light")
    ctx.route(re.compile(r"https://.*supabase\.co/.*"), lambda r: r.fulfill(status=200, content_type="application/json", body="null"))
    ctx.add_init_script("localStorage.setItem('gk-theme', %s)" % ('"dark"' if dark else '"light"'))
    p = ctx.new_page()
    errs = []
    p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto(f"{base}/dev/{kind}/{n}")
    p.wait_for_timeout(1500)
    fn = f"{out}/{kind}-{n}_{w}{'_dark' if dark else ''}.png"
    if kind.startswith("hero"):
        p.locator(".hero").first.screenshot(path=fn)
    else:
        p.wait_for_timeout(600)
        # The sheet's whole content: grow the viewport to its scroll height.
        h = p.evaluate("() => { const b = document.querySelector('.ad .dialog-body'); return b ? b.scrollHeight - b.clientHeight : 0 }")
        if h > 0: p.set_viewport_size({"width": w, "height": min(915 + h + 40, 5000)}); p.wait_for_timeout(400)
        p.screenshot(path=fn)
    ctx.close()
    if errs: print("ERRORS", fn, errs[:3])
    return fn


with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/google-chrome")
    for kind, n in PAGES:
        if only and not re.search(only, f"{kind}-{n}"): continue
        for w in widths:
            for dark in themes:
                try: print(shot(b, kind, n, w, dark))
                except Exception as e: print("FAIL", kind, n, w, str(e).splitlines()[0])
    b.close()

"""Dashboard phone round 2: the screens it touches, for before / after and the final checks.

Usage: [GK_FX=worst] python3 r2.py OUTDIR [state-regex] [--widths=360,412,600] [--light-only] [--desktop]
Files: <state>_<width>[_dark][_worst].png. Android WebView mode (embed) on phones, the fixed clock, the fake
Supabase from shoot.py. Needs the preview server on :4173 (vite preview --port 4173).
"""
import json, os, re, sys
from playwright.sync_api import sync_playwright
from shoot import FX, handle, INIT, SESSION, NOW_MS, BASE
from dash_flows import tap, text, role, wait, scroll_to, pinch

WORST = os.environ.get("GK_FX") == "worst"


def shot_el(sel):
    """Screenshot only this element (the hero card, the timeline card)."""
    return ("el", sel)


def open_device_menu(p):
    p.locator(".dash-bar .menu-btn, .dash-bar .chip-menu, .dev-chip").last.click()
    p.wait_for_timeout(450)


def open_app(p):
    p.locator(".wl-row").first.scroll_into_view_if_needed()
    p.locator(".wl-row").first.click()
    p.wait_for_timeout(600)


# (state, path, options): acts, el (element screenshot), viewport (no full-page growth)
STATES = [
    ("day", "/", {}),
    ("day-past", "/day/2026-11-29", {}),
    ("day-empty", "/day/2026-11-25", {}),
    ("week", "/week", {}),
    ("month", "/month/2026-11", {}),
    ("device-menu", "/", {"viewport": True, "acts": [open_device_menu]}),
    ("span-menu", "/", {"viewport": True, "acts": [lambda p: (p.locator(".span-btn").first.click(), p.wait_for_timeout(450))]}),
    ("header-past", "/day/2026-11-25", {"viewport": True}),
    ("hero", "/", {"el": ".hero"}),
    ("hero-week", "/week", {"el": ".hero"}),
    ("timeline", "/", {"el": ".tl2", "acts": [scroll_to(".tl2")]}),
    ("timeline-zoomed", "/", {"el": ".tl2", "acts": [scroll_to(".tl2"), pinch(60, 300)]}),
    ("app-detail", "/", {"viewport": True, "acts": [open_app]}),
]


def run(b, out, state, path, o, width, dark, desktop=False):
    st = {k: FX[k] for k in ("devices", "categories", "block_sets", "phone_profiles")}
    st["settings"] = [dict(FX["settings"], appearance={"theme": "dark" if dark else "light", "accent": "purple"})]
    st["usage_events"] = FX["events"]
    H = 900 if desktop else 915
    ctx = b.new_context(viewport={"width": width, "height": H}, timezone_id="Asia/Calcutta", device_scale_factor=1, has_touch=not desktop)
    ctx.route(re.compile(r"https://.*supabase\.co/.*"), handle(st))
    embed = not desktop
    ctx.add_init_script(INIT % (NOW_MS, "true", json.dumps(SESSION), json.dumps("dark" if dark else "light"), "true" if embed else "false", "true" if embed else "false"))
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(BASE + path + ("?embed=android" if embed else ""))
    page.wait_for_timeout(1800)
    for a in o.get("acts", []):
        a(page)
    page.wait_for_timeout(400)
    fn = f"{out}/{state}_{width}{'_dark' if dark else ''}{'_worst' if WORST else ''}.png"
    if o.get("el"):
        page.locator(o["el"]).first.screenshot(path=fn)
    else:
        if not o.get("viewport"):
            full = page.evaluate("() => { const m = document.querySelector('.main'); return m ? m.scrollHeight - m.clientHeight : 0 }")
            if full > 0:
                page.set_viewport_size({"width": width, "height": min(H + full, 6000)}); page.wait_for_timeout(400)
        page.screenshot(path=fn)
    ctx.close()
    if errs: print("ERRORS", fn, errs[:3])
    return fn


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    out, only = args[0], (args[1] if len(args) > 1 else "")
    widths = [412]
    for a in sys.argv:
        if a.startswith("--widths="): widths = [int(x) for x in a.split("=")[1].split(",")]
    desktop = "--desktop" in sys.argv
    if desktop: widths = [1280]
    os.makedirs(out, exist_ok=True)
    themes = [False] if "--light-only" in sys.argv else [False, True]
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
        for s, path, o in STATES:
            if only and not re.search(only, s): continue
            if desktop and (o.get("acts") or o.get("el")): continue
            for w in widths:
                for dark in themes:
                    try:
                        print(run(b, out, s, path, o, w, dark, desktop))
                    except Exception as e:
                        print("FAIL", s, w, str(e).splitlines()[0])
        b.close()

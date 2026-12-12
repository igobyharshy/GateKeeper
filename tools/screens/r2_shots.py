"""Dashboard round 2: phone screenshots of the Dashboard's states, normal and worst case.

Usage: python3 r2_shots.py OUTDIR [state-regex] [--widths=412,360] [--themes=light,dark] [--fx=normal,worst] [--desktop]
Files: <state>_<width>[_dark][_worst].png. Phones run in Android WebView mode (embed=True, insets), touch on.
--desktop shoots the day/week/month pages at 1280 px instead (for the unchanged-desktop diff).
Needs `vite preview --port 4173` (or BASE=http://localhost:5173 for the dev server, which also serves /dev/...).
"""
import json, os, re, sys
from playwright.sync_api import sync_playwright
from shoot import handle, INIT, SESSION, NOW_MS
from dash_flows import tap, text, role, wait, scroll_to, pinch

HERE = os.path.dirname(__file__)
FIX = {"normal": json.load(open(os.path.join(HERE, "fixture.json"))), "worst": json.load(open(os.path.join(HERE, "fixture_worst.json")))}
BASE = os.environ.get("BASE", "http://localhost:4173")
H = 915
# Android's text zoom, emulated: every element's font size and line height times [z], once each
# (the app's type tokens are px, so a larger root font size wouldn't show it).
ZOOM = """(z) => { const all = [...document.querySelectorAll('body *')].filter(e => !e.dataset.z); const cs = all.map(e => { const c = getComputedStyle(e); return [parseFloat(c.fontSize), parseFloat(c.lineHeight)] });
  all.forEach((e, i) => { const [f, l] = cs[i]; e.dataset.z = '1'; e.style.fontSize = (f * z) + 'px'; if (!isNaN(l)) e.style.lineHeight = (l * z) + 'px' }) }"""


def zoom_btn(p):
    p.locator(".zfit, .tl2-zoom .zbtns button").first.click()


# (state, path, options) options: acts, sheet (viewport only), el (screenshot one element), scroll (selector to bring to top)
STATES = [
    ("day", "/", {}),
    ("day-past", "/day/2026-11-26", {}),
    ("day-empty", "/day/2026-11-29", {}),
    ("week", "/week", {}),
    ("week-past", "/week/2026-11-16", {}),
    ("month", "/month", {}),
    ("month-past", "/month/2026-10", {}),
    ("devices-open", "/", {"sheet": True, "acts": [tap(".dev-btn"), wait(500)]}),
    ("device-picked", "/", {"acts": [tap(".dev-btn"), wait(500), tap(".pick-row", 2), wait(600)]}),
    ("range-open", "/", {"sheet": True, "acts": [tap(".span-btn"), wait(500), tap(".pick-row", 3), wait(500)]}),
    ("span-open", "/", {"sheet": True, "acts": [tap(".span-btn"), wait(400)]}),
    ("hero", "/", {"el": ".hero"}),
    ("hero-week", "/week", {"el": ".hero"}),
    ("hero-total-week", "/week", {"el": ".hero", "acts": [tap(".hero-swap"), wait(300)]}),
    ("hero-total-month", "/month", {"el": ".hero", "acts": [tap(".hero-swap"), wait(300)]}),
    ("weeks-list", "/month", {"acts": [tap(".hero-swap"), role("tab", "Weeks"), wait(500)]}),
    ("timeline", "/", {"el": ".tl2", "acts": [scroll_to(".tl2")]}),
    ("timeline-zoomed", "/", {"el": ".tl2", "acts": [scroll_to(".tl2"), pinch(60, 300), wait(300)]}),
    ("app-detail", "/", {"sheet": True, "acts": [scroll_to(".where"), tap(".wl-row", 0), wait(500)]}),
]
# --dev: the variation pages (a preview build: VITE_VERCEL_ENV=preview, served with BASE=http://localhost:4174).
DEV = [(f"hero{n}", f"/dev/hero/{n}", {"el": ".hero"}) for n in (1, 2, 3)] + \
      [(f"hero{n}-week", f"/dev/hero/{n}/week", {"el": ".hero"}) for n in (1, 2, 3)] + \
      [("hero2-devices", "/dev/hero/2", {"el": ".hero", "acts": [role("radio", "Devices"), wait(300)]})] + \
      [("hero3-sheet", "/dev/hero/3", {"sheet": True, "acts": [tap(".vh-devline"), wait(500)]})] + \
      [(f"app{n}", f"/dev/app/{n}", {"sheet": True, "acts": [scroll_to(".where"), tap(".wl-row", 0), wait(900)]}) for n in (1, 2, 3)] + \
      [(f"app{n}-insta", f"/dev/app/{n}", {"sheet": True, "tall": 2600, "acts": [scroll_to(".where"), text("Instagram"), wait(900)]}) for n in (1, 2, 3)] + \
      [(f"app{n}-tall", f"/dev/app/{n}", {"sheet": True, "tall": 2600, "acts": [scroll_to(".where"), tap(".wl-row", 0), wait(900)]}) for n in (1, 2, 3)]
# Variation 2's other views (tap Instagram: it has a limit and blocks).
DEV += [(f"app2-{k}", "/dev/app/2", {"sheet": True, "tall": 2600, "acts": [scroll_to(".where"), text("Instagram"), wait(900), text(label), wait(500)]})
        for k, label in (("7days", "7 days"), ("30days", "30 days"), ("pattern", "Pattern"))]
# 4 · the owner's design, each state he described.
_I = [scroll_to(".where"), text("Instagram"), wait(900)]
DEV += [
    ("app4", "/dev/app/4", {"sheet": True, "tall": 2600, "acts": _I}),
    ("app4-code", "/dev/app/4", {"sheet": True, "tall": 2600, "acts": [scroll_to(".where"), tap(".wl-row", 0), wait(900)]}),
    ("app4-open", "/dev/app/4", {"sheet": True, "acts": _I}),
    ("app4-7days", "/dev/app/4", {"sheet": True, "tall": 2600, "acts": _I + [text("7 days"), wait(400), tap(".ad4-bars .ad-bar", 2), wait(300)]}),
    ("app4-30days", "/dev/app/4", {"sheet": True, "tall": 2600, "acts": _I + [text("30 days"), wait(400), tap(".ad4-bars .ad-bar", 24), wait(300)]}),
    ("app4-pattern", "/dev/app/4", {"sheet": True, "tall": 2600, "acts": _I + [text("Pattern"), wait(400)]}),
    ("app4-category", "/dev/app/4", {"sheet": True, "acts": _I + [tap(".ad4 .ad-pill"), wait(500)]}),
    ("app4-new", "/dev/app/4", {"sheet": True, "acts": _I + [tap(".ad4 .ad-pill"), wait(500), text("New category"), wait(500)]}),
    ("app4-firefox", "/dev/app/4/day/2026-11-29", {"sheet": True, "tall": 2600, "acts": [scroll_to(".where"), text("Firefox"), wait(900)]}),
    ("app4-firefox-category", "/dev/app/4/day/2026-11-29", {"sheet": True, "acts": [scroll_to(".where"), text("Firefox"), wait(900), tap(".ad4 .ad-pill"), wait(500)]}),
    ("app4-day", "/dev/app/4/day/2026-11-29", {}),
]
# The variations on "your data" (/me): the fixture account stands in for the signed-in owner.
DEV += [(f"hero{n}-me", f"/dev/hero/{n}/me", {"el": ".hero"}) for n in (1, 2, 3)] + \
       [(f"app{n}-me", f"/dev/app/{n}/me", {"sheet": True, "tall": 2600, "acts": [scroll_to(".where"), tap(".wl-row", 0), wait(900)]}) for n in (1, 2, 3)]
DESKTOP = [("d-day", "/"), ("d-day-past", "/day/2026-11-26"), ("d-week", "/week"), ("d-month", "/month"), ("d-app", "/")]


def run(b, out, name, path, o, width, dark, fx, desktop=False):
    F = FIX[fx]
    st = {k: F[k] for k in ("devices", "categories", "block_sets", "phone_profiles")}
    st["settings"] = [dict(F["settings"], appearance={"theme": "dark" if dark else "light", "accent": "purple"})]
    st["usage_events"] = F["events"]
    st["usage_rows"] = F["usage_rows"]
    st.update(o.get("fx") or {})
    ctx = b.new_context(viewport={"width": width, "height": 900 if desktop else o.get("tall", H)}, timezone_id="Asia/Calcutta", device_scale_factor=1 if desktop else 2,
                        has_touch=not desktop, reduced_motion="reduce" if o.get("reduced") else "no-preference")
    ctx.route(re.compile(r"https://.*supabase\.co/.*"), handle(st))
    embed = not desktop
    ctx.add_init_script(INIT % (NOW_MS, "true", json.dumps(SESSION), json.dumps("dark" if dark else "light"), "true" if embed else "false", "true" if embed else "false"))
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    if fx == "worst" and path.startswith("/dev/"):
        parts = path.split("/")
        path = "/".join(parts[:4] + ["w"] + parts[4:])
    page.goto(BASE + path + (("&" if "?" in path else "?") + "embed=android" if embed else ""))
    page.wait_for_timeout(1800)
    z = o.get("scale") or (130 if "--text130" in sys.argv else None)
    if z: page.evaluate(ZOOM, z / 100)
    for a in o.get("acts", []):
        a(page)
    page.wait_for_timeout(400)
    if z: page.evaluate(ZOOM, z / 100); page.wait_for_timeout(200)
    fn = f"{out}/{name}_{width}{'_dark' if dark else ''}{'_worst' if fx == 'worst' else ''}{'_130' if z else ''}.png"
    if o.get("el"):
        page.locator(o["el"]).first.screenshot(path=fn)
    else:
        if not o.get("sheet"):
            full = page.evaluate("() => { const m = document.querySelector('.main'); return m ? m.scrollHeight - m.clientHeight : 0 }")
            if full > 0:
                page.set_viewport_size({"width": width, "height": min((900 if desktop else H) + full, 6000)}); page.wait_for_timeout(400)
        page.screenshot(path=fn)
    ctx.close()
    if errs: print("ERRORS", fn, errs[:3])
    return fn


def opt(name, default):
    for a in sys.argv:
        if a.startswith(f"--{name}="): return a.split("=", 1)[1].split(",")
    return default


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    out, only = args[0], (args[1] if len(args) > 1 else "")
    os.makedirs(out, exist_ok=True)
    widths = [int(w) for w in opt("widths", ["412"])]
    themes = [t == "dark" for t in opt("themes", ["light", "dark"])]
    fxs = opt("fx", ["normal", "worst"])
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
        if "--desktop" in sys.argv:
            for name, path in DESKTOP:
                if only and not re.search(only, name): continue
                for dark in themes:
                    o = {"acts": [scroll_to(".where"), tap(".wl-row", 1), wait(400)]} if name == "d-app" else {}
                    print(run(b, out, name, path, o, 1280, dark, "normal", desktop=True))
        else:
            for name, path, o in (DEV if "--dev" in sys.argv else STATES):
                if only and not re.search(only, name): continue
                for fx in fxs:
                    for w in widths:
                        for dark in themes:
                            try:
                                print(run(b, out, name, path, o, w, dark, fx))
                            except Exception as e:
                                print("FAIL", name, w, fx, str(e).splitlines()[0])
        b.close()

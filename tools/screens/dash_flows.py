"""Phone (412 px, Android app mode) screenshots of every Dashboard / Timeline flow in its states.

Usage: python3 dash_flows.py OUTDIR [state-regex] [--light-only]
Same harness as settings_flows.py (shoot.py's fake Supabase, embed=True, the fixed clock), plus taps,
touch pinches (CDP) and data overrides. Files: <group>__<state>[_dark].png. Needs the preview server on :4173.
States whose name starts with "dev-" open the fake-data pages at /dev/dashboard/<screen> (dev server, :5173).
"""
import json, os, re, sys
from playwright.sync_api import sync_playwright
from shoot import FX, handle, INIT, SESSION, NOW_MS, BASE

W, H = 412, 915
DEV = "http://localhost:5173"
BLOCKS = [{"at": "2026-11-30T%02d:%02d:00Z" % (h, m), "kind": k, "what": w, "app_name": None, "device_id": FX["devices"][0]["id"]}
          for h, m, k, w in [(14, 5, "site", "youtube.com"), (12, 40, "site", "reddit.com"), (9, 10, "app", "Instagram"), (7, 2, "site", "youtube.com")]]


def tap(sel, i=0):
    return lambda p: p.locator(sel).nth(i).click()


def text(t, i=0):
    return lambda p: p.get_by_text(t, exact=True).nth(i).click()


def label(t, i=0):
    return lambda p: p.get_by_label(t, exact=True).nth(i).click()


def role(r, name, i=0):
    return lambda p: p.get_by_role(r, name=name, exact=True).nth(i).click()


def wait(ms):
    return lambda p: p.wait_for_timeout(ms)


def scroll_to(sel):
    return lambda p: p.locator(sel).first.scroll_into_view_if_needed()


def pinch(d0, d1, steps=12, sel=".tl2-lanes"):
    """Two fingers on the timeline lanes, from d0 px apart to d1 px apart (d1 > d0 zooms in)."""
    def f(p):
        box = p.locator(sel).first.bounding_box()
        cx, cy = box["x"] + box["width"] * 0.6, box["y"] + box["height"] / 2
        s = p.context.new_cdp_session(p)
        def ev(t, d):
            pts = [] if t == "touchEnd" else [{"x": cx - d / 2, "y": cy, "id": 1}, {"x": cx + d / 2, "y": cy, "id": 2}]
            s.send("Input.dispatchTouchEvent", {"type": t, "touchPoints": pts})
        ev("touchStart", d0)
        for i in range(1, steps + 1):
            ev("touchMove", d0 + (d1 - d0) * i / steps)
        ev("touchEnd", d1)
        p.wait_for_timeout(300)
    return f


# (group, state, path, options)  options: acts, sheet (viewport only), fx (state overrides)
STATES = [
    ("f01-today", "glance", "/", {}),
    ("f01-today", "glance-viewport", "/", {"sheet": True}),
    ("f04-day", "past-day", "/day/2026-11-29", {}),
    ("f05-span", "span-menu", "/", {"sheet": True, "acts": [tap(".span-btn")]}),
    ("f05-span", "custom-sheet", "/", {"sheet": True, "acts": [tap(".span-btn"), text("Custom range")]}),
    ("f06-week", "week", "/week", {}),
    ("f06-week", "past-week", "/week/2026-11-16", {}),
    ("f06-week", "month", "/month/2026-11", {}),
    ("f06-week", "range-10d", "/range/2026-11-21/2026-11-30", {}),
    ("f07-views", "day-rating", "/", {"sheet": True, "acts": [scroll_to(".tl2"), text("Rating")]}),
    ("f07-views", "week-rating", "/week", {"sheet": True, "acts": [scroll_to(".wk"), text("Rating")]}),
    ("f07-views", "day-list", "/", {"acts": [text("List")]}),
    ("f07-views", "week-list", "/week", {"acts": [text("List")]}),
    ("f07-views", "week-list-open-week", "/week", {"acts": [text("List"), wait(2500), tap("button.prow", 2)]}),
    ("f07-views", "month-list", "/month/2026-11", {"acts": [text("List")]}),
    ("f07-views", "month-list-open-month", "/month/2026-11", {"acts": [text("List"), wait(2500), tap("button.prow", 1)]}),
    ("f07-views", "range-list", "/range/2026-11-21/2026-11-30", {"acts": [text("List")]}),
    ("f08-zoom", "fit", "/", {"sheet": True, "acts": [scroll_to(".tl2")]}),
    ("f08-zoom", "pinched-in", "/", {"sheet": True, "acts": [scroll_to(".tl2"), pinch(60, 300)]}),
    ("f08-zoom", "pinched-in-more", "/", {"sheet": True, "acts": [scroll_to(".tl2"), pinch(40, 300), pinch(40, 300)]}),
    ("f08-zoom", "pinched-out", "/", {"sheet": True, "acts": [scroll_to(".tl2"), pinch(60, 300), pinch(300, 30)]}),
    ("f10-open", "app-sheet", "/", {"sheet": True, "acts": [text("Visual Studio Code")]}),
    ("f13-search", "search-open", "/", {"sheet": True, "acts": [scroll_to(".where"), label("Search"), lambda p: p.keyboard.type("youtube")]}),
    ("f14-sort", "sort-latest", "/", {"sheet": True, "acts": [scroll_to(".where"), tap(".where-sort, .where-tools .ibtn")]}),
    ("f15-cats", "categories", "/", {"sheet": True, "acts": [scroll_to(".where"), text("Categories")]}),
    ("f16-blocked", "blocked", "/", {"fx": {"block_events": BLOCKS}}),
    ("f18-partner", "partner-day", "/partners/s2", {}),
    ("f18-partner", "partner-week", "/partners/s2/week", {}),
    ("f-empty", "nothing-today", "/", {"fx": {"usage_events": []}}),
    # Fake-data dev pages (dev server on :5173): every state of the new parts.
    # The list variations (round 1 follow-up): the whole page per span; tab states only exist in variation 1.
    ("lv", "lv-day", "/", {}),
    ("lv", "lv-day-past", "/day/2026-11-29", {"sheet": True}),
    ("lv", "lv-week", "/week", {}),
    ("lv", "lv-month", "/month", {}),
    ("lv", "lv-week-days", "/week", {"acts": [role("tab", "Days"), wait(1500)]}),
    ("lv", "lv-month-days", "/month", {"acts": [role("tab", "Days"), wait(1500)]}),
    ("lv", "lv-month-weeks", "/month", {"acts": [role("tab", "Weeks"), wait(1500)]}),
    ("lv", "lv-day-rating", "/", {"sheet": True, "acts": [role("button", "Rating")]}),
    ("lv", "lv-week-rating", "/week", {"sheet": True, "acts": [role("tab", "Timeline"), role("button", "Rating")]}),
    ("lv", "lv-week-days-rating", "/week", {"acts": [role("tab", "Days"), wait(1500), role("button", "Rating")]}),
    ("lv", "lv-month-total", "/month", {"acts": [tap(".hero-other"), role("tab", "Weeks"), wait(1500)]}),
    ("dev", "dev-lists", "/dev/dashboard/lists", {}),
    ("dev", "dev-timeline", "/dev/dashboard/timeline", {"sheet": True}),
    ("dev", "dev-timeline-zoomed-in", "/dev/dashboard/timeline", {"sheet": True, "acts": [pinch(40, 300)]}),
    ("dev", "dev-timeline-zoomed-out", "/dev/dashboard/timeline", {"sheet": True, "acts": [pinch(40, 300), pinch(300, 30)]}),
    ("dev", "dev-reward-3", "/dev/dashboard/reward", {"sheet": True}),
    ("dev", "dev-reward-5", "/dev/dashboard/reward", {"sheet": True, "acts": [text("5 stars"), wait(1500)]}),
    ("dev", "dev-reward-1", "/dev/dashboard/reward", {"sheet": True, "acts": [text("1 star")]}),
]


def run(b, out, group, state, path, o, dark):
    st = {k: FX[k] for k in ("devices", "categories", "block_sets", "phone_profiles")}
    st["settings"] = [dict(FX["settings"], appearance={"theme": "dark" if dark else "light", "accent": "purple"})]
    st["usage_events"] = FX["events"]
    st.update(o.get("fx") or {})
    ctx = b.new_context(viewport={"width": W, "height": H}, timezone_id="Asia/Calcutta", device_scale_factor=1, has_touch=True)
    ctx.route(re.compile(r"https://.*supabase\.co/.*"), handle(st))
    ctx.add_init_script(INIT % (NOW_MS, "true", json.dumps(SESSION), json.dumps("dark" if dark else "light"), "true", "true"))
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    base = DEV if state.startswith("dev-") else BASE
    page.goto(base + path + ("&" if "?" in path else "?") + "embed=android")
    page.wait_for_timeout(1800)
    for a in o.get("acts", []):
        a(page)
    page.wait_for_timeout(350)
    if not o.get("sheet"):
        full = page.evaluate("() => { const m = document.querySelector('.main'); return m ? m.scrollHeight - m.clientHeight : 0 }")
        if full > 0:
            page.set_viewport_size({"width": W, "height": min(H + full, 6000)}); page.wait_for_timeout(400)
    fn = f"{out}/{group}__{state}{'_dark' if dark else ''}.png"
    page.screenshot(path=fn)
    ctx.close()
    if errs: print("ERRORS", fn, errs[:3])
    return fn


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    out, only = args[0], (args[1] if len(args) > 1 else "")
    os.makedirs(out, exist_ok=True)
    themes = [False] if "--light-only" in sys.argv else [False, True]
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
        for g, s, path, o in STATES:
            if only and not re.search(only, f"{g}__{s}"): continue
            for dark in themes:
                try:
                    print(run(b, out, g, s, path, o, dark))
                except Exception as e:
                    print("FAIL", g, s, str(e).splitlines()[0])
        b.close()

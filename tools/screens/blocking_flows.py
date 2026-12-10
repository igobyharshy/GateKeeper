"""Phone (412 px, Android app mode) screenshots of every Blocking flow in its states.

Usage: python3 blocking_flows.py OUTDIR [state-regex] [--after]
Same harness as mobile.py (shoot.py's fake Supabase, embed=True, the fixed clock), plus taps and
data overrides per state. --after uses the states and selectors of the redesigned screens.
Files: <group>__<state>.png (contact.py turns each group into one sheet). Needs the preview server on :4173.
The nav bar states (g0-nav) are viewport shots at 2x, cropped to the bar.
"""
import json, os, re, sys, copy
from playwright.sync_api import sync_playwright
from shoot import FX, handle, INIT, SESSION, NOW_MS, BASE

W, H = 412, 915
P1, P2 = FX["block_sets"][0]["id"], FX["block_sets"][1]["id"]
LOCKED = {"enabled": True, "method": "cooldown", "cooldownMinutes": 15, "unlockMinutes": 15}
STRICT_ON_FREE = {"enabled": True, "method": "cooldown", "cooldownMinutes": 15, "unlockMinutes": 15, "schedule": {"on": True, "days": [True] * 7, "from": 60, "to": 120}}
LONG = "Late-night YouTube and every other rabbit hole I fall into"
AFTER = "--after" in sys.argv


def settings(**patch):
    s = dict(FX["settings"]); s.update(patch); return [s]


def sets_with(**patch):
    out = copy.deepcopy(FX["block_sets"])
    out[0].update(patch)
    return out


def many_sets():
    out = copy.deepcopy(FX["block_sets"])
    names = ["Work hours", "Evenings", "Weekend mornings", "News sites", "Shopping", "Games on PC", "Sleep", LONG, "Exam week"]
    for i, n in enumerate(names):
        c = copy.deepcopy(FX["block_sets"][1]["config"])
        c["block"] = c["block"] * (i + 1)
        out.append(dict(id=f"00000000-0000-4000-a000-0000000000{i:02d}", user_id=FX["uid"], name=n, enabled=i % 3 != 0, position=2 + i, config=c,
                        created_at="2026-11-01T00:00:00Z"))
    return out


def archived_sets():
    out = many_sets()[:5]
    for b in out[3:]:
        b["enabled"] = False
        b["config"] = dict(b["config"], archived=True)
    return out


def fresh_set():
    """A profile created a minute ago (no friction pause)."""
    out = copy.deepcopy(FX["block_sets"])
    out.append(dict(id="00000000-0000-4000-a000-0000000000ff", user_id=FX["uid"], name="New profile", enabled=True, position=2,
                    config={"days": [True] * 7, "from": 0, "to": 0, "allowanceMinutes": 0, "resetMinute": 0, "activeOnly": True, "block": [], "allow": []},
                    created_at="2026-11-30T15:59:00Z"))
    return out


def tap(sel, i=0):
    return lambda p: p.locator(sel).nth(i).click()


def text(t, i=0):
    return lambda p: p.get_by_text(t, exact=True).nth(i).click()


def role(r, name, i=0):
    return lambda p: p.get_by_role(r, name=name).nth(i).click()


def row(t):
    return lambda p: p.locator(".rows .r.click", has_text=t).first.click()


def wait(ms):
    return lambda p: p.wait_for_timeout(ms)


def longpress(sel, i=0):
    """A touch long-press: pointerdown, hold 600 ms, pointerup (what Android's WebView sends)."""
    def f(p):
        el = p.locator(sel).nth(i)
        el.scroll_into_view_if_needed()
        b = el.bounding_box()
        x, y = b["x"] + b["width"] / 2, b["y"] + b["height"] / 2
        p.mouse.move(x, y); p.mouse.down(); p.wait_for_timeout(650); p.mouse.up(); p.wait_for_timeout(250)
    return f


def skip_pause(p):
    """The 10-second pause before a profile: wait it out, then Continue."""
    p.wait_for_timeout(10400)
    p.get_by_role("button", name="Continue").click()
    p.wait_for_timeout(400)


NAV = [("g0-nav", f"nav-{n}", path, {"nav": True}) for n, path in [("dashboard", "/"), ("blocking", "/blocking"), ("partners", "/partners"), ("settings", "/settings")]]
NAV += [("g0-nav", "nav-blocking-dark", "/blocking", {"nav": True, "dark": True})]

BEFORE = NAV + [
    # G1 Blocking page
    ("g1-blocking", "default", "/blocking", {}),
    ("g1-blocking", "loading", "/blocking", {"early": 150}),
    ("g1-blocking", "empty", "/blocking", {"fx": {"block_sets": []}}),
    ("g1-blocking", "many-long", "/blocking", {"fx": {"block_sets": many_sets()}}),
    ("g1-blocking", "locked", "/blocking", {"fx": {"settings": settings(strict=LOCKED)}}),
    ("g1-blocking", "locked-switch-off", "/blocking", {"sheet": True, "fx": {"settings": settings(strict=LOCKED)}, "acts": [tap(".blk-row .switch"), wait(400)]}),
    ("g1-blocking", "long-press-row", "/blocking", {"sheet": True, "acts": [longpress(".blk-row")]}),
    ("g1-blocking", "dark", "/blocking", {"dark": True}),
    # G2 A profile
    ("g2-profile", "profile", f"/blocking/browser/{P1}", {}),
    ("g2-profile", "long-name", f"/blocking/browser/{P1}", {"fx": {"block_sets": sets_with(name=LONG)}}),
    ("g2-profile", "off-few-rules", f"/blocking/browser/{P2}", {}),
    ("g2-profile", "sheet-sites", f"/blocking/browser/{P1}", {"sheet": True, "acts": [row("Websites"), wait(500)]}),
    ("g2-profile", "sheet-channels-many", f"/blocking/browser/{P1}", {"sheet": True, "acts": [row("YouTube channels"), wait(500)]}),
    ("g2-profile", "sheet-keywords", f"/blocking/browser/{P1}", {"sheet": True, "acts": [row("Keywords"), wait(500)]}),
    ("g2-profile", "rule-tap-edit", f"/blocking/browser/{P1}", {"sheet": True, "acts": [row("YouTube channels"), wait(500), tap(".rule-line .v"), wait(300)]}),
    ("g2-profile", "selection", f"/blocking/browser/{P1}", {"sheet": True, "acts": [row("YouTube channels"), wait(500), tap(".rule-check"), tap(".rule-check", 1), wait(200)]}),
    ("g2-profile", "selection-move", f"/blocking/browser/{P1}", {"sheet": True, "acts": [row("YouTube channels"), wait(500), tap(".rule-check"), wait(200), text("Move to…"), wait(200)]}),
    ("g2-profile", "add-other", f"/blocking/browser/{P1}", {"sheet": True, "acts": [text("Block something else"), wait(500)]}),
    ("g2-profile", "sheet-apps", f"/blocking/browser/{P1}", {"sheet": True, "acts": [text("Block something else"), wait(400), row("Apps"), wait(900)]}),
    ("g2-profile", "sheet-sections", f"/blocking/browser/{P1}", {"sheet": True, "acts": [text("Block something else"), wait(400), row("Reels, Shorts"), wait(500)]}),
    ("g2-profile", "sheet-advanced", f"/blocking/browser/{P1}", {"sheet": True, "acts": [row("Advanced rules"), wait(500)]}),
    ("g2-profile", "sheet-when", f"/blocking/browser/{P1}", {"sheet": True, "acts": [row("Schedule and limits"), wait(500)]}),
    ("g2-profile", "sheet-never", f"/blocking/browser/{P1}", {"sheet": True, "acts": [row("Never block"), wait(500)]}),
    ("g2-profile", "locked", f"/blocking/browser/{P1}", {"fx": {"settings": settings(strict=LOCKED)}}),
    ("g2-profile", "locked-sheet", f"/blocking/browser/{P1}", {"sheet": True, "fx": {"settings": settings(strict=LOCKED)}, "acts": [row("YouTube channels"), wait(500)]}),
    ("g2-profile", "gone", "/blocking/browser/00000000-0000-4000-a000-00000000dead", {}),
    # G3 New profile, delete
    ("g3-new", "after-fab", "/blocking", {"acts": [tap(".fab"), wait(1500)]}),
    ("g3-new", "more-menu", f"/blocking/browser/{P1}", {"sheet": True, "acts": [role("button", "More"), wait(200)]}),
    ("g3-new", "empty-profile", "/blocking/browser/00000000-0000-4000-a000-0000000000ff", {"fx": {"block_sets": fresh_set()}}),
    # G4 Adult content
    ("g4-adult", "off", "/blocking", {"clip": ".adult-card"}),
    ("g4-adult", "on", "/blocking", {"clip": ".adult-card", "fx": {"settings": settings(distractions={"adult": {"on": True, "safeSearch": True, "redditNsfw": True}})}}),
    ("g4-adult", "on-one-off", "/blocking", {"clip": ".adult-card", "fx": {"settings": settings(distractions={"adult": {"on": True, "safeSearch": True, "redditNsfw": False}})}}),
    ("g4-adult", "locked", "/blocking", {"clip": ".adult-card", "fx": {"settings": settings(strict=LOCKED, distractions={"adult": {"on": True, "safeSearch": True, "redditNsfw": True}})}}),
    ("g4-adult", "on-360", "/blocking", {"w": 360, "clip": ".adult-card", "fx": {"settings": settings(distractions={"adult": {"on": True, "safeSearch": True, "redditNsfw": True}})}}),
    # G5 Hide distractions
    ("g5-hide", "tiles", "/blocking", {"clip": ".hide-tiles"}),
    ("g5-hide", "youtube", "/blocking/hide/youtube", {}),
    ("g5-hide", "instagram", "/blocking/hide/instagram", {}),
    ("g5-hide", "reddit", "/blocking/hide/reddit", {}),
    ("g5-hide", "youtube-locked", "/blocking/hide/youtube", {"fx": {"settings": settings(strict=LOCKED, distractions={"youtube": {"on": True, "shorts": True, "feed": True}})}}),
    # G6 Strict Mode (web side)
    ("g6-strict", "row-off", "/blocking", {"clip": ".strict-row"}),
    ("g6-strict", "row-locked", "/blocking", {"clip": ".strict-row", "fx": {"settings": settings(strict=LOCKED)}}),
    ("g6-strict", "list", "/blocking/strict", {}),
    ("g6-strict", "computers-off", "/blocking/strict?d=pc", {}),
    ("g6-strict", "computers-locked", "/blocking/strict?d=pc", {"fx": {"settings": settings(strict=LOCKED)}}),
    ("g6-strict", "turn-on-confirm", "/blocking/strict?d=pc", {"sheet": True, "acts": [role("button", "Turn on"), wait(400)]}),
    ("g6-strict", "unlock", "/blocking/strict?d=pc", {"sheet": True, "fx": {"settings": settings(strict=LOCKED)}, "acts": [role("button", "Unlock"), wait(500)]}),
    ("g6-strict", "banner-free-hours", f"/blocking/browser/{P1}", {"fx": {"settings": settings(strict=STRICT_ON_FREE)}}),
]

# The redesigned screens (filled in when they exist; selectors differ).
AFTER_STATES = []

STATES = AFTER_STATES if AFTER else BEFORE


def run(b, out, group, state, path, o):
    st = {k: FX[k] for k in ("devices", "categories", "block_sets", "phone_profiles")}
    dark = o.get("dark", False)
    st["settings"] = [dict(FX["settings"], appearance={"theme": "dark" if dark else "light", "accent": "purple"})]
    st["usage_events"] = FX["events"]
    for k, v in (o.get("fx") or {}).items():
        st[k] = copy.deepcopy(v)
        if k == "settings": st[k][0]["appearance"] = {"theme": "dark" if dark else "light", "accent": "purple"}
    embed = o.get("embed", True)
    nav = o.get("nav")
    w = o.get("w", W)
    ctx = b.new_context(viewport={"width": w, "height": H}, timezone_id="Asia/Calcutta", device_scale_factor=2 if nav else 1, has_touch=False,
                        reduced_motion="reduce" if o.get("reduced") else "no-preference")
    ctx.route(re.compile(r"https://.*supabase\.co/.*"), handle(st))
    ctx.add_init_script(INIT % (NOW_MS, "true", json.dumps(SESSION), json.dumps("dark" if dark else "light"), "true" if embed else "false", "true" if embed else "false"))
    if o.get("init"): ctx.add_init_script(o["init"])
    page = ctx.new_page()
    dialogs = []
    page.on("dialog", lambda d: (dialogs.append(d.message), d.dismiss()))
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(BASE + path + ("&" if "?" in path else "?") + "embed=android" if embed else BASE + path)
    page.wait_for_timeout(o.get("early") or 1800)
    for a in o.get("acts", []):
        a(page)
    page.wait_for_timeout(250)
    fn = f"{out}/{group}__{state}{'_dark' if dark and 'dark' not in state else ''}.png"
    if nav:
        page.screenshot(path=fn, clip={"x": 0, "y": H - 120, "width": w, "height": 120})
    elif o.get("clip"):
        el = page.locator(o["clip"]).first
        el.scroll_into_view_if_needed()
        bx = el.bounding_box()
        page.screenshot(path=fn, clip={"x": 0, "y": max(0, bx["y"] - 40), "width": w, "height": bx["height"] + 56})
    else:
        if not o.get("sheet") and not o.get("early"):
            full = page.evaluate("() => { const m = document.querySelector('.main'); return m ? m.scrollHeight - m.clientHeight : 0 }")
            if full > 0:
                page.set_viewport_size({"width": w, "height": min(H + full, 6000)}); page.wait_for_timeout(400)
        page.screenshot(path=fn)
    ctx.close()
    if errs: print("ERRORS", fn, errs[:3])
    if dialogs: print("DIALOG", fn, dialogs)
    return fn


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    out, only = args[0], (args[1] if len(args) > 1 else "")
    os.makedirs(out, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
        for g, s, path, o in STATES:
            if only and not re.search(only, f"{g}__{s}"): continue
            try:
                print(run(b, out, g, s, path, o))
            except Exception as e:
                print("FAIL", g, s, str(e).splitlines()[0])
        b.close()

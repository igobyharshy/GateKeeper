"""Phone (412 px, Android app mode) screenshots of every Settings flow in its states.

Usage: python3 settings_flows.py OUTDIR [state-regex] [--dark]
Same harness as mobile.py (shoot.py's fake Supabase, embed=True, the fixed clock), plus taps and
data overrides per state. Files: <group>__<state>.png. Needs the preview server on :4173.
"""
import json, os, re, sys, copy
from playwright.sync_api import sync_playwright
import shoot as S
from shoot import FX, handle, INIT, SESSION, NOW_MS, BASE

W, H = 412, 915
PC = FX["devices"][0]["id"]
VIV = FX["devices"][1]["id"]
CAT = {c["name"]: c["id"] for c in FX["categories"]}
LOCKED = {"enabled": True, "method": "cooldown", "cooldownMinutes": 15, "unlockMinutes": 15, "schedule": {"on": True, "days": [True] * 7, "from": 0, "to": 1439}}
LONG = "A really quite long name that keeps going past the edge of the screen"


def settings(**patch):
    s = dict(FX["settings"]); s.update(patch); return [s]


def many_categories():
    cats = copy.deepcopy(FX["categories"])
    parent = CAT["Video"]
    for i, n in enumerate(["Cooking and recipes for weeknights", "Long-form documentaries about history", "Podcasts", "News", "Language learning", "Fitness", "Kids' shows"]):
        cats.append(dict(id=f"00000000-0000-4000-9000-0000000000{i:02d}", user_id=FX["uid"], parent_id=parent if i < 3 else None, name=n, rating=[7, 8, 6, 3, 9, 8, 5][i], color=None, rules=[{"field": "title", "op": "contains", "value": n.split()[0]}], position=10 + i))
    cats.append(dict(id="00000000-0000-4000-9000-000000000099", user_id=FX["uid"], parent_id="00000000-0000-4000-9000-000000000000", name=LONG, rating=None, color=None, rules=[], position=0))
    return cats


def conflict_categories():
    cats = copy.deepcopy(FX["categories"])
    for c in cats:
        if c["name"] == "Design": c["rules"].append({"field": "domain", "op": "contains", "value": "youtube.com"})
    return cats


def tap(sel, i=0):
    return lambda p: p.locator(sel).nth(i).click()


def text(t, i=0):
    return lambda p: p.get_by_text(t, exact=True).nth(i).click()


def role(r, name, i=0):
    return lambda p: p.get_by_role(r, name=name).nth(i).click()


def dev_row(i):
    """The i-th row in the device list (rows open the rename/remove sheet)."""
    return lambda p: p.locator(".lgroup").first.locator(".lrow-main").nth(i).click()


def placeholder(ph, v):
    return lambda p: p.get_by_placeholder(ph).first.fill(v)


def fill(sel, v):
    return lambda p: p.locator(sel).first.fill(v)


def wait(ms):
    return lambda p: p.wait_for_timeout(ms)


PHONE_INFO_PERM = "window.GatekeeperAndroid && (window.GatekeeperAndroid.info = () => JSON.stringify({ platform: 'android', deviceId: '00000000-0000-0000-0000-00000000000f', lastSyncAt: Date.now() - 60000, version: 'Build 37', permissionsLeft: 2, blockingOff: true, strict: { on: false, locked: false }, blockSeconds: 10, browsers: 8 }))"

# (group, state, path, options)  options: fx (state overrides), acts (list), sheet (viewport only), embed, init (extra JS)
STATES = [
    # G1 Settings home and This phone
    ("g1-home", "index", "/settings", {}),
    ("g1-home", "index-browser", "/settings", {"embed": False}),
    ("g1-home", "index-blocking-off", "/settings", {"init": PHONE_INFO_PERM}),
    ("g1-home", "loading", "/settings", {"early": 150}),
    ("g1-home", "this-phone", "/settings/phone", {}),
    ("g1-home", "this-phone-perm-left", "/settings/phone", {"init": PHONE_INFO_PERM}),
    # G2 General, Appearance, Account
    ("g2-you", "general", "/settings/general", {}),
    ("g2-you", "general-no-name", "/settings/account", {"fx": {"settings": settings(display_name=None)}}),
    ("g2-you", "general-long-name", "/settings/account", {"fx": {"settings": settings(display_name=LONG)}}),
    ("g2-you", "appearance", "/settings/appearance", {}),
    ("g2-you", "appearance-dark", "/settings/appearance", {"dark": True}),
    ("g2-you", "account", "/settings/account", {}),
    ("g2-you", "account-locked", "/settings/account", {"fx": {"settings": settings(strict=LOCKED)}}),
    # G3 Devices
    ("g3-devices", "list", "/settings/devices", {}),
    ("g3-devices", "empty", "/settings/devices", {"fx": {"devices": []}}),
    ("g3-devices", "long-names", "/settings/devices", {"fx": {"devices": [dict(d, name=LONG if i in (0, 4) else d["name"]) for i, d in enumerate(FX["devices"])]}}),
    ("g3-devices", "sheet-computer", "/settings/devices", {"sheet": True, "acts": [dev_row(0), wait(500)]}),
    ("g3-devices", "sheet-browser", "/settings/devices", {"sheet": True, "acts": [dev_row(1), wait(500)]}),
    ("g3-devices", "sheet-locked", "/settings/devices", {"sheet": True, "fx": {"settings": settings(strict=LOCKED)}, "acts": [dev_row(0), wait(500)]}),
    # G4 Tracking
    ("g4-tracking", "default", "/settings/tracking", {}),
    ("g4-tracking", "background-apps", "/settings/tracking", {"fx": {"settings": settings(tracking={"privateTabs": True, "background": [{"app": "spotify.exe", "name": "Spotify", "when": "running"}, {"app": "discord.exe", "name": "Discord", "when": "visible"}]})}}),
    ("g4-tracking", "picker", "/settings/tracking", {"sheet": True, "acts": [text("Add a PC app"), wait(900)]}),
    ("g4-tracking", "picker-no-match", "/settings/tracking", {"sheet": True, "acts": [text("Add a PC app"), wait(600), fill(".dialog input", "zzz"), wait(300)]}),
    ("g4-tracking", "no-computer", "/settings/tracking", {"fx": {"devices": [d for d in FX["devices"] if d["kind"] == "android"]}}),
    # G5 Notifications
    ("g5-notify", "default", "/settings/notifications", {}),
    ("g5-notify", "off-and-app", "/settings/notifications", {"fx": {"settings": settings(notify={"partnerBlocked": "off", "partnerAsks": "app"})}}),
    ("g5-notify", "dark", "/settings/notifications", {"dark": True}),
    # G6 Categories
    ("g6-categories", "list", "/categories", {}),
    ("g6-categories", "list-empty", "/categories", {"fx": {"categories": []}}),
    ("g6-categories", "list-many-long", "/categories", {"fx": {"categories": many_categories()}}),
    ("g6-categories", "list-locked", "/categories", {"fx": {"settings": settings(strict=LOCKED)}}),
    ("g6-categories", "tester-match", "/categories", {"acts": [placeholder("An app, site or title", "youtube.com"), wait(300)]}),
    ("g6-categories", "tester-conflict", "/categories", {"fx": {"categories": conflict_categories()}, "acts": [placeholder("An app, site or title", "youtube.com"), wait(300)]}),
    ("g6-categories", "tester-none", "/categories", {"acts": [placeholder("An app, site or title", "duolingo"), wait(300)]}),
    ("g6-categories", "editor", f"/categories/{CAT['Social media']}", {}),
    ("g6-categories", "editor-sub", f"/categories/{CAT['VFX breakdowns']}", {}),
    ("g6-categories", "editor-new", "/categories/new", {}),
    ("g6-categories", "editor-rule-open", f"/categories/{CAT['Video']}", {"acts": [tap(".cat-rules .lrow-main"), wait(300)]}),
    ("g6-categories", "editor-rule-dup", f"/categories/{CAT['Video']}", {"acts": [lambda p: p.locator(".cat-add-row select").first.select_option("title"), fill(".cat-add-row input", "Corridor"), tap(".cat-add-row button[type=submit]"), wait(600), fill(".cat-add-row input", "Corridor"), tap(".cat-add-row button[type=submit]"), wait(200)]}),
    ("g6-categories", "editor-regex-bad", f"/categories/{CAT['Video']}", {"sheet": True, "acts": [tap(".cat-rules .lrow-main"), wait(300), lambda p: p.locator(".dialog select").nth(1).select_option("regex"), fill(".dialog input", "(shorts"), wait(200)]}),
    ("g6-categories", "editor-long-name", "/categories/00000000-0000-4000-9000-000000000099", {"fx": {"categories": many_categories()}}),
    ("g6-categories", "editor-gone", "/categories/00000000-0000-4000-9000-0000000000ff", {}),
    ("g6-categories", "editor-move-to", "/categories", {"acts": [lambda p: p.locator(".cat-row .lrow-main").first.click(), wait(800), lambda p: p.get_by_role("button", name="Move to…").click(), wait(400)]}),
    ("g6-categories", "editor-locked", f"/categories/{CAT['Social media']}", {"fx": {"settings": settings(strict=LOCKED)}}),
    ("g6-categories", "not-sorted", "/categories/__uncategorized__", {}),
    ("g6-categories", "not-sorted-locked", "/categories/__uncategorized__", {"fx": {"settings": settings(strict=LOCKED)}}),
]


def run(b, out, group, state, path, o):
    st = {k: FX[k] for k in ("devices", "categories", "block_sets", "phone_profiles")}
    dark = o.get("dark", False)
    st["settings"] = [dict(FX["settings"], appearance={"theme": "dark" if dark else "light", "accent": "purple"})]
    st["usage_events"] = FX["events"]
    for k, v in (o.get("fx") or {}).items():
        st[k] = copy.deepcopy(v)
        if k == "settings": st[k][0]["appearance"] = {"theme": "dark" if dark else "light", "accent": "purple"}
    embed = o.get("embed", True)
    ctx = b.new_context(viewport={"width": W, "height": H}, timezone_id="Asia/Calcutta", device_scale_factor=1, has_touch=False)
    ctx.route(re.compile(r"https://.*supabase\.co/.*"), handle(st))
    ctx.add_init_script(INIT % (NOW_MS, "true", json.dumps(SESSION), json.dumps("dark" if dark else "light"), "true" if embed else "false", json.dumps("00000000-0000-0000-0000-00000000000f"), "false", "false", "true" if embed else "false"))
    if o.get("init"): ctx.add_init_script(o["init"])
    page = ctx.new_page()
    dialogs = []
    page.on("dialog", lambda d: (dialogs.append(d.message), d.dismiss()))
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(BASE + path + ("?embed=android" if embed else ""))
    page.wait_for_timeout(o.get("early") or 1800)
    for a in o.get("acts", []):
        a(page)
    page.wait_for_timeout(250)
    if not o.get("sheet") and not o.get("early"):
        full = page.evaluate("() => { const m = document.querySelector('.main'); return m ? m.scrollHeight - m.clientHeight : 0 }")
        if full > 0:
            page.set_viewport_size({"width": W, "height": min(H + full, 6000)}); page.wait_for_timeout(400)
    fn = f"{out}/{group}__{state}{'_dark' if dark and 'dark' not in state else ''}.png"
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

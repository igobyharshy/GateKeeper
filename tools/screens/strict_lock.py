"""Strict Mode lock check (web): with the phone's bridge saying it is locked, every control that loosens protection must be disabled
and say why; with only another phone locked, edits stay possible and one calm line says so.

Usage (preview server on :4173, fixture.json made by fixture.py):  python3 strict_lock.py [--shots OUTDIR]
Prints PASS / FAIL per check and exits 1 when anything fails. Synthetic data only.
"""
import json, os, re, sys, copy
from playwright.sync_api import sync_playwright
from shoot import FX, handle, INIT, SESSION, NOW_MS, BASE

PHONE = FX["devices"][4]
P1, P2 = FX["block_sets"][0]["id"], FX["block_sets"][1]["id"]
SHOTS = sys.argv[sys.argv.index("--shots") + 1] if "--shots" in sys.argv else None
results = []


def check(name, ok, detail=""):
    results.append((name, ok))
    print(("PASS " if ok else "FAIL ") + name + ((" — " + detail) if detail and not ok else ""))


def open_page(b, path, *, phone_locked=False, in_app=True, computers_locked=False, adult=True, width=412, dark=False, devices=None, wait=1500, pause=True):
    state = {k: FX[k] for k in ("devices", "categories", "block_sets", "phone_profiles")}
    if devices is not None: state["devices"] = devices
    st = dict(FX["settings"], strict={"enabled": computers_locked, "method": "cooldown", "cooldownMinutes": 15, "unlockMinutes": 15})
    st["appearance"] = {"theme": "dark" if dark else "light", "accent": "purple"}
    if not pause: st["protection"] = {"method": "none", "pause": False}   # open the editor without the 10-second pause
    if adult: st["distractions"] = dict(st["distractions"], adult={"on": True, "safeSearch": True, "redditNsfw": True})
    state["settings"] = [st]
    state["usage_events"] = FX["events"]
    ctx = b.new_context(viewport={"width": width, "height": 860}, timezone_id="Asia/Calcutta", device_scale_factor=1)
    ctx.route(re.compile(r"https://.*supabase\.co/.*"), handle(state))
    lk = "true" if phone_locked else "false"
    ctx.add_init_script(INIT % (NOW_MS, "true", json.dumps(SESSION), json.dumps("dark" if dark else "light"), "true" if in_app else "false", json.dumps(PHONE["id"]), lk, lk, "true" if in_app else "false"))
    pg = ctx.new_page()
    pg.goto(BASE + path + ("?embed=android" if in_app else ""))
    pg.wait_for_timeout(wait)
    return pg


def disabled(pg, selector):
    loc = pg.locator(selector)
    return loc.count() > 0 and all(loc.nth(i).is_disabled() for i in range(loc.count()))


def why(pg, selector):
    """The reason a disabled control gives to assistive tech: aria-description, or a title."""
    loc = pg.locator(selector)
    if not loc.count(): return ""
    el = loc.first
    return (el.get_attribute("aria-description") or el.get_attribute("title") or "")


def banner(pg):
    return pg.locator(".lock-banner.locked").count() > 0


def shot(pg, name):
    if SHOTS:
        os.makedirs(SHOTS, exist_ok=True)
        pg.screenshot(path=f"{SHOTS}/{name}.png")


def run(b):
    # 1. In the phone app, this phone locked, computers not locked ------------------------------------
    pg = open_page(b, f"/blocking/browser/{P1}", phone_locked=True)
    shot(pg, "editor_locked")
    check("editor: no 10-second pause while locked", pg.locator("text=Continue, in").count() == 0 and pg.get_by_role("button", name=re.compile("Continue")).count() == 0)
    check("editor: banner says it is locked", banner(pg))
    check("editor: the On switch is disabled", disabled(pg, '[role=switch][aria-label="On"]'))
    check("editor: the name is read-only", pg.locator('[aria-label="Profile name"]').first.get_attribute("readonly") is not None)
    check("editor: the On switch says why", "lock" in why(pg, '[role=switch][aria-label="On"]').lower() or "strict" in why(pg, '[role=switch][aria-label="On"]').lower())
    rm = pg.locator('button[aria-label^="Remove"]')
    check("editor: no rule can be removed", rm.count() == 0 or all(rm.nth(i).is_disabled() for i in range(rm.count())))
    pg.context.close()

    pg = open_page(b, "/blocking", phone_locked=True)
    shot(pg, "blocking_locked")
    check("blocking: adult content switch is disabled", disabled(pg, '[role=switch][aria-label="Block adult sites"]'))
    check("blocking: adult content switch says why", bool(why(pg, '[role=switch][aria-label="Block adult sites"]')))
    check("blocking: a profile that is on cannot be turned off", disabled(pg, '[role=switch][aria-label="YouTube rabbit holes on"][aria-checked=true]'))
    check("blocking: a profile that is off can be turned on", not disabled(pg, '[role=switch][aria-label="Anime on Pinterest on"][aria-checked=false]'))
    pg.context.close()

    pg = open_page(b, "/blocking/hide/youtube", phone_locked=True)
    shot(pg, "hide_locked")
    check("hide: banner says it is locked", banner(pg))
    on = pg.locator('[role=switch][aria-checked=true]')
    check("hide: every switch that is on is disabled", on.count() > 0 and all(on.nth(i).is_disabled() for i in range(on.count())))
    off = pg.locator('[role=switch][aria-checked=false]')
    check("hide: a switch that is off can still be turned on", off.count() == 0 or not off.first.is_disabled())
    pg.context.close()

    pg = open_page(b, "/categories", phone_locked=True)
    shot(pg, "categories_locked")
    check("categories: banner says it is locked", banner(pg))
    check("categories: New category is disabled", disabled(pg, 'button[aria-label="New category"]'))
    check("categories: New category says why", bool(why(pg, 'button[aria-label="New category"]')))
    pg.context.close()

    pg = open_page(b, "/settings/devices", phone_locked=True)
    pg.get_by_text("Firefox on Windows").first.click()
    pg.wait_for_timeout(600)
    shot(pg, "devices_locked")
    rm = pg.get_by_role("button", name=re.compile("^Remove"))
    check("devices: Remove is disabled", rm.count() > 0 and rm.first.is_disabled(), "no Remove button" if not rm.count() else "enabled")
    check("devices: a line says devices can't be removed", pg.locator("text=devices can’t be removed").count() > 0)
    check("devices: Remove says why", rm.count() > 0 and bool(rm.first.get_attribute("aria-description") or rm.first.get_attribute("title")))
    pg.context.close()

    pg = open_page(b, "/settings/account", phone_locked=True)
    shot(pg, "account_locked")
    so = pg.get_by_role("button", name=re.compile("Sign out"))
    check("account: Sign out is disabled", so.count() > 0 and so.first.is_disabled())
    check("account: Sign out says why (in its own name)", so.count() > 0 and "Strict Mode" in so.first.inner_text())
    pg.context.close()

    # 2. Nothing locked: everything stays editable (rule 3) ------------------------------------------
    pg = open_page(b, "/blocking", phone_locked=False)
    check("free: adult content switch is enabled", not disabled(pg, '[role=switch][aria-label="Block adult sites"]'))
    check("free: a profile that is on can be turned off", not disabled(pg, '[role=switch][aria-label="YouTube rabbit holes on"]'))
    pg.context.close()
    pg = open_page(b, "/settings/account", phone_locked=False)
    so = pg.get_by_role("button", name=re.compile("Sign out"))
    check("free: Sign out is enabled", so.count() > 0 and so.first.is_enabled())
    pg.context.close()

    # 3. Only the computers are locked: in the phone app too (the database refuses the write anyway)
    pg = open_page(b, "/blocking", phone_locked=False, computers_locked=True)
    check("computers locked: adult content switch is disabled in the phone app", disabled(pg, '[role=switch][aria-label="Block adult sites"]'))
    pg.context.close()

    # 4. Another phone is locked, this device is not: allowed, and one calm line says so --------------
    other = copy.deepcopy(FX["devices"])
    other[4]["meta"]["strict"] = {"on": True, "locked": True, "method": "cooldown"}
    pg = open_page(b, f"/blocking/browser/{P1}", in_app=False, width=1280, devices=other, pause=False)
    shot(pg, "editor_other_locked_1280")
    check("other phone locked: the PC can still edit (name is editable)", pg.locator('[aria-label="Profile name"]').count() > 0 and pg.locator('[aria-label="Profile name"]').first.get_attribute("readonly") is None and not pg.locator('[aria-label="Profile name"]').first.is_disabled())
    note = pg.locator("text=keeps blocking until you unlock it there")
    check("other phone locked: one line says the phone keeps blocking", note.count() == 1, f"found {note.count()}")
    pg.context.close()
    pg = open_page(b, f"/blocking/browser/{P1}", in_app=False, width=1280)
    check("nothing locked: no such line", pg.locator("text=keeps blocking until you unlock it there").count() == 0)
    pg.context.close()


with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    run(b)
    b.close()
bad = [n for n, ok in results if not ok]
print(f"\n{len(results) - len(bad)} passed, {len(bad)} failed")
sys.exit(1 if bad else 0)

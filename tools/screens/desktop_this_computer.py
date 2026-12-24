"""Settings › This computer in the Windows app (stubbed bridge): the flow timer and the check, and Strict Mode's only-stricter rule.

Usage: python3 desktop_this_computer.py OUTDIR   (preview server on :4173, fixture.json)
"""
import copy, json, os, re, sys
from playwright.sync_api import sync_playwright
from shoot import FX, NOW_MS, SESSION, INIT, BASE, handle

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/this-pc"
os.makedirs(OUT, exist_ok=True)
fails = []
def check(n, ok, extra=""):
    print(("PASS " if ok else "FAIL ") + n + (f" ({extra})" if extra and not ok else ""))
    if not ok: fails.append(n)
DESK = """window.__flow = { timer: true, apps: 'limited', check: false, checkMinutes: 30, hidden: ['eldenring.exe'] }; window.__preview = 0;
window.GatekeeperDesktop = { setSession() {}, info() { return JSON.stringify({ tracking: true }) }, setPaused() {},
  getFlow() { return JSON.stringify(window.__flow) }, setFlow(j) { Object.assign(window.__flow, JSON.parse(j)); return JSON.stringify(window.__flow) }, previewTimer() { window.__preview++ } };"""

def open_page(b, strict=None, dark=False, width=1280, wait="#set-computer .fm"):
    state = {k: copy.deepcopy(FX[k]) for k in ("devices", "categories", "block_sets", "phone_profiles")}
    s = dict(FX["settings"], appearance={"theme": "dark" if dark else "light", "accent": "purple"})
    if strict: s["strict"] = strict
    state["settings"] = [s]
    state["usage_events"] = FX["events"]
    ctx = b.new_context(viewport={"width": width, "height": 900}, timezone_id="Asia/Calcutta")
    ctx.route(re.compile(r"https://.*supabase\.co/.*"), handle(state))
    ctx.add_init_script(INIT % (NOW_MS, "true", json.dumps(SESSION), json.dumps("dark" if dark else "light"), "false", json.dumps("x"), "false", "false", "false"))
    ctx.add_init_script(DESK)
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(BASE + "/settings/computer")
    page.wait_for_selector(wait, timeout=10000)
    page.wait_for_timeout(600)
    return ctx, page, errs

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    ctx, page, errs = open_page(b)
    check("This computer is in the list", page.locator(".pnav-row", has_text="This computer").count() == 1)
    page.get_by_role("switch", name="Ask if you want to keep going").click()
    page.wait_for_timeout(200)
    check("check turns on and saves", page.evaluate("window.__flow.check") is True)
    page.locator("[aria-label='Ask after'] button", has_text="15 min").click()
    check("check length saves", page.evaluate("window.__flow.checkMinutes") == 15)
    page.locator(".seg button", has_text="Every app").click()
    check("Every app saves", page.evaluate("window.__flow.apps") == "all")
    page.mouse.move(0, 0); page.wait_for_timeout(600); page.screenshot(path=f"{OUT}/this_computer_1280.png", full_page=True)
    page.locator(".btn", has_text="Show it now").click()
    check("Show it now previews", page.evaluate("window.__preview") == 1)
    page.locator(".chip-x").first.click()
    check("an app comes back", page.evaluate("window.__flow.hidden") == [])
    check("no page errors", not errs, str(errs))
    ctx.close()
    ctx, page, errs = open_page(b, strict={"enabled": True, "method": "cooldown", "cooldownMinutes": 15, "unlockMinutes": 15}, dark=True)
    check("locked: the timer can't be turned off", page.get_by_role("switch", name="Show the timer").is_disabled())
    page.screenshot(path=f"{OUT}/this_computer_locked_dark.png", full_page=True)
    ctx.close()
    # A window dragged narrow shows the phone layout: the page is there too, not an empty one.
    ctx, page, errs = open_page(b, width=700, wait=".set-card")
    check("narrow window: the page opens", "Flow timer" in page.locator(".main").inner_text() and not errs, str(errs))
    page.screenshot(path=f"{OUT}/this_computer_700.png")
    ctx.close()
    b.close()
sys.exit(1 if fails else 0)

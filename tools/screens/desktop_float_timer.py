"""Settings › Float timer on a computer: browsers (account settings) and Windows apps (stubbed bridge)."""
import copy, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
from shoot import FX, NOW_MS, SESSION, INIT, BASE, handle
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
fails = []
def check(n, ok):
    print(("PASS " if ok else "FAIL ") + n)
    if not ok: fails.append(n)
DESK = """window.__flow = { timer: true, apps: 'all', check: false, checkMinutes: 30, hidden: ['eldenring.exe'], time: 'left', format: 'clock' }; window.__preview = 0;
window.GatekeeperDesktop = { setSession() {}, info() { return JSON.stringify({ tracking: true }) }, setPaused() {},
  getFlow() { return JSON.stringify(window.__flow) }, setFlow(j) { Object.assign(window.__flow, JSON.parse(j)); return JSON.stringify(window.__flow) }, previewTimer() { window.__preview++ } };"""
def open_page(b, dark=False, pc=True, strict=None, ft=None):
    state = {k: copy.deepcopy(FX[k]) for k in ("devices", "categories", "block_sets", "phone_profiles")}
    s = dict(FX["settings"], appearance={"theme": "dark" if dark else "light", "accent": "purple"})
    if ft is not None: s["tracking"] = dict(s.get("tracking") or {}, floatTimer=ft)
    if strict: s["strict"] = strict
    state["settings"] = [s]
    state["usage_events"] = FX["events"]
    ctx = b.new_context(viewport={"width": 1440, "height": 900}, timezone_id="Asia/Calcutta", device_scale_factor=2)
    ctx.route(re.compile(r"https://.*supabase\.co/.*"), handle(state))
    ctx.add_init_script(INIT % (NOW_MS, "true", json.dumps(SESSION), json.dumps("dark" if dark else "light"), "false", json.dumps("x"), "false", "false", "false"))
    if pc: ctx.add_init_script(DESK)
    page = ctx.new_page()
    global patches
    patches = []
    page.on("request", lambda r: patches.append(json.loads(r.post_data or "{}")) if r.method == "PATCH" and "/settings" in r.url else None)
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(BASE + "/settings/timer")
    page.wait_for_selector("#set-timer .fm", timeout=10000)
    page.wait_for_timeout(800)
    return ctx, page, errs, state
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    ctx, page, errs, state = open_page(b, ft={"hidden": ["reddit.com"]})
    check("Float timer is in the list", page.locator(".pnav-row", has_text="Float timer").count() == 1)
    check("This computer no longer has the timer", page.locator("#set-computer").inner_text().find("Float timer") < 0)
    page.locator("#set-timer").screenshot(path=f"{OUT}/settings-light.png")
    page.locator(".fp-corner.tl").click(); page.wait_for_timeout(400)
    saved = (patches[-1] if patches else {}).get("tracking", {}).get("floatTimer", {})
    check("a corner of the preview moves it (saved to the account)", saved.get("corner") == "tl")
    page.get_by_role("radio", name="Only Reels").click(); page.wait_for_timeout(300)
    check("Counts: Only Reels saved", patches[-1]["tracking"]["floatTimer"].get("counts") == "limit")
    check("hidden site kept", patches[-1]["tracking"]["floatTimer"].get("hidden") == ["reddit.com"])
    page.get_by_role("radio", name="8m 42s").first.click(); page.get_by_role("radio", name="Large").click(); page.wait_for_timeout(300)
    page.locator("#set-timer").screenshot(path=f"{OUT}/settings-light-changed.png")
    page.get_by_role("button", name="Show it now").click()
    check("Show it now asks the Windows app", page.evaluate("window.__preview") == 1)
    check("no page errors", not errs)
    ctx.close()
    ctx, page, errs, state = open_page(b, dark=True, pc=False)
    check("in a browser: no Windows apps row", page.locator("#set-timer").inner_text().find("In Windows apps") < 0)
    page.locator("#set-timer").screenshot(path=f"{OUT}/settings-dark-browser.png")
    ctx.close()
    b.close()
print("FAILS:", fails)

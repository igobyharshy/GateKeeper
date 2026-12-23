"""The PC health card in the sidebar: a browser without the extension, the extension answering, the Windows app paused.

Usage: python3 desktop_health.py OUTDIR   (preview server on :4173, fixture.json)
"""
import copy, json, os, re, sys
from playwright.sync_api import sync_playwright
from shoot import FX, NOW_MS, SESSION, INIT, BASE, handle

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/health"
os.makedirs(OUT, exist_ok=True)
fails = []
def check(n, ok, extra=""):
    print(("PASS " if ok else "FAIL ") + n + (f" ({extra})" if extra and not ok else ""))
    if not ok: fails.append(n)

EXT = "window.addEventListener('message', (e) => { if (e.data && e.data.type === 'gatekeeper:extension-ping') window.postMessage({ type: 'gatekeeper:extension-here' }, location.origin) });"
DESK = "window.__resumed = false; window.GatekeeperDesktop = { setSession() {}, info() { return JSON.stringify({ tracking: !window.__paused, error: null }) }, setPaused(on) { window.__paused = on; window.__resumed = !on } }; window.__paused = true;"

def open_page(b, width=1280, extra=""):
    state = {k: copy.deepcopy(FX[k]) for k in ("devices", "categories", "block_sets", "phone_profiles")}
    state["settings"] = [dict(FX["settings"], appearance={"theme": "light", "accent": "purple"})]
    state["usage_events"] = FX["events"]
    ctx = b.new_context(viewport={"width": width, "height": 900}, timezone_id="Asia/Calcutta")
    ctx.route(re.compile(r"https://.*supabase\.co/.*"), handle(state))
    ctx.add_init_script(INIT % (NOW_MS, "true", json.dumps(SESSION), json.dumps("light"), "false", json.dumps("x"), "false", "false", "false"))
    if extra: ctx.add_init_script(extra)
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(BASE + "/blocking")
    page.wait_for_selector(".side", timeout=10000)
    return ctx, page, errs

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    ctx, page, errs = open_page(b)
    page.wait_for_timeout(1000)
    check("nothing while the extension may still answer", page.locator(".side-health").count() == 0)
    page.wait_for_timeout(2600)
    check("no extension: the card says so", "Add Gatekeeper to this browser" in page.locator(".side").inner_text())
    page.screenshot(path=f"{OUT}/no_extension_1280.png")
    page.locator(".side-health .btn", has_text="Not now").click()
    check("Not now puts it away", page.locator(".side-health").count() == 0)
    page.reload(); page.wait_for_timeout(3600)
    check("still away after a reload", page.locator(".side-health").count() == 0)
    check("no page errors", not errs, str(errs))
    ctx.close()
    ctx, page, errs = open_page(b, width=1000)
    page.wait_for_timeout(3600)
    check("rail: one item with the action", page.locator(".sh-rail:visible").count() == 1)
    page.screenshot(path=f"{OUT}/no_extension_1000.png")
    ctx.close()
    ctx, page, errs = open_page(b, extra=EXT)
    page.wait_for_timeout(3600)
    check("extension answers: no card", page.locator(".side-health").count() == 0)
    ctx.close()
    ctx, page, errs = open_page(b, extra=DESK)
    page.wait_for_timeout(1500)
    check("Windows app paused: the card says so", "Tracking is paused" in page.locator(".side").inner_text())
    page.screenshot(path=f"{OUT}/paused_1280.png")
    page.locator(".side-health .btn", has_text="Resume").click()
    page.wait_for_timeout(300)
    check("Resume resumes and the card goes", page.evaluate("window.__resumed") and page.locator(".side-health").count() == 0)
    check("no page errors", not errs, str(errs))
    ctx.close()
    b.close()
sys.exit(1 if fails else 0)

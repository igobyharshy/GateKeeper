"""Profile editor › Schedule and limits on a PC: the Limits block (opens, Reels and posts, allow-only) shows without a phone; Wi-Fi only with one.

Usage: python3 desktop_limits.py OUTDIR   (preview server on :4173, fixture.json)
"""
import copy, json, os, re, sys
from playwright.sync_api import sync_playwright
from shoot import FX, NOW_MS, SESSION, INIT, BASE, handle

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/limits"
os.makedirs(OUT, exist_ok=True)
fails = []
def check(n, ok, extra=""):
    print(("PASS " if ok else "FAIL ") + n + (f" ({extra})" if extra and not ok else ""))
    if not ok: fails.append(n)
P1 = FX["block_sets"][0]["id"]

def open_page(b, phones=True, dark=False):
    state = {k: copy.deepcopy(FX[k]) for k in ("devices", "categories", "block_sets", "phone_profiles")}
    if not phones: state["devices"] = [d for d in state["devices"] if d.get("kind") != "android"]
    state["settings"] = [dict(FX["settings"], protection={**(FX["settings"].get("protection") or {}), "pause": False}, appearance={"theme": "dark" if dark else "light", "accent": "purple"})]
    state["usage_events"] = FX["events"]
    ctx = b.new_context(viewport={"width": 1280, "height": 1000}, timezone_id="Asia/Calcutta")
    ctx.route(re.compile(r"https://.*supabase\.co/.*"), handle(state))
    ctx.add_init_script(INIT % (NOW_MS, "true", json.dumps(SESSION), json.dumps("dark" if dark else "light"), "false", json.dumps("x"), "false", "false", "false"))
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(BASE + f"/blocking/browser/{P1}")
    page.wait_for_selector(".split-detail.prof .pane-head", timeout=10000)
    page.locator(".pnav-row", has_text="Schedule and limits").click()
    page.wait_for_timeout(600)
    return ctx, page, errs

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    ctx, page, errs = open_page(b, phones=False)
    body = page.locator("main").inner_text()
    check("Limits shows without a phone", page.locator(".fm-lab h3").all_inner_texts() == ["Days", "Hours", "Daily allowance", "Opens", "Reels and posts", "Everything else"], body[:400])
    check("no 'On phones' heading", page.locator('.t-ts', has_text='On phones').count() == 0)
    check("allow-only names sites too", "Only allow this profile\u2019s apps and sites" in body)
    check("Wi-Fi hidden without a phone", "Wi-Fi" not in body)
    page.mouse.move(0, 0); page.screenshot(path=f"{OUT}/limits_no_phone.png", full_page=True)
    check("no page errors", not errs, str(errs))
    ctx.close()
    ctx, page, errs = open_page(b, phones=True, dark=True)
    check("Wi-Fi with a phone", "Wi-Fi" in page.locator(".fm").inner_text())
    page.mouse.move(0, 0); page.screenshot(path=f"{OUT}/limits_dark.png", full_page=True)
    ctx.close()
    b.close()
sys.exit(1 if fails else 0)

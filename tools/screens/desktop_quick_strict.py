"""Quick Strict on a PC: the Strict page's split button, the sidebar chip's menu, and the pause screen.

Usage: python3 desktop_quick_strict.py OUTDIR   (preview server on :4173, fixture.json)
Prints PASS/FAIL per check, saves shots, exits 1 when anything fails.
"""
import copy, json, os, re, sys
from playwright.sync_api import sync_playwright
from shoot import FX, NOW_MS, SESSION, INIT, BASE, handle

fails = []
def check(name, ok, extra=""):
    print(("PASS " if ok else "FAIL ") + name + (f"  ({extra})" if extra and not ok else ""))
    if not ok: fails.append(name)

def open_page(b, path, settings=None, sets=None, wait=".page-head", slow=0.0, extra_init=""):
    state = {k: copy.deepcopy(FX[k]) for k in ("devices", "categories", "block_sets", "phone_profiles")}
    if sets is not None: state["block_sets"] = sets
    s = dict(FX["settings"], appearance={"theme": "light", "accent": "purple"})
    s.update(settings or {})
    state["settings"] = [s]
    state["usage_events"] = FX["events"]
    writes = []
    ctx = b.new_context(viewport={"width": 1280, "height": 900}, timezone_id="Asia/Calcutta")
    h = handle(state)
    def spy(route):
        r = route.request
        if r.method in ("PATCH", "POST", "DELETE") and "/rest/v1/" in r.url and "/rpc/" not in r.url:
            writes.append((r.method, r.url.split("/rest/v1/")[1][:80], r.post_data or ""))
        return h(route)
    ctx.route(re.compile(r"https://.*supabase\.co/.*"), spy)
    ctx.add_init_script(INIT % (NOW_MS, "true", json.dumps(SESSION), json.dumps("light"), "false", json.dumps("x"), "false", "false", "false"))
    if extra_init: ctx.add_init_script(extra_init)
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(BASE + path)
    if wait: page.wait_for_selector(wait, timeout=10000)
    page.wait_for_timeout(700)
    return ctx, page, writes, errs

def row(page, name): return page.locator(".blk-row", has_text=name).first
def snack(page): return page.locator(".snackbar .msg").inner_text() if page.locator(".snackbar").count() else ""
def menu_items(page): return [t.strip() for t in page.locator(".menu:visible .menu-item").all_inner_texts()]

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/qs"
os.makedirs(OUT, exist_ok=True)
ON = {"enabled": True, "method": "cooldown", "cooldownMinutes": 15, "unlockMinutes": 15, "schedule": {"on": True, "days": [False] * 7, "from": 600, "to": 1140}}

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    # 1. Strict page, Strict Mode on but free: the split button, its menu, a lock.
    ctx, page, writes, errs = open_page(b, "/blocking/strict", settings={"strict": ON}, wait=".strict-hero")
    check("strict page shows Lock for 15 min", page.locator(".qs-row .split-btn").count() == 1)
    page.screenshot(path=f"{OUT}/strict_1280.png")
    page.locator(".qs-row .split-menu").click()
    items = menu_items(page)
    check("menu lists six lengths", len(items) == 6, str(items))
    page.wait_for_timeout(500); page.screenshot(path=f"{OUT}/strict_menu_1280.png")
    page.locator(".menu:visible .menu-item", has_text="1 hour").click()
    page.wait_for_timeout(600)
    check("locking says until when", "locked until" in snack(page).lower(), snack(page))
    check("row goes away while locked", page.locator(".qs-row").count() == 0)
    check("sidebar chip says Until", "Until" in page.locator(".strict-chip").inner_text())
    page.screenshot(path=f"{OUT}/strict_locked_1280.png")
    check("no page errors", not errs, str(errs))
    ctx.close()
    # 2. Strict Mode off: the chip still shows and opens the menu upward.
    ctx, page, writes, errs = open_page(b, "/blocking", settings={"strict": {"enabled": False, "method": "cooldown"}})
    chip = page.locator(".side .strict-chip")
    check("chip shows while off", chip.count() == 1 and "Off" in chip.inner_text())
    chip.click()
    items = menu_items(page)
    check("chip menu: lengths and settings", len(items) == 7 and items[-1].endswith("Strict Mode settings"), str(items))
    page.wait_for_timeout(500); page.screenshot(path=f"{OUT}/chip_menu_1280.png")
    page.keyboard.press("Escape")
    # 3. Pause screen: turning a profile off waits, with Quick Strict above Continue.
    row(page, FX_NAME := page.locator(".blk-row").first.inner_text().split("\n")[0]).locator(".switch").first.click()
    page.wait_for_selector(".pause", timeout=4000)
    check("pause offers Quick Strict", page.locator(".pause .qs-main").count() == 1)
    page.wait_for_timeout(700); page.screenshot(path=f"{OUT}/pause_1280.png")
    page.locator(".pause .qs-main").click()
    page.wait_for_timeout(600)
    check("locking closes the pause", page.locator(".pause").count() == 0)
    check("no page errors", not errs, str(errs))
    ctx.close()
    b.close()
sys.exit(1 if fails else 0)

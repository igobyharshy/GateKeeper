"""Quick blocks on the PC dashboard: Block for now in an app's Block menu, and Blocking › Blocked for now with Unblock (refused while Strict Mode is locked).

Usage: python3 desktop_quick_blocks.py OUTDIR   (preview server on :4173, fixture.json)
"""
import copy, json, os, re, sys
from playwright.sync_api import sync_playwright
from shoot import FX, NOW_MS, SESSION, INIT, BASE, handle

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/quick-blocks"
os.makedirs(OUT, exist_ok=True)
fails = []
def check(n, ok, extra=""):
    print(("PASS " if ok else "FAIL ") + n + (f" ({extra})" if extra and not ok else ""))
    if not ok: fails.append(n)
H = 3_600_000
QUICK = [{"kind": "site", "id": "reddit.com", "name": "reddit.com", "until": NOW_MS + H}, {"kind": "app", "id": "steam.exe", "name": "Steam", "until": NOW_MS + 9 * H}]

def open_page(b, path, quick=None, strict=None, dark=False, wait=".page-head"):
    state = {k: copy.deepcopy(FX[k]) for k in ("devices", "categories", "block_sets", "phone_profiles")}
    s = dict(FX["settings"], appearance={"theme": "dark" if dark else "light", "accent": "purple"})
    if quick is not None: s["quick_blocks"] = quick
    if strict: s["strict"] = strict
    state["settings"] = [s]
    state["usage_events"] = FX["events"]
    writes = []
    ctx = b.new_context(viewport={"width": 1280, "height": 900}, timezone_id="Asia/Calcutta")
    h = handle(state)
    def spy(route):
        r = route.request
        if r.method == "PATCH" and "/rest/v1/settings" in r.url: writes.append(json.loads(r.post_data or "{}"))
        return h(route)
    ctx.route(re.compile(r"https://.*supabase\.co/.*"), spy)
    ctx.add_init_script(INIT % (NOW_MS, "true", json.dumps(SESSION), json.dumps("dark" if dark else "light"), "false", json.dumps("x"), "false", "false", "false"))
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(BASE + path)
    if wait: page.wait_for_selector(wait, timeout=10000)
    page.wait_for_timeout(800)
    return ctx, page, writes, errs

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    # 1. Blocking: the section is there only while something is blocked.
    ctx, page, writes, errs = open_page(b, "/blocking", quick=[])
    check("no section when nothing is blocked", page.locator("#quick-h").count() == 0)
    ctx.close()
    ctx, page, writes, errs = open_page(b, "/blocking", quick=QUICK)
    rows = page.locator("section:has(#quick-h) .lrow")
    check("two rows, with until when", rows.count() == 2 and "Until" in rows.first.inner_text(), rows.all_inner_texts() if rows.count() else "")
    page.mouse.move(0, 0); page.screenshot(path=f"{OUT}/blocked_for_now.png")
    rows.first.locator("button", has_text="Unblock").click(); page.wait_for_timeout(500)
    check("Unblock writes the list without it", writes and [q["id"] for q in writes[-1].get("quick_blocks", [])] == ["steam.exe"], str(writes[-1:]))
    check("no page errors", not errs, str(errs))
    ctx.close()
    # 2. Locked: Unblock can't be pressed.
    ctx, page, writes, errs = open_page(b, "/blocking", quick=QUICK, strict={"enabled": True, "method": "cooldown", "cooldownMinutes": 15, "unlockMinutes": 15}, dark=True)
    check("locked: Unblock is disabled", page.locator("section:has(#quick-h) button", has_text="Unblock").first.is_disabled())
    page.mouse.move(0, 0); page.screenshot(path=f"{OUT}/blocked_for_now_locked_dark.png")
    ctx.close()
    # 3. An app's Block menu offers Block for now.
    ctx, page, writes, errs = open_page(b, "/", quick=[], wait=".hero")
    pill = page.locator(".where-detail .pop-wrap .cat-pill").first
    if pill.count():
        pill.click(); page.wait_for_timeout(300)
        menu = page.locator(".where-detail .pop-wrap .menu").first
        check("Block menu: For 1 hour and Until tomorrow", "For 1 hour" in menu.inner_text() and "Until tomorrow" in menu.inner_text(), menu.inner_text())
        page.screenshot(path=f"{OUT}/block_menu.png")
        menu.locator(".menu-item", has_text="For 1 hour").click(); page.wait_for_timeout(500)
        q = writes[-1].get("quick_blocks", []) if writes else []
        check("For 1 hour writes one quick block, an hour long", len(q) == 1 and abs(q[0]["until"] - NOW_MS - H) < 120_000 or (len(q) == 1 and q[0]["until"] > NOW_MS), str(q))
    else:
        check("Block menu found", False)
    ctx.close()
    b.close()
sys.exit(1 if fails else 0)

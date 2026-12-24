"""Computers: the keyboard and right-click (web/src/ui/Desk.tsx, ui/Menu.tsx): find box, page keys, list arrows, menus.

Usage: python3 desktop_keys.py OUTDIR   (preview server on :4173, fixture.json). Prints PASS/FAIL, exits 1 when anything fails.
"""
import json, os, re, sys
from playwright.sync_api import sync_playwright
import shoot as S

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/keys"
os.makedirs(OUT, exist_ok=True)
fails = []

def check(name, ok, extra=""):
    print(("PASS " if ok else "FAIL ") + name + (f"  ({extra})" if extra and not ok else ""))
    if not ok: fails.append(name)

def open_page(b, path, width=1280):
    state = {k: S.FX[k] for k in ("devices", "categories", "block_sets", "phone_profiles")}
    state["settings"] = [dict(S.FX["settings"], appearance={"theme": "light", "accent": "purple"})]
    state["usage_events"] = S.FX["events"]
    ctx = b.new_context(viewport={"width": width, "height": 820}, timezone_id="Asia/Calcutta")
    ctx.route(re.compile(r"https://.*supabase\.co/.*"), S.handle(state))
    ctx.add_init_script(S.INIT % (S.NOW_MS, "true", json.dumps(S.SESSION), json.dumps("light"), "false", json.dumps("x"), "false", "false", "false"))
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(S.BASE + path)
    page.wait_for_selector(".pg-body", timeout=10000)
    page.wait_for_timeout(900)
    return ctx, page, errs

path = lambda page: page.evaluate("location.pathname")
focus = lambda page: page.evaluate("document.activeElement.className + '|' + document.activeElement.innerText.slice(0, 40)")

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    ctx, page, errs = open_page(b, "/")

    # 1. The find box: opens with Ctrl+K or its button, walks with the arrows, Enter goes, Esc closes and gives focus back.
    page.keyboard.press("Control+k")
    check("Ctrl+K opens Find", page.locator(".jump").count() == 1)
    check("typing goes in the box", page.evaluate("document.activeElement.tagName") == "INPUT")
    check("before typing: pages and profiles", page.locator(".jump-group").all_inner_texts() == ["Pages", "Profiles"], str(page.locator(".jump-group").all_inner_texts()))
    page.screenshot(path=f"{OUT}/find.png")
    page.keyboard.type("you")
    page.wait_for_timeout(900)
    page.screenshot(path=f"{OUT}/find_you.png")
    check("finds the profile and the app", "YouTube rabbit holes" in page.locator(".jump-list").inner_text() and "youtube.com" in page.locator(".jump-list").inner_text(), page.locator(".jump-list").inner_text()[:200])
    page.keyboard.press("Escape")
    check("Esc closes it", page.locator(".jump").count() == 0)
    page.keyboard.press("Control+k"); page.keyboard.type("appea"); page.wait_for_timeout(100); page.keyboard.press("Enter"); page.wait_for_timeout(300)
    check("a setting opens", path(page) == "/settings/appearance", path(page))
    page.keyboard.press("Control+k"); page.keyboard.type("nov 12"); page.wait_for_timeout(100); page.keyboard.press("Enter"); page.wait_for_timeout(300)
    check("a date opens that day", path(page) == "/day/2026-11-12", path(page))
    page.locator(".side-jump").click()
    check("the box in the sidebar opens it too", page.locator(".jump").count() == 1)
    page.mouse.click(5, 815)
    check("a click outside closes it", page.locator(".jump").count() == 0)

    # 2. Page keys, period keys, and single letters that stay out of the way while you type.
    page.keyboard.press("Alt+2"); page.wait_for_timeout(300)
    check("Alt+2 is Blocking", path(page) == "/blocking", path(page))
    page.keyboard.press("n"); page.wait_for_timeout(500)
    check("N starts a profile", path(page) == "/blocking/browser/new", path(page))
    page.keyboard.type("dwm")
    check("letters in a box are letters", path(page) == "/blocking/browser/new" and page.locator(".title-input").input_value() == "dwm", page.locator(".title-input").input_value())
    page.locator(".page-head h1").click()
    page.keyboard.press("Alt+1"); page.wait_for_timeout(600)
    for k, to in (("w", "/week"), ("m", "/month"), ("d", "/"), ("ArrowLeft", "/day/2026-11-29"), ("t", "/")):
        page.keyboard.press(k); page.wait_for_timeout(300)
        check(f"{k} on the dashboard", path(page) == to, path(page))
    page.keyboard.press("?")
    check("? lists the shortcuts", page.locator(".dialog.keys").count() == 1)
    page.wait_for_timeout(300); page.screenshot(path=f"{OUT}/keys.png")
    page.keyboard.press("Escape"); page.wait_for_timeout(200)
    check("and Esc closes them", page.locator(".dialog.keys").count() == 0)
    check("no page errors", not errs, "; ".join(errs[:2]))
    ctx.close()

    # 3. Lists: ↑ ↓ walk the rows; right-click opens the row's own menu at the pointer; the menu walks too.
    ctx, page, errs = open_page(b, "/settings/general")
    page.locator(".pnav-row.on").focus()
    page.keyboard.press("ArrowDown"); page.wait_for_timeout(300)
    check("↓ in a section list opens the next one", path(page) == "/categories" or "Categories" in focus(page), f"{path(page)} {focus(page)}")
    page.goto(S.BASE + "/blocking"); page.wait_for_timeout(1200)
    row = page.locator(".blk-row").first
    row.focus(); page.keyboard.press("ArrowDown")
    check("↓ on Blocking moves to the next row", "Anime" in focus(page), focus(page))
    box = row.bounding_box()
    page.mouse.click(box["x"] + 60, box["y"] + 20, button="right"); page.wait_for_timeout(150)
    menu = page.locator(".menu:not([hidden])")
    check("right-click opens the row's menu", menu.count() == 1 and "Duplicate" in menu.inner_text())
    m = menu.bounding_box()
    check("at the pointer", abs(m["x"] - (box["x"] + 60)) < 2 and abs(m["y"] - (box["y"] + 20)) < 2, str(m))
    page.screenshot(path=f"{OUT}/context.png")
    page.keyboard.press("ArrowDown"); page.keyboard.press("ArrowDown")
    check("↓ walks the menu", "Archive" in focus(page), focus(page))
    page.keyboard.press("Escape"); page.wait_for_timeout(100)
    check("Esc closes the menu and stays here", page.locator(".menu:not([hidden])").count() == 0 and path(page) == "/blocking")
    check("no page errors", not errs, "; ".join(errs[:2]))
    ctx.close()

    # 4. The folded sidebar says its names in tooltips.
    ctx, page, errs = open_page(b, "/", 1000)
    page.locator(".nav-item").nth(1).hover(); page.wait_for_timeout(500)
    check("folded sidebar: a tooltip names the page", page.locator(".tooltip").count() == 1 and page.locator(".tooltip").inner_text() == "Blocking")
    page.screenshot(path=f"{OUT}/rail.png")
    ctx.close()
    b.close()

print(f"\n{'ALL PASS' if not fails else str(len(fails)) + ' failed'}")
sys.exit(1 if fails else 0)

"""Desktop sweep, Dashboard: real interaction on the desktop layout (fake Supabase, synthetic account).

Usage: python3 desktop_dash_flows.py OUTDIR   (preview server on :4173, fixture.json)
Prints PASS/FAIL per check and saves a few shots of the states it reaches.
"""
import json, os, re, sys
from playwright.sync_api import sync_playwright
import shoot as S
from shoot import FX, NOW_MS, SESSION, INIT, BASE, handle

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/flows"
os.makedirs(OUT, exist_ok=True)
fails = []

def check(name, ok, extra=""):
    print(("PASS " if ok else "FAIL ") + name + (f"  ({extra})" if extra else ""))
    if not ok: fails.append(name)

def open_page(b, path, width=1280, height=900, dark=False):
    state = {k: FX[k] for k in ("devices", "categories", "block_sets", "phone_profiles")}
    state["settings"] = [dict(FX["settings"], appearance={"theme": "dark" if dark else "light", "accent": "purple"})]
    state["usage_events"] = FX["events"]
    writes = []
    ctx = b.new_context(viewport={"width": width, "height": height}, timezone_id="Asia/Calcutta")
    h = handle(state)
    def spy(route):
        r = route.request
        if r.method in ("PATCH", "POST") and "/rest/v1/" in r.url: writes.append((r.method, r.url.split("/rest/v1/")[1][:60], r.post_data))
        return h(route)
    ctx.route(re.compile(r"https://.*supabase\.co/.*"), spy)
    ctx.add_init_script(INIT % (NOW_MS, "true", json.dumps(SESSION), json.dumps("light"), "false", json.dumps("x"), "false", "false", "false"))
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(BASE + path)
    page.wait_for_selector(".hero", timeout=10000)
    page.wait_for_timeout(800)
    return ctx, page, writes, errs

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")

    # 1. The app pane: usual line, tiles, history card; bars hover and click.
    ctx, page, writes, errs = open_page(b, "/")
    pane = page.locator(".where-detail .apd-pane")
    check("pane shows the usual weekday", pane.locator(".pane-usual").count() == 1, pane.locator(".pane-usual").first.inner_text() if pane.locator(".pane-usual").count() else "")
    check("pane shows three tiles", pane.locator(".apd-tile").count() == 3)
    check("pane has 7 days / 30 days / Pattern", pane.locator(".pane-chart .seg button").all_inner_texts() == ["7 days", "30 days", "Pattern"])
    bars = pane.locator(".apd-bars.seven .apd-bar")
    check("seven bars", bars.count() == 7)
    bars.nth(2).hover(); page.wait_for_timeout(150)
    check("hovering a bar shows its day", pane.locator(".apd-pop").count() == 1, pane.locator(".apd-pop").inner_text() if pane.locator(".apd-pop").count() else "")
    page.screenshot(path=f"{OUT}/pane-bar-hover.png", clip={"x": 700, "y": 500, "width": 580, "height": 520})
    pane.locator(".pane-chart .seg button", has_text="30 days").click(); page.wait_for_timeout(150)
    check("30 days shows 30 bars", pane.locator(".apd-bars.thirty .apd-bar").count() == 30)
    pane.locator(".pane-chart .seg button", has_text="Pattern").click(); page.wait_for_timeout(150)
    check("Pattern shows 24 hours", pane.locator(".apd-hours > i").count() == 24, pane.locator(".apd-pattern-line").inner_text())
    pane.locator(".pane-chart .seg button", has_text="7 days").click(); page.wait_for_timeout(100)
    bars.nth(5).click(); page.wait_for_timeout(600)
    check("clicking a bar opens that day", "/day/2026-11-29" in page.url, page.url)
    check("no page errors (pane)", not errs, "; ".join(errs[:2]))
    ctx.close()

    # 2. Category: in place, no dialog, no Save; auto-saves; Back and Esc return.
    ctx, page, writes, errs = open_page(b, "/")
    pane = page.locator(".where-detail .apd-pane")
    chip = pane.locator(".apd-pill")
    check("category chip has no coloured word", "color" not in (chip.locator(".apd-worth").get_attribute("style") or ""))
    chip.click(); page.wait_for_timeout(200)
    check("category step opens in the pane (no dialog)", page.locator('[role="dialog"]').count() == 0 and pane.locator(".pane-step").count() == 1)
    check("step heading has focus", page.evaluate("document.activeElement?.tagName") == "H3")
    check("no Save button anywhere", page.get_by_role("button", name=re.compile("^Save$")).count() == 0)
    page.screenshot(path=f"{OUT}/pane-category.png", clip={"x": 700, "y": 520, "width": 580, "height": 380})
    page.keyboard.press("Escape"); page.wait_for_timeout(200)
    check("Esc returns to the app", pane.locator(".pane-step").count() == 0 and pane.locator(".apd-tile").count() == 3)
    check("focus back on the category chip", page.evaluate("document.activeElement?.classList.contains('apd-pill')"))
    chip.click(); page.wait_for_timeout(150)
    n0 = len(writes)
    rows = pane.locator(".pick-row:not(.sel)")
    target = rows.nth(0).locator(".pick-name").inner_text()
    rows.nth(0).click(); page.wait_for_timeout(800)
    check("picking a category saves at once", len(writes) > n0, f"{len(writes) - n0} writes")
    snack = page.locator(".snackbar, .snack").all_inner_texts()
    check("toast names the move", any(target in t for t in snack), str(snack))
    check("back on the app after the move", pane.locator(".pane-step").count() == 0)
    chip.click(); page.wait_for_timeout(150)
    # Just the categories: no new category, no rating here; the full editor is one link away.
    check("the picker is just the categories", pane.locator(".pick-row", has_text="New category").count() == 0 and pane.locator(".worth-steps").count() == 0 and pane.locator("input").count() == 0)
    pane.locator(".pick-row", has_text="Edit categories").click(); page.wait_for_timeout(400)
    check("Edit categories opens Categories", page.url.endswith("/categories"), page.url)
    ctx.close()

    # 3. Keyboard and the Today chip.
    ctx, page, writes, errs = open_page(b, "/week")
    page.locator("body").click(position={"x": 5, "y": 5})
    page.keyboard.press("ArrowLeft"); page.wait_for_timeout(600)
    check("← goes to the 7 days before", re.search(r"/week/2026-11-23$", page.url) is not None, page.url)
    chip = page.locator(".now-chip")
    check("the jump-back chip says Today", chip.inner_text() == "Today" and chip.get_attribute("aria-label") == "Today: the last 7 days")
    page.keyboard.press("ArrowRight"); page.wait_for_timeout(600)
    check("→ comes back", page.url.endswith("/week"), page.url)
    page.keyboard.press("ArrowLeft"); page.wait_for_timeout(400); page.keyboard.press("t"); page.wait_for_timeout(600)
    check("T goes to today", page.url.endswith("/week"), page.url)
    ctx.close()

    # 4. Zoom to now, and the device dropdown (busiest first, share bars).
    ctx, page, writes, errs = open_page(b, "/")
    z = page.locator(".tl2-zoom .zfit")
    check("zoom-to-now button shows on computers", z.is_visible() and z.get_attribute("aria-label") == "Zoom to now")
    z.click(); page.wait_for_timeout(500)
    check("after it, the button says Show the whole day", z.get_attribute("aria-label") == "Show the whole day")
    z.click(); page.wait_for_timeout(500)
    check("and back again", z.get_attribute("aria-label") == "Zoom to now")
    page.locator(".page-head .menu-btn").click(); page.wait_for_timeout(150)
    items = page.locator(".menu .dev-item")
    times = items.locator(".t-num").all_inner_texts()
    check("device menu: All devices first, then busiest first", items.nth(0).inner_text().startswith("All devices") and len(items.locator(".pick-bar").all()) == items.count() - 1, str(times))
    page.screenshot(path=f"{OUT}/device-menu.png", clip={"x": 880, "y": 0, "width": 400, "height": 300})
    page.keyboard.press("Escape")
    ctx.close()

    # 5. Narrow window: the rail, and the pane next to the list.
    ctx, page, writes, errs = open_page(b, "/", width=900)
    side = page.locator(".side").bounding_box()
    check("900 px: navigation rail", side["width"] <= 96, str(side["width"]))
    lst, det = page.locator(".where-list").bounding_box(), page.locator(".where-detail").bounding_box()
    check("900 px: the pane is beside the list", abs(lst["y"] - det["y"]) < 4 and det["x"] > lst["x"], f"list {lst['x']},{lst['y']} pane {det['x']},{det['y']}")
    check("900 px: the date line is one line", page.locator(".page-head .title > .t-bm").bounding_box()["height"] < 30, str(page.locator(".page-head .title > .t-bm").bounding_box()["height"]))
    ctx.close()
    b.close()

print(f"\n{len(fails)} failed" + (": " + ", ".join(fails) if fails else ""))

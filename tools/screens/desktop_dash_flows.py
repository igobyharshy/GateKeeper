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

    # 1. The app pane: facts, the chart with an axis and an average; columns hover, focus and click.
    ctx, page, writes, errs = open_page(b, "/")
    pane = page.locator(".where-pane")
    facts = pane.locator(".facts dt").all_inner_texts()
    check("the facts say today, the share, a usual Monday, sessions and hours", len(facts) == 6 and "Mondays by now" in facts, str(facts))
    check("the chart offers 7 days / 30 days / By hour", pane.locator(".where-chart .seg button").all_inner_texts() == ["7 days", "30 days", "By hour"])
    bars = pane.locator(".cols .bin")
    check("seven columns, on an axis from 0, with the average named", bars.count() == 7 and pane.locator(".cols-y span").first.inner_text() == "0" and "Average" in pane.locator(".cols-end").inner_text(), pane.locator(".cols-end").inner_text().replace("\n", " "))
    bars.nth(2).hover(); page.wait_for_timeout(150)
    check("pointing at a column shows its day", page.locator(".col-card").count() == 1, page.locator(".col-card").inner_text().replace("\n", " ") if page.locator(".col-card").count() else "")
    page.screenshot(path=f"{OUT}/pane-bar-hover.png")
    page.mouse.move(5, 5)
    bars.nth(6).focus(); page.keyboard.press("ArrowLeft"); page.wait_for_timeout(100)
    check("← in the chart moves to the day before, not the page", bars.nth(5).evaluate("e => e === document.activeElement") and page.url.endswith(":4173/"), page.url)
    pane.locator(".where-chart .seg button", has_text="30 days").click(); page.wait_for_timeout(150)
    check("30 days shows 30 columns", pane.locator(".cols .bin").count() == 30)
    page.locator(".where-list .wl-row").nth(3).click(); page.wait_for_timeout(250)
    check("the next app keeps the 30 days", page.locator(".where-pane .cols .bin").count() == 30)
    pane.locator(".where-chart .seg button", has_text="By hour").click(); page.wait_for_timeout(150)
    check("By hour shows 24 hours", pane.locator(".cols .bin").count() == 24)
    pane.locator(".where-chart .seg button", has_text="7 days").click(); page.wait_for_timeout(100)
    bars.nth(5).click(); page.wait_for_timeout(600)
    check("clicking a column opens that day", "/day/2026-11-29" in page.url, page.url)
    check("no page errors (pane)", not errs, "; ".join(errs[:2]))
    ctx.close()

    # 2. Category: a menu, no Save; it saves at once; Esc puts focus back.
    ctx, page, writes, errs = open_page(b, "/")
    btn = page.locator(".where-pane .cat-btn")
    btn.click(); page.wait_for_timeout(200)
    menu = page.locator(".where-pane .menu:not([hidden])")
    check("the category opens as a menu, its own one ticked", menu.count() == 1 and menu.locator('[aria-checked="true"]').count() == 1)
    check("no Save button anywhere", page.get_by_role("button", name=re.compile("^Save$")).count() == 0)
    page.screenshot(path=f"{OUT}/pane-category.png")
    page.keyboard.press("Escape"); page.wait_for_timeout(150)
    check("Esc closes it, focus back on the button", menu.count() == 0 and page.evaluate("document.activeElement?.classList.contains('cat-btn')"))
    btn.click(); page.wait_for_timeout(150)
    n0 = len(writes)
    pick = menu.locator('[role="menuitemradio"][aria-checked="false"]').nth(0)
    target = pick.inner_text().strip()
    pick.click(); page.wait_for_timeout(800)
    check("picking a category saves at once", len(writes) > n0, f"{len(writes) - n0} writes")
    snack = page.locator(".snackbar, .snack").all_inner_texts()
    check("toast names the move", any(target in t for t in snack), str(snack))
    page.locator(".where-pane .cat-btn").click(); page.wait_for_timeout(150)
    menu.locator(".menu-item", has_text="Edit categories").click(); page.wait_for_timeout(400)
    check("Edit categories opens Categories", page.url.endswith("/categories"), page.url)
    ctx.close()

    # 2b. The list: every app, right-click, search, blocked; the window doesn't scroll as a page.
    ctx, page, writes, errs = open_page(b, "/", width=1440)
    rows = page.locator(".where-list .wl-row")
    n = rows.count()
    check("the whole list, no \u201cmore\u201d", n > 12 and page.locator(".where-list .wl-more").count() == 0, str(n))
    check("one window: the page itself doesn't scroll", page.locator(".pg-body").evaluate("e => e.scrollHeight <= e.clientHeight + 1"))
    rows.nth(2).click(button="right"); page.wait_for_timeout(250)
    ctxm = page.locator(".row-ctx .menu:not([hidden])")
    check("right-click on an app opens its menu", ctxm.count() == 1 and "Add to a profile" in ctxm.inner_text() and "For 1 hour" in ctxm.inner_text())
    page.keyboard.press("Escape"); page.wait_for_timeout(100)
    page.locator("body").click(position={"x": 5, "y": 300})
    page.keyboard.press("/"); page.keyboard.type("tube"); page.wait_for_timeout(250)
    check("/ searches", rows.count() == 2, str(rows.all_inner_texts()))
    page.keyboard.press("ArrowDown"); page.wait_for_timeout(100)
    check("↓ goes from the box into the list", page.evaluate("document.activeElement?.classList.contains('wl-row')"))
    page.locator(".where-find input").focus(); page.keyboard.press("Escape"); page.wait_for_timeout(200)
    check("Esc clears the search", rows.count() == n, str(rows.count()))
    page.locator(".where-bar .seg button", has_text="Blocked").click(); page.wait_for_timeout(300)
    check("Blocked says so when nothing was", "Nothing was blocked" in page.locator(".where-rows").inner_text())
    ctx.close()

    # 2c. The timeline: + − 0, drag to look closer, double-click for the whole day.
    ctx, page, writes, errs = open_page(b, "/", width=1440)
    span = lambda: page.locator(".zthumb").evaluate("e => parseFloat(e.style.width)")
    page.locator("body").click(position={"x": 5, "y": 300})
    w0 = span()
    page.keyboard.press("+"); page.wait_for_timeout(150); w1 = span()
    page.keyboard.press("-"); page.wait_for_timeout(150); w2 = span()
    check("+ and − zoom the timeline", w1 < w0 * 0.6 and w2 > w1, f"{w0:.1f} {w1:.1f} {w2:.1f}")
    page.keyboard.press("0"); page.wait_for_timeout(450)
    check("0 shows the whole day", abs(span() - w0) < 0.1)
    box = page.locator(".tl2-axis .ticks").bounding_box(); y = page.locator(".tl2-lane .track").first.bounding_box()["y"] + 14
    page.mouse.move(box["x"] + 200, y); page.mouse.down(); page.mouse.move(box["x"] + 320, y, steps=5); page.mouse.up(); page.wait_for_timeout(500)
    check("dragging across it looks closer at that stretch", span() < w0 * 0.2, f"{span():.1f}")
    check("and picks nothing", page.locator(".where-list .wl-row.on").first.inner_text().startswith("Visual Studio Code"))
    page.mouse.dblclick(box["x"] + 8, page.locator(".tl2-lane .track").nth(1).bounding_box()["y"] + 6); page.wait_for_timeout(500)
    check("double-click shows the whole day again", abs(span() - w0) < 0.1, f"{span():.1f}")
    ctx.close()

    # 2d. A week and a month: every way to draw them, kept for the next visit.
    ctx, page, writes, errs = open_page(b, "/week", width=1440)
    draws = page.locator(".dash-chart > .where-h > .seg").first.locator("button")
    check("a week: hour by hour, days, weeks", draws.all_inner_texts() == ["Hour by hour", "Days", "Weeks"], str(draws.all_inner_texts()))
    draws.nth(1).click(); page.wait_for_timeout(200)
    check("Days: seven columns", page.locator(".cols.big .bin").count() == 7)
    page.locator(".where-list .wl-row").nth(1).hover(); page.wait_for_timeout(200)
    check("pointing at an app keeps only its part of each column in colour", page.locator(".cols.big .bin").nth(0).locator("i:not(.dim)").count() <= 1 and page.locator(".cols.big i.dim").count() > 7)
    draws.nth(2).click(); page.wait_for_timeout(300)
    check("Weeks: a table with a head", page.locator(".plist-row.head").count() == 1 and page.locator(".plist-row:not(.head)").count() == 7)
    page.reload(); page.wait_for_selector(".hero-num"); page.wait_for_timeout(500)
    try: page.wait_for_selector(".plist-row.head", timeout=8000)
    except Exception: pass
    check("the way you picked is still picked", page.locator(".plist-row.head").count() == 1)
    page.goto(BASE + "/month"); page.wait_for_selector(".cols.big .bin"); page.wait_for_timeout(300)
    check("a month: a column a day", page.locator(".cols.big .bin").count() == 30)
    page.locator(".hero-legend .cell", has_text="Bad").click(); page.wait_for_timeout(250)
    check("picking a rating filters the list and the chart", page.locator(".where-find .filter-chip").inner_text().strip() == "Bad" and page.locator(".cols.big i.dim").count() > 30)
    check("no page errors (week, month)", not errs, "; ".join(errs[:2]))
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
    z, whole = page.locator('.tl2-zoom [aria-label="Zoom to now"]'), page.locator('.tl2-zoom [aria-label="Whole day"]')
    check("Zoom to now and Whole day are both there", z.is_visible() and whole.is_visible() and whole.is_disabled())
    z.click(); page.wait_for_timeout(500)
    check("at now, only Whole day is live", z.is_disabled() and whole.is_enabled())
    whole.click(); page.wait_for_timeout(500)
    check("and back again", z.is_enabled() and whole.is_disabled())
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

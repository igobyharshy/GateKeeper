"""Desktop sweep, Settings: real interaction on the desktop layout (fake Supabase, synthetic data).

Usage: python3 desktop_settings_flows.py OUTDIR   (preview server on :4173, fixture.json)
Prints PASS/FAIL per check, saves a few shots, exits 1 when anything fails.
"""
import copy, json, os, re, sys
from playwright.sync_api import sync_playwright
import shoot as S

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/set-flows"
os.makedirs(OUT, exist_ok=True)
fails = []
CAT = S.FX["categories"][0]["id"]

def check(name, ok, extra=""):
    print(("PASS " if ok else "FAIL ") + name + (f"  ({extra})" if extra and not ok else ""))
    if not ok: fails.append(name)

def open_page(b, path, width=1280, settings=None, fail_settings=False, dark=False):
    state = {k: copy.deepcopy(S.FX[k]) for k in ("devices", "categories", "block_sets", "phone_profiles")}
    st = dict(S.FX["settings"], appearance={"theme": "dark" if dark else "light", "accent": "purple"})
    st.update(settings or {})
    state["settings"] = [st]
    state["usage_events"] = S.FX["events"]
    writes = []
    ctx = b.new_context(viewport={"width": width, "height": 900}, timezone_id="Asia/Calcutta")
    base = S.handle(state)
    def h(route):
        req = route.request
        m = re.search(r"/rest/v1/(\w+)", req.url)
        if m and req.method in ("PATCH", "POST", "DELETE") and m.group(1) != "rpc":
            writes.append((req.method, m.group(1), req.post_data or ""))
            if fail_settings and m.group(1) == "settings":
                return route.fulfill(status=503, content_type="application/json", headers={"Access-Control-Allow-Origin": "*"}, body=json.dumps({"message": "Failed to fetch"}))
        return base(route)
    ctx.route(re.compile(r"https://.*supabase\.co/.*"), h)
    ctx.add_init_script(S.INIT % (S.NOW_MS, "true", json.dumps(S.SESSION), json.dumps("dark" if dark else "light"), "false", json.dumps("x"), "false", "false", "false"))
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(S.BASE + path)
    page.wait_for_selector(".page-head", timeout=10000)
    page.wait_for_timeout(900)
    return ctx, page, writes, errs

def snack(page): return page.locator(".snackbar").inner_text() if page.locator(".snackbar").count() else ""
def wrote(writes, table, needle=""): return any(t == table and needle in body for _, t, body in writes)
def saves(page): return page.locator("button", has_text=re.compile(r"^\s*Save\s*$")).count()

BG = {"tracking": {"background": [{"app": "code.exe", "name": "Code", "when": "visible"}]}}

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")

    # 1. The section list: the phone's groups and lines, one active row, Your day by default.
    ctx, page, writes, errs = open_page(b, "/settings")
    nav = page.locator(".set-pnav")
    text = nav.inner_text()
    check("groups as on the phone", all(g in text for g in ["Tracking and blocking", "Devices and partners", "You"]), text[:200])
    check("Your day, not General", "Your day" in text and "General" not in text)
    check("every section is on the page", all(page.locator(f"#set-{i}").count() == 1 for i in ["general", "tracking", "blocking", "devices", "notifications", "appearance", "account"]))
    check("Your day open by default", page.locator(".set-pnav [aria-current=true]").inner_text().startswith("Your day"))
    hs = [r.bounding_box()["height"] for r in nav.locator(".pnav-row").all()]
    check("nav rows ≥ 32 px", min(hs) >= 32, str(hs))
    check("filled icon on the active app nav item", page.locator(".sidebar .on svg, nav .on svg").count() > 0)
    page.locator(".set-pnav .pnav-row", has_text="Notifications").click()
    page.wait_for_timeout(900)
    top = lambda i: page.evaluate("(i) => document.getElementById('set-' + i).getBoundingClientRect().top - document.querySelector('.set-desk .pane-body').getBoundingClientRect().top", i)
    seen = lambda i: -2 <= top(i) < 700
    current = lambda: page.locator(".set-pnav [aria-current=true]").inner_text().strip()
    check("row click goes to the section", "/settings/notifications" in page.url and seen("notifications"), str(top("notifications")))
    page.locator(".set-pnav .pnav-row", has_text="Account").click(); page.wait_for_timeout(900)
    check("the last section is marked though it can't reach the top", current() == "Account" and seen("account"), current())
    page.locator(".set-desk .pane-body").hover(); page.mouse.wheel(0, -5000); page.wait_for_timeout(400)
    check("scrolling moves the mark", current() == "Your day", current())
    page.locator(".set-pnav .pnav-row", has_text="Account").click(); page.wait_for_timeout(900)
    check("clicking the section you're at the address of goes there again", seen("account"), str(top("account")))
    # Keyboard: Tab reaches the rows; Enter opens one.
    page.locator(".set-pnav .pnav-row").first.focus()
    page.keyboard.press("Tab"); page.keyboard.press("Enter"); page.wait_for_timeout(300)
    check("keyboard: Tab + Enter opens the next section", "/categories" in page.url, page.url)
    page.goto(S.BASE + "/settings/general"); page.wait_for_timeout(700)
    # Day start: the PC's time field, saves at once.
    page.locator("#set-general input[type=time]").fill("05:30"); page.wait_for_timeout(400)
    check("day start saves at once", wrote(writes, "settings", '"day_start_minute":330'), str(writes[-2:]))
    check("no Save buttons (Your day)", saves(page) == 0)
    check("no page errors (1)", not errs, str(errs[:2]))
    page.screenshot(path=f"{OUT}/your-day.png")
    ctx.close()

    # 2. Devices: one opens in place; name saves as you type; Remove asks first; stale in the error colour.
    ctx, page, writes, errs = open_page(b, "/settings/devices")
    body = page.locator(".set-body")
    check("stale device in the error colour", page.locator(".dev-row .c-error", has_text="Not synced for").count() == 1)
    row = page.locator(".dev-row", has_text="Pixel 9a")
    row.click(); page.wait_for_timeout(300)
    check("click opens it in place", row.get_attribute("aria-expanded") == "true" and page.locator(".dev-edit").count() == 1)
    check("no pop-up for editing", page.locator(".scrim").count() == 0)
    f = page.locator(".dev-edit input").first
    f.fill("Pixel 9a work"); page.wait_for_timeout(900)
    check("name saves as you type (no Save)", wrote(writes, "devices", '"name":"Pixel 9a work"') and saves(page) == 0, str(writes[-2:]))
    page.locator(".dev-edit button", has_text="Remove device").click(); page.wait_for_timeout(300)
    dlg = page.locator("[role=alertdialog], [role=dialog]").last
    check("Remove asks first (phone words)", "Remove Pixel 9a" in dlg.inner_text() and "can’t be undone" in dlg.inner_text(), dlg.inner_text()[:120])
    page.keyboard.press("Escape"); page.wait_for_timeout(300)
    check("Esc closes the question, nothing removed", page.locator(".scrim").count() == 0 and not wrote(writes, "devices", "") or not any(m == "DELETE" for m, _, _ in writes))
    page.locator(".dev-edit button", has_text="Remove device").click(); page.wait_for_timeout(300)
    page.locator(".confirm-scrim button", has_text=re.compile(r"^\s*Remove\s*$")).click(); page.wait_for_timeout(700)
    check("Remove deletes after the question", any(m == "DELETE" and t == "devices" for m, t, _ in writes))
    check("removed toast", "Device removed" in snack(page), snack(page))
    # A browser on a computer: Runs on.
    page.locator(".dev-row", has_text="Vivaldi").first.click(); page.wait_for_timeout(300)
    check("browser has Runs on + help", "Runs on" in page.locator(".dev-edit").inner_text() and "counted twice" in page.locator(".dev-edit").inner_text())
    page.screenshot(path=f"{OUT}/devices-open.png")
    check("download cards are links", page.locator(".downloads a[download]").count() == 4)
    check("no page errors (2)", not errs, str(errs[:2]))
    ctx.close()

    # 3. Tracking: the phone's sections; Private tabs; PC apps with Undo.
    ctx, page, writes, errs = open_page(b, "/settings/tracking", settings=BG)
    t = page.locator(".set-body").inner_text()
    check("On phones / In browsers / On computers", all(w in t for w in ["On phones", "In browsers", "On computers"]))
    check("phone words", "Music and video while you’re in another app" in t and "Each reel, Short, video and post. Never messages." in t)
    page.get_by_role("switch", name="Private tabs").click(); page.wait_for_timeout(400)
    check("Private tabs saves", wrote(writes, "settings", '"privateTabs":true'), str(writes[-1:]))
    page.locator(".mini-seg button", has_text="Running").click(); page.wait_for_timeout(400)
    check("Running saves; line follows", wrote(writes, "settings", '"when":"running"') and page.locator(".bg-app [aria-checked=true]").inner_text() == "Running")
    page.locator("button[aria-label='Stop counting Code']").click(); page.wait_for_timeout(400)
    check("remove: phone toast with Undo", "Code stopped counting in the background" in snack(page) and "Undo" in snack(page), snack(page))
    page.locator(".snackbar button", has_text="Undo").click(); page.wait_for_timeout(500)
    check("Undo puts it back", page.locator(".bg-app", has_text="Code").count() == 1)
    page.locator("button", has_text="Add a PC app").click(); page.wait_for_timeout(500)
    check("Add a PC app opens the picker", page.locator("[role=dialog]").count() >= 1)
    page.keyboard.press("Escape"); page.wait_for_timeout(300)
    check("Esc closes the picker", page.locator("[role=dialog]").count() == 0)
    page.screenshot(path=f"{OUT}/tracking.png")
    check("no page errors (3)", not errs, str(errs[:2]))
    ctx.close()

    # 4. Notifications and Blocking: the phone's words.
    ctx, page, writes, errs = open_page(b, "/settings/notifications")
    t = page.locator(".set-body").inner_text()
    check("notification words", all(w in t for w in ["In the app", "Notification", "A partner asks you to unlock Strict Mode", "They’re waiting for your answer"]), t[:200])
    page.locator(".ask-line").first.locator("button", has_text="In the app").click(); page.wait_for_timeout(400)
    check("notification choice saves", wrote(writes, "settings", '"partnerBlocked":"app"'))
    page.locator(".set-pnav .pnav-row", has_text="Blocking").click(); page.wait_for_timeout(400)
    check("Blocking: Before changes", "Before changes" in page.locator(".set-body").inner_text())
    ctx.close()

    # 5. Account: name saves itself; Sign out asks first; Esc closes.
    ctx, page, writes, errs = open_page(b, "/settings/account")
    t = page.locator(".set-body").inner_text()
    check("account words", "Partners see this name" in t and "Signed in as" in t)
    f = page.locator("#set-account input")
    f.fill("Robin"); page.wait_for_timeout(900)
    check("name saves as you type", wrote(writes, "settings", '"display_name":"Robin"'))
    page.locator(".set-body button", has_text="Sign out").click(); page.wait_for_timeout(300)
    check("Sign out asks first", page.locator(".confirm-scrim", has_text="Sign out in this browser?").count() == 1)
    page.keyboard.press("Escape"); page.wait_for_timeout(300)
    check("Esc closes it, still signed in", page.locator(".confirm-scrim").count() == 0 and "/settings/account" in page.url)
    check("no Save buttons (Account)", saves(page) == 0)
    page.screenshot(path=f"{OUT}/account.png")
    ctx.close()

    # 6. A failed save: the phone's banner with Try again, nothing looks saved.
    ctx, page, writes, errs = open_page(b, "/settings/tracking", fail_settings=True)
    page.get_by_role("switch", name="Calls").click(); page.wait_for_timeout(600)
    err = page.locator(".set-body .set-error")
    check("save error banner", err.count() == 1 and "Couldn’t save" in err.inner_text() and "Try again" in err.inner_text(), err.inner_text() if err.count() else "")
    page.screenshot(path=f"{OUT}/save-error.png")
    ctx.close()

    # 7. Categories editor: no Save; changes save by themselves.
    ctx, page, writes, errs = open_page(b, f"/categories/{CAT}")
    check("no Save button (category)", saves(page) == 0)
    name = page.locator(".cat-ed .title-input")
    name.fill("Social"); page.wait_for_timeout(800)
    check("category name saves by itself", wrote(writes, "categories", '"name":"Social"'), str(writes[-2:]))
    check("no page errors (7)", not errs, str(errs[:2]))
    page.screenshot(path=f"{OUT}/category.png")
    ctx.close()
    ctx, page, writes, errs = open_page(b, "/categories/new")
    name = page.locator(".cat-ed .title-input")
    name.fill("Reading"); page.wait_for_timeout(900)
    check("new category exists once named", wrote(writes, "categories", '"name":"Reading"') and "/categories/new" not in page.url, page.url)
    check("editor stays open after creating", page.locator(".cat-ed .title-input").input_value() == "Reading")
    ctx.close()

    # 8. Every width: nothing overflows sideways.
    for w in (900, 1280, 1440, 1920):
        ctx, page, writes, errs = open_page(b, "/settings/devices", width=w)
        page.locator(".dev-row").first.click(); page.wait_for_timeout(200)
        check(f"opens at the section in the address at {w}", page.evaluate("(() => { const r = document.getElementById('set-devices').getBoundingClientRect(); return r.top > 0 && r.top < 420 })()"))
        sw = page.evaluate("document.documentElement.scrollWidth")
        check(f"no sideways scroll at {w}", sw <= w, str(sw))
        ctx.close()
    b.close()

print(f"\n{'ALL PASS' if not fails else str(len(fails)) + ' failed'}")
sys.exit(1 if fails else 0)

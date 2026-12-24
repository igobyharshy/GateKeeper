"""Desktop sweep, Blocking: real interaction on the desktop layout (fake Supabase, synthetic account).

Usage: python3 desktop_blocking_flows.py OUTDIR   (preview server on :4173, fixture.json)
Prints PASS/FAIL per check, saves a few shots, exits 1 when anything fails.
The pause is real time (10 s), so the whole run takes about a minute.
"""
import copy, json, os, re, sys
from playwright.sync_api import sync_playwright
from shoot import FX, NOW_MS, SESSION, INIT, BASE, handle

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/blk-flows"
os.makedirs(OUT, exist_ok=True)
fails = []
P1, P2 = FX["block_sets"][0]["id"], FX["block_sets"][1]["id"]
LOCKED = {"enabled": True, "method": "cooldown", "cooldownMinutes": 15, "unlockMinutes": 15}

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

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")

    # 1. The page: Strict card cells, row lines, adult rows, X.
    ctx, page, writes, errs = open_page(b, "/blocking")
    cells = page.locator(".strict-row .sr-dev")
    check("Strict card: one cell per device", cells.count() == 2, str(cells.all_inner_texts()))
    check("Strict card: shared words (On, Unlocked)", [page.locator(".strict-row .sr-state").nth(i).inner_text() for i in range(2)] == ["On", "Unlocked"])
    check("row line is profileLine", "23 rules · 30 min a day · Every day" in row(page, "YouTube rabbit holes").inner_text())
    check("adult content: three explained rows", page.locator(".adult-row").count() == 3 and "Porn and other adult sites" in page.locator(".adult-row").first.inner_text())
    check("hide tile says X", page.locator(".hide-tile .t-bl").all_inner_texts()[-1] == "X")
    check("no Save button", page.locator("button", has_text=re.compile(r"^Save$")).count() == 0)

    # 2. Turning off waits for the pause; the close button and Esc leave with nothing written.
    row(page, "YouTube rabbit holes").locator(".switch").click(); page.wait_for_timeout(300)
    check("switch off → the pause", page.locator(".pause").count() == 1)
    check("Continue starts disabled", page.locator(".pause-go").is_disabled())
    check("focus starts on the close button", page.evaluate("document.activeElement?.classList.contains('pause-x')"))
    page.screenshot(path=f"{OUT}/pause.png")
    page.keyboard.press("Escape"); page.wait_for_timeout(200)
    check("Esc closes the pause, nothing written", page.locator(".pause").count() == 0 and not [w for w in writes if w[0] == "PATCH"])
    row(page, "YouTube rabbit holes").locator(".switch").click(); page.wait_for_timeout(10600)
    page.locator(".pause-go").click(); page.wait_for_timeout(500)
    check("after 10 s Continue turns it off", any(w[0] == "PATCH" and '"enabled":false' in w[2] for w in writes), str(writes))
    check("toast says it's off, with Undo", snack(page) == "YouTube rabbit holes is off" and page.locator(".snackbar button", has_text="Undo").count() == 1, snack(page))
    page.locator(".snackbar button", has_text="Undo").click(); page.wait_for_timeout(400)
    check("Undo turns it back on", any(w[0] == "PATCH" and '"enabled":true' in w[2] for w in writes))
    writes.clear()
    row(page, "Anime on Pinterest").locator(".switch").click(); page.wait_for_timeout(400)
    check("turning on never waits", page.locator(".pause").count() == 0 and any('"enabled":true' in w[2] for w in writes))

    # 3. The row menu: Duplicate, Archive (pause only for a protecting profile), Delete (confirm + Archive instead).
    writes.clear()
    row(page, "Anime on Pinterest").locator(".pop-wrap .ibtn").click(); page.wait_for_timeout(150)
    items = menu_items(page)
    check("row menu: Duplicate, Archive, Export, Delete", items == ["Duplicate", "Archive", "Export", "Delete"] or items == ["Duplicate", "Archive", "Delete"], str(items))
    page.screenshot(path=f"{OUT}/row-menu.png", clip={"x": 760, "y": 180, "width": 520, "height": 330})
    page.locator(".menu:visible .menu-item", has_text="Duplicate").click(); page.wait_for_timeout(500)
    check("Duplicate makes an off copy", any(w[0] == "POST" and "Copy of Anime on Pinterest" in w[2] and '"enabled": false' in w[2].replace('":false', '": false') for w in writes), str(writes))
    check("Duplicate says so", "Made Copy of Anime on Pinterest" in snack(page), snack(page))
    page.keyboard.press("Escape")
    row(page, "YouTube rabbit holes").locator(".pop-wrap .ibtn").click(); page.wait_for_timeout(150)
    page.locator(".menu:visible .menu-item", has_text="Archive").click(); page.wait_for_timeout(300)
    check("archiving a protecting profile waits", page.locator(".pause").count() == 1 and "put this away" in page.locator(".pause-line").inner_text())
    page.locator(".pause-x").click(); page.wait_for_timeout(200)
    writes.clear()
    row(page, "Anime on Pinterest").locator(".pop-wrap .ibtn").click(); page.wait_for_timeout(150)
    page.locator(".menu:visible .menu-item", has_text="Delete").click(); page.wait_for_timeout(300)
    conf = page.locator(".confirm")
    check("Delete on an off profile asks first (no pause)", conf.count() == 1 and page.locator(".pause").count() == 0)
    check("confirm offers Archive instead", conf.locator("button", has_text="Archive instead").count() == 1)
    page.screenshot(path=f"{OUT}/delete-confirm.png")
    page.keyboard.press("Escape"); page.wait_for_timeout(200)
    check("Esc closes the confirm, nothing deleted", conf.count() == 0 and not [w for w in writes if w[0] == "DELETE"])
    row(page, "Anime on Pinterest").locator(".pop-wrap .ibtn").click(); page.wait_for_timeout(150)
    page.locator(".menu:visible .menu-item", has_text="Delete").click(); page.wait_for_timeout(200)
    page.locator(".confirm button.danger").click(); page.wait_for_timeout(500)
    check("Delete deletes, with Undo", any(w[0] == "DELETE" for w in writes) and "Deleted Anime on Pinterest" in snack(page), snack(page))

    # 4. Adult content off waits too.
    page.locator(".adult-row").first.locator(".switch").click(); page.wait_for_timeout(300)
    check("adult blocking off → the pause", page.locator(".pause").count() == 1 and page.locator(".pause-title").inner_text() == "Block adult sites")
    page.keyboard.press("Escape")

    # 5. Keyboard: Tab reaches a row and its menu; Enter opens the profile (which pauses first).
    page.locator(".page-head .btn", has_text="New profile").focus()
    order = []
    for _ in range(8):
        page.keyboard.press("Tab")
        order.append(page.evaluate("(document.activeElement.getAttribute('aria-label') || document.activeElement.textContent || '').trim().slice(0, 40)"))
    check("Tab order: menu, Strict card, row, switch, row menu", any(o.startswith("Strict Mode") for o in order) and "YouTube rabbit holes" in order and "More for YouTube rabbit holes" in order, str(order))
    row(page, "YouTube rabbit holes").focus(); page.keyboard.press("Enter"); page.wait_for_timeout(500)
    check("Enter opens the profile, behind the pause", f"/blocking/browser/{P1}" in page.url and page.locator(".pause").count() == 1)
    page.locator(".pause-x").click(); page.wait_for_timeout(500)
    check("Close goes back to Blocking", page.url.endswith("/blocking"), page.url)
    check("no page errors (page)", not errs, str(errs))
    ctx.close()

    # 6. Archived profiles: a folded group at the end; Restore in the menu.
    sets = copy.deepcopy(FX["block_sets"])
    sets[1]["config"]["archived"] = {"at": NOW_MS - 86400000, "wasOn": False}
    ctx, page, writes, errs = open_page(b, "/blocking", sets=sets)
    head = page.locator(".blk-arch-head")
    check("archived group, folded, with its count", head.count() == 1 and head.get_attribute("aria-expanded") == "false" and "1" in head.inner_text())
    check("archived profile isn't among the active ones", page.locator(".rows").first.locator(".blk-row", has_text="Anime on Pinterest").count() == 0)
    y0 = page.locator("#profiles-h").bounding_box()["y"]
    head.click(); page.wait_for_timeout(200)
    check("opens in place (nothing above moves)", page.locator("#profiles-h").bounding_box()["y"] == y0 and row(page, "Anime on Pinterest").is_visible())
    check("archived row says Archived", "1 rule · Archived" in row(page, "Anime on Pinterest").inner_text())
    row(page, "Anime on Pinterest").locator(".pop-wrap .ibtn").click(); page.wait_for_timeout(150)
    check("archived menu: Restore, Export, Delete", menu_items(page) in (["Restore", "Export", "Delete"], ["Restore", "Delete"]), str(menu_items(page)))
    page.screenshot(path=f"{OUT}/archived.png")
    page.locator(".menu:visible .menu-item", has_text="Restore").click(); page.wait_for_timeout(400)
    check("Restore writes and says so", any(w[0] == "PATCH" and "archived" not in w[2] for w in writes) and "Restored" in snack(page), snack(page))
    ctx.close()

    # 7. Strict Mode locked: nothing loosens, the lock says why, no pause anywhere.
    ctx, page, writes, errs = open_page(b, "/blocking", settings={"strict": LOCKED})
    yt = row(page, "YouTube rabbit holes")
    check("locked: on switch disabled, with the lock", yt.locator(".switch").is_disabled() and yt.locator(".end .icon").count() >= 1)
    yt.locator(".pop-wrap .ibtn").click(); page.wait_for_timeout(150)
    dis = {t.strip(): page.locator(".menu:visible .menu-item", has_text=t.strip()).first.is_disabled() for t in menu_items(page)}
    check("locked: Archive and Delete disabled, Duplicate works", dis.get("Archive") and dis.get("Delete") and not dis.get("Duplicate"), str(dis))
    page.keyboard.press("Escape")
    check("locked: adult rows say Strict Mode keeps this on", page.locator(".adult-row", has_text="Strict Mode keeps this on").count() == 3)
    check("locked: Strict card says Locked", "Locked" in page.locator(".strict-row").inner_text())
    page.screenshot(path=f"{OUT}/locked.png")
    page.goto(BASE + f"/blocking/browser/{P1}"); page.wait_for_selector(".split-detail.prof .pane-head", timeout=8000); page.wait_for_timeout(400)
    check("locked: the editor opens without the pause (Strict decides)", page.locator(".pause").count() == 0)
    ctx.close()

    # 8. The pause turned off in Settings: changes happen right away.
    ctx, page, writes, errs = open_page(b, "/blocking", settings={"protection": {"method": "none", "pause": False}})
    row(page, "YouTube rabbit holes").locator(".switch").click(); page.wait_for_timeout(400)
    check("pause off: switch off at once, Undo offered", page.locator(".pause").count() == 0 and any('"enabled":false' in w[2] for w in writes) and "Undo" in page.locator(".snackbar").inner_text())
    ctx.close()

    # 9. The editor: the pause on open, then the header line, Archive, a Delete that works.
    ctx, page, writes, errs = open_page(b, f"/blocking/browser/{P1}", wait=".pause")
    check("editor: opening a protecting profile pauses", page.locator(".pause").count() == 1)
    page.wait_for_timeout(10300); page.locator(".pause-go").click(); page.wait_for_selector(".split-detail.prof .pane-head", timeout=5000); page.wait_for_timeout(300)
    check("editor: header line in the phone's words", page.locator(".split-detail.prof .pane-sub").inner_text() == "30 min a day · Every day", page.locator(".split-detail.prof .pane-sub").inner_text())
    page.locator(".split-detail.prof .pane-actions .pop-wrap .ibtn").click(); page.wait_for_timeout(150)
    check("editor menu: Archive, Export, Delete", menu_items(page) in (["Archive", "Export", "Delete"], ["Archive", "Delete"]), str(menu_items(page)))
    page.locator(".menu:visible .menu-item", has_text="Delete").click(); page.wait_for_timeout(300)
    check("editor: Delete asks (it did nothing before)", page.locator(".confirm").count() == 1 and "23 rules go too" in page.locator(".confirm").inner_text())
    page.locator(".confirm button.danger").click(); page.wait_for_timeout(600)
    check("editor: deleted, back on Blocking, with Undo", any(w[0] == "DELETE" for w in writes) and page.url.endswith("/blocking") and "Deleted YouTube rabbit holes" in snack(page), page.url + " " + snack(page))
    check("no page errors (editor)", not errs, str(errs))
    ctx.close()

    # 10. A profile made a minute ago is still being set up: no pause.
    sets = copy.deepcopy(FX["block_sets"])
    sets[0]["created_at"] = "2026-11-30T15:59:00Z"
    ctx, page, writes, errs = open_page(b, f"/blocking/browser/{P1}", sets=sets, wait=None)
    page.wait_for_timeout(1200)
    check("editor: a new profile opens straight away", page.locator(".pause").count() == 0 and page.locator(".split-detail.prof .pane-head").count() == 1)
    ctx.close()

    # 11. New profile: a draft until the first rule, then made on; the open part stays.
    ctx, page, writes, errs = open_page(b, "/blocking/browser/new", wait=".split-detail.prof .pane-head")
    check("new: nothing made on open", not [w for w in writes if w[0] == "POST"])
    check("new: the name is selected, ready to type", page.evaluate("document.activeElement?.classList.contains('title-input') && document.activeElement.selectionEnd - document.activeElement.selectionStart > 0"))
    check("new: no switch or menu yet", page.locator(".split-detail.prof .pane-head .switch").count() == 0 and page.locator(".split-detail.prof .pane-head .pop-wrap").count() == 0)
    page.keyboard.type("Evenings"); page.keyboard.press("Enter")
    page.locator(".pnav-row", has_text="Keywords").click(); page.wait_for_timeout(150)
    page.locator(".ppane input").first.fill("drama"); page.locator(".ppane input").first.press("Enter"); page.wait_for_timeout(900)
    posts = [w for w in writes if w[0] == "POST" and w[1].startswith("block_sets")]
    check("new: the first rule makes it, on, with its name", len(posts) == 1 and '"enabled":true' in posts[0][2].replace(" ", "") and "Evenings" in posts[0][2], str(posts))
    check("new: the address becomes the profile's", re.search(r"/blocking/browser/[0-9a-f-]{36}$", page.url) is not None, page.url)
    check("new: Keywords stays open", page.locator(".pnav-row.on").inner_text().startswith("Keywords"))
    page.screenshot(path=f"{OUT}/new-made.png")
    check("no page errors (new)", not errs, str(errs))
    ctx.close()

    # 12. Hide distractions: the page title.
    ctx, page, writes, errs = open_page(b, "/blocking/hide/twitter")
    check("hide page: 'Hide on X'", page.locator(".pane-head h2").inner_text() == "Hide on X")
    ctx.close()

    # 13. Strict Mode page: words, Lock now, the locked fold, Turn on waiting for a PIN.
    ctx, page, writes, errs = open_page(b, "/blocking/strict", settings={"strict": {**LOCKED, "unlockedUntil": NOW_MS + 12 * 60000}})
    check("unlocked: 'Unlocked' (the phone's word), Locks again in …", page.locator(".strict-hero .t-tl").inner_text() == "Unlocked" and "Locks again in" in page.locator(".strict-hero").inner_text())
    check("unlocked: Turn off and Lock now", page.locator(".strict-act button", has_text="Lock now").count() == 1 and page.locator(".strict-act button", has_text="Turn off").count() == 1)
    check("the phone's list: When it's on, you can't", "When it\u2019s on, you can\u2019t" in page.locator(".fm").inner_text() and "Change these settings" in page.locator(".strict-list").inner_text())
    ctx.close()
    ctx, page, writes, errs = open_page(b, "/blocking/strict", settings={"strict": LOCKED})
    check("locked: how you unlock in one line", "15 min cooldown to unlock" in page.locator(".fm").inner_text() and page.locator(".radio-row").count() == 0)
    check("locked: device list says Locked", "Locked" in page.locator(".ptab").first.inner_text())
    page.screenshot(path=f"{OUT}/strict-locked.png")
    ctx.close()
    ctx, page, writes, errs = open_page(b, "/blocking/strict", settings={"strict": {"enabled": False, "method": "pin", "hasPin": False}})
    btn = page.locator(".strict-act button", has_text="Turn on")
    check("off + PIN not chosen: Turn on waits, and says why", btn.is_disabled() and "Choose a PIN first" in page.locator(".strict-act").inner_text())
    check("no page errors (strict)", not errs, str(errs))
    ctx.close()

    # 14. Loading: the page keeps its shape and never claims "Nothing blocked yet" (an observer records every frame's DOM).
    REC = """
    window.__seen = { skel: false, empty: false };
    new MutationObserver(() => {
      if (document.querySelector('.skel-list')) window.__seen.skel = true;
      if (document.body && document.body.innerText.includes('Nothing blocked yet')) window.__seen.empty = true;
    }).observe(document, { childList: true, subtree: true });
    """
    ctx, page, writes, errs = open_page(b, "/blocking", extra_init=REC)
    seen = page.evaluate("window.__seen")
    check("loading: skeleton rows first, never the empty state", seen["skel"] and not seen["empty"], str(seen))
    ctx.close()
    # 15. Pointer targets: every control in the page area is at least 32 × 32 px.
    # Rows of a list touch each other across the whole pane, so 28 px high is enough for them.
    # The answer area counts (a ::before may reach past the drawn shape, as on the phone): probe 16 px around the centre.
    SMALL = """[...document.querySelectorAll('.main button, .main [role=switch], .main [role=link], .main a, .main input')]
      .filter((e) => e.offsetParent && !e.closest('.menu[hidden]') && !e.disabled && !(e.matches('.tick-row, .rule-line') && e.offsetHeight >= 28)).map((e) => [e, e.getBoundingClientRect()])
      .filter(([e, r]) => {
        if (r.top < 0 || r.bottom > innerHeight) return false
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2
        const hit = (x, y) => { const t = document.elementFromPoint(x, y); return !!t && (t === e || e.contains(t)) }
        const tall = r.height >= 32 || (hit(cx, cy - 15.5) && hit(cx, cy + 15.5))
        const wide = r.width >= 32 || e.matches('input') || (hit(cx - 15.5, cy) && hit(cx + 15.5, cy))
        return !(tall && wide)
      })
      .map(([e, r]) => (e.getAttribute('aria-label') || e.textContent || e.className).trim().slice(0, 30) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height))"""
    for path in ["/blocking", "/blocking/strict", "/blocking/browser/new", "/blocking/hide/youtube"]:
        ctx, page, writes, errs = open_page(b, path)
        small = page.evaluate(SMALL)
        check(f"32 px targets on {path}", not small, str(small[:6]))
        ctx.close()
    b.close()

print(f"\n{'ALL PASS' if not fails else str(len(fails)) + ' FAILED'}")
sys.exit(1 if fails else 0)

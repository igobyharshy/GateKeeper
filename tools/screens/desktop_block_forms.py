"""The desktop forms of Blocking: the hours bar, typed numbers, the rule list as a file list, tick boxes, Strict Mode's rows.

Usage: python3 desktop_block_forms.py OUTDIR   (preview server on :4173, fixture.json)
Prints PASS/FAIL per check, saves shots, exits 1 when anything fails.
"""
import copy, json, os, re, sys
from playwright.sync_api import sync_playwright
from shoot import FX, NOW_MS, SESSION, INIT, BASE, handle

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/forms"
os.makedirs(OUT, exist_ok=True)
fails = []
def check(name, ok, extra=""):
    print(("PASS " if ok else "FAIL ") + name + (f"  ({extra})" if extra and not ok else ""))
    if not ok: fails.append(name)

P1 = FX["block_sets"][0]["id"]

def open_page(b, path, strict=None, cfg=None, wait=".pane-head"):
    state = {k: copy.deepcopy(FX[k]) for k in ("devices", "categories", "block_sets", "phone_profiles")}
    state["block_sets"][0]["config"].update(cfg or {})
    s = dict(FX["settings"], protection={"method": "none", "pause": False}, appearance={"theme": "light", "accent": "purple"})
    if strict is not None: s["strict"] = strict
    state["settings"] = [s]; state["usage_events"] = FX["events"]
    writes = []
    ctx = b.new_context(viewport={"width": 1280, "height": 900}, timezone_id="Asia/Calcutta")
    h = handle(state)
    def spy(route):
        r = route.request
        path = r.url.split("/rest/v1/")[-1]
        if r.method in ("PATCH", "POST") and path.startswith(("block_sets", "settings", "rpc/strict_set")):
            writes.append((r.method, path[:60], r.post_data or ""))
            if r.method == "PATCH" and path.startswith("block_sets"): state["block_sets"][0].update(json.loads(r.post_data))
        return h(route)
    ctx.route(re.compile(r"https://.*supabase\.co/.*"), spy)
    ctx.add_init_script(INIT % (NOW_MS, "true", json.dumps(SESSION), json.dumps("light"), "false", json.dumps("x"), "false", "false", "false"))
    page = ctx.new_page(); errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(BASE + path); page.wait_for_selector(wait, timeout=10000); page.wait_for_timeout(600)
    return ctx, page, writes, errs

def last_config(writes):
    c = [json.loads(w[2])["config"] for w in writes if w[0] == "PATCH" and w[1].startswith("block_sets") and '"config"' in w[2]]
    return c[-1] if c else {}

def last_strict(writes):
    c = [json.loads(w[2])["p"] for w in writes if "strict_set" in w[1]]
    return c[-1] if c else {}

def part(page, t): page.locator(".pnav-row", has_text=t).click(); page.wait_for_timeout(300)
def tick(page): page.wait_for_timeout(500)

LOCKED = {"enabled": True, "method": "cooldown", "cooldownMinutes": 15, "unlockMinutes": 15}

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    # 1. Schedule: the bar, the days, typed numbers.
    ctx, page, writes, errs = open_page(b, f"/blocking/browser/{P1}", cfg={"from": 540, "to": 1080})
    part(page, "Schedule and limits")
    end = page.locator(".hb-end.to").bounding_box(); track = page.locator(".hb-track").bounding_box()
    hour = track["width"] / 24
    page.mouse.move(end["x"] + 8, end["y"] + 10); page.mouse.down(); page.mouse.move(end["x"] + 8 + hour * 2, end["y"] + 10, steps=6)
    check("dragging the end shows its time", page.locator(".hb-tip").count() == 1 and "8:00" in page.locator(".hb-tip").inner_text())
    page.screenshot(path=f"{OUT}/hours-drag.png")
    check("nothing is saved while dragging", not writes)
    page.mouse.up(); tick(page)
    check("letting go saves the new end", (last_config(writes).get("from"), last_config(writes).get("to")) == (540, 1200), str(last_config(writes).get("to")))
    bar = page.locator(".hb-track > b").first.bounding_box()
    page.mouse.move(bar["x"] + bar["width"] / 2, bar["y"] + 8); page.mouse.down(); page.mouse.move(bar["x"] + bar["width"] / 2 + hour * 6, bar["y"] + 8, steps=6); page.mouse.up(); tick(page)
    c = last_config(writes)
    check("dragging the middle moves the span past midnight", (c.get("from"), c.get("to")) == (900, 120), f"{c.get('from')} {c.get('to')}")
    check("a span past midnight says overnight, as two pieces", "overnight" in page.locator(".fm-row", has=page.locator("h3", has_text="Hours")).inner_text() and page.locator(".hb-track > b").count() == 2)
    top = page.locator(".fm-row", has_text="Daily allowance").bounding_box()["y"]
    page.locator(".hourspick .seg button", has_text="All day").click(); tick(page)
    check("All day saves, and the rows under it stay put", last_config(writes).get("from") == 0 and last_config(writes).get("to") == 0 and abs(page.locator(".fm-row", has_text="Daily allowance").bounding_box()["y"] - top) < 1)
    page.locator(".daypick button", has_text="Sun").click(); tick(page)
    check("a day turns off", last_config(writes).get("days", [True] * 7)[6] is False)
    n = page.locator(".fm-row", has_text="Daily allowance").locator(".stepper-in")
    n.fill("47"); n.press("Enter"); tick(page)
    check("a number can be typed", last_config(writes).get("allowanceMinutes") == 47, str(last_config(writes).get("allowanceMinutes")))
    n.click(); n.press("ArrowUp"); tick(page)
    check("↑ steps it", last_config(writes).get("allowanceMinutes") == 52, str(last_config(writes).get("allowanceMinutes")))
    page.locator(".fm-picks button", has_text="None").click(); tick(page)
    check("None: starts again at waits, in place", last_config(writes).get("allowanceMinutes") == 0 and page.get_by_label("Starts again at").is_disabled())
    check("no page errors (schedule)", not errs, str(errs)); ctx.close()

    # 2. Locked: only the stricter way, typed too.
    ctx, page, writes, errs = open_page(b, f"/blocking/browser/{P1}", strict=LOCKED, cfg={"from": 540, "to": 1080, "phone": {"opens": 5}})
    part(page, "Schedule and limits")
    n = page.locator(".fm-row", has=page.locator("h3", has_text="Opens")).locator(".stepper-in")
    n.fill("9"); n.press("Enter"); tick(page)
    check("locked: a limit can't be raised by typing", not writes and n.input_value() == "5", n.input_value())
    n.fill("0"); n.press("Enter"); tick(page)
    check("locked: nor cleared", not writes and n.input_value() == "5", n.input_value())
    n.fill("3"); n.press("Enter"); tick(page)
    check("locked: it can be lowered", last_config(writes).get("phone", {}).get("opens") == 3)
    check("locked: no handles on the hours, the days that are on stay on", page.locator(".hb-end").count() == 0 and page.locator(".daypick button").first.is_disabled())
    ctx.close()

    # 3. The rule list: walk, pick, remove, right-click.
    ctx, page, writes, errs = open_page(b, f"/blocking/browser/{P1}")
    part(page, "YouTube channels")
    total = page.locator(".rule-line").count()
    check("the bar says how many", page.locator(".rule-head .t-ls").inner_text() == f"{total} channels")
    page.locator(".rule-line").first.focus(); page.keyboard.press("ArrowDown")
    check("↓ goes to the next line", page.evaluate("document.activeElement === document.querySelectorAll('.rule-line')[1]"))
    page.keyboard.press("Delete"); tick(page)
    check("Delete removes it, with Undo", page.locator(".rule-line").count() == total - 1 and "Undo" in page.locator(".snackbar").inner_text())
    check("focus stays in the list", page.evaluate("!!document.activeElement?.classList.contains('rule-line')"))
    page.locator(".snackbar button", has_text="Undo").click(); tick(page)
    check("Undo puts it back", page.locator(".rule-line").count() == total)
    h = page.locator(".rule-head").bounding_box()
    page.locator(".rule-line").first.focus(); page.keyboard.press("Control+a"); page.wait_for_timeout(150)
    check("Ctrl+A picks them all", page.locator(".rule-head .t-ls").inner_text() == f"{total} selected")
    check("the bar keeps its place and height", page.locator(".rule-head").bounding_box() == h)
    page.screenshot(path=f"{OUT}/rules-picked.png")
    page.keyboard.press("Escape"); page.wait_for_timeout(150)
    page.locator(".rule-line").nth(2).click(button="right"); page.wait_for_timeout(200)
    items = [t.strip().split("\n")[0] for t in page.locator(".menu:visible .menu-item").all_inner_texts()]
    check("right-click: Edit, Move to…, Copy text, Remove", items == ["Edit", "Move to…", "Copy text", "Remove"], str(items))
    page.screenshot(path=f"{OUT}/rules-menu.png")
    page.locator(".menu:visible .menu-item", has_text="Move to…").click(); page.wait_for_timeout(300)
    check("Move to… opens the profiles for that rule", page.locator(".rule-head .t-ls").inner_text() == "1 selected" and page.locator(".rule-head .menu").count() == 1)
    page.screenshot(path=f"{OUT}/rules-move.png")
    check("no page errors (rules)", not errs, str(errs)); ctx.close()

    # 4. Hide on a site: tick boxes save at once.
    ctx, page, writes, errs = open_page(b, "/blocking/hide/youtube")
    page.locator(".tick-row", has_text="Hide mixes").click(); tick(page)
    check("a tick saves at once", any("settings" in w[1] and '"mixes":true' in w[2].replace(" ", "") for w in writes), str([w[2][:80] for w in writes]))
    check("every YouTube choice fits without scrolling", page.evaluate("(() => { const b = document.querySelector('.pane-body'); return b.scrollHeight <= b.clientHeight })()"))
    ctx.close()

    # 5. Strict Mode: the choice's setting sits on its row and moves nothing.
    ctx, page, writes, errs = open_page(b, "/blocking/strict", strict={"enabled": False, "method": "cooldown", "cooldownMinutes": 15, "typingWords": 30}, wait=".strict-hero")
    y = page.locator(".radio-row", has_text="A partner").bounding_box()["y"]
    page.locator(".radio-row [role=radio]").first.focus(); page.keyboard.press("ArrowDown"); page.keyboard.press("ArrowDown"); page.wait_for_timeout(300)
    check("↓ goes through the methods", page.locator(".radio-row.on .t-bl").inner_text() == "PIN")
    check("the rows stay where they are", abs(page.locator(".radio-row", has_text="A partner").bounding_box()["y"] - y) < 1)
    check("Turn on waits for a PIN and says so", page.locator(".strict-act button").is_disabled() and "Choose a PIN first" in page.locator(".strict-act").inner_text())
    page.locator(".radio-row", has_text="Typing test").locator("[role=radio]").click(); page.locator(".radio-end .select-btn").click(); page.wait_for_timeout(150)
    page.locator("[role=option]", has_text="50 words").click(); tick(page)
    check("the setting on the row saves", last_strict(writes).get("typingWords") == 50 and last_strict(writes).get("method") == "typing", str(last_strict(writes)))
    page.locator(".seg button", has_text="Only at certain hours").click(); tick(page)
    check("certain hours: days, times and the bar", page.locator(".daypick").count() == 1 and page.locator(".hoursbar").count() == 1)
    page.locator(".ptab").nth(1).click(); page.wait_for_timeout(300)
    check("a phone is a tab away", "Pixel" in page.locator(".strict-hero").inner_text())
    check("no page errors (strict)", not errs, str(errs)); ctx.close()
    b.close()
print(f"{len(fails)} failed")
sys.exit(1 if fails else 0)

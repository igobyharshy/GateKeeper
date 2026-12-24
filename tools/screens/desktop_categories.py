"""Categories on a computer: a category's pane, where it sits, the row's menu, Not sorted (fake Supabase, synthetic data).

Usage: python3 desktop_categories.py OUTDIR   (preview server on :4173, fixture.json)
Prints PASS/FAIL per check, saves a few shots, exits 1 when anything fails.
"""
import copy, json, os, re, sys
from playwright.sync_api import sync_playwright
import shoot as S

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/cat-desk"
os.makedirs(OUT, exist_ok=True)
fails = []
CATS = S.FX["categories"]
def cat(name): return next(c for c in CATS if c["name"] == name)

def check(name, ok, extra=""):
    print(("PASS " if ok else "FAIL ") + name + (f"  ({extra})" if extra and not ok else ""))
    if not ok: fails.append(name)

def open_page(b, path, width=1280, strict=None):
    state = {k: copy.deepcopy(S.FX[k]) for k in ("devices", "categories", "block_sets", "phone_profiles")}
    s = dict(S.FX["settings"], appearance={"theme": "light", "accent": "purple"})
    if strict: s["strict"] = strict
    state["settings"] = [s]
    state["usage_events"] = S.FX["events"]
    writes = []
    base = S.handle(state)
    def h(route):
        r = route.request
        m = re.search(r"/rest/v1/categories\?(?:.*&)?id=eq\.([\w-]+)", r.url)
        if "/rest/v1/categories" in r.url and r.method in ("PATCH", "POST", "DELETE"):
            writes.append((r.method, m.group(1) if m else "", r.post_data or ""))
            if m and r.method == "PATCH":
                for c in state["categories"]:
                    if c["id"] == m.group(1): c.update(json.loads(r.post_data))
            if m and r.method == "DELETE": state["categories"] = [c for c in state["categories"] if c["id"] != m.group(1)]
        return base(route)
    ctx = b.new_context(viewport={"width": width, "height": 900}, timezone_id="Asia/Calcutta")
    ctx.route(re.compile(r"https://.*supabase\.co/.*"), h)
    ctx.add_init_script(S.INIT % (S.NOW_MS, "true", json.dumps(S.SESSION), json.dumps("light"), "false", json.dumps("x"), "false", "false", "false"))
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(S.BASE + path)
    page.wait_for_selector(".pane-head", timeout=10000)
    page.wait_for_timeout(800)
    return ctx, page, writes, errs

def snack(page): return page.locator(".snackbar").inner_text() if page.locator(".snackbar").count() else ""

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    music, games = cat("Music"), cat("Games")

    ctx, page, writes, errs = open_page(b, f"/categories/{music['id']}")
    check("the title says where Categories is", page.locator(".crumbs").inner_text().split() == ["Settings", "Categories"], page.locator(".crumbs").inner_text())
    check("the name is edited in the pane's head", page.locator(".pane-head .title-input").input_value() == "Music")
    check("rating, colour, inside, rules and last 7 days", page.locator(".cat-ed .fm-lab h3").all_inner_texts() == ["Rating", "Colour", "Inside", "Rules", "Last 7 days"])
    # Inside: a list instead of a drag.
    page.locator(".cat-ed [aria-label^='Inside,']").click(); page.wait_for_timeout(200)
    page.screenshot(path=f"{OUT}/inside.png")
    opts = page.locator(".sel-list [role=option]").all_inner_texts()
    check("Inside lists the others, not itself", any("Video" in o for o in opts) and not any("Music" in o for o in opts), str(opts))
    page.locator(".sel-list [role=option]", has_text="Video").first.click(); page.wait_for_timeout(700)
    check("picking one moves it", any(m == "PATCH" and i == music["id"] and cat("Video")["id"] in d for m, i, d in writes), str(writes))
    check("it says so, with Undo", "Undo" in snack(page), snack(page))
    check("its rating follows a parent when it has none, or can", page.locator(".cat-ed", has_text="Same as Video").count() == 1)
    # Colour: arrow keys.
    writes.clear()
    page.locator(".swatches [tabindex='0']").focus(); page.keyboard.press("ArrowRight"); page.wait_for_timeout(700)
    check("→ picks the next colour", any('"color"' in d for _, _, d in writes), str(writes))
    ctx.close()

    # The row's right-click menu, and the same menu on the pane's head.
    ctx, page, writes, errs = open_page(b, f"/categories/{music['id']}")
    row = page.locator(".cat-node", has_text="Games")
    row.click(button="right"); page.wait_for_timeout(250)
    menu = page.locator(".menu:visible")
    check("right-click opens the row's menu", menu.count() == 1 and "Delete" in menu.inner_text() and "Up one place" in menu.inner_text(), menu.inner_text() if menu.count() else "none")
    check("the pane stays on the category you were in", page.locator(".pane-head .title-input").input_value() == "Music")
    page.screenshot(path=f"{OUT}/menu.png")
    page.keyboard.press("Escape"); page.wait_for_timeout(200)
    page.locator(".pane-head button[aria-label='More for Music']").click(); page.wait_for_timeout(200)
    page.locator(".menu:visible .menu-item", has_text="Delete").click(); page.wait_for_timeout(300)
    check("Delete asks first", page.locator("[role=alertdialog], [role=dialog]").last.inner_text().startswith("Delete Music?"))
    page.locator(".confirm-scrim button", has_text=re.compile(r"^\s*Delete\s*$")).click(); page.wait_for_timeout(800)
    check("deleted, with Undo, and the pane shows another", any(m == "DELETE" for m, _, _ in writes) and "Undo" in snack(page) and page.locator(".pane-head").inner_text() != "", snack(page))
    check("no page errors", not errs, str(errs[:2]))
    ctx.close()

    # Not sorted: put something somewhere, and take it back.
    ctx, page, writes, errs = open_page(b, "/categories/__uncategorized__")
    check("Not sorted has its pane", page.locator(".pane-head h2").inner_text() == "Not sorted")
    page.screenshot(path=f"{OUT}/not-sorted.png")
    first = page.locator(".line-row").first
    name = first.locator(".grow").inner_text()
    first.locator(".select-btn").click(); page.wait_for_timeout(200)
    page.locator(".sel-list [role=option]", has_text="Music").first.click(); page.wait_for_timeout(700)
    check("Put in… adds a rule and says where it went", any(i == music["id"] and '"rules"' in d for _, i, d in writes) and "is now in Music" in snack(page), snack(page))
    n = len(writes)
    page.locator(".snackbar button", has_text="Undo").click(); page.wait_for_timeout(600)
    check("Undo takes the rule away again", len(writes) == n + 1 and json.loads(writes[-1][2])["rules"] == music["rules"])
    check("no page errors (Not sorted)", not errs, str(errs[:2]))
    ctx.close()

    # Locked by Strict Mode: nothing changes, and it says why.
    ctx, page, writes, errs = open_page(b, f"/categories/{games['id']}", strict={"enabled": True, "method": "cooldown", "cooldownMinutes": 15, "unlockMinutes": 15})
    check("locked: the name and Inside can't change, no menu", page.locator(".title-input").is_disabled() and page.locator(".cat-ed [aria-label^='Inside,']").is_disabled() and page.locator(".pane-head [aria-haspopup=menu]").count() == 0)
    page.screenshot(path=f"{OUT}/locked.png")
    ctx.close()

    for w in (900, 1920):
        ctx, page, writes, errs = open_page(b, f"/categories/{cat('Video')['id']}", width=w)
        check(f"no sideways scroll at {w}", page.evaluate("[...document.querySelectorAll('.pane-body, .split-list, html')].every(e => e.scrollWidth <= e.clientWidth)"))
        page.screenshot(path=f"{OUT}/video-{w}.png")
        ctx.close()
    b.close()

print(f"\n{len(fails)} failed" + (": " + ", ".join(fails) if fails else ""))
sys.exit(1 if fails else 0)

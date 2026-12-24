"""Desktop sweep, Partners: real interaction on the desktop layout (fake Supabase, synthetic people).

Usage: python3 desktop_partners_flows.py OUTDIR   (preview server on :4173, fixture.json)
Prints PASS/FAIL per check, saves a few shots, exits 1 when anything fails. All people are made up.
"""
import json, os, re, sys
from playwright.sync_api import sync_playwright
import shoot as S
from partners import MANY, ASKS, BLOCKS, MADE, PEEK_GIVE, PEEK_ASK, PENDING, ERR

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/pp-flows"
os.makedirs(OUT, exist_ok=True)
fails = []

def check(name, ok, extra=""):
    print(("PASS " if ok else "FAIL ") + name + (f"  ({extra})" if extra and not ok else ""))
    if not ok: fails.append(name)

def open_page(b, path, rpcs, width=1280, init=""):
    state = {k: S.FX[k] for k in ("devices", "categories", "block_sets", "phone_profiles")}
    state["settings"] = [dict(S.FX["settings"], appearance={"theme": "light", "accent": "purple"})]
    state["usage_events"] = S.FX["events"]
    calls = []
    ctx = b.new_context(viewport={"width": width, "height": 900}, timezone_id="Asia/Calcutta")
    base = S.handle(state)
    def h(route):
        u = route.request.url
        m = re.search(r"/rest/v1/rpc/(\w+)", u)
        if m:
            name = m.group(1)
            if name not in ("share_list", "strict_asks", "partner_blocks", "share_blocks"):
                calls.append((name, route.request.post_data or ""))
            if name in rpcs:
                v = rpcs[name]
                hd = {"Access-Control-Allow-Origin": "*"}
                if isinstance(v, tuple):
                    return route.fulfill(status=400, content_type="application/json", headers=hd, body=json.dumps({"message": v[1], "code": "P0001"}))
                return route.fulfill(status=200, content_type="application/json", headers=hd, body=json.dumps(v))
        return base(route)
    ctx.route(re.compile(r"https://.*supabase\.co/.*"), h)
    ctx.add_init_script(S.INIT % (S.NOW_MS, "true", json.dumps(S.SESSION), json.dumps("light"), "false", json.dumps("x"), "false", "false", "false"))
    ctx.add_init_script("Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>Promise.resolve()}})")
    if init: ctx.add_init_script(init)
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(S.BASE + path)
    page.wait_for_selector(".page-head, .ppd-join", timeout=10000)
    page.wait_for_timeout(900)
    return ctx, page, calls, errs

def pane_title(page):
    loc = page.locator(".ppd-pane .pane-title h2").first
    return loc.inner_text().strip() if loc.count() else ""
def snack(page): return page.locator(".snackbar").inner_text() if page.locator(".snackbar").count() else ""
def row(page, name): return page.locator(".ppd-list [role=listitem]", has_text=name).first
def n_calls(calls, name): return sum(1 for c in calls if c[0] == name)

LIST = {"share_list": MANY, "strict_asks": ASKS, "partner_blocks": BLOCKS, "share_invite": MADE}

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")

    # 1. The list: people, one row each, the phone's words, the first person in the pane.
    ctx, page, calls, errs = open_page(b, "/partners", LIST)
    text = page.locator(".ppd-list").inner_text()
    check("one row per person (Sam once)", text.count("Sam") == 1, text[:200])
    check("row lines in the phone's words", all(w in text for w in ["Sees your score", "Shares their days with you", "Sees parts of your days"]))
    check("ask on the row: phone words", "Asks for 15 minutes off Strict Mode" in text and "Not now" in text and "Allow" in text)
    check("block line on the row", "Instagram blocked" in text)
    check("links under Not opened yet", "Not opened yet" in text and "Link to share your days" in text)
    check("first person in the pane (the one asking)", pane_title(page) == "Sam", pane_title(page))
    check("selected row marked (aria-current)", row(page, "Sam").locator("[aria-current=true]").count() == 1)
    check("old page gone (Invite, Enter a code, Partners' blocks)", not re.search(r"Enter a code|Partners' blocks|Asking you|Invite\b", page.locator(".main").inner_text()))
    check("sidebar dot while someone asks", page.locator(".side .nav-dot").count() == 1)
    pane = page.locator(".ppd-pane").inner_text()
    check("pane: since, their days, blocked, what they see, stops", all(s in pane for s in ["Partners since", "Their days", "Blocked recently", "What they see of yours", "Stop sharing my days", "Stop seeing their days"]), pane[:300])
    check("pane: disclosure sentence", "They can approve your requests to turn Strict Mode off for a while" in pane)
    check("pane doesn't repeat the ask", "Asks for 15 minutes" not in pane)
    page.screenshot(path=f"{OUT}/list-many.png")

    # 2. Pick someone else; change what they see (saved as you click).
    row(page, "Priya").locator("button.pp-row-main").click(); page.wait_for_timeout(300)
    check("click a row: the pane follows", pane_title(page) == "Priya", pane_title(page))
    page.locator(".ppd-pane [role=radio]", has_text="All my days").click(); page.wait_for_timeout(600)
    sc = [c for c in calls if c[0] == "share_set_scope"]
    check("level saved as you click", len(sc) == 1 and '"apps":true' in sc[0][1] and '"p_id":"s3"' in sc[0][1], str(sc))
    boxes = page.locator(".ppd-pane [role=checkbox]")
    check("the six parts are in sight, ticked to match", boxes.count() == 6 and page.locator(".ppd-pane [role=checkbox][aria-checked=true]").count() == 6)
    boxes.filter(has_text="App and site names").click(); page.wait_for_timeout(600)
    on = page.locator(".ppd-pane [role=checkbox][aria-checked=true]").all_inner_texts()
    check("no app names is what Categories means: titles and addresses go too", on == ["Category names", "Timeline", "Device names"] and page.locator(".ppd-pane [role=radio][aria-checked=true]").inner_text().startswith("Categories"), str(on))
    boxes.filter(has_text="Timeline").click(); page.wait_for_timeout(600)
    check("one part less is Some parts", page.locator(".ppd-pane [role=radio][aria-checked=true]").inner_text().startswith("Some parts"))

    # 3. Answer an ask: one answer per double click, phone words in the toast.
    allow = row(page, "Sam").locator("button", has_text="Allow")
    allow.dblclick(); page.wait_for_timeout(1200)
    ans = [c for c in calls if c[0] == "strict_answer"]
    check("Allow answers once (double click)", len(ans) == 1 and '"p_yes":true' in ans[0][1], str(ans))
    check("Allow toast in the phone's words", "Sam has 15 minutes off Strict Mode" in snack(page), snack(page))
    ctx.close()

    # 4. Not now.
    ctx, page, calls, errs = open_page(b, "/partners", LIST)
    row(page, "Sam").locator("button", has_text="Not now").click(); page.wait_for_timeout(1200)
    ans = [c for c in calls if c[0] == "strict_answer"]
    check("Not now declines", len(ans) == 1 and '"p_yes":false' in ans[0][1], str(ans))
    check("Not now toast", "Sam’s Strict Mode stays on" in snack(page), snack(page))
    ctx.close()

    # 5. Stop sharing: Undo in the toast, nothing ended yet, the pane moves on.
    ctx, page, calls, errs = open_page(b, "/partners", LIST)
    row(page, "Priya").locator("button.pp-row-main").click(); page.wait_for_timeout(300)
    page.locator(".ppd-pane button", has_text="Stop sharing my days").click(); page.wait_for_timeout(500)
    check("stop: toast with Undo", "Priya no longer sees your days" in snack(page) and "Undo" in snack(page), snack(page))
    check("stop: not ended before Undo time", n_calls(calls, "share_end") == 0)
    check("stop: Priya leaves the list, pane shows someone", "Priya" not in page.locator(".ppd-list").inner_text() and pane_title(page) != "")
    page.locator(".snackbar button", has_text="Undo").click(); page.wait_for_timeout(500)
    check("Undo brings Priya back", "Priya" in page.locator(".ppd-list").inner_text())
    ctx.close()

    # 6. Add partner: the phone's three ways in a menu, keyboard and Esc.
    ctx, page, calls, errs = open_page(b, "/partners", LIST)
    add = page.locator(".page-head button", has_text="Add partner")
    check("Add partner button", add.count() == 1)
    add.click(); page.wait_for_timeout(300)
    items = [t.split("\n")[0] for t in page.locator(".pp-menu .menu-item").all_inner_texts()]
    check("menu: the three ways", items == ["Share my days", "Ask to see their days", "I have a code or link"], str(items))
    check("menu opens under the button", page.locator(".pp-menu").bounding_box()["y"] > add.bounding_box()["y"])
    page.keyboard.press("ArrowDown"); page.keyboard.press("Escape"); page.wait_for_timeout(200)
    check("Esc closes, focus back on Add partner", page.locator(".pp-menu").count() == 0 and page.evaluate("document.activeElement.innerText.includes('Add partner')"))
    add.click(); page.wait_for_timeout(200)
    page.locator(".pp-menu .menu-item", has_text="Share my days").click(); page.wait_for_timeout(800)
    check("Share my days: in the pane, not a dialog", pane_title(page) == "Share my days" and page.locator("[role=dialog]").count() == 0, pane_title(page))
    check("the link is made at once", n_calls(calls, "share_invite") == 1 and "K7Q2PX9M" in page.locator(".ppd-pane .pp-code").inner_text())
    page.screenshot(path=f"{OUT}/share-way.png", full_page=True)
    check("what they see: Categories by default", page.locator(".ppd-pane [role=radio][aria-checked=true]").inner_text().startswith("Categories"))
    cb, lb = page.locator(".ppd-way-actions").bounding_box(), page.locator(".ppd-pane .pp-link").bounding_box()
    check("Copy sits right under the code", 0 <= cb["y"] - (lb["y"] + lb["height"]) <= 24, f"{cb} {lb}")
    page.locator(".ppd-way-actions button", has_text="Copy").click(); page.wait_for_timeout(300)
    check("Copy says Copied", "Copied" in page.locator(".ppd-way-actions").inner_text())
    page.keyboard.press("Escape"); page.wait_for_timeout(400)
    check("Esc closes the way, back to the person", pane_title(page) == "Sam", pane_title(page))
    check("a copied link is kept (not ended)", n_calls(calls, "share_end") == 0)
    ctx.close()

    # 7. A link nobody got is removed when you leave it.
    ctx, page, calls, errs = open_page(b, "/partners", LIST)
    page.locator(".page-head button", has_text="Add partner").click(); page.wait_for_timeout(200)
    page.locator(".pp-menu .menu-item", has_text="Ask to see their days").click(); page.wait_for_timeout(800)
    check("Ask: title and its line", pane_title(page) == "Ask to see their days" and "They choose what you see" in page.locator(".ppd-pane").inner_text())
    page.screenshot(path=f"{OUT}/ask-way.png")
    page.locator(".ppd-way .pane-head button[aria-label=Close]").click(); page.wait_for_timeout(600)
    check("closing an unsent link ends it", n_calls(calls, "share_end") == 1)
    ctx.close()

    # 8. A code: checked as you type.
    for label, peek, want in [("wrong", ("error", "This invite is no longer valid"), "That code doesn’t work"),
                              ("own", {"kind": "give", "from": "You", "mine": True}, "This is your link")]:
        ctx, page, calls, errs = open_page(b, "/partners", {**LIST, "share_peek": peek})
        page.locator(".page-head button", has_text="Add partner").click(); page.wait_for_timeout(200)
        page.locator(".pp-menu .menu-item", has_text="I have a code or link").click(); page.wait_for_timeout(400)
        check(f"code field focused ({label})", page.evaluate("document.activeElement.tagName") == "INPUT")
        page.keyboard.type("ZZZZ-ZZZZ" if label == "wrong" else "K7Q2PX9M"); page.wait_for_timeout(800)
        page.screenshot(path=f"{OUT}/code-{label}.png")
        check(f"code {label}: says so", want in page.locator(".ppd-pane").inner_text(), page.locator(".ppd-pane").inner_text()[:200])
        ctx.close()
    ctx, page, calls, errs = open_page(b, "/partners", {**LIST, "share_peek": PEEK_GIVE})
    page.locator(".page-head button", has_text="Add partner").click(); page.wait_for_timeout(200)
    page.locator(".pp-menu .menu-item", has_text="I have a code or link").click(); page.wait_for_timeout(400)
    page.keyboard.type("https://example.org/join/k7q2px9m"); page.wait_for_timeout(1200)
    check("a good code opens the link page", page.url.endswith("/join/K7Q2PX9M") and "Robin wants to share their days with you" in page.locator(".main").inner_text(), page.url)
    ctx.close()

    # 9. A link waiting: in the pane, Cancel with Undo.
    ctx, page, calls, errs = open_page(b, "/partners", {"share_list": PENDING})
    page.screenshot(path=f"{OUT}/waiting.png")
    check("only a link: it shows in the pane", pane_title(page) == "Link to share your days", pane_title(page))
    page.locator(".ppd-pane button", has_text="Cancel link").click(); page.wait_for_timeout(600)
    check("cancel: toast with Undo", "Link cancelled" in snack(page) and "Undo" in snack(page), snack(page))
    ctx.close()

    # 10. Empty, error, loading.
    ctx, page, calls, errs = open_page(b, "/partners", {"share_list": []})
    t = page.locator(".main").inner_text()
    check("empty: the three ways and the hello", all(s in t for s in ["Share my days", "Ask to see their days", "I have a code or link", "Partners help you stay on track"]))
    page.screenshot(path=f"{OUT}/empty.png")
    check("empty: no Add partner (the ways are the list)", page.locator(".page-head button", has_text="Add partner").count() == 0)
    page.locator(".ppd-list button", has_text="Share my days").click(); page.wait_for_timeout(800)
    check("empty: a way opens beside the list", pane_title(page) == "Share my days" and page.locator(".ppd-list [aria-current=true]").count() == 1)
    ctx.close()
    ctx, page, calls, errs = open_page(b, "/partners", {"share_list": ERR})
    t = page.locator(".main").inner_text()
    check("error: the phone's card, no raw text", "Couldn’t load your partners" in t and "Failed to fetch" not in t)
    check("error: no empty pane card", not page.locator(".ppd-pane").is_visible())
    ctx.close()
    seen = "window.__seen=[];new MutationObserver(()=>{if(document.querySelector('.ppd-list .pp-skel-bar'))window.__seen.push('skel');if(/Partners help you stay on track/.test(document.body.innerText))window.__seen.push('empty')}).observe(document,{subtree:true,childList:true})"
    ctx, page, calls, errs = open_page(b, "/partners", LIST, init=seen)
    s = page.evaluate("window.__seen")
    check("loading: skeleton rows, never the empty page", "skel" in s and "empty" not in s, str(set(s)))
    ctx.close()

    # 11. A person by address; Back from their days returns to them.
    ctx, page, calls, errs = open_page(b, "/partners/p/s6", LIST)
    check("/partners/p/:id selects that person", pane_title(page) == "Mia", pane_title(page))
    row(page, "Mia").locator(".pp-days").click(); page.wait_for_timeout(1200)
    check("Days opens their dashboard", "/partners/s6" in page.url)
    page.locator(".partner-bar .back").click(); page.wait_for_timeout(900)
    check("Back from their days: that person again", page.url.endswith("/partners/p/s6") and pane_title(page) == "Mia", page.url)
    ctx.close()
    ctx, page, calls, errs = open_page(b, "/partners/p/nope", LIST)
    check("unknown person: says so, shows the list", "That partner is no longer in your list" in snack(page) and pane_title(page) == "Sam", snack(page))
    ctx.close()

    # 12. Join: the phone's page, centred; Share my days with the chosen level.
    ctx, page, calls, errs = open_page(b, "/join/K7Q2PX9M", {"share_peek": PEEK_ASK, "share_accept": {"id": "s9"}, "share_list": MANY})
    t = page.locator(".main").inner_text()
    check("join: phone words and Categories by default", "Robin would like to see your days" in t and page.locator("[role=radio][aria-checked=true]").inner_text().startswith("Categories"))
    box = page.locator(".ppd-join").bounding_box()
    check("join: centred, 640 wide at most", box["width"] <= 640)
    page.locator("button", has_text="Share my days").click(); page.wait_for_timeout(900)
    acc = [c for c in calls if c[0] == "share_accept"]
    check("join: accept sends the level", len(acc) == 1 and '"categories":true' in acc[0][1] and '"apps":false' in acc[0][1], str(acc))
    check("join: toast and back to Partners", "Robin can now see your days" in snack(page) and page.url.endswith("/partners"), page.url)
    ctx.close()

    # 13. Keyboard, targets, focus.
    ctx, page, calls, errs = open_page(b, "/partners", LIST)
    small = page.evaluate("""() => [...document.querySelectorAll('.ppd button, .page-head button, .ppd [role=radio]')].filter(e => e.offsetParent).map(e => {const r = e.getBoundingClientRect(); return [e.innerText.trim().slice(0,20) || e.getAttribute('aria-label'), Math.round(r.width), Math.round(r.height)]}).filter(([, w, h]) => w < 32 || h < 32)""")
    check("pointer targets ≥ 32 px", not small, str(small))
    page.locator("body").click(position={"x": 5, "y": 5})
    order = []
    for _ in range(40):
        page.keyboard.press("Tab")
        order.append(page.evaluate("(document.activeElement.closest('.ppd-list') ? 'L' : document.activeElement.closest('.ppd-pane') ? 'P' : '-')"))
    check("Tab: the list, then the pane", "L" in order and "P" in order and order.index("P") > order.index("L"))
    fv = page.evaluate("getComputedStyle(document.activeElement).outlineStyle + '|' + getComputedStyle(document.activeElement.closest('.pp-row, .pp-level') || document.activeElement).outlineStyle")
    check("focus is visible", "solid" in fv, fv)
    check("no page errors", not errs, str(errs[:2]))
    ctx.close()

    # 14. 900 px: two columns fit.
    ctx, page, calls, errs = open_page(b, "/partners", LIST, width=900)
    lb, pb = page.locator(".ppd-list").bounding_box(), page.locator(".ppd-pane").bounding_box()
    check("900: list and pane side by side", pb["x"] > lb["x"] + lb["width"] - 1 and pb["width"] >= 320, f"{lb} {pb}")
    no_overflow = page.evaluate("document.querySelector('.main').scrollWidth <= document.querySelector('.main').clientWidth")
    check("900: nothing overflows sideways", no_overflow)
    page.screenshot(path=f"{OUT}/list-900.png")
    ctx.close()
    b.close()

print(f"\n{len(fails)} failed" + (": " + ", ".join(fails) if fails else ""))
sys.exit(1 if fails else 0)

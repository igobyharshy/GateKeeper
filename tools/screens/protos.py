"""412 px screenshots of the Partners prototypes (/dev/partners-a, /dev/partners-b).

Usage: python3 protos.py a|b OUTDIR [name-regex] [--dark]
Needs the preview server on :4173. No sign-in, no fixture: the prototypes use made-up data.
Fails loudly if a prototype makes any request outside the app itself (they must make none).
"""
import os, re, sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE", "http://localhost:4173")

def C(sel, nth=0): return ("click", sel, nth)
def T(sel, text): return ("type", sel, text)
def W(ms): return ("wait", ms)
def S(px): return ("scroll", px)

# name, data set, steps, full page?
SHOTS = {
    "a": [
        ("01-none", "none", [], True),
        ("02-one", "one", [], True),
        ("03-many", "many", [], True),
        ("04-waiting", "waiting", [], True),
        ("05-error", "error", [], True),
        ("06-long-names", "long", [], True),
        ("10-add-menu", "one", [C(".fab")], False),
        ("11-share-link", "one", [C(".fab"), C(".pa-fab-menu >> text=Share my days")], False),
        ("12-share-parts", "one", [C(".fab"), C(".pa-fab-menu >> text=Share my days"), C("text=Pick each part")], False),
        ("13-ask-link", "one", [C(".fab"), C(".pa-fab-menu >> text=Ask to see their days")], False),
        ("14-empty-share", "none", [C("text=Share my days")], False),
        ("15-link-sent", "one", [C(".fab"), C(".pa-fab-menu >> text=Share my days"), C("text=Send link"), W(400)], False),
        ("20-code", "one", [C(".fab"), C(".pa-fab-menu >> text=I have a code or link")], False),
        ("21-code-wrong", "one", [C(".fab"), C(".pa-fab-menu >> text=I have a code or link"), T(".dialog input", "ZZ12AB"), W(700)], False),
        ("22-code-found", "one", [C(".fab"), C(".pa-fab-menu >> text=I have a code or link"), T(".dialog input", "https://gatekeeper.app/join/S4R8NB"), W(900)], True),
        ("23-code-own", "many", [C(".fab"), C(".pa-fab-menu >> text=I have a code or link"), T(".dialog input", "K7Q2PX"), W(700)], False),
        ("30-incoming-share", "one", [C("text=Link: shares with me")], True),
        ("31-incoming-ask", "one", [C("text=Link: asks to see me")], True),
        ("32-incoming-dead", "one", [C("text=Link: expired")], True),
        ("33-accepted", "one", [C("text=Link: shares with me"), C("text=Accept"), W(500)], False),
        ("40-person-shares-me", "many", [C("text=Priya")], True),
        ("41-person-both", "many", [C(".pp-need-head")], True),
        ("42-person-parts", "many", [C("text=Jordan")], True),
        ("43-person-long", "long", [C(".pp-row-main >> nth=0")], True),
        ("44-their-day", "many", [C("text=Mia"), C(".pp-day-card")], True),
        ("50-stopped-undo", "many", [C("text=Priya"), C("text=Stop sharing my days"), W(400)], False),
        ("51-waiting-sheet", "many", [C("text=Link to share your days")], False),
        ("60-ask-answered", "many", [C("text=Allow >> nth=0"), W(400)], False),
        ("61-new-ask-and-block", "one", [C("text=Link: shares with me"), C("text=Accept"), W(300), C("text=Partner asks"), C("text=Partner blocked"), S(0)], True),
    ],
    "b": [
        ("01-none", "none", [], True),
        ("02-one", "one", [], True),
        ("03-many", "many", [], True),
        ("04-waiting", "waiting", [], True),
        ("05-error", "error", [], True),
        ("06-long-names", "long", [], True),
        ("10-add-sheet", "one", [C(".fab")], False),
        ("11-add-named", "one", [C(".fab"), T(".dialog input", "Robin")], False),
        ("12-add-ask", "one", [C(".fab"), T(".dialog input", "Robin"), C("[role=radio] >> nth=1")], False),
        ("13-add-sent", "one", [C(".fab"), T(".dialog input", "Robin"), C(".dialog .pp-send .btn.filled"), W(400)], True),
        ("14-empty-add", "none", [T(".pb-start input", "Robin")], True),
        ("20-code", "one", [C(".fab"), C("text=Have a code or link?")], False),
        ("21-code-wrong", "one", [C(".fab"), C("text=Have a code or link?"), T(".dialog input", "ZZ12AB"), W(700)], False),
        ("22-code-own", "many", [C(".fab"), C("text=Have a code or link?"), T(".dialog input", "K7Q2PX"), W(700)], False),
        ("30-incoming-share", "one", [C("text=Link: shares with me"), W(300)], True),
        ("31-incoming-ask", "one", [C("text=Link: asks to see me"), W(300)], True),
        ("32-incoming-dead", "one", [C("text=Link: expired"), W(300)], True),
        ("40-level-menu", "many", [C(".pb-level >> nth=0")], False),
        ("41-parts-sheet", "many", [C(".pb-level >> nth=0"), C("text=Pick each part…")], False),
        ("42-their-day", "many", [C("text=Mia")], True),
        ("43-waiting-sheet", "many", [C(".pb-wait >> nth=0")], False),
        ("50-stopped-undo", "many", [C(".pb-level >> nth=0"), C("text=Stop sharing"), W(400)], False),
        ("60-ask-answered", "many", [C("text=Allow >> nth=0"), W(400)], True),
        ("61-new-block", "one", [C("text=Link: shares with me"), W(300), C("text=Accept"), W(300), C("text=Partner blocked"), S(0)], True),
    ],
}


def shoot(b, which, out, name, data, steps, full, dark):
    ctx = b.new_context(viewport={"width": 412, "height": 915}, device_scale_factor=2, has_touch=False)
    outside = []
    ctx.on("request", lambda r: outside.append(r.url) if not r.url.startswith(BASE) and not r.url.startswith("data:") else None)
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(f"{BASE}/dev/partners-{which}?data={data}{'&theme=dark' if dark else ''}")
    page.wait_for_timeout(900)
    for st in steps:
        if st[0] == "click": page.locator(st[1]).nth(st[2]).click()
        elif st[0] == "type": page.locator(st[1]).first.fill(st[2])
        elif st[0] == "wait": page.wait_for_timeout(st[1])
        elif st[0] == "scroll": page.evaluate(f"document.querySelector('.main').scrollTo(0, {st[1]})")
        page.wait_for_timeout(450)
    if full:
        extra = page.evaluate("() => { const m = document.querySelector('.main'); return m ? m.scrollHeight - m.clientHeight : 0 }")
        if extra > 0:
            page.set_viewport_size({"width": 412, "height": min(915 + extra, 4000)})
            page.wait_for_timeout(400)
    fn = f"{out}/{name}{'_dark' if dark else ''}.png"
    page.screenshot(path=fn)
    ctx.close()
    if errs: print("ERRORS", fn, errs[:2])
    if outside: print("NETWORK", fn, outside[:3])
    return fn


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    which, out, only = args[0], args[1], (args[2] if len(args) > 2 else "")
    dark = "--dark" in sys.argv
    os.makedirs(out, exist_ok=True)
    files = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
        for name, data, steps, full in SHOTS[which]:
            if only and not re.search(only, name): continue
            try:
                files.append(shoot(b, which, out, name, data, steps, full, dark)); print(files[-1])
            except Exception as e:
                print("FAILED", name, str(e).splitlines()[0])
        b.close()
    if not only:
        from partners import contact
        print(contact(out, files, f"{out}/contact{'_dark' if dark else ''}.png"))

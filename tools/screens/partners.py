"""Phone screenshots of every Partners flow, in every state (412 px, Android embed mode).

Usage: python3 partners.py OUTDIR [name-regex] [--dark] [--width=412]   (a width over 860 shoots the desktop layout)
Needs the preview server on :4173 and fixture.json (see README.md). Writes OUTDIR/<flow>.png and
OUTDIR/contact.png (all shots, labelled). All people are made up.
"""
import json, os, re, sys
from playwright.sync_api import sync_playwright
import shoot as S

LONG = "Maximilian Alexander Featherstonehaugh-Wolfeschlegel"
SCOPE_ALL = {"apps": True, "titles": True, "addresses": True, "categories": True, "timeline": True, "devices": True}
SCOPE_CAT = {"apps": False, "titles": False, "addresses": False, "categories": True, "timeline": True, "devices": True}
SCOPE_SCORE = {k: False for k in SCOPE_ALL}


def share(i, role, name, status="active", scope=None, code=None, day=20):
    return {"id": f"s{i}", "role": role, "status": status, "mine": role == "owner", "partner": name, "code": code,
            "created_at": f"2026-11-{day:02d}T10:00:00Z", "accepted_at": None if status == "pending" else f"2026-11-{day:02d}T10:05:00Z",
            "scope": scope if role == "owner" else None}


ONE = [share(1, "owner", "Sam", scope=SCOPE_ALL)]
MANY = [share(1, "owner", "Sam", scope=SCOPE_CAT), share(2, "viewer", "Sam"), share(3, "owner", "Priya", scope=SCOPE_SCORE, day=12),
        share(4, "owner", "Jordan", scope={**SCOPE_ALL, "addresses": False}, day=3), share(5, "viewer", "Alex Rivera", day=8), share(6, "viewer", "Mia", day=1),
        share(7, "owner", None, status="pending", code="K7Q2PX9M", day=29)]
PENDING = [share(7, "owner", None, status="pending", code="K7Q2PX9M", day=29)]
LONGS = [share(1, "owner", LONG, scope={**SCOPE_ALL, "titles": False}), share(2, "viewer", LONG), share(7, "viewer", None, status="pending", code="K7Q2PX9M", day=29)]
ASKS = {"mine": [], "theirs": [
    {"id": "a1", "who": "Sam", "where": "Pixel 8", "action": "unlock", "minutes": 15, "asked_at": "2026-11-30T15:55:00Z"}]}
LONG_ASKS = {"mine": [], "theirs": [{"id": "a2", "who": LONG, "where": "Work laptop", "action": "off", "minutes": None, "asked_at": "2026-11-30T14:00:00Z"}]}
BLOCKS = [
    {"id": "b1", "share": "s2", "who": "Sam", "at": "2026-11-30T15:40:00Z", "kind": "site", "what": "reddit.com", "app_name": None, "device": "Pixel 8"},
    {"id": "b2", "share": "s2", "who": "Sam", "at": "2026-11-30T15:35:00Z", "kind": "site", "what": "reddit.com", "app_name": None, "device": "Pixel 8"},
    {"id": "b3", "share": "s5", "who": "Alex Rivera", "at": "2026-11-30T09:10:00Z", "kind": "limit", "what": None, "app_name": None, "device": "Home PC"},
    {"id": "b4", "share": "s6", "who": "Mia", "at": "2026-11-29T22:10:00Z", "kind": "app", "what": "Instagram", "app_name": "Instagram", "device": None}]
STRANGER_ASKS = {"mine": [], "theirs": [{"id": "z1", "who": "Zoe Nobody", "where": "Pixel 8", "action": "unlock", "minutes": 15, "asked_at": "2026-11-30T15:55:00Z"},
                                         {"id": "z2", "who": "", "where": None, "action": "off", "minutes": None, "asked_at": "2026-11-30T15:45:00Z"}]}
TWO_ASKS = {"mine": [], "theirs": [{"id": "a3", "who": "Alex Rivera", "where": "Home PC", "action": "unlock", "minutes": 30, "asked_at": "2026-11-30T15:55:00Z"},
                                   {"id": "a4", "who": "Alex Rivera", "where": None, "action": "off", "minutes": None, "asked_at": "2026-11-30T15:45:00Z"}]}
MADE = {"id": "s9", "code": "K7Q2PX9M"}
PEEK_GIVE = {"kind": "give", "from": "Robin", "mine": False, "scope": SCOPE_CAT}
PEEK_ASK = {"kind": "ask", "from": "Robin", "mine": False}

ERR = ("error", "Failed to fetch")
WIDTH = next((int(a.split("=", 1)[1]) for a in sys.argv if a.startswith("--width=")), 412)

# name, path, rpc overrides, actions (playwright steps), viewport-only (sheets/dialogs)
def C(sel): return ("click", sel)
def T(sel, text): return ("type", sel, text)

FLOWS = [
    # The list in each state.
    ("07-list-name-only-ask", "/partners", {"share_list": ONE, "strict_asks": STRANGER_ASKS}, [], False),
    ("01-list-none", "/partners", {"share_list": []}, [], False),
    ("02-list-one", "/partners", {"share_list": ONE}, [], False),
    ("03-list-many", "/partners", {"share_list": MANY, "strict_asks": ASKS, "partner_blocks": BLOCKS}, [], False),
    ("04-list-waiting-only", "/partners", {"share_list": PENDING}, [], False),
    ("05-list-error", "/partners", {"share_list": ERR}, [], False),
    ("06-list-long-names", "/partners", {"share_list": LONGS, "strict_asks": LONG_ASKS}, [], False),
    # Add someone.
    ("10-add-menu", "/partners", {"share_list": ONE}, [C(".fab")], True),
    ("11-share-sheet", "/partners", {"share_list": ONE, "share_invite": MADE}, [C(".fab"), C("text=Share my days")], True),
    ("12-share-parts", "/partners", {"share_list": ONE, "share_invite": MADE}, [C(".fab"), C("text=Share my days"), C("text=Pick each part")], True),
    ("13-ask-sheet", "/partners", {"share_list": ONE, "share_invite": MADE}, [C(".fab"), C("text=Ask to see their days")], True),
    ("14-link-error", "/partners", {"share_list": ONE, "share_invite": ("error", "Too many open invites. Cancel some first.")}, [C(".fab"), C("text=Share my days")], True),
    ("15-empty-share-from-page", "/partners", {"share_list": [], "share_invite": MADE}, [C("text=Share my days")], True),
    ("16-copied", "/partners", {"share_list": ONE, "share_invite": MADE}, [C(".fab"), C("text=Share my days"), C(".dialog-actions .btn")], True),
    ("17-copy-failed", "/partners", {"share_list": ONE, "share_invite": MADE}, [C(".fab"), C("text=Ask to see their days"), C(".dialog-actions .btn")], True),
    ("20-code-empty", "/partners", {"share_list": ONE}, [C(".fab"), C("text=I have a code or link")], True),
    ("21-code-wrong", "/partners", {"share_list": ONE, "share_peek": ("error", "This invite is no longer valid")}, [C(".fab"), C("text=I have a code or link"), T(".dialog input", "ZZZZZZZZ")], True),
    ("22-code-own", "/partners", {"share_list": PENDING, "share_peek": {"kind": "give", "from": "You", "mine": True}}, [C(".fab"), C("text=I have a code or link"), T(".dialog input", "K7Q2PX9M")], True),
    ("23-waiting-sheet", "/partners", {"share_list": PENDING}, [C("text=Link to share your days")], True),
    ("24-code-own-copied", "/partners", {"share_list": PENDING, "share_peek": {"kind": "give", "from": "You", "mine": True}}, [C(".fab"), C("text=I have a code or link"), T(".dialog input", "K7Q2PX9M"), C(".dialog .pp-send .btn")], True),
    # Someone else's link (/join/:code).
    ("30-join-they-share", "/join/K7Q2PX9M", {"share_peek": PEEK_GIVE}, [], True),
    ("31-join-they-ask", "/join/K7Q2PX9M", {"share_peek": PEEK_ASK}, [], True),
    ("32-join-own", "/join/K7Q2PX9M", {"share_peek": {"kind": "give", "from": "You", "mine": True}, "share_list": PENDING}, [], True),
    ("33-join-dead", "/join/K7Q2PX9M", {"share_peek": ("error", "This invite is no longer valid")}, [], True),
    ("34-join-offline", "/join/K7Q2PX9M", {"share_peek": ERR}, [], True),
    ("35-join-long-name", "/join/K7Q2PX9M", {"share_peek": {**PEEK_ASK, "from": LONG}}, [], True),
    # One person (/partners/p/:id).
    ("40-person-both", "/partners/p/s2", {"share_list": MANY, "strict_asks": ASKS, "partner_blocks": BLOCKS}, [], False),
    ("41-person-sees-me-only", "/partners/p/s3", {"share_list": MANY}, [], False),
    ("42-person-i-see-only", "/partners/p/s5", {"share_list": MANY, "partner_blocks": BLOCKS}, [], False),
    ("43-person-parts", "/partners/p/s4", {"share_list": MANY}, [C("text=Pick each part")], False),
    ("44-person-long-name", "/partners/p/s2", {"share_list": LONGS, "strict_asks": LONG_ASKS}, [], False),
    ("46-person-two-asks", "/partners/p/s5", {"share_list": MANY, "strict_asks": TWO_ASKS, "partner_blocks": BLOCKS}, [], False),
    ("45-person-not-found", "/partners/p/nope", {"share_list": MANY}, [], True),
    # A partner's dashboard.
    # Loading (every call waits 8 s).
    ("50-list-loading", "/partners", {"share_list": MANY}, [], True),
    ("51-person-loading", "/partners/p/s2", {"share_list": MANY}, [], True),
    ("52-join-loading", "/join/K7Q2PX9M", {"share_peek": PEEK_ASK}, [], True),
    ("70-partner-dashboard", "/partners/s2", {"share_list": MANY}, [], True),
]


# Per-flow extras: JS to run before the page loads, and how long to wait before the steps (for loading states).
SLOW = "(()=>{const f=window.fetch;window.fetch=function(u,o){return new Promise(r=>setTimeout(r,8000)).then(()=>f.apply(this,arguments))}})()"
NO_COPY = "Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>Promise.reject(new Error('no'))}});document.execCommand=()=>false"
EXTRA = {
    "17-copy-failed": {"init": NO_COPY},
    "50-list-loading": {"init": SLOW, "wait": 600},
    "51-person-loading": {"init": SLOW, "wait": 600},
    "52-join-loading": {"init": SLOW, "wait": 600},
}


def run(p, out, name, path, rpcs, steps, vp_only, dark):
    state = {k: S.FX[k] for k in ("devices", "categories", "block_sets", "phone_profiles")}
    state["settings"] = [dict(S.FX["settings"], appearance={"theme": "dark" if dark else "light", "accent": "purple"})]
    state["usage_events"] = S.FX["events"]
    ctx = p.new_context(viewport={"width": WIDTH, "height": 915}, timezone_id="Asia/Calcutta", device_scale_factor=2 if WIDTH < 861 else 1, has_touch=WIDTH < 861)
    base = S.handle(state)
    defaults = dict(S.RPC_DEFAULTS)

    def h(route):
        u = route.request.url
        m = re.search(r"/rest/v1/rpc/(\w+)", u)
        if m and m.group(1) in rpcs:
            v = rpcs[m.group(1)]
            hd = {"Access-Control-Allow-Origin": "*"}
            if isinstance(v, tuple):
                return route.fulfill(status=400, content_type="application/json", headers=hd, body=json.dumps({"message": v[1], "code": "P0001"}))
            return route.fulfill(status=200, content_type="application/json", headers=hd, body=json.dumps(v))
        return base(route)
    ctx.route(re.compile(r"https://.*supabase\.co/.*"), h)
    theme = json.dumps("dark" if dark else "light")
    embed = WIDTH < 861
    ctx.add_init_script(S.INIT % (S.NOW_MS, "true", json.dumps(S.SESSION), theme, "true" if embed else "false", json.dumps("00000000-0000-0000-0000-00000000000f"), "false", "false", "true" if embed else "false"))
    extra = EXTRA.get(name, {})
    if "init" in extra: ctx.add_init_script(extra["init"])
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(S.BASE + path + ("?embed=android" if WIDTH < 861 else ""))
    page.wait_for_timeout(extra.get("wait", 1500))
    for st in steps:
        if st[0] == "click": page.locator(st[1]).first.click()
        elif st[0] == "type": page.locator(st[1]).first.fill(st[2])
        page.wait_for_timeout(600)
    if not vp_only:
        full = page.evaluate("() => { const m = document.querySelector('.main'); return m ? m.scrollHeight - m.clientHeight : 0 }")
        if full > 0:
            page.set_viewport_size({"width": WIDTH, "height": min(915 + full, 4000)})
            page.wait_for_timeout(400)
    fn = f"{out}/{name}{'_dark' if dark else ''}.png"
    page.screenshot(path=fn)
    ctx.close()
    if errs: print("ERRORS", fn, errs[:2])
    return fn


def contact(out, files, dest, cols=6, w=300):
    from PIL import Image, ImageDraw
    ims = []
    for f in files:
        im = Image.open(f)
        im = im.resize((w, int(im.height * w / im.width)))
        ims.append((os.path.basename(f)[:-4], im.crop((0, 0, w, min(im.height, 760)))))
    rows = [ims[i:i + cols] for i in range(0, len(ims), cols)]
    H = sum(max(i.height for _, i in r) + 34 for r in rows)
    sheet = Image.new("RGB", (cols * (w + 16) + 16, H + 16), "white")
    d = ImageDraw.Draw(sheet)
    y = 16
    for r in rows:
        x = 16
        for label, im in r:
            d.text((x, y), label, fill="black")
            sheet.paste(im, (x, y + 18))
            d.rectangle((x - 1, y + 17, x + w, y + 18 + im.height), outline="#bbb")
            x += w + 16
        y += max(i.height for _, i in r) + 34
    sheet.save(dest)
    return dest


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    out, only = args[0], (args[1] if len(args) > 1 else "")
    dark = "--dark" in sys.argv
    os.makedirs(out, exist_ok=True)
    files = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
        for name, path, rpcs, steps, vp in FLOWS:
            if only and not re.search(only, name): continue
            try:
                files.append(run(b, out, name, path, rpcs, steps, vp, dark))
                print(files[-1])
            except Exception as e:
                print("FAILED", name, str(e).splitlines()[0])
        b.close()
    if not only: print(contact(out, files, f"{out}/contact{'_dark' if dark else ''}.png"))

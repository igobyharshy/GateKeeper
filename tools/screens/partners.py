"""Phone screenshots of every Partners flow, in every state (412 px, Android embed mode).

Usage: python3 partners.py OUTDIR [name-regex] [--dark]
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
MANY = [share(1, "owner", "Sam", scope=SCOPE_ALL), share(2, "viewer", "Sam"), share(3, "owner", "Priya", scope=SCOPE_CAT, day=12),
        share(4, "owner", "Jordan", scope=SCOPE_SCORE, day=3), share(5, "viewer", "Alex Rivera", day=8), share(6, "viewer", "Mia", day=1),
        share(7, "owner", None, status="pending", code="K7Q2PX", day=29)]
PENDING = [share(7, "owner", None, status="pending", code="K7Q2PX", day=29)]
LONGS = [share(1, "owner", LONG, scope={**SCOPE_ALL, "titles": False}), share(2, "viewer", LONG), share(7, "owner", None, status="pending", code="K7Q2PX", day=29)]
ASKS = {"mine": [], "theirs": [
    {"id": "a1", "who": "Sam", "where": "Pixel 8", "action": "unlock", "minutes": 15, "asked_at": "2026-11-30T15:55:00Z"},
    {"id": "a2", "who": LONG, "where": "Work laptop", "action": "off", "minutes": None, "asked_at": "2026-11-30T14:00:00Z"}]}
BLOCKS = [
    {"id": "b1", "share": "s2", "who": "Sam", "at": "2026-11-30T15:40:00Z", "kind": "site", "what": "reddit.com", "app_name": None, "device": "Pixel 8"},
    {"id": "b2", "share": "s2", "who": "Sam", "at": "2026-11-30T15:35:00Z", "kind": "site", "what": "reddit.com", "app_name": None, "device": "Pixel 8"},
    {"id": "b3", "share": "s5", "who": "Alex Rivera", "at": "2026-11-30T09:10:00Z", "kind": "limit", "what": None, "app_name": None, "device": "Home PC"},
    {"id": "b4", "share": "s6", "who": "Mia", "at": "2026-11-29T22:10:00Z", "kind": "app", "what": "Instagram", "app_name": "Instagram", "device": None}]

ERR = ("error", "Failed to fetch")

# name, path, rpc overrides, actions (playwright steps), viewport-only (sheets/dialogs)
def C(sel): return ("click", sel)
def T(sel, text): return ("type", sel, text)

FLOWS = [
    # The list in each state.
    ("01-list-none", "/partners", {"share_list": []}, [], False),
    ("02-list-one", "/partners", {"share_list": ONE}, [], False),
    ("03-list-many", "/partners", {"share_list": MANY, "strict_asks": ASKS, "partner_blocks": BLOCKS}, [], False),
    ("04-list-pending", "/partners", {"share_list": PENDING}, [], False),
    ("05-list-error", "/partners", {"share_list": ERR}, [], False),
    ("06-list-long-names", "/partners", {"share_list": LONGS, "strict_asks": ASKS, "partner_blocks": BLOCKS[:1]}, [], False),
    # Invite someone.
    ("10-invite-from-empty", "/partners", {"share_list": []}, [C(".empty .btn")], True),
    ("11-invite-they-see-me", "/partners", {"share_list": ONE}, [C(".fab")], True),
    ("12-invite-i-see-them", "/partners", {"share_list": ONE}, [C(".fab"), C("text=I see their days")], True),
    ("13-invite-link-made", "/partners", {"share_list": ONE, "share_invite": {"id": "s9", "code": "K7Q2PX"}}, [C(".fab"), C("text=Create link")], True),
    ("14-invite-error", "/partners", {"share_list": ONE, "share_invite": ("error", "You already have 5 open invites")}, [C(".fab"), C("text=Create link")], True),
    # Enter a code.
    ("20-code-empty", "/partners", {"share_list": ONE}, [C("text=Enter a code")], True),
    ("21-code-typed", "/partners", {"share_list": ONE}, [C("text=Enter a code"), T(".dialog input", "K7Q2PX")], True),
    # Get invited and accept (/join/:code).
    ("30-join-they-share", "/join/K7Q2PX", {"share_peek": {"kind": "give", "from": "Sam", "mine": False, "scope": SCOPE_CAT}}, [], False),
    ("31-join-they-ask", "/join/K7Q2PX", {"share_peek": {"kind": "ask", "from": "Sam", "mine": False}}, [], False),
    ("32-join-own-invite", "/join/K7Q2PX", {"share_peek": {"kind": "give", "from": "You", "mine": True}}, [], False),
    ("33-join-error", "/join/K7Q2PX", {"share_peek": ("error", "Invite not found or expired")}, [], False),
    ("34-join-long-name", "/join/K7Q2PX", {"share_peek": {"kind": "ask", "from": LONG, "mine": False}}, [], False),
    # What a partner sees.
    ("40-what-they-see", "/partners", {"share_list": MANY}, [C(".share-main:has-text('Priya')")], True),
    ("41-what-they-see-custom", "/partners", {"share_list": LONGS}, [C(".share-main:has(.sees)")], True),
    # End sharing.
    ("50-row-menu", "/partners", {"share_list": ONE}, [C("[aria-label='More']")], True),
    ("51-stop-sharing", "/partners", {"share_list": ONE}, [C("[aria-label='More']"), C("text=Stop sharing")], True),
    ("52-stop-seeing", "/partners", {"share_list": [share(2, "viewer", "Sam")]}, [C("[aria-label='More']"), C("text=Stop seeing")], True),
    # Partner asks and block notices (top of Partners).
    ("60-asks-and-blocks", "/partners", {"share_list": [share(1, "owner", "Sam", scope=SCOPE_ALL), share(2, "viewer", "Sam")], "strict_asks": ASKS, "partner_blocks": BLOCKS}, [], True),
    # A partner's dashboard.
    ("70-partner-dashboard", "/partners/s2", {"share_list": MANY}, [], True),
    ("71-partner-dashboard-ended", "/partners/s2", {"share_view": ("error", "Not shared")}, [], True),
]


def run(p, out, name, path, rpcs, steps, vp_only, dark):
    state = {k: S.FX[k] for k in ("devices", "categories", "block_sets", "phone_profiles")}
    state["settings"] = [dict(S.FX["settings"], appearance={"theme": "dark" if dark else "light", "accent": "purple"})]
    state["usage_events"] = S.FX["events"]
    ctx = p.new_context(viewport={"width": 412, "height": 915}, timezone_id="Asia/Calcutta", device_scale_factor=2, has_touch=True)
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
    ctx.add_init_script(S.INIT % (S.NOW_MS, "true", json.dumps(S.SESSION), theme, "true", "true"))
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(S.BASE + path + "?embed=android")
    page.wait_for_timeout(1500)
    for st in steps:
        if st[0] == "click": page.locator(st[1]).first.click()
        elif st[0] == "type": page.locator(st[1]).first.fill(st[2])
        page.wait_for_timeout(600)
    if not vp_only:
        full = page.evaluate("() => { const m = document.querySelector('.main'); return m ? m.scrollHeight - m.clientHeight : 0 }")
        if full > 0:
            page.set_viewport_size({"width": 412, "height": min(915 + full, 4000)})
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

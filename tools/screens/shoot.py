"""Screenshots of the web app with a fake Supabase (fixture.json). Usage: shoot.py OUTDIR [filter]"""
import json, sys, re, os, datetime as dt, urllib.parse as up  # noqa
from playwright.sync_api import sync_playwright

# GK_FIXTURE=fixture_worst.json picks the worst case (fixture_worst.py).
FX = json.load(open(os.path.join(os.path.dirname(__file__), os.environ.get("GK_FIXTURE", "fixture.json"))))
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/shots"
ONLY = sys.argv[2] if len(sys.argv) > 2 and __name__ == "__main__" else ""
os.makedirs(OUT, exist_ok=True)
BASE = "http://localhost:4173"
NOW_MS = int(dt.datetime.fromisoformat(FX["now"]).timestamp() * 1000)

def ts(v):
    try: return dt.datetime.fromisoformat(v.replace("Z", "+00:00")).timestamp()
    except Exception: return None

def match(row, key, expr):
    op, _, val = expr.partition(".")
    cur = row.get(key)
    if op == "eq":
        return str(cur).lower() == val.lower() if isinstance(cur, bool) else str(cur) == val
    if op == "in":
        return str(cur) in [x.strip('"') for x in val.strip("()").split(",")]
    if op == "not" and val == "is.null": return cur is not None
    if op == "is" and val == "null": return cur is None
    if op not in ("gte", "gt", "lt", "lte"): return True  # or=(…), ilike…: not modelled, keep the row
    a, b = ts(str(cur)) if cur else None, ts(val)
    if a is None or b is None: a, b = cur, val
    return {"gte": a >= b, "gt": a > b, "lt": a < b, "lte": a <= b}.get(op, True)

# Answers for RPCs the pages need to finish loading (synthetic partners: one who sees you, one you see, one open invite).
RPC_DEFAULTS = {
    "share_list": [
        {"id": "s1", "role": "owner", "status": "active", "mine": True, "partner": "Sam", "code": None, "created_at": "2026-11-20T10:00:00Z", "accepted_at": "2026-11-20T10:05:00Z",
         "scope": {"apps": True, "titles": True, "addresses": True, "categories": True, "timeline": True, "devices": True}},
        {"id": "s2", "role": "viewer", "status": "active", "mine": False, "partner": "Sam", "code": None, "created_at": "2026-11-21T10:00:00Z", "accepted_at": "2026-11-21T10:05:00Z"},
        {"id": "s3", "role": "owner", "status": "pending", "mine": True, "partner": None, "code": "K7Q2PX", "created_at": "2026-11-29T18:00:00Z", "accepted_at": None},
    ],
    "strict_asks": {"mine": [], "theirs": []},
    "partner_blocks": [], "share_blocks": [], "merge_phones": None, "link_browsers": None,
}
# A partner's dashboard (/partners/s2): Sam's days are the synthetic account's own (share_view + the share-events function).
RPC_DEFAULTS["share_view"] = {"name": "Sam", "devices": FX["devices"], "categories": FX["categories"], "settings": FX["settings"],
                              "scope": {"apps": True, "titles": True, "addresses": True, "categories": True, "timeline": True, "devices": True}}

def handle(state):
    def h(route):
        req = route.request
        u = up.urlparse(req.url)
        path = u.path
        q = up.parse_qsl(u.query)
        if path.startswith("/auth/"):
            return route.fulfill(status=200, content_type="application/json", body=json.dumps({"id": FX["uid"], "email": "owner@example.com"}))
        if path == "/functions/v1/share-events" and req.method == "POST":
            body = json.loads(req.post_data or "{}")
            a, b = ts(body["from"]), ts(body["to"])
            events = [e for e in state.get("usage_events", FX["events"]) if a <= ts(e["started_at"]) < b]
            return route.fulfill(status=200, content_type="application/json", headers={"Access-Control-Allow-Origin": "*"}, body=json.dumps({"events": events}))
        m = re.match(r"/rest/v1/(rpc/)?(\w+)", path)
        if not m: return route.fulfill(status=404, body="")
        rpc, name = m.group(1), m.group(2)
        if rpc:
            if name in ("usage_rows", "usage_rows2"):
                body = json.loads(req.post_data or "{}")
                a, b = ts(body["p_from"]), ts(body["p_to"])
                rows = [r for r in state.get("usage_rows", FX["usage_rows"]) if a <= ts(r["first_at"]) < b]
            elif name == "strict_locked": rows = False
            elif name == "strict_quick":
                # Quick Strict: locked until now + p_minutes on top of the stored Strict Mode (never shorter).
                body = json.loads(req.post_data or "{}")
                cur = dict((state.get("settings") or [{}])[0].get("strict") or {})
                cur["quickUntil"] = max(cur.get("quickUntil") or 0, NOW_MS + int(body.get("p_minutes", 15)) * 60000)
                if state.get("settings"): state["settings"][0]["strict"] = cur
                rows = cur
            elif name == "pc_strict_quick":
                # A computer's Quick Strict (strict_computers): the same, on that computer's row.
                body = json.loads(req.post_data or "{}")
                pcs = state.setdefault("strict_computers", [])
                row = next((r for r in pcs if r["device_id"] == body.get("p_device")), None)
                if not row: row = {"device_id": body.get("p_device"), "strict": {"enabled": False}}; pcs.append(row)
                cur = dict(row["strict"] or {})
                cur["quickUntil"] = max(cur.get("quickUntil") or 0, NOW_MS + int(body.get("p_minutes", 15)) * 60000)
                row["strict"] = cur
                rows = cur
            elif name in RPC_DEFAULTS: rows = RPC_DEFAULTS[name]
            else: rows = None
        elif req.method == "POST":
            # Inserts: give the row an id, keep it, and return it (PostgREST "return=representation").
            import uuid
            body = json.loads(req.post_data or "{}")
            items = body if isinstance(body, list) else [body]
            for it in items:
                it.setdefault("id", str(uuid.uuid4())); it.setdefault("user_id", FX["uid"])
                state.setdefault(name, []).append(it)
            out = items if isinstance(body, list) else items[0]
            if "vnd.pgrst.object" not in req.headers.get("accept", "") and not isinstance(out, list): out = [out]
            return route.fulfill(status=201, content_type="application/json", headers={"Access-Control-Allow-Origin": "*"}, body=json.dumps(out))
        elif req.method != "GET":
            return route.fulfill(status=204, body="")
        else:
            rows = list(state.get(name, []))
            for k, v in q:
                if k in ("select", "order", "limit", "offset"): continue
                rows = [r for r in rows if match(r, k, v)]
            order = dict(q).get("order")
            if order:
                f = order.split(".")[0]
                rows.sort(key=lambda r: (r.get(f) is None, r.get(f)))
        headers = {"Access-Control-Allow-Origin": "*", "Access-Control-Expose-Headers": "Content-Range"}
        rng = req.headers.get("range")
        qd = dict(q)
        if isinstance(rows, list) and "offset" in qd and "limit" in qd and rpc:
            o, l = int(qd["offset"]), int(qd["limit"])
            rows = rows[o:o + l]
        if isinstance(rows, list):
            total = len(rows)
            if rng:
                s, e = map(int, rng.split("-"))
                rows = rows[s:e + 1]
            headers["Content-Range"] = f"0-{max(0, len(rows) - 1)}/{total}"
            if "vnd.pgrst.object" in req.headers.get("accept", ""):
                rows = rows[0] if rows else None
        return route.fulfill(status=200, content_type="application/json", headers=headers, body=json.dumps(rows))
    return h

SESSION = json.dumps({"access_token": "x", "refresh_token": "y", "expires_at": 4102444800, "expires_in": 3600, "token_type": "bearer",
                      "user": {"id": FX["uid"], "email": "owner@example.com", "aud": "authenticated", "role": "authenticated"}})
INIT = """
(() => {
  const OFF = %d - Date.now(); const D = Date;
  class FD extends D { constructor(...a) { if (a.length === 0) super(D.now() + OFF); else super(...a) } static now() { return D.now() + OFF } }
  window.Date = FD;
  if (%s) localStorage.setItem('sb-banaxfhwzjdjxojnxhnk-auth-token', %s); else localStorage.removeItem('sb-banaxfhwzjdjxojnxhnk-auth-token');
  localStorage.setItem('gk-theme', %s);
  if (%s) window.GatekeeperAndroid = { setSession() {}, setTheme() {}, syncNow() {}, open(p) { return String(p).startsWith('/phone/') }, setInsets() {},
    info() { return JSON.stringify({ platform: 'android', deviceId: %s, lastSyncAt: Date.now() - 60000, version: 'Build 37', permissionsLeft: 0, strict: { on: %s, locked: %s }, blockSeconds: 0, browsers: 2 }) } };
  if (%s) { const ins = () => { const st = document.documentElement.style; st.setProperty('--sat', '32px'); st.setProperty('--sab', '24px') };
    if (document.documentElement) ins(); document.addEventListener('DOMContentLoaded', ins) }  // the app's status bar and gesture bar (Dashboard.kt setInsets)
})();
"""

PAGES = [("today", "/"), ("day", "/day/2026-11-29"), ("week", "/week"), ("month", "/month/2026-11"),
         ("blocking", "/blocking"), ("blocking-phone", "/blocking/phone"), ("browser-editor", "/blocking/browser/" + FX["block_sets"][0]["id"]), ("hide-youtube", "/blocking/hide/youtube"), ("hide-instagram", "/blocking/hide/instagram"), ("hide-reddit", "/blocking/hide/reddit"), ("hide-twitter", "/blocking/hide/twitter"), ("phone-editor", f"/blocking/phone/{FX['devices'][4]['id']}/p2"),
         ("categories", "/categories"), ("set-general", "/settings/general"), ("set-appearance", "/settings/appearance"), ("strict", "/blocking/strict"),
         ("set-devices", "/settings/devices"), ("set-account", "/settings/account"), ("login", "/")]
WIDTHS = [1600, 1280, 1100, 820, 400]

def shoot(p, name, path, width, dark=False, embed=False, signed=True, fx_override=None, height=None, strict=False, phone_locked=False, phone_id=None, wait=1800, desktop_id=None, suffix=""):
    state = {k: FX[k] for k in ("devices", "categories", "block_sets", "phone_profiles")}
    state["settings"] = [dict(FX["settings"], appearance={"theme": "dark" if dark else "light", "accent": "purple"})]
    state["usage_events"] = FX["events"]
    if fx_override: state.update(fx_override)
    if strict: state["settings"] = [dict(state["settings"][0], strict={"enabled": True, "method": "cooldown", "cooldownMinutes": 15, "unlockMinutes": 15})]
    h = height or (900 if width >= 820 else 860)
    ctx = p.new_context(viewport={"width": width, "height": h}, timezone_id="Asia/Calcutta", device_scale_factor=1 if width > 500 else 2)
    ctx.route(re.compile(r"https://.*supabase\.co/.*"), handle(state))
    theme = json.dumps("dark" if dark else "light")
    ctx.add_init_script(INIT % (NOW_MS, "true" if signed else "false", json.dumps(SESSION), theme, "true" if embed else "false", json.dumps(phone_id or "00000000-0000-0000-0000-00000000000f"), "true" if phone_locked else "false", "true" if phone_locked else "false", "true" if embed else "false"))
    # The Windows app's bridge: the dashboard knows which computer it is on (Strict Mode's "This computer").
    if desktop_id: ctx.add_init_script("window.GatekeeperDesktop = { setSession() {}, setTitleBar() {}, info() { return JSON.stringify({ version: 'Build 30', deviceId: %s, pending: 0, tracking: true }) } };" % json.dumps(desktop_id))
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(BASE + path + ((("&" if "?" in path else "?") + "embed=android") if embed else ""))
    page.wait_for_timeout(wait)
    try: page.wait_for_function("!document.querySelector('.skeleton')", timeout=12000)  # a month is sixty days of requests here
    except Exception: print("STILL LOADING", name, width)
    # Capture the whole scrolled page: grow the viewport by whatever scrolls furthest (a phone's .main; on a
    # computer the sheet, or either half of a list and detail page). height=… keeps the window as it is.
    full = page.evaluate("() => Math.max(0, ...[...document.querySelectorAll('.main, .pg-body, .split-list, .pane-body, .where-list, .where-detail')].map((m) => m.scrollHeight - m.clientHeight))")
    if full and full > 0 and not height:
        page.set_viewport_size({"width": width, "height": min(h + full, 6000)})
        page.wait_for_timeout(500)
    fn = f"{OUT}/{name}_{width}{'_dark' if dark else ''}{'_embed' if embed else ''}{'_strict' if strict else ''}{'_phonelocked' if phone_locked else ''}{suffix}.png"
    page.screenshot(path=fn)
    ctx.close()
    if errs: print("ERRORS", fn, errs[:3])
    return fn

if __name__ == "__main__":
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
        p.chromium_ = b
        class P:  # adapter so shoot() can call new_context
            new_context = b.new_context
        for name, path in PAGES:
            if ONLY and not re.search(ONLY, name): continue
            for w in WIDTHS:
                print(shoot(P, name, path, w, signed=name != "login"))
        b.close()

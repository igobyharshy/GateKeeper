import json, re, sys, time
import os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
sys.argv = [sys.argv[0]] + ['/tmp/x']
import shoot as S
from playwright.sync_api import sync_playwright

SC_ALL = {"apps": True, "titles": True, "addresses": True, "categories": True, "timeline": True, "devices": True}
SC_CAT = {"apps": False, "titles": False, "addresses": False, "categories": True, "timeline": True, "devices": True}
SC_SCORE = {k: False for k in SC_ALL}
def share(i, role, name, status="active", scope=None, code=None, day=20, mine=None):
    return {"id": i, "role": role, "status": status, "mine": (role == "owner") if mine is None else mine, "partner": name, "code": code,
            "created_at": f"2026-11-{day:02d}T10:00:00Z", "accepted_at": None if status == "pending" else f"2026-11-{day:02d}T10:05:00Z",
            "scope": scope if role == "owner" else None}

class World:
    """Stateful fake backend for the partner RPCs. Records every call."""
    def __init__(self, shares=None, asks=None, blocks=None, peek=None):
        self.shares = shares or []; self.asks = asks or []; self.blocks = blocks or []
        self.peek = peek; self.calls = []; self.fail = {}; self.delay = {}; self.n = 100
        self.peek_fn = None; self.accept_result = None
    def log(self, name, body): self.calls.append((time.time(), name, body))
    def names(self): return [c[1] for c in self.calls]
    def count(self, n): return sum(1 for c in self.calls if c[1] == n)
    def rpc(self, name, body):
        self.log(name, body)
        if name in self.fail:
            f = self.fail[name]
            if f == 'net': return ('abort',)
            return ('err', f)
        if name == 'share_list': return self.shares
        if name == 'strict_asks': return {"mine": [], "theirs": self.asks}
        if name == 'partner_blocks': return self.blocks
        if name == 'share_invite':
            self.n += 1
            kind = body.get('p_kind')
            code = f"NEW{self.n}XYZW"[:8]
            sid = f"n{self.n}"
            self.shares.append(share(sid, 'owner' if kind == 'give' else 'viewer', None, 'pending', body.get('p_scope'), code, 30, mine=True))
            return {"id": sid, "code": code}
        if name == 'share_set_scope':
            for s in self.shares:
                if s['id'] == body['p_id']: s['scope'] = body['p_scope']
            return body['p_scope']
        if name == 'share_end':
            self.shares = [s for s in self.shares if s['id'] != body['p_id']]
            return None
        if name == 'share_peek':
            if self.peek_fn: return self.peek_fn(body)
            return self.peek
        if name == 'share_accept':
            return self.accept_result or {"id": "acc1"}
        if name == 'strict_answer':
            self.asks = [a for a in self.asks if a['id'] != body['p_id']]
            return None
        return None

def make_ctx(p, world, width=412, height=915, dark=False, embed=True, touch=True):
    state = {k: S.FX[k] for k in ("devices", "categories", "block_sets", "phone_profiles")}
    state["settings"] = [dict(S.FX["settings"], appearance={"theme": "dark" if dark else "light", "accent": "purple"})]
    state["usage_events"] = S.FX["events"]
    ctx = p.new_context(viewport={"width": width, "height": height}, timezone_id="Asia/Calcutta", device_scale_factor=2 if width < 500 else 1, has_touch=touch, permissions=['clipboard-read','clipboard-write'], base_url=None)
    base = S.handle(state)
    def h(route):
        u = route.request.url
        m = re.search(r"/rest/v1/rpc/(\w+)", u)
        hd = {"Access-Control-Allow-Origin": "*"}
        if m and m.group(1) in ('share_list','strict_asks','partner_blocks','share_invite','share_set_scope','share_end','share_peek','share_accept','strict_answer'):
            try: body = json.loads(route.request.post_data or '{}')
            except Exception: body = {}
            d = world.delay.get(m.group(1))
            if d: time.sleep(d)
            r = world.rpc(m.group(1), body)
            if isinstance(r, tuple):
                if r[0] == 'abort': return route.abort()
                return route.fulfill(status=400, content_type="application/json", headers=hd, body=json.dumps({"message": r[1], "code": "P0001"}))
            return route.fulfill(status=200, content_type="application/json", headers=hd, body=json.dumps(r))
        return base(route)
    ctx.route(re.compile(r"https://.*supabase\.co/.*"), h)
    theme = json.dumps("dark" if dark else "light")
    ctx.add_init_script(S.INIT % (S.NOW_MS, "true", json.dumps(S.SESSION), theme, "true" if embed else "false", "true" if embed else "false"))
    return ctx

def open_page(ctx, path, base=None, wait=1500):
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.errs = errs
    page.goto((base or S.BASE) + path + ("?embed=android" if base is None else ""))
    page.wait_for_timeout(wait)
    return page

def toasts(page):
    return page.evaluate("() => [...document.querySelectorAll('.snackbar, .toast, [role=status]')].map(e=>e.innerText)")

def slow(ctx, name, ms):
    ctx.add_init_script("""(()=>{const f=window.fetch;window.fetch=function(u,o){const s=String(u&&u.url||u);const d=(window.__slow||{});for(const k in d){if(s.includes('/rpc/'+k))return new Promise(r=>setTimeout(r,d[k])).then(()=>f.apply(this,arguments))}return f.apply(this,arguments)}})();window.__slow=Object.assign(window.__slow||{},{%s:%d});""" % (name, ms))
def hist(page): return page.evaluate("()=>[history.length, location.pathname, JSON.stringify(history.state&&history.state.usr||null).slice(0,80)]")

# Round 2, part C: desktop (1280 and 861 px) of this branch (:4173) against a build of origin/main (:4174).
# Run `vite preview --port 4174` from a worktree of origin/main. Pixel diff + text + sidebar dot.
import os
from common import *
from PIL import Image, ImageChops
OUT = '/tmp/claude-0/s/456953363934/scratchpad/desk'; os.makedirs(OUT, exist_ok=True)
GIVE = {"kind": "give", "from": "Robin", "mine": False, "scope": SC_CAT}
ASK = {"id": "a1", "who": "Alex", "where": "Pixel 8", "action": "unlock", "minutes": 15, "asked_at": "2026-11-30T15:55:00Z"}
ORPHAN = {"id": "a9", "who": "Nobody Known", "where": "X", "action": "off", "minutes": None, "asked_at": "2026-11-30T15:50:00Z"}
BL = {"id":"b1","share":"s5","who":"Alex","at":"2026-11-30T15:40:00Z","kind":"site","what":"reddit.com","app_name":None,"device":"PC"}
MANY = [share('s1','owner','Sam',scope=SC_CAT), share('s2','viewer','Sam'), share('s5','viewer','Alex'), share('s4','owner','Priya',scope=SC_SCORE), share('w1','owner',None,'pending',None,'K7Q2PX9M',29)]
CASES = [
  ('many', '/partners', dict(shares=MANY, asks=[ASK], blocks=[BL])),
  ('many-orphan', '/partners', dict(shares=MANY, asks=[ASK, ORPHAN], blocks=[BL])),
  ('none', '/partners', dict(shares=[])),
  ('onlyblocks-unlisted', '/partners', dict(shares=[share('s5','viewer','Alex')], blocks=[dict(BL, share='zz')])),
  ('join-give', '/join/ABCD2345', dict(shares=[], peek=GIVE)),
  ('join-ask', '/join/ABCD2345', dict(shares=[], peek={"kind":"ask","from":"Robin","mine":False})),
  ('join-dead', '/join/ABCD2345', dict(shares=[], peek=None, fail={'share_peek':'This invite is no longer valid'})),
  ('partner-dash', '/partners/s2', dict(shares=MANY)),
  ('person-redirect', '/partners/p/s5', dict(shares=[share('s5','viewer','Alex')])),
  ('dashboard-dot', '/', dict(shares=MANY, asks=[ORPHAN])),
  ('settings-dot', '/settings', dict(shares=[], blocks=[dict(BL, share='zz')])),
]
def shots(b, port, tag, width):
    out = {}
    for name, path, kw in CASES:
        w = World(**{k:v for k,v in kw.items() if k!='fail'}); w.fail.update(kw.get('fail',{}))
        ctx = make_ctx(b, w, width=width, height=900, embed=False, touch=False)
        page = ctx.new_page(); page.goto(f'http://localhost:{port}{path}'); page.wait_for_timeout(3500)
        fn = f'{OUT}/{tag}_{width}_{name}.png'; page.screenshot(path=fn)
        dot = page.evaluate("()=>[document.querySelectorAll('.nav-dot').length, document.querySelectorAll('.nav-badge').length]")
        out[name] = (fn, page.url.replace(f':{port}',''), page.evaluate("()=>document.querySelector('.main')?.innerText||document.body.innerText"), dot, w.names().count('share_list'))
        ctx.close()
    return out
bad = 0
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for width in (1280, 861):
        A = shots(b, 4173, 'br', width); M = shots(b, 4174, 'main', width); M2 = shots(b, 4174, 'main2', width)
        for k in A:
            ia, im, i2 = [Image.open(x[k][0]).convert('RGB') for x in (A, M, M2)]
            diff = ImageChops.difference(ia, im).getbbox() if ia.size == im.size else 'size'
            base = ImageChops.difference(im, i2).getbbox()
            same = diff is None or (diff is not None and base is not None and False)
            txt = A[k][2] == M[k][2]; url = A[k][1] == M[k][1]; dot = A[k][3] == M[k][3]
            ok = (diff is None) and txt and url and dot
            bad += 0 if ok else 1
            print(('PASS' if ok else 'FAIL'), width, k, 'urls', A[k][1], M[k][1], 'px', diff, 'main-vs-main', base, 'text', txt, 'dots br/main', A[k][3], M[k][3], 'share_list br/main', A[k][4], M[k][4])
    b.close()
raise SystemExit(1 if bad else 0)

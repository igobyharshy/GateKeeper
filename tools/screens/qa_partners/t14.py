from common import *
from PIL import Image, ImageChops
GIVE = {"kind": "give", "from": "Robin", "mine": False, "scope": SC_CAT}
def shots(b, port, tag):
    out = {}
    for name, path, kw in [
        ('many', '/partners', dict(shares=[share('s1','owner','Sam',scope=SC_CAT), share('s2','viewer','Sam'), share('s5','viewer','Alex'), share('s4','owner','Priya',scope=SC_SCORE), share('w1','owner',None,'pending',None,'K7Q2PX9M',29)], asks=[{"id":"a1","who":"Alex","where":"Pixel 8","action":"unlock","minutes":15,"asked_at":"2026-11-30T15:55:00Z"}], blocks=[{"id":"b1","share":"s5","who":"Alex","at":"2026-11-30T15:40:00Z","kind":"site","what":"reddit.com","app_name":None,"device":"PC"}])),
        ('none', '/partners', dict(shares=[])),
        ('join-give', '/join/ABCD2345', dict(shares=[], peek=GIVE)),
        ('join-ask', '/join/ABCD2345', dict(shares=[], peek={"kind":"ask","from":"Robin","mine":False})),
        ('join-dead', '/join/ABCD2345', dict(shares=[], peek=None, fail={'share_peek':'This invite is no longer valid'})),
        ('person-redirect', '/partners/p/s5', dict(shares=[share('s5','viewer','Alex')])),
    ]:
        w = World(**{k:v for k,v in kw.items() if k!='fail'}); w.fail.update(kw.get('fail',{}))
        ctx = make_ctx(b, w, width=1280, height=900, embed=False, touch=False)
        page = ctx.new_page(); page.goto(f'http://localhost:{port}{path}'); page.wait_for_timeout(4000)
        fn = f'd_{tag}_{name}.png'; page.screenshot(path=fn); out[name] = (fn, page.url.replace(f':{port}',''), page.evaluate("()=>document.querySelector('.main')?.innerText||document.body.innerText"))
        ctx.close()
    return out
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    A = shots(b, 4173, "br"); M = shots(b, 4174, "main"); M2 = shots(b, 4174, "main2"); b.close()
for k in A:
    ia, im = Image.open(A[k][0]).convert('RGB'), Image.open(M[k][0]).convert('RGB')
    diff = ImageChops.difference(ia, im).getbbox() if ia.size == im.size else 'size'
    print(k, 'url', A[k][1], M[k][1], 'pixel diff bbox:', diff, 'text same:', A[k][2]==M[k][2])
for k in M:
    ia, im = Image.open(M[k][0]).convert('RGB'), Image.open(M2[k][0]).convert('RGB')
    print('baseline main vs main', k, ImageChops.difference(ia, im).getbbox())

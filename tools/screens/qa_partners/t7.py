from h import *
GIVE = {"kind": "give", "from": "Robin", "mine": False, "scope": SC_CAT}
JS = """()=>[...document.querySelectorAll('button,[role=radio],[role=menuitem],[role=switch],a,input,label')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!='hidden'}).map(e=>{const r=e.getBoundingClientRect();return [e.tagName+'.'+(e.className||'').toString().slice(0,30), (e.innerText||e.getAttribute('aria-label')||'').slice(0,25).replace(/\\n/g,' '), Math.round(r.width), Math.round(r.height)]}).filter(x=>x[3]<44||x[2]<44)"""
shares = [share('s1','owner','Sam',scope=SC_CAT), share('s2','viewer','Sam'), share('s5','viewer','Alex'), share('w1','owner',None,'pending',None,'K7Q2PX9M',29)]
asks = [{"id": "a1", "who": "Alex", "where": "Pixel 8", "action": "unlock", "minutes": 15, "asked_at": "2026-11-30T15:55:00Z"}]
blocks = [{"id": f"b{i}", "share": "s5", "who": "Alex", "at": f"2026-11-30T{10+i:02d}:10:00Z", "kind": "site", "what": f"site{i}.com", "app_name": None, "device": "PC"} for i in range(12)]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    def view(name, path, steps=(), peek=GIVE, **kw):
        w = World(shares=list(shares), asks=list(asks), blocks=list(blocks), peek=peek); ctx = make_ctx(b, w, width=360, height=740)
        page = open_page(ctx, path)
        for s in steps: s(page); page.wait_for_timeout(700)
        print('##', name)
        for x in page.evaluate(JS): print('  ', x)
        ctx.close()
    view('list', '/partners')
    view('empty', '/partners', ) 
    view('menu', '/partners', [lambda pg: pg.locator('.fab').click()])
    view('share sheet', '/partners', [lambda pg: pg.locator('.fab').click(), lambda pg: pg.locator('text=Share my days').click(), lambda pg: pg.locator('text=Pick each part').click()])
    view('code sheet', '/partners', [lambda pg: pg.locator('.fab').click(), lambda pg: pg.locator('text=I have a code or link').click()])
    view('waiting sheet', '/partners', [lambda pg: pg.locator('text=Link to share your days').click()])
    view('person alex', '/partners/p/s5')
    view('person sam', '/partners/p/s2')
    view('join', '/join/ABCD2345')
    b.close()

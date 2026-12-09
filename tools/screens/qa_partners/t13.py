from common import *
dot = lambda page: page.locator('.nav-dot').count()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    blocks = [{"id":"b1","share":"s5","who":"Alex","at":"2026-11-30T15:40:00Z","kind":"site","what":"reddit.com","app_name":None,"device":"PC"},
              {"id":"b2","share":"s6","who":"Mia","at":"2026-11-30T15:00:00Z","kind":"limit","what":None,"app_name":None,"device":None}]
    sh = [share('s5','viewer','Alex'), share('s6','viewer','Mia')]
    w = World(shares=sh, blocks=blocks); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    print('dot on list', dot(page), mainx(page))
    page.locator('.pp-row-main', has_text='Alex').click(); page.wait_for_timeout(600)
    print('person Alex: dot', dot(page), '(nav hidden?)', page.locator('.nav, nav').first.is_visible() if page.locator('.nav, nav').count() else 'no nav')
    page.go_back(); page.wait_for_timeout(600)
    print('back list: dot', dot(page), mainx(page))
    page.locator('.pp-row-main', has_text='Mia').click(); page.wait_for_timeout(600); page.go_back(); page.wait_for_timeout(600)
    print('after Mia: dot', dot(page), mainx(page))
    # reload: persisted
    page.reload(); page.wait_for_timeout(1500); print('after reload dot', dot(page))
    # dot on other pages (dashboard)
    ctx.close()
    # ask unmatched: dot stays but no ask visible
    w = World(shares=[share('s5','viewer','Alex')], asks=[{"id":"a9","who":"Someone Else","where":"X","action":"unlock","minutes":15,"asked_at":"2026-11-30T15:55:00Z"}])
    ctx = make_ctx(b, w); page = open_page(ctx, '/partners'); print('orphan ask: dot', dot(page), '|', mainx(page)); ctx.close()
    # ask only (no blocks): dot clears after answering
    w = World(shares=[share('s5','viewer','Alex')], asks=[{"id":"a9","who":"Alex","where":"X","action":"unlock","minutes":15,"asked_at":"2026-11-30T15:55:00Z"}])
    ctx = make_ctx(b, w); page = open_page(ctx, '/partners'); print('ask: dot', dot(page)); page.locator('.pp-need .btn', has_text='Allow').click(); page.wait_for_timeout(1500); print(' after allow dot', dot(page)); ctx.close()
    # Navigation icon filled on all routes
    w = World(shares=[share('s5','viewer','Alex')], peek={"kind":"give","from":"R","mine":False,"scope":SC_CAT}); ctx = make_ctx(b, w)
    for path in ('/partners','/partners/p/s5','/partners/s5','/join/ABCD2345'):
        page = open_page(ctx, path)
        print(path, 'nav visible', page.locator('.nav').first.is_visible() if page.locator('.nav').count() else 'n/a', 'active icon', page.evaluate("()=>{const a=document.querySelector('.nav .on, .nav [aria-current]');return a?a.innerText+'|'+a.querySelector('svg')?.innerHTML.length:null}"))
    ctx.close()
    b.close()

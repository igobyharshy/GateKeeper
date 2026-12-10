# Round 2, part B: nav dot on every tab, toasts on other pages, share_list traffic from the nav bar.
from common import *
res = []
def check(name, ok, info=''):
    res.append((name, bool(ok))); print(('PASS ' if ok else 'FAIL ') + name + (f'  [{info}]' if (info != '' and not ok) else ''))
def badge(page): return page.locator('.navbar a[aria-label*="Partners"] .nav-badge').count()
def other_badges(page): return page.locator('.navbar a:not([aria-label*="Partners"]) .nav-badge').count()
ASK = {"id": "a1", "who": "Alex", "where": "Pixel 8", "action": "unlock", "minutes": 15, "asked_at": "2026-11-30T15:55:00Z"}
BLK = lambda sid, at="2026-11-30T15:40:00Z", i="b1": {"id": i, "share": sid, "who": "Alex", "at": at, "kind": "site", "what": "reddit.com", "app_name": None, "device": "PC"}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    # dot on each tab with an ask
    w = World(shares=[share('s5','viewer','Alex')], asks=[ASK]); ctx = make_ctx(b, w)
    for path in ('/', '/blocking', '/settings', '/partners'):
        page = open_page(ctx, path)
        check(f'B1 ask pending: Partners dot on {path}, no other tab has one', badge(page) == 1 and other_badges(page) == 0, (badge(page), other_badges(page), page.locator('.navbar').count()))
        if path == '/': ariaok = page.locator('.navbar a[aria-label="Partners, needs attention"]').count() == 1; check('B1 dot has accessible name', ariaok)
        page.close()
    ctx.close()
    # orphan ask lights dot, answering clears
    w = World(shares=[], asks=[ASK]); ctx = make_ctx(b, w); page = open_page(ctx, '/blocking')
    check('B2 orphan ask (nobody listed) lights the dot on Blocking', badge(page) == 1)
    page.locator('.navbar a', has_text='Partners').click(); page.wait_for_timeout(900)
    check('B2 and has a card on the list', page.locator('.pp-need').count() == 1, mainx(page))
    page.locator('.pp-need .btn', has_text='Allow').click(); page.wait_for_timeout(1500)
    check('B2 answering clears the dot', badge(page) == 0)
    ctx.close()
    # block of an unlisted share does not light; of a listed does; opening the person clears on all tabs
    w = World(shares=[share('s5','viewer','Alex')], blocks=[BLK('zz9', i='bz'), ]); ctx = make_ctx(b, w); page = open_page(ctx, '/')
    check('B3 block of an unlisted share: no dot', badge(page) == 0)
    ctx.close()
    w = World(shares=[share('s5','viewer','Alex')], blocks=[BLK('s5')]); ctx = make_ctx(b, w); page = open_page(ctx, '/settings')
    check('B4 unseen block of a listed person: dot on Settings tab view', badge(page) == 1)
    page.locator('.navbar a', has_text='Partners').click(); page.wait_for_timeout(900)
    check('B4 list still shows dot (not cleared by looking at the list)', badge(page) == 1)
    page.locator('.pp-row-main', has_text='Alex').click(); page.wait_for_timeout(700); page.go_back(); page.wait_for_timeout(700)
    check('B4 opening the person clears it', badge(page) == 0)
    page.locator('.navbar a', has_text='Blocking').click(); page.wait_for_timeout(600)
    check('B4 stays clear on Blocking', badge(page) == 0)
    # a newer block arrives (poll)
    w.blocks.insert(0, BLK('s5', at="2026-12-01T09:00:00Z", i='b2'))
    page.evaluate("()=>{document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('focus'))}"); page.wait_for_timeout(500)
    ctx.close()
    # share_list traffic: count while hopping tabs
    w = World(shares=[share('s5','viewer','Alex')]); ctx = make_ctx(b, w); page = open_page(ctx, '/')
    n0 = w.count('share_list')
    for t in ('Blocking', 'Settings', 'Dashboard', 'Blocking', 'Settings'):
        page.locator('.navbar a', has_text=t).click(); page.wait_for_timeout(300)
    n1 = w.count('share_list')
    check('B5 hopping 5 tabs does not refetch share_list on every hop (nav bar stays mounted)', n1 - n0 <= 1, (n0, n1))
    page.locator('.navbar a', has_text='Partners').click(); page.wait_for_timeout(800)
    print('   share_list calls on opening Partners from tabs:', w.count('share_list') - n1)
    ctx.close()
    # share_list failing: nav still renders, no page errors, ask dot still there
    w = World(shares=[share('s5','viewer','Alex')], asks=[ASK]); w.fail['share_list'] = 'net'; ctx = make_ctx(b, w); page = open_page(ctx, '/blocking')
    check('B6 share_list offline: ask still lights the dot, no page errors', badge(page) == 1 and not page.errs, page.errs)
    page.locator('.navbar a', has_text='Partners').click(); page.wait_for_timeout(900)
    print('   offline list page:', mainx(page)[:140])
    ctx.close()
    # toast from Partners survives a tab change and can be dismissed by time; does the toast host work on other pages
    w = World(shares=[share('s5','viewer','Alex'), share('s4','owner','Priya',scope=SC_SCORE)], asks=[ASK]); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    page.locator('.pp-need .btn', has_text='Allow').click(); page.wait_for_timeout(700)
    page.locator('.navbar a', has_text='Settings').click(); page.wait_for_timeout(500)
    check('B7 a snackbar from Partners stays across a tab change', page.locator('.snackbar').count() == 1)
    page.wait_for_timeout(5500)
    check('B7 and goes by itself', page.locator('.snackbar').count() == 0)
    # Undo snackbar: Stop on person page, then tab hop and Undo from another page
    page.locator('.navbar a', has_text='Partners').click(); page.wait_for_timeout(700)
    page.locator('.pp-row-main', has_text='Priya').click(); page.wait_for_timeout(700)
    page.locator('.pp-row.danger button', has_text='Stop sharing').first.click(); page.wait_for_timeout(500)
    page.locator('.navbar a', has_text='Settings').click(); page.wait_for_timeout(400)
    page.locator('.snackbar button', has_text='Undo').click(); page.wait_for_timeout(9000)
    check('B8 Undo tapped from another page still cancels the stop', w.count('share_end') == 0, w.names())
    ctx.close()
    # toast on another page: Settings device remove attempts; use generic: fail path of strict toggle? try Settings -> device remove
    w = World(shares=[]); ctx = make_ctx(b, w); page = open_page(ctx, '/settings')
    print('   settings text:', mainx(page)[:300])
    ctx.close()
    b.close()
bad = [n for n, ok in res if not ok]
print(len(res) - len(bad), '/', len(res), 'pass'); raise SystemExit(1 if bad else 0)

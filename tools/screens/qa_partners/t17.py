from common import *
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for gap in (60, 150, 300):
        w = World(shares=[]); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
        box = page.locator('text=Share my days').first.bounding_box(); x, y = box['x']+box['width']/2, box['y']+box['height']/2
        page.mouse.click(x, y); page.wait_for_timeout(gap); page.mouse.click(x, y); page.wait_for_timeout(1800)
        print('gap', gap, 'invites', w.count('share_invite'), 'ends', w.count('share_end'), 'dialog open', page.locator('.dialog').count(), 'toast', toasts(page)[:1], '| set_scope', w.count('share_set_scope'))
        ctx.close()
    # same with FAB menu items: tap FAB twice
    w = World(shares=[share('s1','owner','Sam',scope=SC_CAT)]); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    page.locator('.fab').dblclick(); page.wait_for_timeout(600); print('fab dblclick menu count', page.locator('[role=menu]').count(), page.evaluate("()=>history.length"))
    ctx.close()
    # cancel link failure
    w = World(shares=[share('w1','owner',None,'pending',None,'K7Q2PX9M',29)]); w.fail['share_end']='net'; ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    page.locator('text=Link to share your days').click(); page.wait_for_timeout(800); page.locator('text=Cancel link').click(); page.wait_for_timeout(9800)
    print('cancel fail toast', toasts(page)[:1], '| main', mainx(page)[:120]); ctx.close()
    # unsent link discard fails
    w = World(shares=[share('s1','owner','Sam',scope=SC_CAT)]); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    page.locator('.fab').click(); page.locator('text=Share my days').click(); page.wait_for_timeout(1000); w.fail['share_end']='net'
    page.go_back(); page.wait_for_timeout(1200); print('discard failed: main', mainx(page)[:200], '(link stays in server)'); ctx.close()
    # close while creating (slow invite)
    w = World(shares=[share('s1','owner','Sam',scope=SC_CAT)]); ctx = make_ctx(b, w); slow(ctx, 'share_invite', 1500); page = open_page(ctx, '/partners')
    page.locator('.fab').click(); page.locator('text=Share my days').click(); page.wait_for_timeout(500); page.go_back(); page.wait_for_timeout(2500)
    print('close-while-creating: invites', w.count('share_invite'), 'ends', w.count('share_end'), [s['id'] for s in w.shares]); ctx.close()
    # Copy then Back, then reopen: new link each time
    b.close()

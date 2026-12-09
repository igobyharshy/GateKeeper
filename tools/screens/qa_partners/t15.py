from common import *
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for wd in (860, 861):
        w = World(shares=[share('s1','owner','Sam',scope=SC_CAT)]); ctx = make_ctx(b, w, width=wd, height=900, embed=False, touch=False)
        page = ctx.new_page(); page.goto('http://localhost:4173/partners'); page.wait_for_timeout(1500)
        print(wd, 'phone page?', page.locator('.pp-list').count()>0, 'fab', page.locator('.fab').count())
        ctx.close()
    # resize with sheet open
    w = World(shares=[share('s1','owner','Sam',scope=SC_CAT)]); ctx = make_ctx(b, w, width=412, height=900, embed=True, touch=True)
    page = open_page(ctx, '/partners')
    page.locator('.fab').click(); page.locator('text=Share my days').click(); page.wait_for_timeout(1000)
    page.set_viewport_size({"width": 1280, "height": 900}); page.wait_for_timeout(1500)
    print('after widen: invites', w.count('share_invite'), 'ends', w.count('share_end'), 'shares', [(s['id'],s['status']) for s in w.shares])
    print('desktop text:', page.evaluate("()=>document.querySelector('.main').innerText").replace('\n',' | ')[:300])
    page.set_viewport_size({"width": 412, "height": 900}); page.wait_for_timeout(1500)
    print('after narrow again:', mainx(page)[:300], 'dialogs', page.locator('.dialog').count())
    # person page widen -> redirect
    ctx.close()
    w = mk(); ctx = make_ctx(b, w, width=412, height=900); page = open_page(ctx, '/partners/p/s5'); page.set_viewport_size({"width": 1280, "height": 900}); page.wait_for_timeout(1200); print('person widen ->', page.url)
    ctx.close(); b.close()

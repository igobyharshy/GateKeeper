from common import *
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    names = [f"Person {chr(65+i)}{chr(97+i%26)}" for i in range(25)]
    sh = [share(f's{i}','viewer',n) for i,n in enumerate(names)]
    w = World(shares=sh); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    top = lambda: page.evaluate("()=>document.querySelector('.main').scrollTop")
    page.evaluate("()=>document.querySelector('.main').scrollTo(0,700)"); page.wait_for_timeout(400); print('scrolled', top(), 'fab small', page.evaluate("()=>document.querySelector('.fab').className"))
    page.locator('.pp-row-main', has_text='Person Qq').first.scroll_into_view_if_needed(); y0 = top(); print('y0', y0)
    page.locator('.pp-row-main', has_text='Person Qq').first.click(); page.wait_for_timeout(700)
    print('person', page.url[-12:], 'scrollTop', top())
    page.locator('.pp-day-card').click(); page.wait_for_timeout(1500); print('dashboard', page.url[-14:], mainx(page)[:60])
    page.go_back(); page.wait_for_timeout(900); print('back1', page.url[-14:])
    page.go_back(); page.wait_for_timeout(1200); print('back2', page.url[-14:], 'scrollTop', top(), 'expected', y0)
    ctx.close()
    # Back to list scroll after hash: reload on person page then back
    w = World(shares=sh); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    page.locator('.pp-row-main', has_text='Person Dd').first.click(); page.wait_for_timeout(600)
    page.reload(); page.wait_for_timeout(1500); print('reload person:', page.url[-12:], mainx(page)[:30])
    page.go_back(); page.wait_for_timeout(900); print('after back from reloaded person:', page.url[-14:], mainx(page)[:30])
    ctx.close()
    # N more expansion pushes only below; undo snackbar shift
    blocks = [{"id": f"b{i}", "share": "s5", "who": "Alex", "at": f"2026-11-30T{5+i:02d}:10:00Z", "kind": "site", "what": f"site{i}.com", "app_name": None, "device": "PC"} for i in range(12)][::-1]
    w = World(shares=[share('s5','viewer','Alex'), share('s1','owner','Alex',scope=SC_CAT)], blocks=blocks); ctx = make_ctx(b, w); page = open_page(ctx, '/partners/p/s5')
    pos = lambda: page.evaluate("()=>[...document.querySelectorAll('.pp-sec, .pp-sub-head, .pp-day-card')].map(e=>Math.round(e.getBoundingClientRect().top))")
    a = pos(); page.locator('text=7 more').click(); page.wait_for_timeout(400); print('headings before/after expand', a, pos())
    ctx.close()
    b.close()

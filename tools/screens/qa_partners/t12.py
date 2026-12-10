from common import *
LONG = "Maximilian Alexander Featherstonehaugh-Wolfeschlegel Montgomery the Third of Carolina"
JS_ROWS = "()=>[...document.querySelectorAll('.pp-list > *')].map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.top),Math.round(r.height)]})"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    # loading skeleton -> loaded
    w = mk(); ctx = make_ctx(b, w); slow(ctx, 'share_list', 1800)
    page = open_page(ctx, '/partners', wait=500)
    print('loading rows', page.evaluate(JS_ROWS), 'fab', page.locator('.fab').count(), 'busy', page.locator('[aria-busy]').count())
    page.screenshot(path='loading.png')
    page.wait_for_timeout(2500)
    print('loaded rows', page.evaluate(JS_ROWS), 'fab', page.locator('.fab').count())
    ctx.close()
    # loading with 1 person: rows
    w = World(shares=[share('s1','owner','Sam',scope=SC_CAT)]); ctx = make_ctx(b, w); slow(ctx, 'share_list', 1500)
    page = open_page(ctx, '/partners', wait=400); a = page.evaluate(JS_ROWS); page.wait_for_timeout(2200); print('one person: loading', a[:1], 'loaded', page.evaluate(JS_ROWS)); ctx.close()
    # error -> try again
    w = mk(); w.fail['share_list']='net'; ctx = make_ctx(b, w); page = open_page(ctx, '/partners', wait=2500)
    print('error:', mainx(page), 'alert', page.locator('[role=alert]').count(), 'fab', page.locator('.fab').count())
    page.screenshot(path='error.png')
    del w.fail['share_list']; slow(ctx, 'share_list', 800)
    page.get_by_role('button', name='Try again').click(); page.wait_for_timeout(200)
    print(' during retry: busy', page.locator('[aria-busy]').count(), 'alert', page.locator('[role=alert]').count())
    page.wait_for_timeout(2000); print(' after retry:', mainx(page)[:60])
    ctx.close()
    # error on retry again
    w = mk(); w.fail['share_list']='net'; ctx = make_ctx(b, w); page = open_page(ctx, '/partners', wait=2500)
    page.get_by_role('button', name='Try again').click(); page.wait_for_timeout(1500); print('retry still failing:', mainx(page)[:60], 'alert', page.locator('[role=alert]').count()); ctx.close()
    # refresh fails with data on screen (poll after 60s: force by visibility? use clock) -> simulate: fail after load then trigger reload via focus/visibility
    w = mk(); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    w.fail['share_list']='net'
    page.evaluate("()=>{window.dispatchEvent(new Event('focus'));document.dispatchEvent(new Event('visibilitychange'))}"); page.wait_for_timeout(1000)
    print('after failing refresh:', mainx(page)[:40], 'alerts', page.locator('[role=alert]').count(), 'share_list calls', w.count('share_list')); ctx.close()
    # long names
    w = World(shares=[share('s1','owner',LONG,scope=SC_CAT), share('s2','viewer',LONG), share('s3','viewer','Z'*60), share('w1','viewer',None,'pending',None,'K7Q2PX9M',29,mine=True)],
              asks=[{"id":"a1","who":LONG,"where":"A very long device name that keeps going and going on","action":"unlock","minutes":15,"asked_at":"2026-11-30T15:55:00Z"}])
    ctx = make_ctx(b, w, width=360, height=740); page = open_page(ctx, '/partners')
    print('hscroll', page.evaluate("()=>[document.documentElement.scrollWidth, document.querySelector('.main').scrollWidth, innerWidth]"))
    page.screenshot(path='long.png')
    page.locator('.pp-row-main', has_text='ZZZZ').first.click(); page.wait_for_timeout(700)
    print('person Z hscroll', page.evaluate("()=>[document.documentElement.scrollWidth, document.querySelector('.main').scrollWidth, innerWidth]"))
    page.screenshot(path='long_person.png')
    page.go_back(); page.wait_for_timeout(500)
    page.locator('.pp-need-head').click(); page.wait_for_timeout(700)
    print('person long hscroll', page.evaluate("()=>[document.documentElement.scrollWidth, document.querySelector('.main').scrollWidth, innerWidth]"))
    page.screenshot(path='long_person2.png')
    page.go_back(); page.wait_for_timeout(500)
    page.locator('text=Link to see someone').click(); page.wait_for_timeout(700); page.screenshot(path='long_wait.png')
    ctx.close()
    # long peek name join
    w = World(shares=[], peek={"kind":"ask","from":LONG,"mine":False}); ctx = make_ctx(b, w, width=360, height=740); page = open_page(ctx, '/join/ABCD2345')
    print('join long hscroll', page.evaluate("()=>[document.documentElement.scrollWidth, document.querySelector('.main').scrollWidth, innerWidth]")); page.screenshot(path='long_join.png'); ctx.close()
    b.close()

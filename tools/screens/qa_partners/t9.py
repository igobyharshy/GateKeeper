from common import *
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    # LIST allow / not now
    for yes, label in ((True,'Allow'),(False,'Not now')):
        w = mk(); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
        r0 = page.evaluate("()=>[...document.querySelectorAll('.pp-list > *')].map(e=>Math.round(e.getBoundingClientRect().top))")
        page.locator('.pp-need .btn', has_text=label).click(); page.wait_for_timeout(250)
        print(label, 'folding class', page.evaluate("()=>!!document.querySelector('.pp-leave')"))
        page.wait_for_timeout(1200)
        print(label, [c[2] for c in w.calls if c[1]=='strict_answer'], toasts(page)[:1], '| list:', mainx(page)[:120])
        ctx.close()
    # failure cases
    for fail, nm in (('net','net'),('Already answered or too old','ended'),('Not found','raw')):
        w = mk(); w.fail['strict_answer']=fail; ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
        page.locator('.pp-need .btn', has_text='Allow').click(); page.wait_for_timeout(1500)
        print('answer fail', nm, toasts(page)[:1], '| list:', mainx(page)[:90])
        ctx.close()
    # double tap Allow
    w = mk(); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    page.locator('.pp-need .btn', has_text='Allow').dblclick(); page.wait_for_timeout(1500)
    print('dbl allow answers', [c[2] for c in w.calls if c[1]=='strict_answer'])
    # Allow then immediate Not now on person page for a2 (different ask)
    ctx.close()
    # Allow + Not now both clicked fast on the same card
    w = mk(); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    page.locator('.pp-need .btn', has_text='Allow').click()
    # R1: the buttons are inert for a beat after an answer, so a quick second tap (Not now) cannot land
    try: page.locator('.pp-need .btn', has_text='Not now').click(timeout=400); print('second tap landed (unexpected)')
    except Exception: print('second tap ignored (inert)')
    page.wait_for_timeout(1500)
    print('allow+notnow answers', [c[2] for c in w.calls if c[1]=='strict_answer'])
    ctx.close()
    b.close()

from h import *
def sheet_text(page): return page.evaluate("()=>document.querySelector('.dialog')?.innerText||''").replace('\n',' | ')
def mainx(page): return page.evaluate("()=>document.querySelector('.main').innerText").replace('\n',' | ')
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    base = [share('s1','owner','Sam',scope=SC_CAT)]
    # A. Send without navigator.share => copies, closes, listed
    w = World(shares=list(base)); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    print('navigator.share present?', page.evaluate("()=>typeof navigator.share"))
    page.locator('.fab').click(); page.locator('text=Share my days').click(); page.wait_for_timeout(1200)
    page.locator('.dialog button', has_text='Send link').click(); page.wait_for_timeout(900)
    print('A toasts', toasts(page)[:1], 'dialogs', page.locator('.dialog').count(), '| main', mainx(page)[-90:])
    print('A clipboard', page.evaluate("()=>navigator.clipboard.readText()"))
    print('A calls', w.names())
    ctx.close()
    # B. navigator.share present, resolves
    for mode in ('ok','abort','notallowed'):
        w = World(shares=list(base)); ctx = make_ctx(b, w)
        js = {'ok': "navigator.share = async()=>{window.__shared=1}", 'abort': "navigator.share = async()=>{throw new DOMException('x','AbortError')}", 'notallowed': "navigator.share = async()=>{throw new DOMException('x','NotAllowedError')}"}[mode]
        ctx.add_init_script(js)
        page = open_page(ctx, '/partners')
        page.locator('.fab').click(); page.locator('text=Share my days').click(); page.wait_for_timeout(1200)
        page.locator('.dialog button', has_text='Send link').click(); page.wait_for_timeout(900)
        print('B', mode, 'dialogs', page.locator('.dialog').count(), 'toast', toasts(page)[:1], 'calls', w.names()[3:])
        if mode == 'abort':
            page.go_back(); page.wait_for_timeout(700); print('  after close:', w.names()[3:])
        ctx.close()
    # C. clipboard blocked
    w = World(shares=list(base)); ctx = make_ctx(b, w)
    ctx.add_init_script("Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>Promise.reject(new Error('no'))}})")
    page = open_page(ctx, '/partners')
    page.locator('.fab').click(); page.locator('text=Share my days').click(); page.wait_for_timeout(1200)
    page.locator('.dialog button', has_text='Copy').click(); page.wait_for_timeout(600)
    print('C toast', toasts(page)[:1], 'dialog open', page.locator('.dialog').count())
    page.locator('.dialog button', has_text='Send link').click(); page.wait_for_timeout(600)
    print('C send toast', toasts(page)[:1], 'dialog open', page.locator('.dialog').count())
    page.go_back(); page.wait_for_timeout(700); print('  after close:', w.names()[3:])
    ctx.close()
    # D. create fails (offline) then retry
    w = World(shares=list(base)); w.fail['share_invite']='net'; ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    page.locator('.fab').click(); page.locator('text=Share my days').click(); page.wait_for_timeout(1500)
    print('D sheet', sheet_text(page))
    print('D buttons disabled', page.locator('.dialog button', has_text='Copy').is_disabled(), page.locator('.dialog button', has_text='Send link').is_disabled())
    del w.fail['share_invite']
    page.locator('.dialog button', has_text='Try again').click(); page.wait_for_timeout(900)
    print('D after retry', sheet_text(page)[:80], 'invites', w.count('share_invite'))
    ctx.close()
    # E. too many
    w = World(shares=list(base)); w.fail['share_invite']='Too many open invites. Cancel some first.'; ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    page.locator('.fab').click(); page.locator('text=Ask to see their days').click(); page.wait_for_timeout(1500)
    print('E sheet', sheet_text(page))
    page.go_back(); page.wait_for_timeout(500); print('E calls', w.names()[3:])
    # raw errors
    ctx.close()
    w = World(shares=list(base)); w.fail['share_invite']='Not found'; ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    page.locator('.fab').click(); page.locator('text=Ask to see their days').click(); page.wait_for_timeout(1500)
    print('E2 sheet', sheet_text(page))
    ctx.close()
    # F. set_scope fail -> snap back
    w = World(shares=list(base)); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    page.locator('.fab').click(); page.locator('text=Share my days').click(); page.wait_for_timeout(1200)
    w.fail['share_set_scope']='boom'
    page.locator('.pp-level', has_text='Score only').first.click(); page.wait_for_timeout(200)
    chk = lambda: page.evaluate("()=>[...document.querySelectorAll('.dialog [role=radio]')].map(e=>e.getAttribute('aria-checked'))")
    print('F immediately', chk()); page.wait_for_timeout(800); print('F after fail', chk(), toasts(page)[:1])
    # rapid taps, one fails? make success and tap 4 times quickly
    del w.fail['share_set_scope']; w.delay['share_set_scope']=0.4
    n0 = w.count('share_set_scope')
    for t in ('All my days','Score only','Categories','All my days'):
        page.locator('.pp-level', has_text=t).first.click(); page.wait_for_timeout(30)
    page.wait_for_timeout(2500)
    calls = [c[2]['p_scope'] for c in w.calls if c[1]=='share_set_scope'][n0-0:]
    print('F rapid calls', len(calls), 'last apps', calls[-1].get('apps'), 'checked', chk())
    ctx.close()
    b.close()

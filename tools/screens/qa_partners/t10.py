from common import *
def ends(w): return [(round(c[0]-T0,1), c[2]) for c in w.calls if c[1]=='share_end']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    # Stop sharing for Priya (sees me only), Undo
    w = mk(); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    page.locator('.pp-row-main', has_text='Priya').click(); page.wait_for_timeout(700)
    page.locator('text=Stop sharing my days').click(); T0=time.time(); page.wait_for_timeout(600)
    print('after stop:', dstate(page), toasts(page)[:1], '| list:', mainx(page)[:130])
    page.locator('.snackbar button, .snack button', has_text='Undo').first.click(); page.wait_for_timeout(500)
    print('after undo:', mainx(page)[:130]); 
    page.wait_for_timeout(9000); print('ends after undo+9s:', ends(w)); 
    ctx.close()
    # Stop, no undo -> end at 8s
    w = mk(); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    page.locator('.pp-row-main', has_text='Priya').click(); page.wait_for_timeout(700)
    page.locator('text=Stop sharing my days').click(); T0=time.time()
    page.wait_for_timeout(7000); print('at 7s ends', ends(w))
    page.wait_for_timeout(2500); print('at 9.5s ends', ends(w), '| list', mainx(page)[:100], '| toast', toasts(page)[:1])
    page.wait_for_timeout(3000); print('ends final', ends(w), 'share_list calls', w.count('share_list'))
    ctx.close()
    # Stop then poll (reload) shows the person while pending? trigger poll via visibility? simulate by calling reload: navigate list & wait. Use hidden page flush.
    w = mk(); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    page.locator('.pp-row-main', has_text='Priya').click(); page.wait_for_timeout(700)
    page.locator('text=Stop sharing my days').click(); T0=time.time(); page.wait_for_timeout(500)
    # simulate hidden
    page.evaluate("()=>{Object.defineProperty(document,'visibilityState',{get:()=> 'hidden',configurable:true});document.dispatchEvent(new Event('visibilitychange'))}")
    page.wait_for_timeout(800); print('hidden flush ends', ends(w))
    page.evaluate("()=>window.dispatchEvent(new Event('pagehide'))"); page.wait_for_timeout(500); print('after pagehide ends (should still be 1)', ends(w))
    ctx.close()
    # stop fails -> row returns + snackbar
    w = mk(); w.fail['share_end']='net'; ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    page.locator('.pp-row-main', has_text='Priya').click(); page.wait_for_timeout(700)
    page.locator('text=Stop sharing my days').click(); T0=time.time(); page.wait_for_timeout(9500)
    print('fail: toast', toasts(page)[:1], '| list', mainx(page)[:110]); ctx.close()
    # merged person Sam: stop sharing -> person stays w/ iSee; stop seeing next
    w = mk(); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    page.locator('.pp-row-main', has_text='Sam').click(); page.wait_for_timeout(700)
    page.locator('text=Stop sharing my days').click(); T0=time.time(); page.wait_for_timeout(600)
    print('Sam after stop sharing:', mainx(page)[:140], dstate(page))
    page.locator('.pp-row-main', has_text='Sam').click(); page.wait_for_timeout(700)
    print('Sam page now:', mainx(page)[:200])
    page.locator('text=Stop seeing their days').click(); page.wait_for_timeout(600)
    print('Sam after both stops:', mainx(page)[:140], toasts(page)[:1])
    page.wait_for_timeout(9500); print('ends', ends(w), '| list', mainx(page)[:140])
    ctx.close()
    # deep link person page then stop: back() falls back to /partners
    w = mk(); ctx = make_ctx(b, w); page = open_page(ctx, '/partners/p/s4')
    print('deeplink', dstate(page), mainx(page)[:60])
    page.locator('text=Stop sharing my days').click(); page.wait_for_timeout(800); print('after stop deeplink', dstate(page), mainx(page)[:80]); ctx.close()
    # not found id
    w = mk(); ctx = make_ctx(b, w); page = open_page(ctx, '/partners/p/nope', wait=1800)
    print('not found ->', dstate(page), toasts(page)[:1]); ctx.close()
    b.close()

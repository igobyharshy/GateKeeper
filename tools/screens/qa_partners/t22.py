from common import *
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    w = mk(); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    page.locator('.pp-row-main', has_text='Priya').click(); page.wait_for_timeout(600)
    page.locator('text=Stop sharing my days').click(); page.wait_for_timeout(400)
    page.evaluate("()=>{Object.defineProperty(document,'visibilityState',{get:()=> 'hidden',configurable:true});document.dispatchEvent(new Event('visibilitychange'));Object.defineProperty(document,'visibilityState',{get:()=> 'visible',configurable:true});document.dispatchEvent(new Event('visibilitychange'))}")
    page.wait_for_timeout(800)
    print('toast still shows undo:', toasts(page)[:1], 'ends', w.count('share_end'))
    page.locator('.snackbar button', has_text='Undo').first.click(); page.wait_for_timeout(800)
    print('after Undo tap: toast', toasts(page)[:1], '| list', mainx(page)[:90], '| ends', w.count('share_end'))
    ctx.close(); b.close()

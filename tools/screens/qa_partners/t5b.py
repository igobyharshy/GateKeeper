from h import *
def mainx(page): return page.evaluate("()=>document.querySelector('.main').innerText").replace('\n',' | ')
GIVE = {"kind": "give", "from": "Robin", "mine": False, "scope": SC_CAT}
ASK = {"kind": "ask", "from": "Robin", "mine": False}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    base = [share('s1','owner','Sam',scope=SC_CAT), share('w1','owner',None,'pending',None,'K7Q2PX9M',29)]
    def go(peek, path='/join/ABCD2345', shares=None, **fail):
        w = World(shares=list(shares if shares is not None else base), peek=peek); w.fail.update(fail)
        ctx = make_ctx(b, w); page = open_page(ctx, path); return w, ctx, page
    w, ctx, page = go(None, share_peek='net'); print('offline:', mainx(page)[:250]); 
    del w.fail['share_peek']; w.peek = GIVE
    page.get_by_role('button', name='Try again').click(); page.wait_for_timeout(700); print(' retry:', mainx(page)[:100]); ctx.close()
    w, ctx, page = go({"kind":"give","from":"You","mine":True}, path='/join/K7Q2PX9M'); print('own:', mainx(page)[:300])
    page.locator('.main .pp-send .btn').click(); page.wait_for_timeout(500); print(' copy label', page.locator('.main .pp-send .btn').inner_text().replace(chr(10),' '), 'toast', toasts(page)[:1]); ctx.close()
    # own, list not loaded/ code not in list
    w, ctx, page = go({"kind":"give","from":"You","mine":True}, path='/join/ZZZZ2222'); print('own-notinlist:', mainx(page)[:300]); ctx.close()
    # loading skeleton jump: slow peek
    w = World(shares=list(base), peek=GIVE); ctx = make_ctx(b, w); slow(ctx, 'share_peek', 1500)
    page = open_page(ctx, '/join/ABCD2345', wait=500)
    r1 = page.evaluate("()=>{const e=document.querySelector('.pp-bottom-actions');return e&&JSON.stringify(e.getBoundingClientRect())}")
    print('loading actions bar', r1, 'busy', page.locator('[aria-busy]').count())
    page.wait_for_timeout(2000)
    r2 = page.evaluate("()=>{const e=document.querySelector('.pp-bottom-actions');return e&&JSON.stringify(e.getBoundingClientRect())}")
    print('loaded actions bar', r2); ctx.close()
    # deep link /join with own code when shares not loaded yet (own link shows no buttons if list slow)
    w = World(shares=list(base), peek={"kind":"give","from":"You","mine":True}); ctx = make_ctx(b, w); slow(ctx, 'share_list', 1500)
    page = open_page(ctx, '/join/K7Q2PX9M', wait=600); print('own w/ slow list:', mainx(page)[:200]); page.wait_for_timeout(2200); print(' later:', mainx(page)[:200]); ctx.close()
    b.close()

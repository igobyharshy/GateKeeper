from h import *
def sheet_text(page): return page.evaluate("()=>document.querySelector('.dialog')?.innerText||''").replace('\n',' | ')
def mainx(page): return page.evaluate("()=>document.querySelector('.main').innerText").replace('\n',' | ')
GIVE = {"kind": "give", "from": "Robin", "mine": False, "scope": SC_CAT}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    base = [share('s1','owner','Sam',scope=SC_CAT), share('w1','owner',None,'pending',None,'K7Q2PX9M',29)]
    def start(peek=GIVE, **kw):
        w = World(shares=list(base), peek=peek); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
        page.locator('.fab').click(); page.locator('text=I have a code or link').click(); page.wait_for_timeout(900)
        return w, ctx, page
    # keyboard focus
    w, ctx, page = start()
    print('focused input?', page.evaluate("()=>document.activeElement.tagName"))
    inp = page.locator('.dialog input')
    inp.fill('ABCD234'); page.wait_for_timeout(500); print('7 chars: peeks', w.count('share_peek'), sheet_text(page)[-60:])
    inp.fill('ABCD2345'); page.wait_for_timeout(900)
    print('8 chars: peeks', w.count('share_peek'), 'url', page.url, 'hist', hist(page), 'dialogs', page.locator('.dialog').count())
    print('join text', mainx(page)[:200])
    page.wait_for_timeout(500)
    print('peeks after load', w.count('share_peek'))
    page.go_back(); page.wait_for_timeout(700); print('after Back:', page.url, 'dialogs', page.locator('.dialog').count())
    page.go_back(); page.wait_for_timeout(700); print('after Back2:', page.url)
    ctx.close()
    # pasted link variants
    for typed in ('https://gatekeeper.app/join/abcd2345', 'https://x.y/join/ABCD2345/', 'ABCD-2345', ' abcd 2345 ', 'http://localhost:4173/join/ABCD2345?x=1#y', 'ABCDEFGHJK'):
        w, ctx, page = start()
        page.locator('.dialog input').fill(typed); page.wait_for_timeout(900)
        print('typed', repr(typed), '-> peek', [c[2] for c in w.calls if c[1]=='share_peek'], page.url[-20:])
        ctx.close()
    # real paste event
    w, ctx, page = start()
    page.evaluate("()=>navigator.clipboard.writeText('https://gk.example/join/QWER2345')")
    page.locator('.dialog input').focus(); page.keyboard.press('Control+V'); page.wait_for_timeout(900)
    print('paste ->', [c[2] for c in w.calls if c[1]=='share_peek'], page.url[-20:]); ctx.close()
    # wrong
    w, ctx, page = start(); w.fail['share_peek']='This invite is no longer valid'
    page.locator('.dialog input').fill('ZZZZZZZZ'); page.wait_for_timeout(700)
    print('wrong:', sheet_text(page)[-110:], 'errcolor', page.evaluate("()=>!!document.querySelector('.dialog .c-error')"))
    page.locator('.dialog input').fill('ZZZZZZZ'); page.wait_for_timeout(300); print('typing again:', sheet_text(page)[-60:])
    page.locator('.dialog input').fill('ZZZZZZZY'); page.wait_for_timeout(500); print('again wrong:', sheet_text(page)[-80:], w.count('share_peek'))
    ctx.close()
    # offline
    w, ctx, page = start(); w.fail['share_peek']='net'
    page.locator('.dialog input').fill('ZZZZZZZZ'); page.wait_for_timeout(900)
    print('offline:', sheet_text(page)[-120:])
    del w.fail['share_peek']
    page.locator('.dialog button', has_text='Try again').click(); page.wait_for_timeout(900); print('retry ->', page.url[-20:], w.count('share_peek'))
    ctx.close()
    # raw errors
    for msg in ('Sign in first', 'Not found'):
        w, ctx, page = start(); w.fail['share_peek']=msg
        page.locator('.dialog input').fill('ZZZZZZZZ'); page.wait_for_timeout(700)
        print('raw', msg, '->', sheet_text(page)[-110:]); ctx.close()
    # own
    w, ctx, page = start(peek={"kind":"give","from":"You","mine":True})
    page.locator('.dialog input').fill('K7Q2PX9M'); page.wait_for_timeout(800)
    print('own:', sheet_text(page)[-150:], 'url', page.url[-15:])
    page.locator('.dialog button', has_text='Copy').click(); page.wait_for_timeout(400); print('own copy toast', toasts(page)[:1])
    ctx.close()
    # own but code not in list (e.g. older than...?)
    w, ctx, page = start(peek={"kind":"give","from":"You","mine":True})
    page.locator('.dialog input').fill('ZZZZ2222'); page.wait_for_timeout(800)
    print('own-not-in-list:', sheet_text(page)[-120:]); ctx.close()
    # slow peek: type then edit before result
    w, ctx, page = start(); 
    ctx.close()
    b.close()

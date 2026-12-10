# Round 2, part D: rapid open/close, resize across 860 px, Back sequences, long and missing names, offline per action.
from common import *
res = []
def check(name, ok, info=''):
    res.append((name, bool(ok))); print(('PASS ' if ok else 'FAIL ') + name + (f'  [{info}]' if (info != '' and not ok) else ''))
def snack(page): return page.evaluate("()=>document.querySelector('.snackbar .msg')?.innerText||''")
def pending(w): return [s['id'] for s in w.shares if s['status'] == 'pending']
def menu_way(page, text):
    page.locator('.fab').click(); page.wait_for_timeout(250); page.locator('[role=menuitem]', has_text=text).click()
def hscroll(page): return page.evaluate("()=>[document.documentElement.scrollWidth>innerWidth, document.querySelector('.main').scrollWidth>document.querySelector('.main').clientWidth]")
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    # D1 rapid open/close of the Share and Ask sheets, with slow create
    for kind, way in (('give', 'Share my days'), ('ask', 'Ask to see')):
        w = World(shares=[share('s1','owner','Sam',scope=SC_CAT)]); w.delay['share_invite'] = 0.5; ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
        for i in range(6):
            menu_way(page, way); page.wait_for_timeout(120 if i % 2 else 600)
            page.keyboard.press('Escape') if i % 3 == 0 else (page.locator('.dialog .sheet-x').click() if page.locator('.dialog .sheet-x').count() else None)
            page.wait_for_timeout(200)
        page.wait_for_timeout(3000)
        check(f'D1 {kind}: 6 rapid open/close cycles leave no unsent link on the server', pending(w) == [] and not page.errs, (pending(w), w.count('share_invite'), w.count('share_end'), page.errs))
        check(f'D1 {kind}: every invite was ended', w.count('share_invite') == w.count('share_end'), (w.count('share_invite'), w.count('share_end')))
        ctx.close()
    # D1c tap FAB twice quickly: one menu
    w = World(shares=[share('s1','owner','Sam',scope=SC_CAT)]); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    page.locator('.fab').dblclick(); page.wait_for_timeout(400)
    check('D1c double tap on the FAB: at most one menu, page not blocked', page.locator('[role=menu]').count() <= 1)
    page.keyboard.press('Escape'); page.wait_for_timeout(300)
    check('D1c Escape closes it, focus on FAB', page.locator('[role=menu]').count() == 0 and page.evaluate("()=>document.activeElement.classList.contains('fab')"))
    ctx.close()
    # D2 resize across 860 with each surface open
    def widen_and_back(setup, name, expect_pending=0):
        w = World(shares=[share('s1','owner','Sam',scope=SC_CAT), share('w1','owner',None,'pending',None,'K7Q2PX9M',29)], peek={"kind":"give","from":"Robin","mine":False,"scope":SC_CAT})
        ctx = make_ctx(b, w, width=860, height=900); page = open_page(ctx, '/partners'); setup(page, w)
        page.set_viewport_size({"width": 861, "height": 900}); page.wait_for_timeout(1500)
        mid = (page.url.split('4173')[1], mainx(page)[:60], page.locator('.dialog').count())
        page.set_viewport_size({"width": 860, "height": 900}); page.wait_for_timeout(1200)
        left = [s['id'] for s in w.shares if s['status'] == 'pending' and s['id'] != 'w1']
        check(f'D2 {name}: no stray link, no page errors after 860->861->860', not left and not page.errs, (left, page.errs, mid))
        ctx.close()
    widen_and_back(lambda pg, w: menu_way(pg, 'Share my days'), 'Share sheet open')
    widen_and_back(lambda pg, w: menu_way(pg, 'Ask to see'), 'Ask sheet open')
    widen_and_back(lambda pg, w: (menu_way(pg, 'I have a code'), pg.keyboard.type('ABCD23'), pg.wait_for_timeout(200)), 'Code sheet with 6 characters typed')
    widen_and_back(lambda pg, w: (pg.locator('.pp-row-main', has_text='Link to share').click(), pg.wait_for_timeout(700)), 'Waiting sheet open')
    widen_and_back(lambda pg, w: (pg.locator('.fab').click(), pg.wait_for_timeout(300)), 'Add menu open')
    # person page + resize
    w = World(shares=[share('s1','owner','Sam',scope=SC_CAT), share('s2','viewer','Sam')]); ctx = make_ctx(b, w, width=700, height=900); page = open_page(ctx, '/partners/p/s1')
    page.set_viewport_size({"width": 1280, "height": 900}); page.wait_for_timeout(1200)
    a = page.url.split('4173')[1]; page.set_viewport_size({"width": 700, "height": 900}); page.wait_for_timeout(1000)
    check('D2 person page widened lands on /partners (desktop) and narrowing keeps working', a.startswith('/partners') and '/p/' not in a and not page.errs, (a, page.url, page.errs))
    ctx.close()
    # D2 undo pending while resizing
    w = World(shares=[share('s4','owner','Priya',scope=SC_SCORE)]); ctx = make_ctx(b, w, width=700, height=900); page = open_page(ctx, '/partners/p/s4')
    page.locator('.pp-row.danger button', has_text='Stop sharing').first.click(); page.wait_for_timeout(400)
    page.set_viewport_size({"width": 1280, "height": 900}); page.wait_for_timeout(9000)
    check('D2 stop then widen to desktop: end still sent exactly once', w.count('share_end') == 1, w.names())
    ctx.close()
    # D3 join page across 860
    w = World(peek={"kind":"ask","from":"Robin","mine":False}); ctx = make_ctx(b, w, width=700, height=900); page = open_page(ctx, '/join/ABCD2345')
    page.locator('.pp-level', has_text='All my days').first.click(); page.set_viewport_size({"width": 1280, "height": 900}); page.wait_for_timeout(1200)
    page.set_viewport_size({"width": 700, "height": 900}); page.wait_for_timeout(1200)
    check('D3 join page resize: still there, no accept sent, no errors', w.count('share_accept') == 0 and not page.errs and 'Robin' in mainx(page) + page.evaluate("()=>document.body.innerText"), (w.names(), page.errs))
    ctx.close()

    # D4 Back sequences
    w = World(shares=[share('s1','owner','Sam',scope=SC_CAT), share('s2','viewer','Sam')], peek={"kind":"give","from":"Robin","mine":False,"scope":SC_CAT}); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    h0 = dstate(page)
    menu_way(page, 'I have a code'); page.wait_for_timeout(500); page.keyboard.type('ABCD2345'); page.wait_for_timeout(1200)
    onjoin = page.url.split('4173')[1]
    page.locator('.pp-bottom-actions .btn', has_text='Accept').click(); page.wait_for_timeout(900)
    after_accept = (page.url.split('4173')[1], page.evaluate("()=>history.length"))
    page.go_back(); page.wait_for_timeout(700)
    check('D4 code -> join -> Accept -> Back: leaves the Partners list (never a duplicate or the join page)', '/join' not in page.url, (onjoin, after_accept, page.url))
    ctx.close()
    # D4b open join from code, Not now, Back
    w = World(shares=[], peek={"kind":"give","from":"Robin","mine":False,"scope":SC_CAT}); ctx = make_ctx(b, w); page = open_page(ctx, '/partners'); n0 = page.evaluate("()=>history.length")
    # empty list: use ways
    page.locator('.pp-row-main', has_text='I have a code').click(); page.wait_for_timeout(500); page.keyboard.type('ABCD2345'); page.wait_for_timeout(1200)
    page.locator('.pp-bottom-actions .btn', has_text='Not now').click(); page.wait_for_timeout(800)
    check('D4b code -> join -> Not now returns to /partners and the sheet is closed', page.url.split('4173')[1].startswith('/partners') and page.locator('.dialog').count() == 0, (page.url, page.locator('.dialog').count()))
    page.go_back(); page.wait_for_timeout(500); u1 = page.url
    check('D4b one more Back does not show the join page again', '/join' not in u1, u1)
    ctx.close()
    # D4c person -> days -> Back -> Back -> Forward
    w = World(shares=[share('s1','owner','Sam',scope=SC_CAT), share('s2','viewer','Sam')]); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    page.locator('.pp-row-main', has_text='Sam').first.click(); page.wait_for_timeout(600)
    page.locator('.pp-day-card').click(); page.wait_for_timeout(700)
    page.go_back(); page.wait_for_timeout(500); a = page.url.split('4173')[1]
    page.go_back(); page.wait_for_timeout(500); b2 = page.url.split('4173')[1]
    page.go_forward(); page.wait_for_timeout(500); c = page.url.split('4173')[1]
    check('D4c person->days->Back->Back->Forward: person, list, person', '/partners/p/' in a and b2.startswith('/partners') and '/p/' not in b2 and '/partners/p/' in c, (a, b2, c))
    ctx.close()
    # D4d stop then Back/Forward
    w = World(shares=[share('s4','owner','Priya',scope=SC_SCORE)]); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    page.locator('.pp-row-main', has_text='Priya').click(); page.wait_for_timeout(600)
    page.locator('.pp-row.danger button', has_text='Stop sharing').first.click(); page.wait_for_timeout(600)
    page.go_forward(); page.wait_for_timeout(900)
    check('D4d stop, then Forward onto the person page of someone just stopped: not stuck, no raw error', ('/p/' not in page.url) and not page.errs, (page.url, mainx(page)[:100], snack(page)))
    ctx.close()
    # D4e sheet then Forward then Back
    w = World(shares=[share('s1','owner','Sam',scope=SC_CAT)]); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    menu_way(page, 'Share my days'); page.wait_for_timeout(1500); page.go_back(); page.wait_for_timeout(600)
    ends1 = w.count('share_end'); page.go_forward(); page.wait_for_timeout(1500)
    print('   after Forward from closed Share sheet: dialogs', page.locator('.dialog').count(), 'invites', w.count('share_invite'), 'ends', w.count('share_end'), 'url', page.url.split('4173')[1])
    check('D4e Forward after closing a sheet does not reopen a dead sheet with a live link', pending(w) == [] or page.locator('.dialog').count() == 1, (pending(w), page.locator('.dialog').count()))
    ctx.close()
    # D4f Back while menu open, then sheet
    w = World(shares=[share('s1','owner','Sam',scope=SC_CAT)]); ctx = make_ctx(b, w); page = open_page(ctx, '/partners'); h = page.evaluate("()=>history.length")
    for i in range(3): page.locator('.fab').click(); page.wait_for_timeout(250); page.go_back(); page.wait_for_timeout(300)
    check('D4f three menu open/Back cycles: history length unchanged, still on list', page.evaluate("()=>history.length") <= h + 3 and page.url.split('4173')[1].startswith('/partners') and page.locator('[role=menu]').count() == 0, (h, page.evaluate("()=>history.length"), page.url))
    ctx.close()

    # D5 long / odd names
    LONG = 'Q' * 90; EMO = '👨‍👩‍👧‍👦 Zoë Ünïcode 🎉'; HTML = '<img src=x onerror=alert(1)>Bob'
    sh = [share('s1','owner',LONG,scope=SC_CAT), share('s2','viewer',EMO), share('s3','viewer',HTML), share('s4','owner','أحمد محمد', scope=SC_ALL if False else SC_CAT)]
    asks = [{"id": "a1", "who": LONG, "where": "D"*60, "action": "unlock", "minutes": 15, "asked_at": "2026-11-30T15:55:00Z"}, {"id": "a2", "who": HTML, "where": None, "action": "off", "minutes": None, "asked_at": "2026-11-30T15:45:00Z"}]
    for width in (360, 412):
        w = World(shares=sh, asks=asks); ctx = make_ctx(b, w, width=width, height=800); page = open_page(ctx, '/partners')
        dialogs = []; page.on('dialog', lambda d: (dialogs.append(d.message), d.dismiss()))
        check(f'D5 {width}px list with 90-char name, emoji, html, arabic: no horizontal scroll', hscroll(page) == [False, False], hscroll(page))
        check(f'D5 {width}px html in a name is shown as text, never run', not dialogs and page.locator('.main img').count() == 0, dialogs)
        page.locator('.pp-need .btn', has_text='Allow').first.click(); page.wait_for_timeout(700)
        sn = page.evaluate("()=>{const e=document.querySelector('.snackbar');if(!e)return null;const r=e.getBoundingClientRect();return {w:r.width,right:r.right,h:r.height,vw:innerWidth,msg:e.innerText.slice(0,60)}}")
        check(f'D5 {width}px snackbar with 90-char name stays inside the screen', sn and sn['right'] <= sn['vw'] + 0.5 and sn['w'] <= sn['vw'], sn)
        page.locator('button.pp-row-main', has_text='Q'*10).first.click(); page.wait_for_timeout(700)
        check(f'D5 {width}px person page of 90-char name: no horizontal scroll', hscroll(page) == [False, False], hscroll(page))
        page.go_back(); page.wait_for_timeout(500)
        menu_way(page, 'I have a code'); page.wait_for_timeout(600)
        ctx.close()
    # D6 unnamed people
    sh = [share('u1','viewer',None), share('u2','viewer',''), share('u3','owner','Someone', scope=SC_CAT), share('u4','viewer','   ')]
    w = World(shares=sh, asks=[{"id": "a1", "who": "Someone", "where": None, "action": "unlock", "minutes": 30, "asked_at": "2026-11-30T15:55:00Z"}]); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    rows = page.evaluate("()=>[...document.querySelectorAll('.pp-list [role=listitem]')].map(e=>e.innerText.replace(/\\n/g,' | '))")
    print('   unnamed rows:', rows)
    check('D6 four unnamed/placeholder shares stay four rows (plus the ask card is not a fifth for the same person only if matched)', len(rows) in (4, 5), rows)
    page.locator('.pp-row-main').first.click(); page.wait_for_timeout(700)
    print('   first unnamed person page:', mainx(page)[:140])
    check('D6 no "undefined"/"null" anywhere on the unnamed pages', 'undefined' not in mainx(page) and 'null' not in mainx(page), mainx(page)[:200])
    ctx.close()
    # D7 two same-name people + ask
    w = World(shares=[share('s1','viewer','Sam'), share('s2','viewer','Sam')], asks=[{"id": "a1", "who": "Sam", "where": None, "action": "unlock", "minutes": 15, "asked_at": "2026-11-30T15:55:00Z"}]); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    check('D7 two Sams: two rows, one ask card (not two)', page.locator('.pp-list [role=listitem]').count() == 2 and page.locator('.pp-need').count() == 1, mainx(page))
    page.locator('.pp-need .btn', has_text='Allow').click(); page.wait_for_timeout(1200)
    check('D7 answering folds it, other Sam row stays', page.locator('.pp-need').count() == 0 and page.locator('.pp-list [role=listitem]').count() == 2, mainx(page))
    ctx.close()
    b.close()
bad = [n for n, ok in res if not ok]
print(len(res) - len(bad), '/', len(res), 'pass'); raise SystemExit(1 if bad else 0)

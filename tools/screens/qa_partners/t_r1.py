# Round 1 fixes (R2 to R20 of docs/work/partners-phone/fixes-r1.md), each as a checked statement.
# R1 (double tap Allow) is t24.py. Needs `vite preview --port 4173`. Exit code 1 if any check fails.
from common import *

results = []
def check(name, ok, info=''):
    results.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  [{info}]' if (info != '' and not ok) else ''))

def rect(page, sel):
    return page.evaluate("(s)=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,b:r.bottom,r:r.right}}", sel)
def small(page, root):
    """Visible buttons inside [root] under 44 px tall, ignoring the switch (its hit area is wider than its look)."""
    return page.evaluate("""(root)=>[...document.querySelectorAll(root+' button, '+root+' a')].filter(e=>!e.closest('.switch')&&!e.classList.contains('switch')).map(e=>{const r=e.getBoundingClientRect();return [e.className.slice(0,30)+'|'+(e.innerText||e.getAttribute('aria-label')||'').slice(0,20), Math.round(r.height), Math.round(r.width)]}).filter(([,h,w])=>h>0&&w>0&&h<44)""", root)
def open_menu(page): page.locator('.fab').click(); page.wait_for_timeout(300)
def open_way(page, text):
    open_menu(page); page.locator('[role=menuitem]', has_text=text).click(); page.wait_for_timeout(1300)
def dlg(page): return page.evaluate("()=>document.querySelector('.dialog')?.innerText||''").replace('\n', ' | ')

SHARE_OK = "navigator.share = async()=>{window.__shared=(window.__shared||0)+1}"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')

    # ---- R4 Days button and the one-tap Their days card
    w = mk(); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    rows = page.evaluate("""()=>[...document.querySelectorAll('.pp-list [role=listitem]')].map(e=>({t:e.querySelector('.pp-row-title').innerText,days:!!e.querySelector('.pp-days'),h:Math.round(e.getBoundingClientRect().height),label:e.querySelector('.pp-days')?.getAttribute('aria-label')||null,dh:Math.round(e.querySelector('.pp-days')?.getBoundingClientRect().height||0),dw:Math.round(e.querySelector('.pp-days')?.getBoundingClientRect().width||0)}))""")
    print(rows)
    by = {r['t'].strip(): r for r in rows}
    check('R4 Priya (only sees me) has no Days button', not by['Priya']['days'])
    check('R4 Sam (both) has Days, 44+ tall, 64 wide, named', by['Sam']['days'] and by['Sam']['dh'] >= 44 and by['Sam']['dw'] == 64 and by['Sam']['label'] == 'Open Sam’s days', by['Sam'])
    check('R4 rows with and without Days are the same height', by['Sam']['h'] == by['Priya']['h'], (by['Sam']['h'], by['Priya']['h']))
    page.locator('.pp-row', has_text='Sam').locator('.pp-days').click(); page.wait_for_timeout(700)
    check('R4 Days opens their dashboard in one tap', page.url.endswith('/partners/s2?embed=android') or '/partners/s2' in page.url, page.url)
    page.go_back(); page.wait_for_timeout(600)
    page.locator('.pp-row-main', has_text='Sam').first.click(); page.wait_for_timeout(600)
    check('R4 the row body opens the person page', '/partners/p/' in page.url, page.url)
    card = rect(page, '.pp-day-card')
    txt = page.evaluate("()=>document.querySelector('.pp-day-card').innerText.trim()")
    check('R4 Their days card: 56 px, only "Their days"', card and round(card['h']) == 56 and txt == 'Their days', (card, txt))
    page.locator('.pp-day-card').click(); page.wait_for_timeout(600)
    check('R4 Their days card opens the dashboard', '/partners/s2' in page.url and '/p/' not in page.url, page.url)
    ctx.close()

    # ---- R2 targets
    w = mk(); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    check('R2 list: nothing under 44 px', not small(page, '.main'), small(page, '.main'))
    page.locator('.pp-row-main', has_text='Alex').first.click(); page.wait_for_timeout(600)
    page.evaluate("()=>document.querySelector('.main').scrollTo(0, 99999)")
    check('R2 person page: nothing under 44 px (Allow, Not now, N more, stops)', not small(page, '.main'), small(page, '.main'))
    page.locator('button', has_text='more').first.click() if page.locator('button', has_text='more').count() else None
    page.go_back(); page.wait_for_timeout(500)
    open_way(page, 'Share my days')
    check('R2 share sheet: nothing under 44 px', not small(page, '.dialog'), small(page, '.dialog'))
    page.go_back(); page.wait_for_timeout(500)
    ctx.close()
    w = World(shares=[share('s1', 'owner', 'Sam', scope=SC_CAT), share('w1', 'owner', None, 'pending', None, 'K7Q2PX9M', 29)]); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    page.locator('.pp-row-main', has_text='Link to share').click(); page.wait_for_timeout(900)
    check('R2 waiting sheet (Cancel link row, close, buttons): nothing under 44 px', not small(page, '.dialog'), small(page, '.dialog'))
    page.locator('text=Cancel link').click(); page.wait_for_timeout(500)
    check('R2 snackbar Undo is 44 px', not small(page, '.snackbar'), small(page, '.snackbar'))
    ctx.close()
    w = World(peek={"kind": "give", "from": "Robin", "mine": False, "scope": SC_CAT}); ctx = make_ctx(b, w); page = open_page(ctx, '/join/ABCD2345')
    check('R2 join page: nothing under 44 px', not small(page, '.main'), small(page, '.main'))
    # ---- R13 bottom bar pinned to the bottom edge, edge to edge
    bar = rect(page, '.pp-bottom-actions'); btn = rect(page, '.pp-bottom-actions .btn')
    vh = page.evaluate("()=>innerHeight")
    check('R13 Accept / Not now sit in a bar at the bottom edge', bar and bar['b'] >= vh - 1 and bar['x'] <= 0.5 and bar['r'] >= 411.5 and btn['b'] > vh - 40, (bar, btn, vh))
    ctx.close()

    # ---- R3 snackbar and the Add menu / sheets
    w = mk(); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    page.locator('.pp-need .btn', has_text='Allow').click(); page.wait_for_timeout(600)
    check('R3 a snackbar shows after Allow', len(page.locator('.snackbar').all()) == 1)
    open_menu(page)
    vis = page.evaluate("()=>getComputedStyle(document.querySelector('.snackbar')).visibility")
    third = page.evaluate("""()=>{const items=[...document.querySelectorAll('[role=menuitem]')];const r=items[2].getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2).closest('[role=menuitem]')===items[2]}""")
    check('R3 with the menu open the snackbar steps aside and all three choices are tappable', vis == 'hidden' and third, (vis, third))
    page.keyboard.press('Escape'); page.wait_for_timeout(300)
    check('R3 closing the menu brings it back (Undo-style snackbars stay usable)', page.evaluate("()=>getComputedStyle(document.querySelector('.snackbar')).visibility") == 'visible')
    open_way(page, 'I have a code')
    check('R3 opening a sheet dismisses the snackbar', page.locator('.snackbar').count() == 0)
    ctx.close()

    # ---- R5 Copy link only, feedback in the button
    w = World(shares=[share('s1', 'owner', 'Sam', scope=SC_CAT)]); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    open_way(page, 'Share my days')
    btns = page.evaluate("()=>[...document.querySelectorAll('.dialog-actions .btn')].map(e=>e.innerText.replace(/\\s+/g,' ').trim())")
    check('R5 no share available: exactly one button, Copy link', len(btns) == 1 and btns[0].startswith('Copy link'), btns)
    before = rect(page, '.dialog-actions .btn'); box0 = rect(page, '.pp-link')
    page.locator('.dialog-actions .btn').click(); page.wait_for_timeout(400)
    after = rect(page, '.dialog-actions .btn'); box1 = rect(page, '.pp-link')
    label = page.evaluate("()=>[...document.querySelectorAll('.dialog-actions .btn .pp-swap > span')].filter(s=>getComputedStyle(s).visibility!=='hidden').map(s=>s.innerText)")
    clip = page.evaluate("()=>navigator.clipboard.readText()")
    check('R5 Copy: button says Copied, same width, no snackbar, sheet open, code not moved', label == ['Copied'] and before['w'] == after['w'] and page.locator('.snackbar').count() == 0 and page.locator('.dialog').count() == 1 and box0 == box1, (label, before, after))
    check('R5 Copy puts only the link on the clipboard', clip.startswith('http') and ' ' not in clip, clip)
    check('R5 screen readers hear "Link copied"', page.evaluate("()=>document.querySelector('.dialog-actions [role=status]').innerText") == 'Link copied')
    page.wait_for_timeout(2300)
    label = page.evaluate("()=>[...document.querySelectorAll('.dialog-actions .btn .pp-swap > span')].filter(s=>getComputedStyle(s).visibility!=='hidden').map(s=>s.innerText)")
    check('R5 after 2 s the button reads Copy link again', label == ['Copy link'], label)
    page.go_back(); page.wait_for_timeout(600)
    check('R5 a copied link is kept (listed under Not opened yet), not ended', w.count('share_end') == 0, w.names())
    ctx.close()
    # copy fails: clipboard and the old way both blocked
    w = World(shares=[share('s1', 'owner', 'Sam', scope=SC_CAT)]); ctx = make_ctx(b, w)
    ctx.add_init_script("Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>Promise.reject(new Error('no'))}});document.execCommand=()=>false")
    page = open_page(ctx, '/partners'); open_way(page, 'Share my days')
    box0 = rect(page, '.pp-link'); page.locator('.dialog-actions .btn').click(); page.wait_for_timeout(500)
    err = page.evaluate("()=>{const e=document.querySelector('.pp-link [role=alert]');return e&&{t:e.innerText,c:getComputedStyle(e).color,lines:Math.round(e.getBoundingClientRect().height/16)}}")
    check('R5 copy failed: caption in the code box says what to do, one line, same box', err and err['t'] == 'Couldn’t copy. Press and hold the link.' and err['lines'] <= 1 and rect(page, '.pp-link') == box0, err)
    check('R5 copy failed: button stays Copy link, no snackbar', page.locator('.snackbar').count() == 0 and 'Copy link' in page.locator('.dialog-actions .btn').inner_text())
    page.wait_for_timeout(4200)
    check('R5 the error goes after 4 s', page.locator('.pp-link [role=alert]').count() == 0)
    ctx.close()
    # with a share sheet: Copy + Send link; ok closes, cancel keeps, not allowed copies and stays
    for mode, js in (('ok', SHARE_OK), ('abort', "navigator.share = async()=>{throw new DOMException('x','AbortError')}"), ('notallowed', "navigator.share = async()=>{throw new DOMException('x','NotAllowedError')}")):
        w = World(shares=[share('s1', 'owner', 'Sam', scope=SC_CAT)]); ctx = make_ctx(b, w); ctx.add_init_script(js)
        page = open_page(ctx, '/partners'); open_way(page, 'Share my days')
        names = page.evaluate("()=>[...document.querySelectorAll('.dialog-actions .btn')].map(e=>e.innerText.replace(/\\s+/g,' ').trim().split(' ')[0])")
        if mode == 'ok': check('R5 with a share sheet: Copy and Send link', names == ['Copy', 'Send'], names)
        page.locator('.dialog-actions .btn', has_text='Send link').click(); page.wait_for_timeout(700)
        n = page.locator('.dialog').count()
        if mode == 'ok': check('R5 shared: sheet closes, link kept', n == 0 and w.count('share_end') == 0, (n, w.names()))
        if mode == 'abort':
            check('R5 cancelled share: sheet stays', n == 1)
        if mode == 'notallowed':
            txt = page.evaluate("()=>navigator.clipboard.readText()")
            check('R5 refused share falls back to Copy: stays open, link only, button says Copied', n == 1 and txt.startswith('http') and ' ' not in txt and 'Copied' in page.evaluate("()=>[...document.querySelectorAll('.dialog-actions .btn .pp-swap > span')].filter(s=>getComputedStyle(s).visibility!=='hidden').map(s=>s.innerText).join()"), (n, txt))
        ctx.close()
    w = World(shares=[share('s1', 'owner', 'Sam', scope=SC_CAT)]); ctx = make_ctx(b, w); ctx.add_init_script("window.GatekeeperAndroid={share:()=>true}")
    page = open_page(ctx, '/partners'); open_way(page, 'Ask to see')
    check('R5 an Android bridge with share brings the pair back', page.locator('.dialog-actions .btn').count() == 2)
    ctx.close()

    # ---- R6 what a partner can do and is told
    w = World(shares=[share('s1', 'owner', 'Sam', scope=SC_CAT)]); ctx = make_ctx(b, w, width=360, height=780); page = open_page(ctx, '/partners', wait=1500)
    open_way(page, 'Share my days')
    want = {'All my days': 'with the app or site and the device.', 'Categories': 'and on which device.', 'Score only': 'but not what was blocked.'}
    heights, ok_text = [], True
    for lvl, suffix in want.items():
        page.locator('.pp-level', has_text=lvl).first.click(); page.wait_for_timeout(250)
        t = page.evaluate("()=>document.querySelector('.pp-disclosure').innerText")
        heights.append(rect(page, '.pp-disclosure')['h'])
        ok_text &= t.startswith('They can approve your requests to turn Strict Mode off for a while. They also see when something of yours is blocked') and t.endswith(suffix)
        if lvl == 'Score only': check('R6 Score only: "…is blocked, but not what was blocked."', t.endswith('is blocked, but not what was blocked.'), t)
    check('R6 the sentence follows the level and the sheet does not change size', ok_text and len(set(heights)) == 1, (heights, ok_text))
    # custom: apps on, devices off
    page.locator('.pp-disclose').click(); page.wait_for_timeout(300)
    page.locator('.pp-part', has_text='App and site names').locator('.switch').click(); page.wait_for_timeout(300)
    t = page.evaluate("()=>document.querySelector('.pp-disclosure').innerText")
    check('R6 custom: apps on, devices off -> "with the app or site."', t.endswith('is blocked, with the app or site.'), t)
    col = page.evaluate("()=>[getComputedStyle(document.querySelector('.pp-disclosure')).color,getComputedStyle(document.querySelector('.pp-level .pp-row-title')).color]")
    check('R6 the sentence is in normal text colour', col[0] == col[1], col)
    lvl = page.evaluate("()=>[...document.querySelectorAll('.pp-level .pp-row-sub')].map(e=>e.innerText)")
    check('R6 level descriptions as designed', lvl[:3] == ['Apps, sites, titles, devices and my timeline', 'Time per category, timeline and devices. No app names', 'My daily score and stars. No categories or apps'], lvl)
    page.go_back(); page.wait_for_timeout(500)
    open_way(page, 'Ask to see')
    t = page.evaluate("()=>document.querySelector('.dialog .pp-note').innerText")
    check('R6 ask sheet sentence', t.startswith('They choose what you see. You can approve their requests') and t.endswith('as far as they allow.'), t)
    ctx.close()
    w = World(peek={"kind": "give", "from": "Robin", "mine": False, "scope": SC_CAT}); ctx = make_ctx(b, w); page = open_page(ctx, '/join/ABCD2345')
    t = page.evaluate("()=>document.querySelector('.pp-disclosure').innerText")
    check('R6 incoming share: their scope, "You can approve… You’ll also see… and on which device."', t.startswith('You can approve their requests') and t.endswith('of theirs is blocked, and on which device.'), t)
    ctx.close()
    w = World(peek={"kind": "ask", "from": "Robin", "mine": False}); ctx = make_ctx(b, w); page = open_page(ctx, '/join/ABCD2345')
    t = page.evaluate("()=>document.querySelector('.pp-disclosure').innerText")
    check('R6 incoming ask: my scope under the picker', t.startswith('They can approve your requests') and t.endswith('and on which device.'), t)
    ctx.close()
    w = mk(); ctx = make_ctx(b, w); page = open_page(ctx, '/partners/p/s1')
    t = page.evaluate("()=>document.querySelector('.pp-disclosure')?.innerText||''")
    check('R6 person page (they see me)', t.startswith('They can approve your requests') and t.endswith('and on which device.'), t)
    ctx.close()

    # ---- R7 Undo goes when the end has already run
    w = mk(); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    page.locator('.pp-row-main', has_text='Priya').click(); page.wait_for_timeout(600)
    page.locator('text=Stop sharing my days').click(); page.wait_for_timeout(400)
    page.evaluate("()=>{Object.defineProperty(document,'visibilityState',{get:()=> 'hidden',configurable:true});document.dispatchEvent(new Event('visibilitychange'));Object.defineProperty(document,'visibilityState',{get:()=> 'visible',configurable:true});document.dispatchEvent(new Event('visibilitychange'))}")
    page.wait_for_timeout(800)
    check('R7 after an early end there is no Undo to tap', page.locator('.snackbar button', has_text='Undo').count() == 0 and w.count('share_end') == 1, (toasts(page), w.count('share_end')))
    ctx.close()

    # ---- R8 an unsent link goes with the sheet when the layout switches
    w = World(shares=[share('s1', 'owner', 'Sam', scope=SC_CAT)]); ctx = make_ctx(b, w, width=412, height=900); page = open_page(ctx, '/partners')
    open_way(page, 'Share my days')
    page.set_viewport_size({"width": 1280, "height": 900}); page.wait_for_timeout(1500)
    check('R8 widening with the Share sheet open ends the unsent link, once', w.count('share_invite') == 1 and w.count('share_end') == 1 and not [s for s in w.shares if s['status'] == 'pending'], (w.names(), [(s['id'], s['status']) for s in w.shares]))
    ctx.close()
    w = World(shares=[share('s1', 'owner', 'Sam', scope=SC_CAT)]); ctx = make_ctx(b, w, width=412, height=900); page = open_page(ctx, '/partners')
    open_way(page, 'Share my days'); page.locator('.dialog .sheet-x').click(); page.wait_for_timeout(700)
    check('R8 closing the sheet ends the unsent link exactly once (not again on unmount)', w.count('share_end') == 1, w.names())
    ctx.close()

    # ---- R9 an ask that matches nobody
    w = World(shares=[share('s5', 'viewer', 'Alex')], asks=[{"id": "z1", "who": "Zoe Nobody", "where": "Pixel 8", "action": "unlock", "minutes": 15, "asked_at": "2026-11-30T15:55:00Z"},
                                                            {"id": "z2", "who": "", "where": None, "action": "off", "minutes": None, "asked_at": "2026-11-30T15:45:00Z"}])
    ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    items = page.evaluate("()=>[...document.querySelectorAll('.pp-list [role=listitem]')].map(e=>({t:e.innerText.replace(/\\n/g,' | '),days:!!e.querySelector('.pp-days'),link:!!e.querySelector('button.pp-need-head'),labels:[...e.querySelectorAll('.btn')].map(b=>b.getAttribute('aria-label'))}))")
    print(items)
    check('R9 name-only cards sit first, with name, ask line, no page, no Days, full button names',
          len(items) == 3 and items[0]['t'].startswith('S | Someone') and items[1]['t'].startswith('Z | Zoe Nobody') and not items[0]['days'] and not items[0]['link'] and not items[1]['link']
          and items[1]['labels'] == ['Not now, Zoe Nobody', 'Allow Zoe Nobody’s 15 minutes'], items)
    dot = page.evaluate("()=>!!document.querySelector('.navbar .nav-badge')")
    check('R9 the nav dot shows with them there', dot)
    page.locator('.pp-need', has_text='Zoe').locator('.btn', has_text='Allow').click(); page.wait_for_timeout(900)
    page.locator('.pp-need', has_text='Someone').locator('.btn', has_text='Not now').click(); page.wait_for_timeout(900)
    answers = [(c[2]['p_id'], c[2]['p_yes']) for c in w.calls if c[1] == 'strict_answer']
    check('R9 answering sends the answers and folds the cards away', answers == [('z1', True), ('z2', False)] and page.locator('.pp-need').count() == 0, answers)
    check('R9 the dot clears', not page.evaluate("()=>!!document.querySelector('.navbar .nav-badge')"))
    ctx.close()
    # dot rule: a block of a share that is no longer mine lights nothing
    blocks = [{"id": "b1", "share": "gone", "who": "Q", "at": "2026-11-30T10:00:00Z", "kind": "site", "what": "x.com", "app_name": None, "device": None}]
    w = World(shares=[share('s5', 'viewer', 'Alex')], blocks=blocks); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    check('R9 a block of someone not on the list does not light the dot', not page.evaluate("()=>!!document.querySelector('.navbar .nav-badge')"))
    ctx.close()
    blocks = [dict(blocks[0], share='s5')]
    w = World(shares=[share('s5', 'viewer', 'Alex')], blocks=blocks); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    check('R9 an unseen block of a listed person does', page.evaluate("()=>!!document.querySelector('.navbar .nav-badge')"))
    ctx.close()

    # ---- R10 own link on /join and in the code sheet
    w = World(shares=[share('s1', 'owner', 'Sam', scope=SC_CAT), share('w1', 'owner', None, 'pending', None, 'K7Q2PX9M', 29)], peek={"kind": "give", "from": "Me", "mine": True})
    ctx = make_ctx(b, w); slow(ctx, 'share_list', 1500)
    page = ctx.new_page(); page.goto(S.BASE + '/join/K7Q2PX9M?embed=android'); page.wait_for_timeout(500)
    early = rect(page, '.pp-send .btn'); page.wait_for_timeout(2200); late = rect(page, '.pp-send .btn')
    check('R10 /join own link: Copy link is there at once and does not move when the list arrives', early and late and early == late, (early, late))
    ctx.close()
    w = World(shares=[share('s1', 'owner', 'Sam', scope=SC_CAT)], peek={"kind": "give", "from": "Me", "mine": True}); ctx = make_ctx(b, w); page = open_page(ctx, '/join/K7Q2PX9M')
    check('R10 own link not in the list still offers Copy link', 'Copy link' in page.locator('.pp-send').inner_text())
    ctx.close()
    for width in (412, 360):
        w = World(shares=[share('s1', 'owner', 'Sam', scope=SC_CAT), share('w1', 'owner', None, 'pending', None, 'K7Q2PX9M', 29)], peek={"kind": "give", "from": "Me", "mine": True})
        ctx = make_ctx(b, w, width=width, height=780); page = open_page(ctx, '/partners'); open_way(page, 'I have a code')
        fld = lambda: round(rect(page, '.dialog input')['y']); h0 = rect(page, '.dialog')['h']; y0 = fld()
        page.keyboard.type('ZZZZZZZZ'); page.wait_for_timeout(700)
        y1 = fld(); h1 = rect(page, '.dialog')['h']
        page.fill('.dialog input', ''); w.fail['share_peek'] = 'This invite is no longer valid'
        page.keyboard.type('YYYYYYYY'); page.wait_for_timeout(700)
        y2 = fld(); h2 = rect(page, '.dialog')['h']
        del w.fail['share_peek']; page.fill('.dialog input', ''); page.keyboard.type('K7Q2PX9M'); page.wait_for_timeout(700)
        y3 = fld(); h3 = rect(page, '.dialog')['h']; own = page.locator('.dialog .pp-send').count()
        check(f'R10 code sheet at {width}: field and sheet do not move between empty, wrong and own link', own == 1 and len({y0, y1, y2, y3}) == 1 and len({h0, h2, h3}) == 1, (y0, y1, y2, y3, h0, h2, h3, own))
        ctx.close()

    # ---- R14 radio group keyboard
    w = World(shares=[share('s1', 'owner', 'Sam', scope=SC_CAT)]); ctx = make_ctx(b, w, touch=False); page = open_page(ctx, '/partners/p/s1')
    tabs = page.evaluate("()=>[...document.querySelectorAll('[role=radio]')].map(e=>e.tabIndex)")
    check('R14 one tab stop in the level group (the checked radio)', sorted(tabs) == [-1, -1, 0], tabs)
    page.locator('[role=radio][aria-checked=true]').focus(); page.keyboard.press('ArrowDown'); page.wait_for_timeout(300)
    now = page.evaluate("()=>[document.activeElement.innerText.split('\\n')[0], document.activeElement.getAttribute('aria-checked')]")
    check('R14 ArrowDown moves to the next level and picks it', now == ['Score only', 'true'], now)
    page.keyboard.press('ArrowDown'); page.wait_for_timeout(300)
    check('R14 arrows wrap around', page.evaluate("()=>document.activeElement.innerText.split('\\n')[0]") == 'All my days')
    ctx.close()

    # ---- R15 close button on every sheet
    for way in ('Share my days', 'Ask to see', 'I have a code'):
        w = World(shares=[share('s1', 'owner', 'Sam', scope=SC_CAT)]); ctx = make_ctx(b, w); page = open_page(ctx, '/partners'); open_way(page, way)
        x = page.evaluate("()=>{const e=document.querySelector('.dialog .sheet-x'),t=document.querySelector('.dialog-title').getBoundingClientRect(),r=e&&e.getBoundingClientRect();return e&&{w:r.width,h:r.height,end:Math.round(t.right-r.right),name:e.getAttribute('aria-label')}}")
        check(f'R15 {way}: 44 px close button named Close at the end of the title row', x and x['w'] == 44 and x['h'] == 44 and x['name'] == 'Close' and x['end'] <= 8, x)
        page.locator('.dialog .sheet-x').click(); page.wait_for_timeout(700)
        check(f'R15 {way}: the close button closes it', page.locator('.dialog').count() == 0 and w.count('share_end') == (1 if way != 'I have a code' else 0), (w.names()))
        ctx.close()
    w = World(shares=[share('s1', 'owner', 'Sam', scope=SC_CAT), share('w1', 'owner', None, 'pending', None, 'K7Q2PX9M', 29)]); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    page.locator('.pp-row-main', has_text='Link to share').click(); page.wait_for_timeout(900)
    x = rect(page, '.dialog .sheet-x'); page.locator('.dialog .sheet-x').click(); page.wait_for_timeout(700)
    check('R15 Waiting sheet: 44 px close, closes, keeps the link', x['w'] == 44 and page.locator('.dialog').count() == 0 and w.count('share_end') == 0, (x, w.names()))
    ctx.close()

    # ---- R16 link error says it once, picker not dimmed
    w = World(shares=[share('s1', 'owner', 'Sam', scope=SC_CAT)]); w.fail['share_invite'] = 'net'; ctx = make_ctx(b, w); page = open_page(ctx, '/partners'); open_way(page, 'Share my days')
    t = dlg(page)
    check('R16 failure: title and one line, nothing repeated', t.count('Couldn’t make') == 1 and 'Check your connection and try again.' in t, t)
    check('R16 no dimmed picker after a failure', page.locator('.pp-off').count() == 0 and page.locator('.dialog [role=radio]').count() == 0)
    ctx.close()

    # ---- R18 history after accepting a link opened from the code sheet
    w = World(shares=[share('s1', 'owner', 'Sam', scope=SC_CAT)], peek={"kind": "give", "from": "Robin", "mine": False}); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    open_way(page, 'I have a code'); page.keyboard.type('ABCD2345'); page.wait_for_timeout(1200)
    check('R18 the link opened', '/join/ABCD2345' in page.url, page.url)
    page.locator('.pp-bottom-actions .btn', has_text='Not now').click(); page.wait_for_timeout(700)
    check('R18 Not now went back to the list', page.url.split('4173')[1].startswith('/partners') and '/join' not in page.url, page.url)
    page.go_back(); page.wait_for_timeout(500)
    check('R18 Back from the list does not show the list again', page.url.startswith('about:blank'), page.url)
    ctx.close()
    w = World(shares=[share('s1', 'owner', 'Sam', scope=SC_CAT)], peek={"kind": "give", "from": "Robin", "mine": False}); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    open_way(page, 'I have a code'); page.keyboard.type('ABCD2345'); page.wait_for_timeout(1200)
    page.locator('.pp-bottom-actions .btn', has_text='Accept').click(); page.wait_for_timeout(900)
    page.go_back(); page.wait_for_timeout(500)
    check('R18 after Accept, Back leaves Partners (no duplicate entry)', page.url.startswith('about:blank'), page.url)
    ctx.close()
    # a direct link keeps replace: list is the only entry
    w = World(shares=[share('s1', 'owner', 'Sam', scope=SC_CAT)], peek={"kind": "give", "from": "Robin", "mine": False}); ctx = make_ctx(b, w); page = open_page(ctx, '/join/ABCD2345')
    page.locator('.pp-bottom-actions .btn', has_text='Not now').click(); page.wait_for_timeout(700)
    check('R18 a direct link: Not now lands on the list', '/partners' in page.url, page.url)
    ctx.close()

    # ---- R19 focus returns to the FAB, whatever closed the menu
    for how in ('scrim', 'escape'):
        w = mk(); ctx = make_ctx(b, w, touch=False); page = open_page(ctx, '/partners')
        page.locator('.fab').click(); page.wait_for_timeout(300)
        if how == 'scrim': page.mouse.click(40, 200)
        else: page.keyboard.press('Escape')
        page.wait_for_timeout(300)
        check(f'R19 menu closed by {how}: focus is on Add partner', page.evaluate("()=>document.activeElement.classList.contains('fab')"), page.evaluate("()=>document.activeElement.className"))
        ctx.close()

    # ---- R20 the open-ended ask is visibly different
    w = mk(); ctx = make_ctx(b, w); page = open_page(ctx, '/partners/p/s5')
    cards = page.evaluate("()=>[...document.querySelectorAll('.pp-card.need')].map(e=>({t:e.querySelector('.pp-row-title').innerText,svg:e.querySelector('.pp-card-head svg').innerHTML.length}))")
    check('R20 the no-end-time ask leads with "No end time" and has its own icon', len(cards) == 2 and any(c['t'].startswith('No end time') for c in cards) and cards[0]['svg'] != cards[1]['svg'], cards)
    ctx.close()
    b.close()

bad = [n for n, ok in results if not ok]
print(f'\n{len(results) - len(bad)}/{len(results)} checks pass')
raise SystemExit(1 if bad else 0)

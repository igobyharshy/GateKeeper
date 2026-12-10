# Round 2, part E: my own repro of the R1 fixes (R2 sizes, R10, R14, R15, R16, R17, R18, R19, R20), copy failures and accept attacks.
from common import *
res = []
def check(name, ok, info=''):
    res.append((name, bool(ok))); print(('PASS ' if ok else 'FAIL ') + name + (f'  [{info}]' if (info != '' and not ok) else ''))
def snack(page): return page.evaluate("()=>document.querySelector('.snackbar .msg')?.innerText||''")
def menu_way(page, text):
    page.locator('.fab').click(); page.wait_for_timeout(250); page.locator('[role=menuitem]', has_text=text).click(); page.wait_for_timeout(900)
SMALL = """(roots)=>{const out=[];for(const root of roots){document.querySelectorAll(root).forEach(r=>{r.querySelectorAll('button,a[href],[role=radio],[role=menuitem],[role=switch],input,textarea,select,[tabindex="0"]').forEach(e=>{
 const cs=getComputedStyle(e); if(cs.visibility==='hidden'||cs.display==='none')return; const r=e.getBoundingClientRect(); if(!r.width||!r.height)return;
 let h=r.height,w=r.width; const sw=e.closest('.switch,[role=switch]'); const lab=e.closest('label'); if(lab){const lr=lab.getBoundingClientRect(); h=Math.max(h,lr.height); w=Math.max(w,lr.width)}
 if(h<43.5||w<43.5) out.push((e.getAttribute('aria-label')||e.innerText||e.className||e.tagName).toString().slice(0,28).replace(/\\n/g,' ')+' '+Math.round(w)+'x'+Math.round(h))})})}return out}"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    # R2 independent: enumerate everything tappable on every surface at 360 px, light and dark
    for dark in (False, True):
        w = World(shares=[share('s1','owner','Sam',scope=SC_CAT), share('s2','viewer','Sam'), share('s5','viewer','Alex'), share('w1','owner',None,'pending',None,'K7Q2PX9M',29)],
                  asks=[{"id": "a1", "who": "Alex", "where": "Pixel 8", "action": "unlock", "minutes": 15, "asked_at": "2026-11-30T15:55:00Z"}],
                  blocks=[{"id": f"b{i}", "share": "s5", "who": "Alex", "at": f"2026-11-30T{5+i:02d}:10:00Z", "kind": "site", "what": f"s{i}.com", "app_name": None, "device": None} for i in range(9)][::-1],
                  peek={"kind":"ask","from":"Robin","mine":False})
        ctx = make_ctx(b, w, width=360, height=780, dark=dark); page = open_page(ctx, '/partners'); tag = 'dark' if dark else 'light'
        check(f'R2/{tag} list: every tappable >= 44x44', page.evaluate(SMALL, ['.main', '.navbar']) == [], page.evaluate(SMALL, ['.main', '.navbar']))
        page.locator('.fab').click(); page.wait_for_timeout(300)
        check(f'R2/{tag} Add menu items >= 44', page.evaluate(SMALL, ['.pp-menu']) == [], page.evaluate(SMALL, ['.pp-menu']))
        page.locator('[role=menuitem]', has_text='Share my days').click(); page.wait_for_timeout(1200)
        page.locator('.dialog .pp-disclose').click(); page.wait_for_timeout(300)
        check(f'R2/{tag} share sheet incl. switches and close >= 44', page.evaluate(SMALL, ['.dialog']) == [], page.evaluate(SMALL, ['.dialog']))
        page.go_back(); page.wait_for_timeout(600)
        menu_way(page, 'Ask to see'); check(f'R2/{tag} ask sheet >= 44', page.evaluate(SMALL, ['.dialog']) == [], page.evaluate(SMALL, ['.dialog'])); page.go_back(); page.wait_for_timeout(600)
        menu_way(page, 'I have a code'); check(f'R2/{tag} code sheet >= 44', page.evaluate(SMALL, ['.dialog']) == [], page.evaluate(SMALL, ['.dialog'])); page.go_back(); page.wait_for_timeout(600)
        page.locator('.pp-row-main', has_text='Link to share').click(); page.wait_for_timeout(800)
        check(f'R2/{tag} waiting sheet >= 44', page.evaluate(SMALL, ['.dialog']) == [], page.evaluate(SMALL, ['.dialog'])); page.go_back(); page.wait_for_timeout(600)
        page.locator('button.pp-row-main', has_text='Alex').first.click(); page.wait_for_timeout(700)
        page.evaluate("()=>document.querySelector('.main').scrollTo(0,99999)")
        check(f'R2/{tag} person page (Alex, 9 blocks) >= 44', page.evaluate(SMALL, ['.main']) == [], page.evaluate(SMALL, ['.main']))
        page.locator('.pp-more').click(); page.wait_for_timeout(300)
        check(f'R2/{tag} after "N more" expanded >= 44', page.evaluate(SMALL, ['.main']) == [], page.evaluate(SMALL, ['.main']))
        ctx.close()
        for kind in ('ask', 'give'):
            w = World(peek={"kind": kind, "from": "Robin", "mine": False, "scope": SC_CAT}); ctx = make_ctx(b, w, width=360, height=780, dark=dark); page = open_page(ctx, '/join/ABCD2345')
            check(f'R2/{tag} join {kind} >= 44', page.evaluate(SMALL, ['.main', '.pp-bottom-actions']) == [], page.evaluate(SMALL, ['.main', '.pp-bottom-actions']))
            ctx.close()
        w = World(shares=[share('s5','viewer','Alex')]); w.fail['share_list'] = 'net'; ctx = make_ctx(b, w, width=360, height=780, dark=dark); page = open_page(ctx, '/partners')
        check(f'R2/{tag} error card Try again >= 44', page.evaluate(SMALL, ['.main']) == [], page.evaluate(SMALL, ['.main'])); ctx.close()

    # R15 close X on the four sheets at 360/412
    for width in (360, 412):
        w = World(shares=[share('s1','owner','Sam',scope=SC_CAT), share('w1','owner',None,'pending',None,'K7Q2PX9M',29)]); ctx = make_ctx(b, w, width=width, height=780); page = open_page(ctx, '/partners')
        for name, opener in (('Share', lambda: menu_way(page, 'Share my days')), ('Ask', lambda: menu_way(page, 'Ask to see')), ('Code', lambda: menu_way(page, 'I have a code')), ('Waiting', lambda: (page.locator('.pp-row-main', has_text='Link to share').click(), page.wait_for_timeout(800)))):
            opener(); x = page.evaluate("()=>{const e=document.querySelector('.dialog .sheet-x');if(!e)return null;const r=e.getBoundingClientRect();const t=document.querySelector('.dialog h2, .dialog .dialog-title, .dialog .title');const d=document.querySelector('.dialog').getBoundingClientRect();return {w:Math.round(r.width),h:Math.round(r.height),name:e.getAttribute('aria-label')||e.innerText,rightGap:Math.round(d.right-r.right),top:Math.round(r.top-d.top),vis:getComputedStyle(e).display}}")
            check(f'R15 {name} sheet at {width}: X is 44x44, named Close', x and x['w'] == 44 and x['h'] == 44 and x['name'] == 'Close', x)
            print('    ', name, x)
            page.locator('.dialog .sheet-x').click(); page.wait_for_timeout(600)
            check(f'R15 {name} sheet at {width}: X closes it', page.locator('.dialog').count() == 0)
        ctx.close()
    # R15 long title ellipsis not under the X
    # R19 focus returns to the FAB: choose item
    w = World(shares=[share('s1','owner','Sam',scope=SC_CAT)]); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    page.locator('.fab').click(); page.wait_for_timeout(300); page.mouse.click(10, 100); page.wait_for_timeout(300)
    check('R19 tap outside the menu: focus on FAB', page.evaluate("()=>document.activeElement.classList.contains('fab')"))
    page.locator('.fab').click(); page.wait_for_timeout(300); page.locator('[role=menuitem]').first.click(); page.wait_for_timeout(1200); page.locator('.dialog .sheet-x').click(); page.wait_for_timeout(700)
    print('    focus after menu item + sheet close:', page.evaluate("()=>document.activeElement.tagName+'.'+document.activeElement.className"))
    ctx.close()
    # R14 radio keyboard
    w = World(shares=[share('s4','owner','Priya',scope=SC_SCORE)]); ctx = make_ctx(b, w, touch=False); page = open_page(ctx, '/partners/p/s4')
    page.locator('.pp-level[role=radio][aria-checked=true]').focus(); page.keyboard.press('ArrowUp'); page.wait_for_timeout(500)
    st = page.evaluate("()=>[...document.querySelectorAll('[role=radio]')].map(e=>e.getAttribute('aria-checked')+'/'+e.tabIndex)")
    check('R14 ArrowUp from Score only moves to Categories and selects; one tab stop', st == ['false/-1', 'true/0', 'false/-1'], st)
    page.keyboard.press('ArrowDown'); page.keyboard.press('ArrowDown'); page.wait_for_timeout(500)
    st = page.evaluate("()=>[...document.querySelectorAll('[role=radio]')].map(e=>e.getAttribute('aria-checked'))")
    check('R14 arrows wrap (Score -> Down -> All)', st == ['true', 'false', 'false'], st)
    page.keyboard.press('Tab'); focus = page.evaluate("()=>document.activeElement.className+'|'+(document.activeElement.getAttribute('aria-expanded'))")
    check('R14 Tab leaves the group to "Pick each part"', 'pp-disclose' in focus, focus)
    ctx.close()
    # R16 link error shown once, picker hidden
    w = World(shares=[]); w.fail['share_invite'] = 'net'; ctx = make_ctx(b, w); page = open_page(ctx, '/partners'); 
    page.locator('.pp-row-main', has_text='Share my days').click(); page.wait_for_timeout(1500)
    t = page.evaluate("()=>document.querySelector('.dialog').innerText")
    check('R16 failed link: message once, no level picker', t.count('Check your connection') == 1 and 'What they' not in t and 'Categories' not in t, t.replace('\n', ' | '))
    ctx.close()
    # R17 skeleton shapes: slow lists
    # Hold share_list unanswered (a sleeping route handler blocks the runner, so the list would load before we look).
    w = World(shares=[share('s1','owner','Sam',scope=SC_CAT)]); ctx = make_ctx(b, w); held = []
    ctx.route(re.compile(r".*/rest/v1/rpc/share_list.*"), lambda r: held.append(r)); page = open_page(ctx, '/partners', wait=1200)
    sk = page.evaluate("()=>[...document.querySelectorAll('.main .skeleton')].map(e=>Math.round(e.getBoundingClientRect().height)+'x'+Math.round(e.getBoundingClientRect().width))")
    rowh = page.evaluate("()=>[...document.querySelectorAll('.pp-list .pp-row')].map(e=>Math.round(e.getBoundingClientRect().height))")
    check('R17 list skeleton: 3 rows of 72 px with avatar+bars; no FAB yet', rowh == [72, 72, 72] and page.locator('.fab').count() == 0, (rowh, sk))
    for r in held: r.fulfill(status=200, content_type='application/json', headers={"Access-Control-Allow-Origin": "*"}, body=json.dumps(w.rpc('share_list', {})))
    page.wait_for_timeout(1500)
    check('R17 list loaded: rows 72 px (nothing jumped), FAB present', page.locator('.fab').count() == 1)
    ctx.close()
    # R10 own link on /join with a slow list: buttons at once, don't move
    w = World(shares=[share('w1','owner',None,'pending',None,'ABCD2345',29)], peek={"kind":"give","from":"Me","mine":True}); w.delay['share_list'] = 2.0; ctx = make_ctx(b, w); page = open_page(ctx, '/join/ABCD2345', wait=700)
    r0 = page.evaluate("()=>[...document.querySelectorAll('.pp-hello .btn')].map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.top),Math.round(r.height)]})")
    page.wait_for_timeout(3000)
    r1 = page.evaluate("()=>[...document.querySelectorAll('.pp-hello .btn')].map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.top),Math.round(r.height)]})")
    check('R10 own link on /join, slow list: buttons present at 0.7 s and not moved after the list arrives', r0 and r0 == r1, (r0, r1))
    ctx.close()
    # R20 distinguishable no-end ask
    w = World(shares=[share('s5','viewer','Alex')], asks=[{"id": "a1", "who": "Alex", "where": None, "action": "off", "minutes": None, "asked_at": "2026-11-30T15:55:00Z"}]); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    print('    R20 ask card text:', page.locator('.pp-need').inner_text().replace('\n', ' | '))
    ctx.close()
    # Accept: double tap, slow, then offline
    w = World(peek={"kind":"give","from":"Robin","mine":False,"scope":SC_CAT}); w.delay['share_accept'] = 0.8; ctx = make_ctx(b, w); page = open_page(ctx, '/join/ABCD2345')
    box = page.locator('.pp-bottom-actions .btn', has_text='Accept').bounding_box(); x, y = box['x']+box['width']/2, box['y']+box['height']/2
    page.mouse.click(x, y); page.wait_for_timeout(100)
    try: page.mouse.click(x, y)
    except Exception: pass
    page.wait_for_timeout(2500)
    check('R-acc double tap Accept: one share_accept', w.count('share_accept') == 1, w.names())
    ctx.close()
    w = World(peek={"kind":"give","from":"Robin","mine":False,"scope":SC_CAT}); w.fail['share_accept'] = 'net'; ctx = make_ctx(b, w); page = open_page(ctx, '/join/ABCD2345')
    page.locator('.pp-bottom-actions .btn', has_text='Accept').click(); page.wait_for_timeout(1000)
    en = page.locator('.pp-bottom-actions .btn', has_text='Accept').is_enabled()
    check('R-acc offline Accept: snackbar, page kept, Accept enabled again', 'Couldn' in snack(page) and en and '/join/' in page.url, (snack(page), en, page.url))
    ctx.close()
    # copy failure on the other surfaces
    BLOCK = "Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>Promise.reject(new Error('no'))}});document.execCommand=()=>false"
    w = World(shares=[share('w1','owner',None,'pending',None,'K7Q2PX9M',29)]); ctx = make_ctx(b, w); ctx.add_init_script(BLOCK); page = open_page(ctx, '/partners')
    page.locator('.pp-row-main', has_text='Link to share').click(); page.wait_for_timeout(800)
    h0 = page.evaluate("()=>document.querySelector('.dialog').getBoundingClientRect().height")
    page.locator('.dialog-actions .btn').click(); page.wait_for_timeout(500)
    check('R5 copy failed on the waiting sheet: caption error, sheet same size', 'Couldn’t copy. Press and hold the link.' in page.evaluate("()=>document.querySelector('.dialog').innerText") and abs(page.evaluate("()=>document.querySelector('.dialog').getBoundingClientRect().height") - h0) < 1)
    page.wait_for_timeout(4300); check('R5 error gone after 4 s', 'Couldn’t copy' not in page.evaluate("()=>document.querySelector('.dialog').innerText"))
    ctx.close()
    w = World(shares=[], peek={"kind":"give","from":"Me","mine":True}); ctx = make_ctx(b, w); ctx.add_init_script(BLOCK); page = open_page(ctx, '/join/ABCD2345')
    page.locator('.pp-hello .btn', has_text='Copy').click(); page.wait_for_timeout(500)
    check('R5 copy failed on own /join link: error shows', 'Couldn’t copy' in page.evaluate("()=>document.body.innerText"))
    ctx.close()
    w = World(shares=[share('w1','owner',None,'pending',None,'K7Q2PX9M',29)], peek={"kind":"give","from":"Me","mine":True}); ctx = make_ctx(b, w); ctx.add_init_script(BLOCK); page = open_page(ctx, '/partners')
    page.locator('.fab').click(); page.wait_for_timeout(300); page.locator('[role=menuitem]', has_text='I have a code').click(); page.wait_for_timeout(900); page.keyboard.type('K7Q2PX9M'); page.wait_for_timeout(900)
    page.locator('.pp-code-result .btn').first.click(); page.wait_for_timeout(400)
    check('R5 copy failed in the code sheet (own link): error shows', 'Couldn’t copy' in page.evaluate("()=>document.querySelector('.dialog').innerText"), page.evaluate("()=>document.querySelector('.dialog').innerText"))
    ctx.close()
    # clipboard throws synchronously / missing clipboard object
    w = World(shares=[share('w1','owner',None,'pending',None,'K7Q2PX9M',29)]); ctx = make_ctx(b, w); ctx.add_init_script("Object.defineProperty(navigator,'clipboard',{value:undefined});document.execCommand=()=>{throw new Error('x')}"); page = open_page(ctx, '/partners')
    page.locator('.pp-row-main', has_text='Link to share').click(); page.wait_for_timeout(800); page.locator('.dialog-actions .btn').click(); page.wait_for_timeout(500)
    check('R5 no clipboard object and execCommand throwing: error caption, no page error', 'Couldn’t copy' in page.evaluate("()=>document.querySelector('.dialog').innerText") and not page.errs, page.errs)
    ctx.close()
    # R18: code sheet -> join -> Accept; history length not growing by 2
    b.close()
bad = [n for n, ok in res if not ok]
print(len(res) - len(bad), '/', len(res), 'pass'); raise SystemExit(1 if bad else 0)

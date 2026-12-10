# Round 2, part A: attacks on answers, stops, double taps, keyboard repeats, offline per action.
# Needs `vite preview --port 4173`. Prints PASS/FAIL per check.
from common import *
res = []
def check(name, ok, info=''):
    res.append((name, bool(ok))); print(('PASS ' if ok else 'FAIL ') + name + (f'  [{info}]' if (info != '' and not ok) else ''))
def nav_badge(page): return page.locator('.navbar .nav-badge').count()
def snack(page): return page.evaluate("()=>document.querySelector('.snackbar .msg')?.innerText||''")
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')

    # A1 keyboard: Enter twice quickly on a focused Allow (the card is folding, not inert, for 180 ms)
    w = mk(); ctx = make_ctx(b, w, touch=False); page = open_page(ctx, '/partners')
    page.locator('.pp-need .btn', has_text='Allow').focus()
    page.keyboard.press('Enter'); page.keyboard.press('Enter'); page.wait_for_timeout(1500)
    got = [c[2]['p_id'] for c in w.calls if c[1] == 'strict_answer']
    check('A1 two quick Enter presses on Allow answer once and only a1', got == ['a1'], got)
    ctx.close()
    # A1b Space then Enter
    w = mk(); ctx = make_ctx(b, w, touch=False); page = open_page(ctx, '/partners')
    page.locator('.pp-need .btn', has_text='Not now').focus()
    page.keyboard.press('Space'); page.wait_for_timeout(50); page.keyboard.press('Enter'); page.wait_for_timeout(1500)
    got = [(c[2]['p_id'], c[2]['p_yes']) for c in w.calls if c[1] == 'strict_answer']
    check('A1b Not now then Enter at 50 ms: one answer', got == [('a1', False)], got)
    ctx.close()
    # A2 Allow then Not now on the same card within the fold window
    w = mk(); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    a = page.locator('.pp-need .btn', has_text='Allow').bounding_box(); n = page.locator('.pp-need .btn', has_text='Not now').bounding_box()
    page.mouse.click(a['x']+a['width']/2, a['y']+a['height']/2); page.wait_for_timeout(60)
    page.mouse.click(n['x']+n['width']/2, n['y']+n['height']/2); page.wait_for_timeout(1500)
    got = [(c[2]['p_id'], c[2]['p_yes']) for c in w.calls if c[1] == 'strict_answer']
    check('A2 Allow then Not now 60 ms later: only the Allow goes out', got == [('a1', True)], got)
    ctx.close()
    # A3 person page: double tap Allow
    w = mk(); ctx = make_ctx(b, w); page = open_page(ctx, '/partners/p/s5')
    box = page.locator('.pp-card.need .btn', has_text='Allow').first.bounding_box(); x, y = box['x']+box['width']/2, box['y']+box['height']/2
    page.mouse.click(x, y); page.wait_for_timeout(120); page.mouse.click(x, y); page.wait_for_timeout(300); page.mouse.click(x, y); page.wait_for_timeout(1500)
    got = [c[2]['p_id'] for c in w.calls if c[1] == 'strict_answer']
    check('A3 person page triple tap Allow at 120/300 ms: exactly one answer, a1', got == ['a1'], got)
    ctx.close()
    # A4 answer fails (network): ask comes back, one toast; second try works
    w = mk(); w.fail['strict_answer'] = 'net'; ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    page.locator('.pp-need .btn', has_text='Allow').click(); page.wait_for_timeout(1800)
    check('A4 network failure on Allow: snackbar says could not send, card back with a1', 'Couldn' in snack(page) and page.locator('.pp-need').count() == 1 and 'Allow' in page.locator('.pp-need').inner_text(), (snack(page), page.locator('.pp-need').count()))
    w.fail.pop('strict_answer'); page.wait_for_timeout(700)
    page.locator('.pp-need .btn', has_text='Allow').click(); page.wait_for_timeout(1500)
    got = [(c[2]['p_id'], c[2]['p_yes']) for c in w.calls if c[1] == 'strict_answer']
    check('A4b retry after failure answers a1 again', got[-1] == ('a1', True), got)
    ctx.close()
    # A5 stop sharing double tap (person page) with different gaps
    for gap in (0, 80, 250):
        w = mk(); ctx = make_ctx(b, w); page = open_page(ctx, '/partners/p/s4')
        btn = page.locator('.pp-row.danger button', has_text='Stop sharing').first.bounding_box(); x, y = btn['x']+btn['width']/2, btn['y']+btn['height']/2
        page.mouse.click(x, y); page.wait_for_timeout(gap); 
        try: page.mouse.click(x, y)
        except Exception as e: pass
        page.wait_for_timeout(9500)
        ends = w.count('share_end'); snacks = snack(page)
        check(f'A5 double tap Stop sharing gap {gap}: one share_end, back on the list', ends == 1 and page.url.endswith('/partners?embed=android') or page.url.split('4173')[1].startswith('/partners') and '/p/' not in page.url, (ends, page.url))
        ctx.close()
    # A6 Stop then Undo then stop again, share_end only for the second
    w = mk(); ctx = make_ctx(b, w); page = open_page(ctx, '/partners/p/s4')
    page.locator('.pp-row.danger button', has_text='Stop sharing').first.click(); page.wait_for_timeout(500)
    page.locator('.snackbar button', has_text='Undo').click(); page.wait_for_timeout(600)
    check('A6 Undo brings Priya back in the list', 'Priya' in mainx(page), mainx(page))
    page.wait_for_timeout(9000)
    check('A6 after Undo no share_end ever', w.count('share_end') == 0, w.names())
    ctx.close()
    # A7 stop fails (net): row returns, snackbar
    w = mk(); w.fail['share_end'] = 'net'; ctx = make_ctx(b, w); page = open_page(ctx, '/partners/p/s4')
    page.locator('.pp-row.danger button', has_text='Stop sharing').first.click(); page.wait_for_timeout(9800)
    check('A7 stop fails offline: row returns and snackbar says could not', 'Priya' in mainx(page) and 'Couldn' in snack(page), (mainx(page), snack(page)))
    ctx.close()
    # A8 Two people stopped within the Undo window: both snackbars? second replaces first; first one's end still happens
    w = mk(); ctx = make_ctx(b, w); page = open_page(ctx, '/partners/p/s4')
    page.locator('.pp-row.danger button', has_text='Stop sharing').first.click(); page.wait_for_timeout(700)
    page.locator('.pp-row-main', has_text='Sam').first.click(); page.wait_for_timeout(700)
    page.locator('.pp-row.danger button', has_text='Stop sharing').first.click(); page.wait_for_timeout(9500)
    ends = [c[2]['p_id'] for c in w.calls if c[1] == 'share_end']
    check('A8 two stops in a row: both end, once each', sorted(ends) == ['s1', 's4'], ends)
    ctx.close()
    # A9 stop, then toast of the first replaced; Undo on second only restores second
    w = mk(); ctx = make_ctx(b, w); page = open_page(ctx, '/partners/p/s4')
    page.locator('.pp-row.danger button', has_text='Stop sharing').first.click(); page.wait_for_timeout(700)
    page.locator('.pp-row-main', has_text='Sam').first.click(); page.wait_for_timeout(700)
    page.locator('.pp-row.danger button', has_text='Stop sharing').first.click(); page.wait_for_timeout(500)
    page.locator('.snackbar button', has_text='Undo').click(); page.wait_for_timeout(9500)
    ends = [c[2]['p_id'] for c in w.calls if c[1] == 'share_end']
    check('A9 Undo of the second stop only restores Sam; Priya still ends', ends == ['s4'], ends)
    ctx.close()
    # A10 cancel waiting link: double tap
    w = World(shares=[share('s1','owner','Sam',scope=SC_CAT), share('w1','owner',None,'pending',None,'K7Q2PX9M',29)]); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    page.locator('.pp-row-main', has_text='Link to share').click(); page.wait_for_timeout(900)
    box = page.locator('text=Cancel link').bounding_box(); x, y = box['x']+10, box['y']+box['height']/2
    page.mouse.click(x, y); page.wait_for_timeout(30)
    try: page.mouse.click(x, y)
    except Exception: pass
    page.wait_for_timeout(9500)
    check('A10 double tap Cancel link: one share_end, one snackbar flow', w.count('share_end') == 1, w.names())
    ctx.close()
    # A11 waiting sheet: Cancel link, the Undo, link back
    w = World(shares=[share('s1','owner','Sam',scope=SC_CAT), share('w1','owner',None,'pending',None,'K7Q2PX9M',29)]); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    page.locator('.pp-row-main', has_text='Link to share').click(); page.wait_for_timeout(900)
    page.locator('text=Cancel link').click(); page.wait_for_timeout(500)
    page.locator('.snackbar button', has_text='Undo').click(); page.wait_for_timeout(9000)
    check('A11 cancel link + Undo: row back, no end', 'Not opened yet' in mainx(page) and w.count('share_end') == 0, (mainx(page), w.names()))
    ctx.close()
    # A12 scope save fails: snaps back
    w = mk(); w.fail['share_set_scope'] = 'net'; ctx = make_ctx(b, w); page = open_page(ctx, '/partners/p/s4')
    page.locator('.pp-level', has_text='All my days').first.click(); page.wait_for_timeout(1500)
    sel = page.evaluate("()=>[...document.querySelectorAll('.pp-level[role=radio]')].map(e=>e.getAttribute('aria-checked')+e.innerText.split('\\n')[0])")
    check('A12 scope save fails: control snaps back to Score only, snackbar', any(s.startswith('true') and 'Score' in s for s in sel) and 'Couldn' in snack(page), (sel, snack(page)))
    ctx.close()
    # A13 rapid level taps A,B,C: last wins and only newest saved after busy
    w = mk(); ctx = make_ctx(b, w); page = open_page(ctx, '/partners/p/s4')
    for l in ('All my days', 'Categories', 'All my days', 'Score only', 'Categories'):
        page.locator('.pp-level', has_text=l).first.click()
    page.wait_for_timeout(1500)
    last = [c[2]['p_scope'] for c in w.calls if c[1] == 'share_set_scope'][-1]
    check('A13 five rapid level taps: last save is the last tap (Categories), list has it', last == SC_CAT, last)
    ctx.close()
    b.close()
bad = [n for n, ok in res if not ok]
print(len(res) - len(bad), '/', len(res), 'pass'); raise SystemExit(1 if bad else 0)

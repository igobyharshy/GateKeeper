# R1 / F1-01: a double tap on the list's Allow answers exactly one ask. The next ask takes the card's place
# under the same finger and must not be approved unread; a deliberate tap a moment later still works.
from common import *
fails = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for gap in (100, 250, 400, 550):
        w = mk(); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
        box = page.locator('.pp-need .btn', has_text='Allow').bounding_box(); x, y = box['x']+box['width']/2, box['y']+box['height']/2
        page.mouse.click(x, y); page.wait_for_timeout(gap); page.mouse.click(x, y); page.wait_for_timeout(1500)
        got = [c[2]['p_id'] for c in w.calls if c[1] == 'strict_answer']
        print('gap', gap, got)
        if got != ['a1']: fails.append(('double tap', gap, got))
        ctx.close()
    # Deliberate second answer after the beat: allowed.
    w = mk(); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
    page.locator('.pp-need .btn', has_text='Allow').click(); page.wait_for_timeout(1500)
    page.locator('.pp-need .btn', has_text='Allow').click(); page.wait_for_timeout(800)
    got = [(c[2]['p_id'], c[2]['p_yes']) for c in w.calls if c[1] == 'strict_answer']
    print('deliberate', got)
    if got != [('a1', True), ('a2', True)]: fails.append(('deliberate', got))
    b.close()
print('FAIL' if fails else 'PASS', fails)
raise SystemExit(1 if fails else 0)

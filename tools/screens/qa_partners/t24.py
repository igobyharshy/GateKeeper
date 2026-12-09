from common import *
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for gap in (100, 250, 400):
        w = mk(); ctx = make_ctx(b, w); page = open_page(ctx, '/partners')
        box = page.locator('.pp-need .btn', has_text='Allow').bounding_box(); x, y = box['x']+box['width']/2, box['y']+box['height']/2
        page.mouse.click(x, y); page.wait_for_timeout(gap); page.mouse.click(x, y); page.wait_for_timeout(1500)
        print('gap', gap, [c[2] for c in w.calls if c[1]=='strict_answer'])
        ctx.close()
    b.close()

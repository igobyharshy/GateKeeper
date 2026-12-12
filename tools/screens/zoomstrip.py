"""F-004 frame strip: the timeline at fit, after one tap of the zoom button (now), after a second (whole day),
and after a pinch then a tap (centres again). Usage: python3 zoomstrip.py OUTDIR (writes zoom-strip[_dark][_reduced].png) [path] [--dark] [--reduced]"""
import json, re, sys
from PIL import Image
from playwright.sync_api import sync_playwright
from shoot import FX, handle, INIT, SESSION, NOW_MS, BASE
from dash_flows import pinch

out = sys.argv[1] + "/zoom-strip" + ("_dark" if "--dark" in sys.argv else "") + ("_reduced" if "--reduced" in sys.argv else "") + ".png"  # shoot.py makes OUTDIR
path = next((a for a in sys.argv[2:] if a.startswith("/")), "/")
dark = "--dark" in sys.argv
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    st = {k: FX[k] for k in ("devices", "categories", "block_sets", "phone_profiles")}
    st["settings"] = [dict(FX["settings"], appearance={"theme": "dark" if dark else "light", "accent": "purple"})]
    st["usage_events"] = FX["events"]
    ctx = b.new_context(viewport={"width": 412, "height": 915}, timezone_id="Asia/Calcutta", has_touch=True, device_scale_factor=2,
                        reduced_motion="reduce" if "--reduced" in sys.argv else "no-preference")
    ctx.route(re.compile(r"https://.*supabase\.co/.*"), handle(st))
    ctx.add_init_script(INIT % (NOW_MS, "true", json.dumps(SESSION), json.dumps("dark" if dark else "light"), "true", "true"))
    pg = ctx.new_page()
    pg.goto(BASE + path + "?embed=android"); pg.wait_for_timeout(1800)
    pg.locator(".tl2").first.scroll_into_view_if_needed()
    frames, labels = [], []
    def grab(name):
        f = f"/tmp/zs_{len(frames)}.png"; pg.locator(".tl2").first.screenshot(path=f); frames.append(f)
        labels.append(f"{name}: button = {pg.locator('.zfit').first.get_attribute('aria-label')}")
    grab("before")
    pg.locator(".zfit").first.tap(); pg.wait_for_timeout(120)
    if "--reduced" not in sys.argv: grab("mid-move (120 ms)")
    pg.wait_for_timeout(400); grab("tap 1: centred on now")
    pg.locator(".zfit").first.tap(); pg.wait_for_timeout(500); grab("tap 2: whole day")
    pinch(60, 300)(pg); grab("after a pinch")
    pg.locator(".zfit").first.tap(); pg.wait_for_timeout(500); grab("tap 3: centred again")
    ims = [Image.open(f) for f in frames]
    W = max(i.width for i in ims); H = sum(i.height + 8 for i in ims)
    o = Image.new("RGB", (W, H), "white"); y = 0
    for i in ims: o.paste(i, (0, y)); y += i.height + 8
    o.save(out)
    print("\n".join(labels))
    b.close()

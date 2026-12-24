"""F-004 frame strip: the timeline at the whole day, after one tap (centred on now), mid-way back, after a second tap
(whole day), and after a pinch (button offers now again). Usage: zoom_strip.py OUT.png [path] [--dark] [--reduced]"""
import sys, json, re
ARGS = sys.argv[1:]
sys.argv = sys.argv[:1] + ["/tmp/shots"]  # shoot.py makes a folder of argv[1] when imported
from PIL import Image
from playwright.sync_api import sync_playwright
from r2_shots import FIX, BASE, H
from shoot import handle, INIT, SESSION, NOW_MS
from dash_flows import pinch

out = ARGS[0]; path = ARGS[1] if len(ARGS) > 1 and not ARGS[1].startswith("--") else "/"
dark = "--dark" in ARGS; reduced = "--reduced" in ARGS
F = FIX["normal"]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    st = {k: F[k] for k in ("devices", "categories", "block_sets", "phone_profiles")}
    st["settings"] = [dict(F["settings"], appearance={"theme": "dark" if dark else "light", "accent": "purple"})]
    st["usage_events"] = F["events"]; st["usage_rows"] = F["usage_rows"]
    ctx = b.new_context(viewport={"width": 412, "height": H}, timezone_id="Asia/Calcutta", device_scale_factor=2, has_touch=True, reduced_motion="reduce" if reduced else "no-preference")
    ctx.route(re.compile(r"https://.*supabase\.co/.*"), handle(st))
    ctx.add_init_script(INIT % (NOW_MS, "true", json.dumps(SESSION), json.dumps("dark" if dark else "light"), "true", json.dumps("00000000-0000-0000-0000-00000000000f"), "false", "false", "true"))
    pg = ctx.new_page(); pg.goto(BASE + path + "?embed=android"); pg.wait_for_timeout(1800)
    pg.locator(".tl2").scroll_into_view_if_needed()
    frames = []
    def snap(label):
        fn = f"/tmp/zs_{len(frames)}.png"; pg.locator(".tl2").first.screenshot(path=fn)
        frames.append((label, fn, pg.locator(".zfit").first.get_attribute("aria-label")))
    btn = pg.locator(".zfit").first
    snap("1 whole day")
    btn.click(); pg.wait_for_timeout(120); snap("2 mid-way (120 ms)")
    pg.wait_for_timeout(400); snap("3 centred on now")
    btn.click(); pg.wait_for_timeout(450); snap("4 whole day again")
    pinch(60, 300)(pg); pg.wait_for_timeout(300); snap("5 after a pinch")
    b.close()
for l, f, a in frames: print(l, "| button:", a)
ims = [Image.open(f) for _, f, _ in frames]
W = max(i.width for i in ims); Ht = sum(i.height for i in ims) + 16 * len(ims)
c = Image.new("RGB", (W, Ht), "white"); y = 0
for i in ims: c.paste(i, (0, y)); y += i.height + 16
c.save(out); print(out)

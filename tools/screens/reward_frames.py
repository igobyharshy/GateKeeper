"""A filmstrip of the 'day sealed' moment on /dev/dashboard/reward: one frame every 100 ms.

Usage: python3 reward_frames.py OUT.png [stars] [--dark]. Needs the dev server on :5173 (npx vite --port 5173).
"""
import json, re, sys
from PIL import Image
from playwright.sync_api import sync_playwright
out = sys.argv[1]
argv, sys.argv = sys.argv, sys.argv[:1]  # shoot.py makes a folder from argv[1] on import
from shoot import FX, handle, INIT, SESSION, NOW_MS
sys.argv = argv
stars = next((a for a in sys.argv[2:] if a.isdigit()), "3")
dark = "--dark" in sys.argv
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    st = {k: FX[k] for k in ("devices", "categories", "block_sets", "phone_profiles")}
    st["settings"] = [dict(FX["settings"], appearance={"theme": "dark" if dark else "light", "accent": "purple"})]
    st["usage_events"] = FX["events"]
    ctx = b.new_context(viewport={"width": 412, "height": 915}, timezone_id="Asia/Calcutta", device_scale_factor=2)
    ctx.route(re.compile(r"https://.*supabase\.co/.*"), handle(st))
    ctx.add_init_script(INIT % (NOW_MS, "true", json.dumps(SESSION), json.dumps("dark" if dark else "light"), "true", "true"))
    pg = ctx.new_page()
    pg.goto("http://localhost:5173/dev/dashboard/reward?embed=android")
    pg.wait_for_timeout(2500)
    if stars != "3": pg.get_by_text(f"{stars} stars", exact=True).click(); pg.wait_for_timeout(1500)
    box = pg.locator(".hero").bounding_box()
    clip = {"x": box["x"] + box["width"] - 250, "y": box["y"], "width": 250, "height": 100}
    pg.get_by_text("Play again", exact=True).click()
    frames = []
    # Pause every CSS animation at t ms and capture: exact frames, independent of screenshot speed.
    for t in range(0, 1201, 100):
        pg.evaluate("(t) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = t })", t)
        pg.wait_for_timeout(30)
        frames.append(Image.open(__import__("io").BytesIO(pg.screenshot(clip=clip))))
    W, Hh = frames[0].size
    sheet = Image.new("RGB", (W * 7, Hh * 2), "white")
    for i, f in enumerate(frames[:14]):
        sheet.paste(f, ((i % 7) * W, (i // 7) * Hh))
    sheet.save(out)
    print(out, len(frames), "frames, 0-1200 ms every 100 ms (the count-up text runs on its own clock)")
    b.close()

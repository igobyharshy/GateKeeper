"""Layout shift while a page loads, desktop layout. Usage: python3 cls.py PATH [PATH...] [--width=1280]"""
import json, re, sys
from playwright.sync_api import sync_playwright
from shoot import FX, NOW_MS, SESSION, INIT, BASE, handle
w = int(next((a.split("=")[1] for a in sys.argv if a.startswith("--width=")), 1280))
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    for path in [a for a in sys.argv[1:] if not a.startswith("--")]:
        state = {k: FX[k] for k in ("devices", "categories", "block_sets", "phone_profiles")}
        state["settings"] = [dict(FX["settings"], appearance={"theme": "light", "accent": "purple"})]
        state["usage_events"] = FX["events"]
        ctx = b.new_context(viewport={"width": w, "height": 900}, timezone_id="Asia/Calcutta")
        ctx.route(re.compile(r"https://.*supabase\.co/.*"), handle(state))
        ctx.add_init_script(INIT % (NOW_MS, "true", json.dumps(SESSION), json.dumps("light"), "false", json.dumps("x"), "false", "false", "false")
                            + "\nwindow.__cls=0;new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)window.__cls+=e.value}).observe({type:'layout-shift',buffered:true});")
        pg = ctx.new_page(); pg.goto(BASE + path); pg.wait_for_timeout(2500)
        print(f"{path} @{w}: CLS {pg.evaluate('window.__cls'):.4f}")
        ctx.close()
    b.close()

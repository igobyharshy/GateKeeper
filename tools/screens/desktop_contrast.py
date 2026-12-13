"""WCAG contrast of the desktop layout in light and dark and all 12 accents (contrast.js on every text leaf).

Usage: python3 desktop_contrast.py PATH [PATH...]   e.g. / /blocking /partners /settings/general
Prints, per page, theme and accent, the text below AA (or OK). Preview server on :4173, fixture.json.
"""
import json, os, re, sys
from playwright.sync_api import sync_playwright
from shoot import FX, NOW_MS, SESSION, INIT, BASE, handle

ACCENTS = ["purple", "blue", "teal", "green", "olive", "amber", "orange", "rose", "brown", "slate", "mono", "midnight"]
JS = open(os.path.join(os.path.dirname(__file__), "contrast.js")).read()
paths = sys.argv[1:] or ["/"]
bad = 0
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    for path in paths:
        for dark in (False, True):
            for acc in ACCENTS:
                state = {k: FX[k] for k in ("devices", "categories", "block_sets", "phone_profiles")}
                state["settings"] = [dict(FX["settings"], appearance={"theme": "dark" if dark else "light", "accent": acc})]
                state["usage_events"] = FX["events"]
                ctx = b.new_context(viewport={"width": 1440, "height": 1000}, timezone_id="Asia/Calcutta")
                ctx.route(re.compile(r"https://.*supabase\.co/.*"), handle(state))
                ctx.add_init_script(INIT % (NOW_MS, "true", json.dumps(SESSION), json.dumps("dark" if dark else "light"), "false", json.dumps("x"), "false", "false", "false"))
                pg = ctx.new_page()
                pg.goto(BASE + path)
                pg.wait_for_timeout(1500)
                pg.evaluate("() => { const m = document.querySelector('.main'); if (m) m.style.overflow = 'visible' }")
                out = pg.evaluate(JS, ".app *")
                tag = f"{path} {'dark' if dark else 'light'} {acc}"
                if out:
                    bad += len(out)
                    print("LOW ", tag); [print("    ", o) for o in out[:6]]
                else:
                    print("OK  ", tag)
                ctx.close()
    b.close()
print(f"{bad} low-contrast texts")

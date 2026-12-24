"""The Windows app's block window and pause, rendered in Chrome with a stubbed bridge (no Electron).

Usage: python3 desktop_windows.py OUTDIR   (build first: cd desktop && node build.mjs)
"""
import os, sys, urllib.parse
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ASSETS = os.path.join(ROOT, "desktop", "assets")
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/desk-win"
os.makedirs(OUT, exist_ok=True)
STUB = "window.GatekeeperWindow = { quickLock: async (m) => { window.__m = m; return { until: Date.now() + m * 60000 } }, lengths: async (x, y, now) => { window.__menuAt = [x, y, now]; return 60 }, fit: (h) => { window.__h = h }, done: (ok, m) => { window.__done = ok; window.__more = m }, onTimer: (cb) => { window.__timer = cb }, move() {}, moved() {}, menu: () => { window.__menu = (window.__menu || 0) + 1 } };"
fails = []
def check(n, ok):
    print(("PASS " if ok else "FAIL ") + n)
    if not ok: fails.append(n)

def fitted(pg):
    """The size main.ts gives the window: its width, and the height the page asked for."""
    pg.set_viewport_size({"width": pg.viewport_size["width"], "height": pg.evaluate("window.__h")})
    return pg.evaluate("document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth")

def url(page, **q): return "file://" + os.path.join(ASSETS, page + ".html") + "?" + urllib.parse.urlencode(q)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    for theme in ("light", "dark"):
        pg = b.new_page(viewport={"width": 480, "height": 230}, device_scale_factor=2)
        pg.add_init_script(STUB)
        pg.goto(url("block", theme=theme, accent="purple", appName="ELDEN RING", set="Games", rule="App is “eldenring.exe”", until=str(4102444800000), allowance=60, used=3600, quick=1, minutes=15))
        pg.wait_for_timeout(400)
        check(f"block {theme}: says the app, profile, rule and when", all(t in pg.inner_text("main") for t in ("ELDEN RING", "Games", "eldenring.exe", "Opens again")))
        check(f"block {theme}: never offers to edit the profile", "Edit" not in pg.inner_text("main"))
        check(f"block {theme}: Go back has focus", pg.evaluate("document.activeElement.id") == "back")
        check(f"block {theme}: the window is as tall as what's in it", fitted(pg))
        pg.screenshot(path=f"{OUT}/block_{theme}.png")
        pg.click("#qs-more"); pg.wait_for_timeout(250)
        check(f"block {theme}: the lengths are Windows' own menu, under the button", pg.evaluate("window.__menuAt[2]") == 15)
        pg.screenshot(path=f"{OUT}/block_locked_{theme}.png")
        check(f"block {theme}: locks for the length picked", pg.evaluate("window.__m") == 60 and "locked until" in pg.inner_text("main"))
        pg.click("#back")
        check(f"block {theme}: Go back closes", pg.evaluate("window.__done") is False)
        pg.close()
        pg = b.new_page(viewport={"width": 400, "height": 170}, device_scale_factor=2)
        pg.add_init_script(STUB)
        pg.goto(url("pause", theme=theme, title="Quit Gatekeeper", line="A short pause before you quit. Apps stop being blocked until Gatekeeper starts again.", seconds=3))
        pg.wait_for_timeout(500)
        check(f"pause {theme}: Continue waits, Cancel has focus", pg.is_disabled("#go") and pg.evaluate("document.activeElement.id") == "x")
        check(f"pause {theme}: the window is as tall as what's in it", fitted(pg))
        pg.screenshot(path=f"{OUT}/pause_{theme}.png")
        pg.wait_for_timeout(3200)
        check(f"pause {theme}: Continue after the seconds", not pg.is_disabled("#go"))
        pg.click("#go")
        check(f"pause {theme}: Continue says yes", pg.evaluate("window.__done") is True)
        pg.close()
    b.close()
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    for theme in ("light", "dark"):
        pg = b.new_page(viewport={"width": 340, "height": 190}, device_scale_factor=2)
        pg.add_init_script(STUB)
        pg.goto(url("check", theme=theme, appName="Visual Studio Code", minutes=30, quick=1)); pg.wait_for_timeout(300)
        check(f"check {theme}: the window is as tall as what's in it", fitted(pg))
        check(f"check {theme}: says how long, in which app", "30 min in Visual Studio Code" in pg.inner_text("main"))
        pg.screenshot(path=f"{OUT}/check_{theme}.png")
        pg.click("[data-m='15']")
        check(f"check {theme}: 15 more min", pg.evaluate("window.__done") is True and pg.evaluate("window.__more") == 15)
        pg.keyboard.press("Escape")
        check(f"check {theme}: Esc is 5 more min, never closes the app", pg.evaluate("window.__more") == 5)
        pg.close()
        for frac, name in ((0.2, "green"), (0.8, "amber"), (1.0, "red")):
            pg = b.new_page(viewport={"width": 132, "height": 36}, device_scale_factor=2)
            pg.add_init_script(STUB)
            pg.goto(url("timer", theme=theme)); pg.wait_for_timeout(200)
            pg.evaluate(f"window.__timer({{ text: '12m left', frac: {frac}, appName: 'ELDEN RING' }})"); pg.wait_for_timeout(700)
            pg.screenshot(path=f"{OUT}/timer_{name}_{theme}.png", omit_background=True)
            pg.close()
        pg = b.new_page(viewport={"width": 132, "height": 36})
        pg.add_init_script(STUB); pg.goto(url("timer", theme=theme)); pg.wait_for_timeout(200)
        pg.evaluate("window.__timer({ text: '4m', frac: 0.1, appName: 'Code' })")
        pg.click("#t")
        check(f"timer {theme}: a click opens its menu", pg.evaluate("window.__menu") == 1)
        pg.close()
    b.close()
sys.exit(1 if fails else 0)

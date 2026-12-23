"""The Windows app's block window and pause, rendered in Chrome with a stubbed bridge (no Electron).

Usage: python3 desktop_windows.py OUTDIR   (build first: cd desktop && node build.mjs)
"""
import os, sys, urllib.parse
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ASSETS = os.path.join(ROOT, "desktop", "assets")
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/desk-win"
os.makedirs(OUT, exist_ok=True)
STUB = "window.GatekeeperWindow = { quickLock: async (m) => { window.__m = m; return { until: Date.now() + m * 60000 } }, done: (ok) => { window.__done = ok } };"
fails = []
def check(n, ok):
    print(("PASS " if ok else "FAIL ") + n)
    if not ok: fails.append(n)

def url(page, **q): return "file://" + os.path.join(ASSETS, page + ".html") + "?" + urllib.parse.urlencode(q)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    for theme in ("light", "dark"):
        pg = b.new_page(viewport={"width": 440, "height": 640}, device_scale_factor=2)
        pg.add_init_script(STUB)
        pg.goto(url("block", theme=theme, accent="purple", appName="ELDEN RING", set="Games", rule="App is “eldenring.exe”", until=str(4102444800000), allowance=60, used=3600, quick=1, minutes=15))
        pg.wait_for_timeout(400)
        check(f"block {theme}: says the app, profile, rule and when", all(t in pg.inner_text("main") for t in ("ELDEN RING", "Games", "eldenring.exe", "Opens again")))
        check(f"block {theme}: never offers to edit the profile", "Edit" not in pg.inner_text("main"))
        check(f"block {theme}: Go back has focus", pg.evaluate("document.activeElement.id") == "back")
        pg.screenshot(path=f"{OUT}/block_{theme}.png")
        pg.click("#qs-more"); pg.wait_for_timeout(250)
        pg.screenshot(path=f"{OUT}/block_lens_{theme}.png")
        pg.click("#qs-lens button[data-m='60']"); pg.wait_for_timeout(250)
        check(f"block {theme}: locks for the length picked", pg.evaluate("window.__m") == 60 and "locked until" in pg.inner_text("main"))
        pg.click("#back")
        check(f"block {theme}: Go back closes", pg.evaluate("window.__done") is False)
        pg.close()
        pg = b.new_page(viewport={"width": 400, "height": 420}, device_scale_factor=2)
        pg.add_init_script(STUB)
        pg.goto(url("pause", theme=theme, title="Quit Gatekeeper", line="A short pause before you quit. Apps stop being blocked until Gatekeeper starts again.", seconds=3))
        pg.wait_for_timeout(500)
        check(f"pause {theme}: Continue waits", pg.is_disabled("#go"))
        pg.screenshot(path=f"{OUT}/pause_{theme}.png")
        pg.wait_for_timeout(3200)
        check(f"pause {theme}: Continue after the seconds", not pg.is_disabled("#go"))
        pg.click("#go")
        check(f"pause {theme}: Continue says yes", pg.evaluate("window.__done") is True)
        pg.close()
    b.close()
sys.exit(1 if fails else 0)

"""The extension's flow timer on a web page: content.js with a stubbed chrome API (no extension load).

Usage: python3 ext_flow_chip.py OUTDIR   (build first: cd extension && npm run build)
"""
import json, os, sys
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
JS = open(os.path.join(ROOT, "extension", "dist", "chrome", "content.js")).read()
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/ext-flow"
os.makedirs(OUT, exist_ok=True)
PAGE = "<!doctype html><title>Some site</title><body style='margin:0;font:16px sans-serif;background:#fafafa'><div style='padding:24px;height:400px'>A page with a daily limit</div></body>"
fails = []
def check(n, ok):
    print(("PASS " if ok else "FAIL ") + n)
    if not ok: fails.append(n)

def stub(frac, locked=False):
    return """window.chrome = { storage: { local: { get: async () => ({}) }, onChanged: { addListener() {} } }, runtime: { sendMessage: async (m) => {
  if (m.t === 'flow') return window.__hidden ? null : { site: 'example.org', leftS: %d, frac: %s, set: 'Evenings', quick: { signedIn: true, locked: %s, until: window.__until || null, minutes: 15 } };
  if (m.t === 'quickStrict') { window.__until = Date.now() + 15 * 60000; return { until: window.__until } }
  if (m.t === 'flowHide') { window.__hidden = true; return { ok: true } }
  return null } } };""" % (int((1 - frac) * 3600), frac, "true" if locked else "false")

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    for frac, name in ((0.2, "green"), (0.75, "amber"), (1.0, "red")):
        pg = b.new_page(viewport={"width": 480, "height": 320}, device_scale_factor=2)
        pg.route("https://example.org/**", lambda r: r.fulfill(status=200, content_type="text/html", body=PAGE))
        pg.add_init_script(stub(frac))
        pg.goto("https://example.org/a")
        pg.add_script_tag(content=JS); pg.wait_for_timeout(600)
        check(f"{name}: chip shows what's left", pg.locator("gatekeeper-flow").count() == 1)
        pg.screenshot(path=f"{OUT}/chip_{name}.png")
        if name == "amber":
            pg.mouse.click(480 - 16 - 40, 320 - 16 - 18); pg.wait_for_timeout(300)
            pg.screenshot(path=f"{OUT}/chip_menu.png")
            pg.keyboard.press("Enter"); pg.wait_for_timeout(300)
            check("menu: Lock for 15 min locks", pg.evaluate("!!window.__until"))
        pg.close()
    b.close()
sys.exit(1 if fails else 0)

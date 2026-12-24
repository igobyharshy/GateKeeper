"""The extension popup's Quick Strict, rendered alone with a stubbed chrome API (no browser extension load).

Usage: python3 ext_popup_quick.py OUTDIR   (build first: cd extension && npm run build)
"""
import json, os, sys
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
POP = "file://" + os.path.join(ROOT, "extension", "dist", "chrome", "popup.html")
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/ext-quick"
os.makedirs(OUT, exist_ok=True)
STUB = """
window.__status = %s;
window.chrome = { runtime: { sendMessage: async (m) => {
  if (m.t === 'status') return window.__status;
  if (m.t === 'quickStrict') { window.__locked = m.minutes; return { until: Date.now() + m.minutes * 60000 } }
  if (m.t === 'activeDetails' || m.t === 'details') return null;
  if (m.t === 'frontTab') return { id: 1, url: 'https://www.youtube.com/watch?v=x' };
  if (m.t === 'flowShow') { window.__shown = m.site; return { ok: true } }
  return { ok: true };
} }, permissions: { contains: async () => true }, storage: { local: { get: async () => ({}), set: async () => {} } },
  tabs: { query: async () => [{ id: 1, url: 'https://www.youtube.com/watch?v=x' }] } };
"""
def status(**kw):
    s = {"signedIn": True, "email": "someone@example.com", "browser": "Chrome", "version": "26.0", "today": {}, "sets": [
        {"id": "s1", "name": "Videos", "enabled": True, "block": [], "allow": []}], "pending": 0, "syncedAt": 0, "syncError": None,
        "appearance": {"theme": "light", "accent": "purple"}, "strictLocked": False, "quickUntil": None, "quickMinutes": 15, "web": "https://example.com"}
    s.update(kw); return s

fails = []
def check(n, ok):
    print(("PASS " if ok else "FAIL ") + n)
    if not ok: fails.append(n)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    for name, st, dark in [("popup_quick", status(), False), ("popup_quick_dark", status(appearance={"theme": "dark", "accent": "purple"}), True)]:
        pg = b.new_page(viewport={"width": 400, "height": 600}, device_scale_factor=2, color_scheme="dark" if dark else "light")
        pg.add_init_script(STUB % json.dumps(st))
        pg.goto(POP); pg.wait_for_timeout(600)
        check(f"{name}: split button", pg.locator("#qs-lock").count() == 1)
        pg.click("#qs-more"); pg.wait_for_timeout(300)
        check(f"{name}: six lengths open in place", pg.locator("#qs-lens button:visible").count() == 6)
        pg.screenshot(path=f"{OUT}/{name}.png", full_page=True)
        pg.click("#qs-lens button[data-m='60']"); pg.wait_for_timeout(300)
        check(f"{name}: locking shows until when", "locked until" in pg.locator("#qs-box").inner_text().lower())
        check(f"{name}: locked for the picked length", pg.evaluate("window.__locked") == 60)
        pg.screenshot(path=f"{OUT}/{name}_locked.png", full_page=True)
        pg.close()
    # The flow timer hidden on this site: the popup says so and brings it back.
    pg = b.new_page(viewport={"width": 400, "height": 600}, device_scale_factor=2)
    pg.add_init_script(STUB % json.dumps(status(flowHidden=["youtube.com"])))
    pg.goto(POP); pg.wait_for_timeout(800)
    check("hidden timer: the popup says so", "flow timer is hidden on youtube.com" in pg.locator("#flow-hidden").inner_text())
    pg.screenshot(path=f"{OUT}/popup_flow_hidden.png", full_page=True)
    pg.click("#flow-show"); pg.wait_for_timeout(200)
    check("hidden timer: Show it brings it back", pg.evaluate("window.__shown") == "youtube.com" and pg.locator("#flow-hidden").inner_text() == "")
    pg.close()
    b.close()
sys.exit(1 if fails else 0)

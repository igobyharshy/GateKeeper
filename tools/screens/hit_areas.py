"""Guard for the sheet-scroll bug (Build 39): a control whose ::before/::after hit area is absolutely
placed must be positioned itself, or the hit area grows to the nearest positioned ancestor (a whole
sheet) and swallows touches, so the sheet can't scroll. Opens the dashboard on a phone, every app
sheet in "Where your time went" (YouTube's channel list included), and the main pages, and lists any
offender. Usage: hit_areas.py  (needs the preview server on :4173). Exit code 1 when something is found."""
import json, re, sys
import shoot as S
from playwright.sync_api import sync_playwright

FIND = """() => {
  const bad = []
  for (const el of document.querySelectorAll('body *')) {
    if (getComputedStyle(el).position !== 'static') continue
    for (const pe of ['::before', '::after']) {
      const cs = getComputedStyle(el, pe)
      if (cs.content === 'none' || cs.content === 'normal') continue
      if (cs.position === 'absolute' || cs.position === 'fixed') bad.push(el.tagName.toLowerCase() + '.' + [...el.classList].join('.') + pe)
    }
  }
  return [...new Set(bad)]
}"""

def heavy_youtube(events):
    """youtube.com on the phone with many videos and channels (the case that broke): 70 views, 25 videos, 7 channels."""
    import uuid, datetime as dt, random
    random.seed(3)
    out = list(events)
    t = dt.datetime(2026, 11, 30, 8, 0, tzinfo=dt.timezone.utc)
    for i in range(70):
        d = random.randint(60, 900)
        out.append({"id": str(uuid.uuid4()), "user_id": S.FX["uid"], "device_id": "00000000-0000-0000-0000-00000000000f", "source": "app", "app": "org.mozilla.firefox", "app_name": "Firefox",
                    "title": f"Video number {i % 25} - YouTube", "domain": "youtube.com", "url": f"https://m.youtube.com/watch?v=v{i % 25:09d}",
                    "started_at": t.isoformat().replace("+00:00", "Z"), "duration_s": d, "yt_channel": None if i % 2 else f"Channel {i % 7}\n@channel{i % 7}"})
        t += dt.timedelta(seconds=d + random.randint(20, 400))
    return out

def scroll_ok(page):
    body = page.locator('.sheet-scrim .dialog-body')
    if not body.count(): return True
    if body.evaluate("e => e.scrollHeight <= e.clientHeight + 4"): return True
    s = page.context.new_cdp_session(page)
    x, y = 200, 700
    t = lambda typ, yy: s.send("Input.dispatchTouchEvent", {"type": typ, "touchPoints": [] if typ == "touchEnd" else [{"x": x, "y": yy, "id": 1}]})
    t("touchStart", y)
    for i in range(1, 11): t("touchMove", y - i * 15); page.wait_for_timeout(16)
    t("touchEnd", y - 150); page.wait_for_timeout(300)
    return body.evaluate("e => e.scrollTop") > 0

if __name__ == "__main__":
    found = {}
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
        state = {k: S.FX[k] for k in ("devices", "categories", "block_sets", "phone_profiles")}
        state["settings"] = [S.FX["settings"]]
        state["usage_events"] = heavy_youtube(S.FX["events"])
        ctx = b.new_context(viewport={"width": 400, "height": 860}, timezone_id="Asia/Calcutta", has_touch=True, is_mobile=True)
        ctx.route(re.compile(r"https://.*supabase\.co/.*"), S.handle(state))
        ctx.route(re.compile(r"https://www\.youtube\.com/.*"), lambda r: r.fulfill(status=404, body=""))
        ctx.add_init_script(S.INIT % (S.NOW_MS, "true", json.dumps(S.SESSION), json.dumps("light"), "true", json.dumps("00000000-0000-0000-0000-00000000000f"), "false", "false", "true"))
        page = ctx.new_page()
        for path in ["/", "/week", "/categories", "/blocking", "/settings"]:
            page.goto(S.BASE + path + "?embed=android"); page.wait_for_timeout(2000)
            for x in page.evaluate(FIND): found.setdefault(x, path)
        page.goto(S.BASE + "/week?embed=android"); page.wait_for_timeout(2500)
        n = page.locator('.wl-row').count()
        for i in range(min(n, 12)):
            row = page.locator('.wl-row').nth(i)
            label = row.inner_text().split('\n')[0]
            row.scroll_into_view_if_needed(); row.click(); page.wait_for_timeout(1200)
            for t in page.locator('.apd .bd-tog').all()[:3]: t.click(); page.wait_for_timeout(150)
            for x in page.evaluate(FIND): found.setdefault(x, f"sheet {label}")
            if not scroll_ok(page): found.setdefault(f"sheet doesn't scroll: {label}", "")
            page.keyboard.press("Escape"); page.wait_for_timeout(500)
        b.close()
    for k, v in found.items(): print("OFFENDER", k, v)
    print("hit areas:", "ok" if not found else f"{len(found)} problems")
    sys.exit(1 if found else 0)

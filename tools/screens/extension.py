"""Screenshots of the extension popup on a fake YouTube video page (no network, no real account).

Usage: extension.py OUTDIR   (build first: node extension/build.mjs)
"""
import json, os, sys, time, tempfile
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
EXT = os.path.join(ROOT, "extension", "dist", "chrome")
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/ext-shots"
os.makedirs(OUT, exist_ok=True)

WATCH = """<!doctype html><html><head><title>I can't believe this happened - YouTube</title>
<meta itemprop="identifier" content="x_iGXvD04KM"><meta itemprop="genre" content="Gaming">
<meta itemprop="channelId" content="UC8ZQ5Ow-VoN_nP9g9lyY4Gw"></head>
<body style="font:14px sans-serif;background:#0f0f0f;color:#fff;padding:24px">
<div style="width:640px;height:360px;background:#222;border-radius:12px"></div>
<h1>I can't believe this happened</h1>
<ytd-watch-metadata><div id="owner"><ytd-channel-name><a href="/@AsmonTV">Asmongold TV</a></ytd-channel-name></div></ytd-watch-metadata>
</body></html>"""

def rule(field, value, op="equals", **kw): return dict(field=field, op=op, value=value, **kw)
def cfg(**kw):
    c = dict(days=[True] * 7, allowanceMinutes=0, resetMinute=0, activeOnly=True, block=[], allow=[], **{"from": 0, "to": 0})
    c.update(kw); return c

SETS = [
    dict(id="s1", name="YouTube creators", enabled=True, position=0, config=cfg(block=[rule("ytChannel", "@MrBeast", label="MrBeast"), rule("ytCategory", "Shorts")])),
    dict(id="s2", name="Distraction blockers", enabled=True, position=1, config=cfg(allowanceMinutes=30, block=[rule("domain", "reddit.com")])),
    dict(id="s3", name="Gaming at night", enabled=True, position=2, config=cfg(block=[rule("ytChannel", "@AsmonTV", label="Asmongold TV")], **{"from": 1320, "to": 360})),
]

def state(theme="light", locked=False, target="s1"):
    return {
        "session": {"access_token": "x", "refresh_token": "y", "expires_at": 4102444800, "user": {"id": "u", "email": "you@example.com"}},
        "deviceId": "d", "registered": True, "sets": SETS, "setsAt": int(time.time() * 1000), "syncedAt": int(time.time() * 1000),
        "appearance": {"theme": theme, "accent": "purple"},
        "strict": {"enabled": True, "method": "cooldown"} if locked else None,
        "popupTarget": target,
        "today": {"day": time.strftime("%Y-%m-%d"), "sites": {"youtube.com": 3100, "github.com": 1500, "reddit.com": 640}},
    }

def run(p, name, **kw):
    user = tempfile.mkdtemp()
    ctx = p.chromium.launch_persistent_context(user, channel="chromium", headless=True, args=[f"--disable-extensions-except={EXT}", f"--load-extension={EXT}"], viewport={"width": 1100, "height": 800})
    ctx.route("https://www.youtube.com/**", lambda r: r.fulfill(status=200, content_type="text/html", body=WATCH))
    ctx.route("https://*.supabase.co/**", lambda r: r.abort())
    sw = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event("serviceworker")
    ext_id = sw.url.split("/")[2]
    sw.evaluate("s => chrome.storage.local.set(s)", state(**kw))
    yt = ctx.new_page()
    yt.goto("https://www.youtube.com/watch?v=x_iGXvD04KM&t=42s")
    yt.wait_for_timeout(1200)
    tab_id = sw.evaluate("async () => (await chrome.tabs.query({url: 'https://www.youtube.com/*'}))[0].id")
    pop = ctx.new_page()
    pop.set_viewport_size({"width": 360, "height": 900})
    pop.goto(f"chrome-extension://{ext_id}/popup.html?tab={tab_id}")
    pop.wait_for_timeout(1500)
    h = pop.evaluate("document.documentElement.scrollHeight")
    pop.set_viewport_size({"width": 360, "height": h})
    pop.screenshot(path=f"{OUT}/{name}.png")
    print(f"{OUT}/{name}.png")
    ctx.close()

with sync_playwright() as p:
    run(p, "popup_light")
    run(p, "popup_dark", theme="dark", target="s3")
    run(p, "popup_locked", locked=True)
    run(p, "popup_none_open", target=None)
